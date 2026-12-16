/**
 * Role resolution for shared bot projects.
 *
 * owner  — the bot's owner: everything, including publish, sharing, delete.
 * editor — invited as editor, or anyone signed in when the link gives edit.
 * viewer — invited as viewer, or anyone when the project link is on.
 */
import { getAppById } from "@/lib/app-store/store";
import type { AppConfig } from "@/lib/app-store/types";
import { getCollaborator, getLinkRole, listCollaborators } from "./store";
import type { AppAccessRole, GeneralAccess } from "./types";

export type SharingUser = {
  id?: string | null;
  email?: string | null;
};

const RANK: Record<AppAccessRole, number> = { viewer: 1, editor: 2, owner: 3 };

export function maxRole(
  a: AppAccessRole | null,
  b: AppAccessRole | null,
): AppAccessRole | null {
  if (!a) return b;
  if (!b) return a;
  return RANK[a] >= RANK[b] ? a : b;
}

export function canEdit(role: AppAccessRole | null): boolean {
  return role === "owner" || role === "editor";
}

export async function getGeneralAccess(app: AppConfig): Promise<GeneralAccess> {
  if (!app.projectShareSlug || app.projectShareVisibility !== "public") {
    return "restricted";
  }
  return getLinkRole(app.id);
}

export async function resolveAppAccess(
  app: AppConfig,
  user: SharingUser | null | undefined,
): Promise<AppAccessRole | null> {
  if (user?.id && app.ownerId && user.id === app.ownerId) return "owner";

  let role: AppAccessRole | null = null;

  if (user?.email) {
    const collaborator = await getCollaborator(app.id, user.email);
    if (collaborator?.via === "invite") role = collaborator.role;
  }

  const general = await getGeneralAccess(app);
  if (general !== "restricted") {
    // Editing through the link needs an account, so edits have an author.
    const linkRole = general === "editor" && !user?.id ? "viewer" : general;
    role = maxRole(role, linkRole);
  }

  return role;
}

/**
 * Look up a bot for someone who may edit it (owner or editor). Returns null
 * when the bot is missing or the user may not edit, so routes can 404 either
 * way without revealing that the bot exists.
 */
export async function getAppForEditor(
  appId: string,
  user: SharingUser | null | undefined,
): Promise<{ app: AppConfig; role: "owner" | "editor" } | null> {
  if (!user?.id) return null;
  const owned = await getAppById(appId, user.id);
  if (owned) return { app: owned, role: "owner" };
  const app = await getAppById(appId);
  if (!app) return null;
  const role = await resolveAppAccess(app, user);
  return role === "editor" ? { app, role } : null;
}

/** True when someone besides the owner can edit (an invited editor or edit link). */
export async function hasOtherEditors(app: AppConfig): Promise<boolean> {
  if ((await getGeneralAccess(app)) === "editor") return true;
  return (await listCollaborators(app.id)).some(
    (c) => c.via === "invite" && c.role === "editor",
  );
}

export function liveCollaborationConfigured(): boolean {
  return Boolean(process.env.LIVEBLOCKS_SECRET_KEY);
}

export const PROMPT_ROOM_PREFIX = "prompt:";

export function promptRoomId(appId: string): string {
  return `${PROMPT_ROOM_PREFIX}${appId}`;
}
