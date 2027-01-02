"use client";

import { Check, Sparkles } from "lucide-react";
import { useState, useTransition } from "react";
import { requestAiAsistenAction } from "@/actions/feature-interest-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { aiAsisten } from "@/lib/billing/ai-asisten";
import { rupiah } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

const drafts = ["Revisi banner (sebelum Jumat)", "Cek harga vendor", "Perbaiki error landing page di HP"];

/** Sidebar entry for the planned AI add-on. It explains the idea and records who wants it; the feature does not exist yet. */
export function AiAsistenDialog({ workspaceId, requested, onRequested, collapsed }: {
  workspaceId: string; requested: boolean; onRequested: () => void; collapsed: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const request = () => startTransition(async () => {
    setError(null);
    try {
      const result = await requestAiAsistenAction(workspaceId);
      if ("error" in result) setError(result.error);
      else onRequested();
    } catch {
      setError("Your request could not be saved. Check your connection and try again.");
    }
  });

  return (
    <Dialog onOpenChange={() => setError(null)}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label="AI Asisten, coming soon"
          title={collapsed ? "AI Asisten (coming soon)" : undefined}
          className={cn(
            "flex h-11 w-full items-center gap-3 rounded-full px-3.5 text-left text-sm text-muted-foreground transition-colors duration-150 outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/40 md:h-10",
            collapsed && "justify-center px-0",
          )}
        >
          <Sparkles className="size-4 shrink-0" />
          {!collapsed && <><span className="min-w-0 flex-1 truncate">AI Asisten</span><Badge variant="secondary">Soon</Badge></>}
        </button>
      </DialogTrigger>
      <DialogContent>
        <div className="space-y-2 pr-8">
          <Badge variant="secondary">Coming soon</Badge>
          <DialogTitle>AI Asisten: turn notes into tasks</DialogTitle>
          <DialogDescription>Paste a WhatsApp chat or meeting notes and get draft tasks. You review every draft before anything is saved.</DialogDescription>
        </div>

        <figure className="space-y-3 rounded-lg border border-border bg-muted/40 p-4">
          <figcaption className="text-xs font-medium text-muted-foreground">Example</figcaption>
          <blockquote className="italic">“Budi tolong revisi banner sebelum Jumat. Sinta cek harga vendor. Landing page masih error di HP.”</blockquote>
          <ul className="space-y-1.5 border-t border-border pt-3">
            {drafts.map((draft) => <li key={draft} className="flex items-center gap-2"><span aria-hidden className="size-1.5 shrink-0 rounded-full bg-primary" />{draft}</li>)}
          </ul>
        </figure>

        <p><strong className="font-semibold">Planned price: {rupiah(aiAsisten.monthly)} per workspace per month</strong> for {aiAsisten.usesPerMonth} uses. Turning documents into tasks may follow later.</p>

        {requested ? (
          <p role="status" className="flex items-start gap-2 rounded-lg border border-border bg-accent px-3 py-2.5 text-accent-foreground">
            <Check aria-hidden className="mt-0.5 size-4 shrink-0" /> You’re on the list. We’ll contact you by email about AI Asisten.
          </p>
        ) : (
          <div className="space-y-2">
            <Button type="button" className="w-full" disabled={pending} onClick={request}>{pending ? "Saving…" : "Notify me"}</Button>
            <p className="text-center text-xs text-muted-foreground">No payment now. We’ll only use your email to contact you about AI Asisten.</p>
          </div>
        )}
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </DialogContent>
    </Dialog>
  );
}
