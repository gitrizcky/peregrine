"use client";

import type { WorkspaceSeed } from "@peregrine/types";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CommandMenu } from "@/components/command/command-menu";
import { IssueDetailPanel } from "@/components/issues/issue-detail-panel";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { AppSidebar } from "@/components/workspace/app-sidebar";
import { WorkspaceTopbar } from "@/components/workspace/workspace-topbar";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function WorkspaceFrame({
  children,
  currentUserId,
  initialData,
}: {
  children: React.ReactNode;
  currentUserId: string;
  initialData: WorkspaceSeed;
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const pathname = usePathname();
  const setCommandOpen = useWorkspaceStore((state) => state.setCommandOpen);
  const hydrateWorkspace = useWorkspaceStore((state) => state.hydrateWorkspace);
  const selectIssue = useWorkspaceStore((state) => state.selectIssue);

  useEffect(() => {
    hydrateWorkspace(initialData, currentUserId);
  }, [currentUserId, hydrateWorkspace, initialData]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }

      if (event.key === "Escape") {
        setCommandOpen(false);
        selectIssue(null);
      }

      if (!isTyping && event.key.toLowerCase() === "c") {
        event.preventDefault();
        document.querySelector<HTMLButtonElement>("[data-create-issue-trigger='true']")?.click();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectIssue, setCommandOpen]);

  return (
    <div className="app-shell-bg flex h-dvh overflow-hidden bg-background text-foreground">
      <AppSidebar />
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
        <SheetContent side="left" className="w-[min(92vw,320px)] gap-0 p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Navigate between Peregrine workspace views, teams, and projects.
          </SheetDescription>
          <AppSidebar variant="mobile" onNavigate={() => setMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>
      <main className="flex min-w-0 flex-1 flex-col">
        <WorkspaceTopbar pathname={pathname} onMenuClick={() => setMobileNavOpen(true)} />
        <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      </main>
      <IssueDetailPanel />
      <CommandMenu />
    </div>
  );
}
