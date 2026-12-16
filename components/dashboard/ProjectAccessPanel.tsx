"use client";

import { useCallback, useEffect, useState } from "react";

type Role = "viewer" | "editor";
type GeneralAccess = "restricted" | Role;

type Person = {
  email: string;
  name: string | null;
  image: string | null;
  role: "owner" | Role;
};

type AccessState = {
  role: "owner" | Role;
  generalAccess: GeneralAccess;
  projectShareSlug: string | null;
  owner: Person;
  people: Person[];
};

function Avatar({ person }: { person: Person }) {
  const label = (person.name || person.email || "?").slice(0, 1).toUpperCase();
  if (person.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={person.image}
        alt=""
        referrerPolicy="no-referrer"
        className="h-8 w-8 shrink-0 rounded-full object-cover"
      />
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-semibold text-sky-700">
      {label}
    </span>
  );
}

/**
 * Google-Docs-style access settings for one bot project: invite people as
 * viewers or editors, and choose what anyone with the link can do.
 */
export default function ProjectAccessPanel({
  appId,
  workspaceId,
  onGeneralAccessChange,
}: {
  appId: string;
  workspaceId?: string;
  /** Lets callers keep their own project visibility state in sync. */
  onGeneralAccessChange?: (access: GeneralAccess, projectUrl: string) => void;
}) {
  const [state, setState] = useState<AccessState | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [emails, setEmails] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("editor");
  const [copied, setCopied] = useState(false);

  const projectUrl =
    state?.projectShareSlug && typeof window !== "undefined"
      ? `${window.location.origin}/project/${state.projectShareSlug}`
      : "";

  useEffect(() => {
    let cancelled = false;
    setState(null);
    setLoadError("");
    void (async () => {
      try {
        const res = await fetch(`/api/apps/${appId}/access`);
        const body = await res.json().catch(() => null);
        if (cancelled) return;
        if (!res.ok) {
          setLoadError(body?.error || "Couldn't load who has access.");
          return;
        }
        setState(body as AccessState);
      } catch {
        if (!cancelled) setLoadError("Couldn't load who has access.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [appId]);

  const send = useCallback(
    async (method: "POST" | "PATCH" | "DELETE", body?: unknown, query = "") => {
      setBusy(true);
      setError("");
      try {
        const res = await fetch(`/api/apps/${appId}/access${query}`, {
          method,
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
        });
        const next = await res.json().catch(() => null);
        if (!res.ok) {
          setError(next?.error || "Couldn't update access.");
          return null;
        }
        setState(next as AccessState);
        return next as AccessState;
      } catch {
        setError("Couldn't update access.");
        return null;
      } finally {
        setBusy(false);
      }
    },
    [appId],
  );

  async function invite() {
    if (!emails.trim()) return;
    const next = await send("POST", { emails, role: inviteRole });
    if (next) setEmails("");
  }

  async function changeGeneralAccess(value: GeneralAccess) {
    const next = await send("PATCH", {
      generalAccess: value,
      ...(workspaceId ? { workspaceId } : {}),
    });
    if (next) {
      const url = next.projectShareSlug
        ? `${window.location.origin}/project/${next.projectShareSlug}`
        : "";
      onGeneralAccessChange?.(next.generalAccess, url);
    }
  }

  async function copyLink() {
    let url = projectUrl;
    if (!url) {
      // First copy of a never-shared project: create the link, still restricted.
      const next = await send("PATCH", {
        generalAccess: "restricted",
        ...(workspaceId ? { workspaceId } : {}),
      });
      if (!next?.projectShareSlug) return;
      url = `${window.location.origin}/project/${next.projectShareSlug}`;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {}
  }

  if (loadError) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
        {loadError}
      </div>
    );
  }
  if (!state) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
        Loading who has access...
      </div>
    );
  }

  const isOwner = state.role === "owner";
  const generalKind =
    state.generalAccess === "restricted" ? "restricted" : "link";
  const linkRole: Role = state.generalAccess === "editor" ? "editor" : "viewer";

  return (
    <div className="space-y-5">
      {isOwner && (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={emails}
            onChange={(event) => setEmails(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void invite();
              }
            }}
            placeholder="Add people by email"
            aria-label="Add people by email"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
          />
          <div className="flex gap-2">
            <select
              value={inviteRole}
              onChange={(event) => setInviteRole(event.target.value as Role)}
              aria-label="Role for new people"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="editor">Editor</option>
              <option value="viewer">Viewer</option>
            </select>
            <button
              type="button"
              onClick={() => void invite()}
              disabled={busy || !emails.trim()}
              className="rounded-xl bg-sky-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              Invite
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div>
        <div className="mb-2 text-sm font-semibold text-slate-900">
          People with access
        </div>
        <ul className="space-y-1">
          <li className="flex items-center gap-3 rounded-xl px-1 py-1.5">
            <Avatar person={state.owner} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-slate-900">
                {state.owner.name || state.owner.email || "Owner"}
              </div>
              {state.owner.name && state.owner.email && (
                <div className="truncate text-xs text-slate-500">
                  {state.owner.email}
                </div>
              )}
            </div>
            <span className="text-sm text-slate-500">Owner</span>
          </li>
          {state.people.map((person) => (
            <li
              key={person.email}
              className="flex items-center gap-3 rounded-xl px-1 py-1.5"
            >
              <Avatar person={person} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-slate-900">
                  {person.name || person.email}
                </div>
                {person.name ? (
                  <div className="truncate text-xs text-slate-500">
                    {person.email}
                  </div>
                ) : (
                  <div className="truncate text-xs text-slate-500">
                    Hasn&apos;t signed in yet
                  </div>
                )}
              </div>
              {isOwner ? (
                <select
                  value={person.role}
                  disabled={busy}
                  aria-label={`Access for ${person.email}`}
                  onChange={(event) => {
                    const value = event.target.value;
                    if (value === "remove") {
                      void send(
                        "DELETE",
                        undefined,
                        `?email=${encodeURIComponent(person.email)}`,
                      );
                    } else {
                      void send("PATCH", { email: person.email, role: value });
                    }
                  }}
                  className="rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm text-slate-700 hover:border-slate-200"
                >
                  <option value="viewer">Viewer</option>
                  <option value="editor">Editor</option>
                  <option value="remove">Remove access</option>
                </select>
              ) : (
                <span className="text-sm capitalize text-slate-500">
                  {person.role}
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>

      <div>
        <div className="mb-2 text-sm font-semibold text-slate-900">
          General access
        </div>
        <div className="flex items-start gap-3 rounded-xl px-1 py-1.5">
          <span
            className={[
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
              generalKind === "restricted"
                ? "bg-slate-100 text-slate-600"
                : "bg-emerald-100 text-emerald-700",
            ].join(" ")}
            aria-hidden
          >
            {generalKind === "restricted" ? (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
                <path d="M10 2a4 4 0 00-4 4v2H5a1 1 0 00-1 1v8a1 1 0 001 1h10a1 1 0 001-1V9a1 1 0 00-1-1h-1V6a4 4 0 00-4-4zm2 6H8V6a2 2 0 114 0v2z" />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
                <path d="M10 2a8 8 0 100 16 8 8 0 000-16zm5.9 7h-2.5a12 12 0 00-1-4.5A6 6 0 0115.9 9zM10 4c.7.9 1.3 2.7 1.4 5H8.6c.1-2.3.7-4.1 1.4-5zM7.6 4.5a12 12 0 00-1 4.5H4.1a6 6 0 013.5-4.5zM4.1 11h2.5a12 12 0 001 4.5A6 6 0 014.1 11zm5.9 5c-.7-.9-1.3-2.7-1.4-5h2.8c-.1 2.3-.7 4.1-1.4 5zm2.4-.5a12 12 0 001-4.5h2.5a6 6 0 01-3.5 4.5z" />
              </svg>
            )}
          </span>
          <div className="min-w-0 flex-1">
            {isOwner ? (
              <select
                value={generalKind}
                disabled={busy}
                aria-label="General access"
                onChange={(event) =>
                  void changeGeneralAccess(
                    event.target.value === "restricted"
                      ? "restricted"
                      : linkRole,
                  )
                }
                className="-ml-2 rounded-lg border border-transparent bg-transparent px-2 py-0.5 text-sm font-medium text-slate-900 hover:border-slate-200"
              >
                <option value="restricted">Restricted</option>
                <option value="link">Anyone with the link</option>
              </select>
            ) : (
              <div className="text-sm font-medium text-slate-900">
                {generalKind === "restricted"
                  ? "Restricted"
                  : "Anyone with the link"}
              </div>
            )}
            <p className="text-xs text-slate-500">
              {generalKind === "restricted"
                ? "Only people with access can open the project."
                : linkRole === "editor"
                  ? "Anyone signed in with the link can edit. People who aren't signed in can view."
                  : "Anyone on the internet with the link can view. Published bots also show it in Community."}
            </p>
          </div>
          {generalKind === "link" &&
            (isOwner ? (
              <select
                value={linkRole}
                disabled={busy}
                aria-label="Role for anyone with the link"
                onChange={(event) =>
                  void changeGeneralAccess(event.target.value as Role)
                }
                className="rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm text-slate-700 hover:border-slate-200"
              >
                <option value="viewer">Viewer</option>
                <option value="editor">Editor</option>
              </select>
            ) : (
              <span className="text-sm capitalize text-slate-500">
                {linkRole}
              </span>
            ))}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => void copyLink()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-full border border-sky-300 px-4 py-2 text-sm font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-50"
        >
          <svg
            viewBox="0 0 20 20"
            className="h-4 w-4"
            fill="currentColor"
            aria-hidden
          >
            <path d="M8.5 11.5a3 3 0 004.2 0l2.8-2.8a3 3 0 00-4.2-4.2l-.7.7 1.4 1.4.7-.7a1 1 0 011.4 1.4l-2.8 2.8a1 1 0 01-1.4 0l-1.4 1.4zm3-3a3 3 0 00-4.2 0l-2.8 2.8a3 3 0 004.2 4.2l.7-.7-1.4-1.4-.7.7a1 1 0 01-1.4-1.4l2.8-2.8a1 1 0 011.4 0l1.4-1.4z" />
          </svg>
          {copied ? "Link copied" : "Copy link"}
        </button>
        <span className="text-xs text-slate-500">
          Invited people open the link and sign in with that email.
        </span>
      </div>
    </div>
  );
}
