import { getDb } from "@peregrine/database";
import { emailColumns, emailHash, normalizeEmail } from "@peregrine/database/email-crypto";
import { emailVerifications, oauthAccounts, users } from "@peregrine/database/schema";
import { eq } from "drizzle-orm";
import { createStarterWorkspace } from "./workspaces";

export type GoogleProfile = { sub: string; email: string; name?: string | null };

/**
 * Resolves a Google identity to a user, creating or linking one when needed. The caller must already have
 * checked that Google reports the address as verified.
 *
 * 1. A linked Google account always wins, even if the person later changed their Google email.
 * 2. Otherwise the email blind index finds an existing user, who is linked: Google has proven the address.
 * 3. Otherwise a new verified user and starter workspace are created, like password registration does.
 */
export async function findOrCreateGoogleUser(profile: GoogleProfile) {
  const email = normalizeEmail(profile.email);
  const name = profile.name?.trim() || email.split("@")[0] || "User";

  return getDb().transaction(async (tx) => {
    const [linked] = await tx.select({ userId: oauthAccounts.userId }).from(oauthAccounts)
      .where(eq(oauthAccounts.providerAccountId, profile.sub)).limit(1);
    if (linked) return { userId: linked.userId };

    let [user] = await tx.select().from(users).where(eq(users.emailHash, emailHash(email))).limit(1).for("update");

    if (user) {
      if (!user.emailVerifiedAt) {
        // Someone may have registered this address with a password they chose before its owner arrived.
        // Google proves the owner, so drop that password: the owner can set their own via "forgot password".
        await tx.update(users).set({ emailVerifiedAt: new Date(), passwordHash: null }).where(eq(users.id, user.id));
        await tx.delete(emailVerifications).where(eq(emailVerifications.userId, user.id));
      }
    } else {
      [user] = await tx.insert(users).values({
        ...emailColumns(email),
        name,
        avatarUrl: initials(name),
        emailVerifiedAt: new Date(),
      }).onConflictDoNothing({ target: users.emailHash }).returning();
      if (!user) throw new Error("Could not create the account. Try again.");
      await createStarterWorkspace(tx, user, {
        name: `${name.split(" ")[0] ?? "My"} Workspace`,
        slugBase: email.split("@")[0] ?? name,
        includeExamples: true,
      });
    }

    await tx.insert(oauthAccounts).values({ userId: user.id, provider: "google", providerAccountId: profile.sub })
      .onConflictDoNothing();
    return { userId: user.id };
  });
}

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}
