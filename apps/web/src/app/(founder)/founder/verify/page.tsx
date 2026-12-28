import { notFound, redirect } from "next/navigation";
import { signInAgainAction } from "@/actions/founder-actions";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/ui/page";
import { founderAccess } from "@/lib/server/founder-access";

export default async function Page() {
  const { state } = await founderAccess();
  if (state === "anonymous") redirect("/login");
  if (state === "denied") notFound();
  if (state === "ok") redirect("/founder");
  return <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-12">
    <Panel className="w-full p-6">
      <h1 className="text-xl font-semibold tracking-tight">Log in again to continue</h1>
      <p className="mt-2 text-sm text-muted-foreground">The founder dashboard needs a login from the last 12 hours. You will come straight back here.</p>
      <form action={signInAgainAction} className="mt-5"><Button type="submit">Log in again</Button></form>
    </Panel>
  </main>;
}
