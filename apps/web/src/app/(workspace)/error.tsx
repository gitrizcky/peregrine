"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/page";

/** Shown when the workspace data cannot be loaded (for example, the database is unreachable). */
export default function WorkspaceError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4 py-10 text-foreground">
      <div role="alert" className="surface-panel w-full max-w-md">
        <EmptyState
          icon={TriangleAlert}
          title="We couldn’t load this workspace"
          description={
            <>
              Check your connection and try again. If the problem continues, sign in again.
              {digest && <span className="mt-2 block font-mono text-xs">Reference: {digest}</span>}
            </>
          }
          action={
            <>
              <Button className="gap-2" onClick={() => retry()}>
                <RefreshCw className="size-4" />
                Try again
              </Button>
              <Button asChild variant="outline">
                <Link href="/login">Back to log in</Link>
              </Button>
            </>
          }
        />
      </div>
    </main>
  );
}
