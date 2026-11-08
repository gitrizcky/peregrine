import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

/**
 * Auth.js is used only as the Google OAuth handshake. Its short-lived JWT cookie carries the verified Google
 * identity to /api/auth/complete, which turns it into the app's own `peregrine_session` and discards it.
 * There is deliberately no database adapter: users, sessions and encrypted emails stay in our own tables.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google],
  session: { strategy: "jwt", maxAge: 5 * 60 },
  trustHost: true,
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    // Only a Google-verified address may sign in: it is what proves ownership when we link to an existing user.
    signIn({ profile }) {
      return profile?.email_verified === true && Boolean(profile.email);
    },
    jwt({ token, profile }) {
      if (profile?.sub) token.sub = profile.sub;
      return token;
    },
    session({ session, token }) {
      if (token.sub) session.user.id = token.sub;
      return session;
    },
  },
});
