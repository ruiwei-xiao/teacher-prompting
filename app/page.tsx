import { auth } from "@/auth";
import AppShell from "@/components/app-shell/AppShell";
import LandingPreview from "@/components/auth/LandingPreview";
import SignInPanel from "@/components/auth/SignInPanel";
import AppGrid from "@/components/dashboard/AppGrid";
import { claimUnownedApps } from "@/lib/app-store/store";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const session = await auth();
  const { callbackUrl } = await searchParams;

  if (!session?.user) {
    return (
      <main className="flex min-h-screen flex-col bg-gradient-to-br from-slate-50 via-white to-sky-50 lg:flex-row dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950">
        <section className="order-2 flex flex-1 items-center justify-center px-4 py-10 sm:px-8 lg:order-1 lg:px-12">
          <div className="w-full max-w-3xl">
            <LandingPreview />
          </div>
        </section>
        <aside className="order-1 flex shrink-0 flex-col border-b border-slate-200 bg-white px-6 py-8 sm:px-10 lg:order-2 lg:sticky lg:top-0 lg:h-screen lg:w-[26rem] lg:border-b-0 lg:border-l dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-1 items-center justify-center">
            <SignInPanel
              variant="plain"
              callbackUrl={callbackUrl || "/"}
              googleEnabled={Boolean(
                process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
              )}
              microsoftEnabled={Boolean(
                process.env.AUTH_MICROSOFT_ENTRA_ID_ID &&
                process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET &&
                process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
              )}
              description="Sign in with Google or Microsoft to start building your bots."
            />
          </div>
          <p className="mt-8 hidden text-xs text-slate-400 lg:block dark:text-zinc-500">
            Students don&apos;t need an account. They open the link their
            instructor shares.
          </p>
        </aside>
      </main>
    );
  }

  if (session.user.id) {
    await claimUnownedApps(session.user.id);
  }

  return (
    <AppShell>
      <main className="flex-1 bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 dark:from-zinc-950 dark:via-zinc-900 dark:to-emerald-950/20">
        <div className="mx-auto flex max-w-7xl flex-col items-center px-4 py-10 sm:px-6 lg:px-8">
          <div className="w-full min-w-0 py-6">
            <section className="w-full">
              <div className="text-center">
                <h1 className="type-display text-4xl text-slate-900 md:text-5xl dark:text-zinc-100">
                  Build and manage your tutoring bots
                </h1>
                <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 md:text-lg dark:text-zinc-300">
                  Open an existing bot, keep iterating on the prompt, or create
                  a new one for a different course or teaching goal.
                </p>
              </div>

              <div className="mt-10">
                <AppGrid />
              </div>
            </section>
          </div>
        </div>
      </main>
    </AppShell>
  );
}
