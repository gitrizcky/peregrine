"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { saveReportingTimezone } from "@/actions/planning-actions";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
export function ReportingSettings({
  workspaceId,
  timezone,
  admin,
}: {
  workspaceId: string;
  timezone: string;
  admin: boolean;
}) {
  const [value, setValue] = useState(timezone),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState("");
  const router = useRouter();
  return (
    <form
      className="mt-4 space-y-2 rounded-xl border border-border bg-card p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (pending) return;
        setPending(true);
        try {
          const result = await saveReportingTimezone(workspaceId, value);
          setMessage(result.ok ? "Reporting timezone saved." : result.error);
          if (result.ok) router.refresh();
        } catch {
          setMessage("Unable to save timezone. Please retry.");
        } finally {
          setPending(false);
        }
      }}
    >
      <label className="block text-sm font-medium" htmlFor="reporting-timezone">
        Reporting timezone
      </label>
      <p className="text-xs text-muted-foreground">
        Calendar boundaries for shared delivery reports. Changing this timezone
        recalculates daily and weekly buckets.
      </p>
      <div className="flex flex-wrap gap-2">
        <Input
          id="reporting-timezone"
          value={value}
          disabled={!admin || pending}
          onChange={(e) => setValue(e.target.value)}
          className="min-w-0 flex-1 basis-48"
          placeholder="Asia/Jakarta"
        />
        {admin && (
          <Button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save timezone"}
          </Button>
        )}
      </div>
      {message && (
        <p role="status" className="text-sm">
          {message}
        </p>
      )}
    </form>
  );
}
