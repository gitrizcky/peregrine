"use client";

import type { Issue } from "@peregrine/types";
import { Check, Copy, MessageCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { buildCrqMessage, defaultBrNumber, whatsappShareUrl, type CrqRequest } from "@/lib/workflow/crq-message";

const brStorageKey = (teamId: string) => `kanbankita:crq-br-number:${teamId}`;

function initialRequest(issue: Issue): CrqRequest {
  const savedBr = typeof window === "undefined" ? null : window.localStorage.getItem(brStorageKey(issue.teamId));
  return {
    title: issue.title,
    startDate: issue.plannedStart ?? "",
    endDate: issue.dueDate ?? "",
    downtime: "No Downtime",
    brNumber: savedBr || defaultBrNumber,
    benefit: "",
  };
}

export function CrqRequestDialog({ issue, open, onOpenChange }: { issue: Issue; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* Mounting the form only while open re-reads the task and saved BR number each time. */}
        {open && <CrqRequestForm issue={issue} />}
      </DialogContent>
    </Dialog>
  );
}

function CrqRequestForm({ issue }: { issue: Issue }) {
  const [request, setRequest] = useState(() => initialRequest(issue));
  const [copied, setCopied] = useState(false);
  const message = buildCrqMessage(request);
  const update = (patch: Partial<CrqRequest>) => {
    setCopied(false);
    setRequest((current) => ({ ...current, ...patch }));
  };
  const rememberBr = () => window.localStorage.setItem(brStorageKey(issue.teamId), request.brNumber.trim());

  return (
    <>
      <DialogHeader>
        <DialogTitle>Request CRQ number</DialogTitle>
        <DialogDescription>Fill in the release details, then copy the message or send it to the customer admin on WhatsApp.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field className="sm:col-span-2" label="Judul release" htmlFor="crq-title">
          <Input id="crq-title" value={request.title} onChange={(event) => update({ title: event.target.value })} />
        </Field>
        <Field label="Start date" htmlFor="crq-start">
          <Input id="crq-start" type="date" value={request.startDate} onChange={(event) => update({ startDate: event.target.value })} />
        </Field>
        <Field label="End date" htmlFor="crq-end">
          <Input id="crq-end" type="date" value={request.endDate} onChange={(event) => update({ endDate: event.target.value })} />
        </Field>
        <Field label="Downtime" htmlFor="crq-downtime">
          <Input id="crq-downtime" value={request.downtime} onChange={(event) => update({ downtime: event.target.value })} />
        </Field>
        <Field label="BR Number" htmlFor="crq-br">
          <Input id="crq-br" className="font-mono" value={request.brNumber} onChange={(event) => update({ brNumber: event.target.value })} />
        </Field>
        <Field className="sm:col-span-2" label="Benefit release" htmlFor="crq-benefit">
          <Textarea id="crq-benefit" rows={3} value={request.benefit} onChange={(event) => update({ benefit: event.target.value })} />
        </Field>
      </div>
      <pre aria-label="Message preview" className="max-h-40 overflow-auto rounded-lg border border-border bg-muted/50 p-3 font-sans text-sm whitespace-pre-wrap">
        {message}
      </pre>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          className="gap-2"
          onClick={async () => {
            await navigator.clipboard.writeText(message);
            rememberBr();
            setCopied(true);
          }}
        >
          {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
          {copied ? "Copied" : "Copy message"}
        </Button>
        <Button asChild className="gap-2">
          <a href={whatsappShareUrl(message)} target="_blank" rel="noopener noreferrer" onClick={rememberBr}>
            <MessageCircle className="size-4" />
            Open WhatsApp
          </a>
        </Button>
      </DialogFooter>
    </>
  );
}
