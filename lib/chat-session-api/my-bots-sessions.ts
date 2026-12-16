/**
 * Shared sessions across every bot the caller owns, anonymous visitors included.
 * Session is resolved by the route wrapper; this accepts userId for testability.
 *
 * Same visibility rule as a single bot's Activity page: owner-scoped, shared-only.
 */
import { listApps } from "@/lib/app-store/store";
import { listSharedSessionsForAppIds } from "@/lib/chat-session-store/store";
import {
  parseMySessionPaging,
  type ApiResult,
  type ListSessionsForUserFn,
  type MySessionListBody,
  type MySessionListQuery,
} from "./my-sessions";

type SessionPage = Awaited<ReturnType<ListSessionsForUserFn>>;

export async function listMyBotsSessions(
  userId: string | null,
  query: MySessionListQuery = {},
  deps: {
    listApps?: (ownerId: string) => Promise<readonly { id: string }[]>;
    listSharedSessionsForAppIds?: (
      appIds: readonly string[],
      opts: { limit: number; offset: number }
    ) => Promise<SessionPage>;
  } = {}
): Promise<ApiResult<MySessionListBody>> {
  if (!userId) {
    return { ok: false, status: 401, body: { error: "Unauthorized" } };
  }

  const loadApps = deps.listApps ?? listApps;
  const list = deps.listSharedSessionsForAppIds ?? listSharedSessionsForAppIds;
  const apps = await loadApps(userId);
  const page = await list(
    apps.map((app) => app.id),
    parseMySessionPaging(query)
  );

  return {
    ok: true,
    status: 200,
    body: { sessions: page.items, hasMore: page.hasMore },
  };
}
