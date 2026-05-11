import Link from "next/link";
import { ArrowRight, Command, FolderKanban, ListChecks, ShieldCheck } from "lucide-react";
import { loginAction, signupAction } from "@/actions/auth-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AuthCard({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";

  return (
    <main className="app-shell-bg grid min-h-dvh place-items-center px-4 py-6 sm:px-6 lg:px-8">
      <div className="grid w-full max-w-6xl items-center gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
        <section className="hidden min-h-[620px] flex-col justify-between rounded-lg border border-border/70 bg-card/80 p-8 shadow-2xl shadow-foreground/5 lg:flex">
          <div>
            <div className="mb-8 inline-flex items-center gap-3 rounded-full border border-border/70 bg-background/70 px-3 py-1 text-xs text-muted-foreground">
              <span className="size-2 rounded-full bg-primary" />
              Built for fast internal product teams
            </div>
            <div className="grid size-14 place-items-center rounded-lg bg-primary text-lg font-semibold text-primary-foreground">
              PG
            </div>
            <h1 className="mt-6 max-w-xl text-4xl font-semibold tracking-tight">
              Project work without subscription drag.
            </h1>
            <p className="mt-4 max-w-lg text-base leading-7 text-muted-foreground">
              Peregrine brings tasks, boards, projects, cycles, and command search into a workspace your team can own and extend.
            </p>
          </div>

          <div className="grid gap-3">
            {[
              { icon: ListChecks, label: "Issue tracking with team identifiers" },
              { icon: FolderKanban, label: "Projects, cycles, and Kanban planning" },
              { icon: Command, label: "Keyboard-first command navigation" },
              { icon: ShieldCheck, label: "Local auth with PostgreSQL-backed sessions" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-3 rounded-md border border-border/70 bg-background/65 p-3">
                <span className="grid size-9 place-items-center rounded-md bg-primary/10 text-primary">
                  <item.icon className="size-4" />
                </span>
                <span className="text-sm font-medium">{item.label}</span>
              </div>
            ))}
          </div>
        </section>

        <form
          action={isRegister ? signupAction : loginAction}
          className="elevated-panel mx-auto w-full max-w-md rounded-lg border p-5 sm:p-6"
        >
          <div className="mb-6">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid size-11 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
                PG
              </div>
              <div>
                <p className="text-sm font-semibold">Peregrine</p>
                <p className="text-xs text-muted-foreground">Fast project workspace</p>
              </div>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {isRegister ? "Create your workspace" : "Welcome back"}
            </h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {isRegister
                ? "Start a private workspace for your team with local email and password access."
                : "Log in to manage tasks, projects, cycles, and team workflows."}
            </p>
          </div>
          <div className="space-y-3">
            {isRegister && <Input className="h-10" name="name" placeholder="Display name" autoComplete="name" required />}
            <Input className="h-10" name="email" type="email" placeholder="Email" autoComplete="email" required />
            <Input
              className="h-10"
              name="password"
              type="password"
              placeholder="Password"
              autoComplete={isRegister ? "new-password" : "current-password"}
              minLength={8}
              required
            />
            <Button type="submit" className="h-10 w-full gap-2">
              {isRegister ? "Create account" : "Log in"}
              <ArrowRight className="size-4" />
            </Button>
          </div>
          <p className="mt-5 text-center text-sm text-muted-foreground">
            {isRegister ? "Already have an account?" : "New to Peregrine?"}{" "}
            <Link className="font-medium text-foreground underline-offset-4 hover:underline" href={isRegister ? "/login" : "/register"}>
              {isRegister ? "Log in" : "Register"}
            </Link>
          </p>
        </form>
      </div>
    </main>
  );
}
