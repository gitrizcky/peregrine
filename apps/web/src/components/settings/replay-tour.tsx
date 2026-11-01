"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { restartTourAction } from "@/actions/tour-actions";
import { Button } from "@/components/ui/button";

export function ReplayTour() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border p-4 text-sm">
      <div>
        <p className="font-medium">Product tour</p>
        <p className="text-muted-foreground">Walk through the sidebar and create a task again.</p>
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          await restartTourAction();
          router.refresh();
          setPending(false);
        }}
      >
        Replay tour
      </Button>
    </div>
  );
}
