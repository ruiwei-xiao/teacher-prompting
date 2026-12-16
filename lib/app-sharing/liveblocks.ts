/**
 * Liveblocks tokens for the shared prompt room `prompt:{appId}`.
 * Only people who can edit the bot (owner or editor) get a token.
 */
import { getAppForEditor, promptRoomId, type SharingUser } from "./access";

export type PromptRoomUserInfo = {
  name: string;
  color: string;
  avatar?: string;
};

function colorFromUserId(userId: string): string {
  const palette = [
    "#0284c7",
    "#7c3aed",
    "#db2777",
    "#059669",
    "#d97706",
    "#dc2626",
    "#4f46e5",
    "#0d9488",
  ];
  let hash = 0;
  for (let i = 0; i < userId.length; i += 1) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

export async function issuePromptRoomToken(input: {
  appId: string;
  user:
    | (SharingUser & { name?: string | null; image?: string | null })
    | null
    | undefined;
}): Promise<{ status: number; body: string }> {
  const userId = input.user?.id;
  if (!userId)
    return { status: 401, body: JSON.stringify({ error: "Unauthorized" }) };
  const access = await getAppForEditor(input.appId, input.user);
  if (!access)
    return { status: 403, body: JSON.stringify({ error: "Forbidden" }) };
  const secret = process.env.LIVEBLOCKS_SECRET_KEY;
  if (!secret) {
    return {
      status: 503,
      body: JSON.stringify({ error: "Liveblocks is not configured" }),
    };
  }

  const { Liveblocks } = await import("@liveblocks/node");
  const liveblocks = new Liveblocks({ secret });
  const name =
    input.user?.name?.trim() || input.user?.email?.trim() || "Someone";
  const userInfo: PromptRoomUserInfo = { name, color: colorFromUserId(userId) };
  if (input.user?.image) userInfo.avatar = input.user.image;
  const session = liveblocks.prepareSession(userId, { userInfo });
  session.allow(promptRoomId(input.appId), session.FULL_ACCESS);
  const result = await session.authorize();
  return {
    status: result.status,
    body:
      typeof result.body === "string"
        ? result.body
        : JSON.stringify(result.body),
  };
}
