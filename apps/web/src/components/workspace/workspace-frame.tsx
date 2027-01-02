"use client";

import type { WorkspaceSeed } from "@peregrine/types";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CommandMenu } from "@/components/command/command-menu";
import { IssueDetailPanel } from "@/components/issues/issue-detail-panel";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import { GateWarningDialog } from "@/components/workflow/gate-warning-dialog";
import { InstallAppPrompt } from "@/components/workspace/install-app-prompt";
import { ProductTour } from "@/components/workspace/product-tour";
import { AppSidebar, type WorkspaceSummary } from "@/components/workspace/app-sidebar";
import { WorkspaceTopbar } from "@/components/workspace/workspace-topbar";
import { useWorkspaceStore } from "@/stores/workspace-store";

export function WorkspaceFrame({
  aiAsistenRequested,
  children,
  currentUserId,
  initialData,
  tourCompleted,
  workspaces,
}: {
  aiAsistenRequested: boolean;
  children: React.ReactNode;
  currentUserId: string;
  initialData: WorkspaceSeed;
  tourCompleted: boolean;
  workspaces: WorkspaceSummary[];
}) {
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [tourRunning, setTourRunning] = useState(!tourCompleted);
  const pathname = usePathname();
  const mutationError=useWorkspaceStore(state=>state.mutationError);
  const setCommandOpen = useWorkspaceStore((state) => state.setCommandOpen);
  const hydrateWorkspace = useWorkspaceStore((state) => state.hydrateWorkspace);
  const contentRef = useRef<HTMLDivElement>(null);
  const previousPathname = useRef(pathname);

  // Fade page content in on navigation only. Animating the existing node (instead of re-keying it)
  // keeps editors, filters, and other working state mounted.
  useEffect(() => {
    if (previousPathname.current === pathname) return;
    previousPathname.current = pathname;

    const node = contentRef.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    node.animate(
      [
        { opacity: 0, transform: "translateY(4px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      { duration: 180, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
    );
  }, [pathname]);

  useEffect(() => {
    hydrateWorkspace(initialData, currentUserId);
  }, [currentUserId, hydrateWorkspace, initialData]);

  // Push notifications open /<workspace>?issue=<id>; show that task, then drop the parameter.
  useEffect(() => {
    const issueId = new URLSearchParams(window.location.search).get("issue");
    if (!issueId) return;
    useWorkspaceStore.getState().selectIssue(issueId);
    const url = new URL(window.location.href);
    url.searchParams.delete("issue");
    window.history.replaceState(null, "", url);
  }, []);

  // Login reopens the workspace this browser used last.
  useEffect(() => {
    document.cookie = `kanbankita_workspace=${encodeURIComponent(initialData.workspace.slug)}; path=/; max-age=${365 * 86400}; samesite=lax`;
  }, [initialData.workspace.slug]);

  const [aiRequestedIn, setAiRequestedIn] = useState<string[]>([]);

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
      }

      if (
        !isTyping &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        event.key.toLowerCase() === "c"
      ) {
        event.preventDefault();
        document.querySelector<HTMLButtonElement>("[data-create-issue-trigger='true']")?.click();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setCommandOpen]);

  // Kept here so the desktop and mobile sidebars agree; keyed by workspace because this frame survives a switch.
  const aiAsisten = {
    requested: aiAsistenRequested || aiRequestedIn.includes(initialData.workspace.id),
    onRequested: () => setAiRequestedIn((ids) => [...ids, initialData.workspace.id]),
  };

  return (
    <div className="app-shell-bg flex h-dvh overflow-hidden text-foreground">
      <AppSidebar workspaces={workspaces} aiAsisten={aiAsisten} />
      {/* A modal drawer would hide the tour card from assistive tech, so it is non-modal while the tour runs. */}
      <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen} modal={!tourRunning}>
        <SheetContent side="left" className="w-[min(88vw,320px)] gap-0 border-r-0 p-0" showCloseButton={false}>
          <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
          <SheetDescription className="sr-only">
            Navigate between Peregrine workspace views, teams, and projects.
          </SheetDescription>
          <AppSidebar variant="mobile" workspaces={workspaces} aiAsisten={aiAsisten} onNavigate={() => setMobileNavOpen(false)} />
        </SheetContent>
      </Sheet>
      {/* The canvas: one rounded sheet on the sage ground. Phones and tablets use the full screen instead. */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-background lg:my-3 lg:mr-3 lg:rounded-[1.75rem] lg:shadow-(--canvas-shadow)">
        <WorkspaceTopbar pathname={pathname} onMenuClick={() => setMobileNavOpen(true)} />
        {mutationError&&<div role="alert" className="flex items-center justify-between gap-2 bg-destructive/10 px-4 py-2 text-sm text-destructive"><span>{mutationError}</span><button className="underline" onClick={()=>useWorkspaceStore.setState({mutationError:null})}>Dismiss</button></div>}
        <div ref={contentRef} className="min-h-0 flex-1 overflow-hidden">
          {children}
        </div>
      </main>
      <IssueDetailPanel />
      <CommandMenu />
      <GateWarningDialog />
      {tourRunning && <ProductTour onMobileNavChange={setMobileNavOpen} onFinish={() => setTourRunning(false)} />}
      {/* Offered once per device, after the first-login tour so the two never overlap. */}
      <InstallAppPrompt enabled={!tourRunning} />
    </div>
  );
}
