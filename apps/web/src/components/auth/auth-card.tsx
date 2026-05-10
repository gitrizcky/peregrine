import Link from "next/link";
import { loginAction, signupAction } from "@/actions/auth-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AuthCard({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";

  return (
    <main className="grid min-h-dvh place-items-center bg-background px-4">
      <form
        action={isRegister ? signupAction : loginAction}
        className="w-full max-w-sm rounded-md border border-border/70 bg-card p-5 shadow-2xl"
      >
        <div className="mb-5">
          <div className="mb-3 grid size-10 place-items-center rounded-md bg-primary text-sm font-semibold text-primary-foreground">
            PG
          </div>
          <h1 className="text-xl font-semibold">{isRegister ? "Create workspace" : "Welcome back"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {isRegister
              ? "Create a local workspace with email and password."
              : "Log in with your email and password."}
          </p>
        </div>
        <div className="space-y-3">
          {isRegister && <Input name="name" placeholder="Display name" autoComplete="name" required />}
          <Input name="email" type="email" placeholder="Email" autoComplete="email" required />
          <Input
            name="password"
            type="password"
            placeholder="Password"
            autoComplete={isRegister ? "new-password" : "current-password"}
            minLength={8}
            required
          />
          <Button type="submit" className="w-full">
            {isRegister ? "Create account" : "Log in"}
          </Button>
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          {isRegister ? "Already have an account?" : "New to Peregrine?"}{" "}
          <Link className="text-foreground underline-offset-4 hover:underline" href={isRegister ? "/login" : "/register"}>
            {isRegister ? "Log in" : "Register"}
          </Link>
        </p>
      </form>
    </main>
  );
}
