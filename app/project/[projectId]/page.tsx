import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { auth } from "@/auth";
import { getUserById } from "@/lib/auth/user-store";
import SharedProjectEditor from "@/components/project/SharedProjectEditor";
import { forkApp } from "@/lib/app-store/fork";
import { getAppByProjectShareSlug } from "@/lib/app-store/store";
import { resolveAppAccess } from "@/lib/app-sharing/access";
import { recordProjectOpened } from "@/lib/app-sharing/store";

export default async function SharedProjectPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const session = await auth();
  const app = await getAppByProjectShareSlug(projectId);

  if (!app?.projectShareSlug) {
    notFound();
  }

  const role = await resolveAppAccess(app, session?.user);
  if (!role) {
    if (!session?.user) {
      redirect(`/?callbackUrl=${encodeURIComponent(`/project/${projectId}`)}`);
    }
    return <NeedAccess email={session.user.email || ""} />;
  }

  if (role !== "owner" && session?.user?.email) {
    try {
      await recordProjectOpened(app.id, session.user.email);
    } catch (error) {
      console.error("Failed to record shared project visit:", error);
    }
  }

  // Like a shared doc: people who can edit land in the editor.
  if (role === "owner" || role === "editor") {
    redirect(`/app/${app.id}/editor`);
  }

  const owner = app.ownerId ? await getUserById(app.ownerId) : null;
  const visibleAuthorName = app.shareAuthorName
    ? owner?.name || owner?.email || "Unknown author"
    : "";

  async function duplicateProject() {
    "use server";

    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      redirect(`/?callbackUrl=${encodeURIComponent(`/project/${projectId}`)}`);
    }

    const source = await getAppByProjectShareSlug(projectId);
    if (!source) {
      notFound();
    }

    const sourceOwner = source.ownerId ? await getUserById(source.ownerId) : null;
    const attributionName = source.shareAuthorName
      ? sourceOwner?.name || sourceOwner?.email || "Unknown author"
      : "Anonymous teacher";

    const forked = await forkApp({
      source,
      ownerId: userId,
      forkedFromAuthorName: attributionName,
    });

    redirect(`/app/${forked.id}/editor`);
  }

  return (
    <>
      {!session?.user && (
        <div className="border-b bg-slate-50 px-4 py-3 text-center text-sm text-slate-600">
          Want to reuse this project?{" "}
          <Link
            href={`/?callbackUrl=${encodeURIComponent(`/project/${projectId}`)}`}
            className="font-medium text-sky-700 underline underline-offset-2"
          >
            Sign in to duplicate it
          </Link>
          .
        </div>
      )}
      <SharedProjectEditor
        app={app}
        visibleAuthorName={visibleAuthorName}
        duplicateAction={duplicateProject}
      />
    </>
  );
}

function NeedAccess({ email }: { email: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">You need access</h1>
        <p className="mt-2 text-sm text-slate-600">
          This project hasn&apos;t been shared with{" "}
          {email ? <span className="font-medium">{email}</span> : "you"}. Ask
          the owner to add you, or sign in with the account they invited.
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-lg bg-sky-600 px-4 py-2 text-sm text-white"
        >
          Go to PAICraft
        </Link>
      </div>
    </main>
  );
}
