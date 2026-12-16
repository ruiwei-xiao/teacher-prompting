"use client";

import { useParams } from "next/navigation";
import AppShell from "@/components/app-shell/AppShell";
import InviteJoinLanding from "@/components/workspace/InviteJoinLanding";

export default function WorkspaceInviteJoinPage() {
  const params = useParams();
  const token = typeof params?.token === "string" ? params.token : "";

  return (
    <AppShell>
      <main className="flex-1 bg-slate-50 dark:bg-zinc-950">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          {token ? (
            <InviteJoinLanding token={token} />
          ) : (
            <p className="text-red-700 dark:text-red-300">
              Missing invite token
            </p>
          )}
        </div>
      </main>
    </AppShell>
  );
}
