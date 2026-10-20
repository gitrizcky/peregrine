"use client";

import { ArrowRight, Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function PasswordField({
  autoComplete,
  invalid,
  describedBy,
}: {
  autoComplete: "current-password" | "new-password";
  invalid?: boolean;
  describedBy?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <Input
        id="auth-password"
        className="auth-input h-12 pr-12 pl-3.5 text-base md:h-12 md:text-[15px]"
        name="password"
        type={visible ? "text" : "password"}
        placeholder={autoComplete === "new-password" ? "Create a password" : "Enter your password"}
        autoComplete={autoComplete}
        minLength={8}
        required
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
      />
      <button
        type="button"
        aria-label="Show password"
        aria-pressed={visible}
        aria-controls="auth-password"
        onClick={() => setVisible((value) => !value)}
        className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/60"
      >
        {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </button>
    </div>
  );
}

export function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();

  return (
    <>
      <Button
        type="submit"
        disabled={pending}
        className="auth-submit h-12 w-full gap-2 rounded-lg text-[15px] font-semibold disabled:opacity-80 md:h-12"
      >
        {pending ? (
          <>
            <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
            {pendingLabel}
          </>
        ) : (
          <>
            {label}
            <ArrowRight className="size-4" aria-hidden />
          </>
        )}
      </Button>
      <span role="status" className="sr-only">
        {pending ? pendingLabel : ""}
      </span>
    </>
  );
}
