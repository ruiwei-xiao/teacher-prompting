"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type {
  ChatSessionRecord,
  SessionSummary,
} from "@/lib/chat-session-store/types";
import {
  mySessionsTabHref,
  parseMySessionsTab,
  type MySessionsTab,
} from "@/lib/chat-session-ui/nav";
import SessionBrowseLayout, {
  SessionDetailHint,
  SessionEmptyState,
} from "./SessionBrowseLayout";
import SessionList from "./SessionList";
import SessionTranscript from "./SessionTranscript";
import {
  DEFAULT_SESSION_PAGE_LIMIT,
  fetchMyBotsSessions,
  fetchMySessions,
  fetchTranscript,
} from "./session-client";
import type { SessionNameMode } from "./session-display";

const TABS: Record<
  MySessionsTab,
  {
    label: string;
    emptyMessage: string;
    nameMode: SessionNameMode;
    fetchPage: typeof fetchMySessions;
  }
> = {
  mine: {
    label: "My sessions",
    emptyMessage:
      "You have no sessions yet. Conversations you start with bots will appear here.",
    nameMode: "bot",
    fetchPage: fetchMySessions,
  },
  bots: {
    label: "My bots sessions",
    emptyMessage:
      "Conversations with your bots, including anonymous ones, appear here when sharing is on.",
    nameMode: "workspace",
    fetchPage: fetchMyBotsSessions,
  },
};

const TAB_ORDER: MySessionsTab[] = ["mine", "bots"];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong";
}

function SessionsTabNav({ active }: { active: MySessionsTab }) {
  return (
    <nav
      aria-label="Session lists"
      className="mt-4 inline-flex shrink-0 gap-0.5 self-start rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 dark:border-zinc-700 dark:bg-zinc-950/60"
    >
      {TAB_ORDER.map((tab) => (
        <Link
          key={tab}
          href={mySessionsTabHref(tab)}
          scroll={false}
          aria-current={tab === active ? "page" : undefined}
          className={[
            "pressable rounded-[10px] px-3 py-2 text-sm font-medium",
            tab === active
              ? "bg-white text-slate-900 shadow-sm dark:bg-zinc-800 dark:text-zinc-50"
              : "text-slate-500 hover-ok:text-slate-800 dark:text-zinc-400 dark:hover-ok:text-zinc-200",
          ].join(" ")}
        >
          {TABS[tab].label}
        </Link>
      ))}
    </nav>
  );
}

function SessionsTabContent({ tab }: { tab: MySessionsTab }) {
  const { label, emptyMessage, nameMode, fetchPage } = TABS[tab];
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = (searchParams.get("session") ?? "").trim() || null;

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [transcript, setTranscript] = useState<ChatSessionRecord | null>(null);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptError, setTranscriptError] = useState("");
  const [transcriptNonce, setTranscriptNonce] = useState(0);

  const loadList = useCallback(async (offset: number, append: boolean) => {
    setListLoading(true);
    setListError("");
    try {
      const page = await fetchPage({
        limit: DEFAULT_SESSION_PAGE_LIMIT,
        offset,
      });
      setSessions((prev) =>
        append ? [...prev, ...page.sessions] : page.sessions
      );
      setHasMore(page.hasMore);
    } catch (error) {
      setListError(errorMessage(error));
      if (!append) {
        setSessions([]);
        setHasMore(false);
      }
    } finally {
      setListLoading(false);
    }
  }, [fetchPage]);

  useEffect(() => {
    void loadList(0, false);
  }, [loadList]);

  useEffect(() => {
    if (!selectedId) {
      setTranscript(null);
      setTranscriptError("");
      setTranscriptLoading(false);
      return;
    }

    let cancelled = false;
    setTranscriptLoading(true);
    setTranscriptError("");
    setTranscript(null);

    void fetchTranscript(selectedId)
      .then((payload) => {
        if (cancelled) return;
        setTranscript(payload.session);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setTranscriptError(errorMessage(error));
      })
      .finally(() => {
        if (!cancelled) setTranscriptLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedId, transcriptNonce]);

  function selectSession(sessionId: string) {
    router.replace(mySessionsTabHref(tab, sessionId), { scroll: false });
  }

  let detail: ReactNode = (
    <SessionDetailHint>Loading transcript…</SessionDetailHint>
  );
  if (!selectedId) {
    detail = (
      <SessionDetailHint>Select a session to read the transcript.</SessionDetailHint>
    );
  } else if (transcriptLoading) {
    detail = <SessionDetailHint>Loading transcript…</SessionDetailHint>;
  } else if (transcriptError) {
    detail = (
      <div className="space-y-3 px-5 py-4">
        <p className="text-sm text-red-700 dark:text-red-300" role="alert">
          {transcriptError}
        </p>
        <button
          type="button"
          onClick={() => setTranscriptNonce((value) => value + 1)}
          className="pressable inline-flex h-11 items-center justify-center rounded-2xl border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover-ok:bg-slate-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 dark:hover-ok:bg-zinc-800"
        >
          Try again
        </button>
      </div>
    );
  } else if (transcript) {
    detail = <SessionTranscript session={transcript} nameMode={nameMode} />;
  }

  const isBare = sessions.length === 0 && !listError && !selectedId;

  const list =
    listError && sessions.length === 0 && !listLoading ? (
      <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center dark:border-zinc-700 dark:bg-zinc-900">
        <p className="text-sm text-red-700 dark:text-red-300" role="alert">
          {listError}
        </p>
        <button
          type="button"
          onClick={() => void loadList(0, false)}
          className="pressable mt-4 inline-flex h-11 items-center justify-center rounded-2xl border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover-ok:bg-slate-50 dark:border-zinc-600 dark:bg-zinc-900 dark:text-zinc-100 dark:hover-ok:bg-zinc-800"
        >
          Try again
        </button>
      </div>
    ) : (
      <SessionList
        sessions={sessions}
        hasMore={hasMore}
        loading={listLoading}
        selectedId={selectedId}
        onLoadMore={() => void loadList(sessions.length, true)}
        onSelect={selectSession}
        emptyMessage={emptyMessage}
        nameMode={nameMode}
      />
    );

  return (
    <SessionBrowseLayout
      ariaLabel={label}
      isEmpty={isBare}
      empty={
        listLoading ? (
          <p className="text-center text-sm text-slate-500 dark:text-zinc-400">
            Loading sessions…
          </p>
        ) : (
          <SessionEmptyState title="No sessions yet" message={emptyMessage} />
        )
      }
      list={list}
      detail={detail}
    />
  );
}

function MySessionsViewInner() {
  const tab = parseMySessionsTab(useSearchParams().get("tab"));
  return (
    <>
      <SessionsTabNav active={tab} />
      <SessionsTabContent key={tab} tab={tab} />
    </>
  );
}

export default function MySessionsView() {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Suspense
        fallback={
          <p className="mt-10 text-center text-sm text-slate-500 dark:text-zinc-400">
            Loading sessions…
          </p>
        }
      >
        <MySessionsViewInner />
      </Suspense>
    </div>
  );
}
