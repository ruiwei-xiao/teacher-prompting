import { getAppById } from "@/lib/app-store/store";
import { getUserById } from "@/lib/auth/user-store";
import { resolveAppAccess, type SharingUser } from "./access";
import { listSharesForEmail } from "./store";
import type { CollaboratorRole } from "./types";

export type SharedWithMeItem = {
  appId: string;
  name: string;
  description: string;
  ownerName: string;
  role: CollaboratorRole;
  href: string;
  sharedAt: string;
  lastOpenedAt: string | null;
  updatedAt: string;
};

/**
 * Bots other people shared with this user: invites, plus projects they
 * opened through a link that still grants access. Newest activity first.
 */
export async function listSharedWithMe(
  user: SharingUser | null | undefined,
): Promise<SharedWithMeItem[]> {
  if (!user?.email) return [];
  const shares = await listSharesForEmail(user.email);
  const ownerNames = new Map<string, string>();
  const items: SharedWithMeItem[] = [];

  for (const share of shares) {
    const app = await getAppById(share.appId);
    if (!app || (user.id && app.ownerId === user.id)) continue;
    const role = await resolveAppAccess(app, user);
    if (role !== "viewer" && role !== "editor") continue;
    if (role === "viewer" && !app.projectShareSlug) continue;

    let ownerName = "";
    if (app.ownerId) {
      if (!ownerNames.has(app.ownerId)) {
        const owner = await getUserById(app.ownerId);
        ownerNames.set(app.ownerId, owner?.name || owner?.email || "");
      }
      ownerName = ownerNames.get(app.ownerId) || "";
    }

    items.push({
      appId: app.id,
      name: app.name,
      description: app.description || "",
      ownerName,
      role,
      href:
        role === "editor"
          ? `/app/${app.id}/editor`
          : `/project/${app.projectShareSlug}`,
      sharedAt: share.addedAt,
      lastOpenedAt: share.lastOpenedAt,
      updatedAt: app.updatedAt,
    });
  }

  const activity = (item: SharedWithMeItem) =>
    Math.max(
      Date.parse(item.lastOpenedAt || "") || 0,
      Date.parse(item.sharedAt) || 0,
    );
  return items.sort((a, b) => activity(b) - activity(a));
}
