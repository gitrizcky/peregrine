import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@peregrine/database";
import { attachments } from "@peregrine/database/schema";
import { getCurrentUser } from "@/lib/server/auth";
import { createInlineImageUrl, isInlineImageType } from "@/lib/server/storage";
import { taskAccess } from "@/lib/server/tasks";

/**
 * Stable, auth-checked address for images embedded in task descriptions. The bucket is private, so each request
 * is access-checked and redirected to a short-lived presigned URL. Only raster image types are served inline.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new NextResponse(null, { status: 404 });
  const [attachment] = await getDb().select().from(attachments).where(and(eq(attachments.id, id), eq(attachments.type, "file")));
  if (!attachment || !isInlineImageType(attachment.mimeType)) return new NextResponse(null, { status: 404 });
  try {
    await taskAccess(user.id, attachment.issueId, undefined, "read");
  } catch {
    return new NextResponse(null, { status: 404 });
  }
  const url = await createInlineImageUrl(attachment.url, attachment.mimeType!);
  return new NextResponse(null, { status: 302, headers: { Location: url, "Cache-Control": "private, max-age=240" } });
}
