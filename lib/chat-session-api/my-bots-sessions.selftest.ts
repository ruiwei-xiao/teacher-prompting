/**
 * Self-test: sessions across the caller's bots.
 * Run: npx tsx lib/chat-session-api/my-bots-sessions.selftest.ts
 */
import type { SessionSummary } from "@/lib/chat-session-store/types";
import { listMyBotsSessions } from "./my-bots-sessions";

let failures = 0;

function assertEqual(actual: unknown, expected: unknown, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    failures += 1;
    console.error(
      `FAIL: ${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
  }
}

async function main(): Promise<void> {
  let calls = 0;
  const signedOut = await listMyBotsSessions(
    null,
    {},
    {
      listApps: async () => {
        calls += 1;
        return [];
      },
    }
  );
  assertEqual(signedOut.status, 401, "signed-out caller is rejected");
  assertEqual(calls, 0, "signed-out caller reads no bots");

  const anonymous = { id: "s1", participantName: null } as SessionSummary;
  let askedOwner = "";
  let askedIds: readonly string[] = [];
  let askedPaging: unknown = null;
  const listed = await listMyBotsSessions(
    "owner",
    { limit: "5", offset: "10" },
    {
      listApps: async (ownerId) => {
        askedOwner = ownerId;
        return [{ id: "bot-a" }, { id: "bot-b" }];
      },
      listSharedSessionsForAppIds: async (appIds, opts) => {
        askedIds = appIds;
        askedPaging = opts;
        return { items: [anonymous], hasMore: true };
      },
    }
  );
  assertEqual(askedOwner, "owner", "only the caller's bots are loaded");
  assertEqual(askedIds, ["bot-a", "bot-b"], "every owned bot is included");
  assertEqual(askedPaging, { limit: 5, offset: 10 }, "paging is passed on");
  assertEqual(
    listed.body,
    { sessions: [anonymous], hasMore: true },
    "anonymous sessions are returned"
  );

  if (failures > 0) process.exit(1);
  console.log("my-bots-sessions selftest passed");
}

void main();
