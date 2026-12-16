import Link from "next/link";
import { auth } from "@/auth";
import AppShell from "@/components/app-shell/AppShell";
import SignInPanel from "@/components/auth/SignInPanel";
import { listSharedWithMe } from "@/lib/app-sharing/shared-with-me";

export const dynamic = "force-dynamic";

function formatDate(iso: string) {
  const time = Date.parse(iso);
  if (!time) return "";
  return new Date(time).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default async function SharedWithMePage() {
  const session = await auth();

  if (!session?.user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-sky-50 px-4 py-10 dark:from-zinc-950 dark:via-zinc-900 dark:to-zinc-950">
        <SignInPanel
          callbackUrl="/shared"
          googleEnabled={Boolean(
            process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
          )}
          microsoftEnabled={Boolean(
            process.env.AUTH_MICROSOFT_ENTRA_ID_ID &&
            process.env.AUTH_MICROSOFT_ENTRA_ID_SECRET &&
            process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER,
          )}
        />
      </main>
    );
  }

  const items = await listSharedWithMe(session.user);

  return (
    <AppShell>
      <main className="flex-1 bg-gradient-to-br from-slate-50 via-white to-sky-50/40 dark:from-zinc-950 dark:via-zinc-900 dark:to-sky-950/20">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="py-6 text-center">
            <h1 className="type-display text-4xl text-slate-900 md:text-5xl dark:text-zinc-100">
              Shared with me
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 md:text-lg dark:text-zinc-300">
              Bots other instructors shared with{" "}
              <span className="font-medium">{session.user.email}</span>, or that
              you opened from a share link.
            </p>
          </div>

          {items.length === 0 ? (
            <div className="mx-auto mt-6 max-w-lg rounded-2xl border border-dashed border-slate-300 px-6 py-10 text-center text-sm text-slate-500 dark:border-zinc-700 dark:text-zinc-400">
              Nothing shared with you yet. When someone adds your email to a
              bot, it shows up here.
            </div>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => (
                <li key={item.appId}>
                  <Link
                    href={item.href}
                    className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300 hover:shadow-md dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-600"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="min-w-0 truncate text-base font-semibold text-slate-900 dark:text-zinc-100">
                        {item.name}
                      </h2>
                      <span
                        className={[
                          "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium",
                          item.role === "editor"
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200"
                            : "bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-300",
                        ].join(" ")}
                      >
                        {item.role === "editor" ? "Can edit" : "Can view"}
                      </span>
                    </div>
                    {item.description && (
                      <p className="mt-2 line-clamp-2 text-sm text-slate-600 dark:text-zinc-300">
                        {item.description}
                      </p>
                    )}
                    <div className="mt-auto pt-4 text-xs text-slate-500 dark:text-zinc-400">
                      {item.ownerName
                        ? `Owner: ${item.ownerName}`
                        : "Shared bot"}
                      {" · "}
                      Updated {formatDate(item.updatedAt)}
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </AppShell>
  );
}
