"use client";
import { useEffect } from "react";
import { useWorkspaceStore } from "@/stores/workspace-store";
import { trackMilestone } from "./analytics-consent";
export function ActivationMetrics({ userId, registeredAt, signup }: { userId: string; registeredAt: string; signup: boolean }) {
  useEffect(() => {
    const start = Date.parse(registeredAt);
    function check() {
      trackMilestone("workspace_active", `pmflow-active:${userId}:${new Date().toISOString().slice(0,10)}`);
      if (!signup) return;
      if (Date.now() - start > 7 * 86400000) return;
      trackMilestone("sign_up_completed", `pmflow-signup:${userId}`);
      const hasTask = useWorkspaceStore.getState().issues.some(task => task.createdBy === userId && /^[0-9a-f]{8}-/i.test(task.id) && Date.parse(task.createdAt) >= start && Date.parse(task.createdAt) <= start + 7 * 86400000);
      if (hasTask) trackMilestone("first_task_created", `pmflow-activation:${userId}`);
    }
    check();
    const unsubscribe = useWorkspaceStore.subscribe(check);
    window.addEventListener("pmflow:analytics-ready", check);
    return () => { unsubscribe(); window.removeEventListener("pmflow:analytics-ready", check); };
  }, [userId, registeredAt, signup]);
  return null;
}
