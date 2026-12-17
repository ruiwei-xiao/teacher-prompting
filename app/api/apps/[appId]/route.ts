import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { deleteApp, getAppById, updateApp } from "@/lib/app-store/store";
import {
  buildUniqueProjectShareSlug,
  buildUniquePublicSlug,
} from "@/lib/app-store/share-slugs";
import type { PromptBuilderState } from "@/lib/app-store/types";
import {
  normalizeVariability,
  parseModelSelection,
} from "@/lib/app-store/model-selection";
import {
  assertDeleteOwnBotGate,
  assertEducatorOutwardShareGate,
} from "@/lib/workspace-api/apps-gates";
import { validateAssistedAuthoringMode } from "@/lib/app-store/patch-validation";
import { toOwnerAppSettings } from "@/lib/app-store/owner-app-response";
import { getUserById } from "@/lib/auth/user-store";
import {
  getAppForEditor,
  hasOtherEditors,
  liveCollaborationConfigured,
} from "@/lib/app-sharing/access";
import { deleteSharingForApp } from "@/lib/app-sharing/store";

/** Fields only the owner may change; editors get 403 when they send them. */
const OWNER_ONLY_FIELDS = [
  "publish",
  "shareProject",
  "projectShareVisibility",
  "shareAuthorName",
  "communitySubject",
  "communityTags",
] as const;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const access = await getAppForEditor(appId, session?.user);

  if (!access) {
    return NextResponse.json({ error: "App not found" }, { status: 404 });
  }

  const shared = access.role === "editor" || (await hasOtherEditors(access.app));
  let ownerName: string | null = null;
  if (access.role === "editor" && access.app.ownerId) {
    const owner = await getUserById(access.app.ownerId);
    ownerName = owner?.name || owner?.email || null;
  }
  return NextResponse.json({
    app: await toOwnerAppSettings(access.app),
    role: access.role,
    sharing: { shared, live: shared && liveCollaborationConfigured(), ownerName },
  });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  try {
    const { appId } = await params;
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json()) as {
      name?: string;
      genaiModel?: string;
      variability?: number;
      systemPrompt?: string;
      publish?: boolean;
      shareProject?: boolean;
      builderState?: PromptBuilderState;
      projectShareVisibility?: "private" | "public";
      shareAuthorName?: boolean;
      assistedAuthoringMode?: unknown;
      communitySubject?: string;
      communityTags?: string[];
      workspaceId?: string;
    };

    const access = await getAppForEditor(appId, session?.user);
    if (!access) {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }
    const existing = access.app;

    if (
      access.role !== "owner" &&
      OWNER_ONLY_FIELDS.some((field) => body[field] !== undefined)
    ) {
      return NextResponse.json(
        { error: "Only the owner can publish or change sharing settings" },
        { status: 403 }
      );
    }

    // Permission (c): educator-outward fields only, when Workspace context present.
    // Never gates student-facing publish (Req 5.7).
    const shareGate = await assertEducatorOutwardShareGate({
      userId,
      workspaceId: body.workspaceId,
      body,
    });
    if (!shareGate.ok) {
      return NextResponse.json(
        { error: shareGate.error },
        { status: shareGate.status }
      );
    }

    const patch: {
      name?: string;
      provider?: "openai" | "google" | "anthropic";
      model?: string;
      variability?: number;
      systemPrompt?: string;
      builderState?: PromptBuilderState;
      communitySubject?: string;
      communityTags?: string[];
      publishedAt?: string;
      publicSlug?: string;
      projectShareSlug?: string;
      projectSharedAt?: string;
      projectShareVisibility?: "private" | "public";
      shareAuthorName?: boolean;
      assistedAuthoringMode?: boolean;
    } = {};

    if (typeof body.name === "string") {
      const name = body.name.trim();
      if (!name) {
        return NextResponse.json(
          { error: "App name cannot be empty" },
          { status: 400 }
        );
      }
      patch.name = name;
    }

    if (body.genaiModel?.trim()) {
      const { provider, model } = parseModelSelection(body.genaiModel);
      patch.provider = provider;
      patch.model = model;
    }

    if (typeof body.variability === "number") {
      patch.variability = normalizeVariability(body.variability);
    }

    if (typeof body.systemPrompt === "string") {
      patch.systemPrompt = body.systemPrompt;
    }

    if (body.builderState && typeof body.builderState === "object") {
      patch.builderState = body.builderState;
    }

    if (typeof body.communitySubject === "string") {
      patch.communitySubject = body.communitySubject.trim();
    }

    if (Array.isArray(body.communityTags)) {
      patch.communityTags = body.communityTags
        .map((tag) => String(tag).trim())
        .filter(Boolean)
        .slice(0, 8);
    }

    if (
      body.projectShareVisibility === "private" ||
      body.projectShareVisibility === "public"
    ) {
      patch.projectShareVisibility = body.projectShareVisibility;
    }

    if (typeof body.shareAuthorName === "boolean") {
      patch.shareAuthorName = body.shareAuthorName;
    }

    const assistedAuthoringValidation = validateAssistedAuthoringMode(body);
    if (!assistedAuthoringValidation.ok) {
      return NextResponse.json(
        { error: assistedAuthoringValidation.error },
        { status: assistedAuthoringValidation.status }
      );
    }
    if (assistedAuthoringValidation.value !== undefined) {
      patch.assistedAuthoringMode = assistedAuthoringValidation.value;
    }

    if (body.publish) {
      patch.publishedAt = new Date().toISOString();
      patch.publicSlug = await buildUniquePublicSlug(
        patch.name || existing.name,
        existing.id
      );
    }

    if (body.shareProject) {
      patch.projectSharedAt = new Date().toISOString();
      patch.projectShareSlug =
        existing.projectShareSlug ||
        (await buildUniqueProjectShareSlug(
          patch.name || existing.name,
          existing.id
        ));
      patch.projectShareVisibility =
        patch.projectShareVisibility ||
        existing.projectShareVisibility ||
        "private";
      patch.shareAuthorName =
        typeof patch.shareAuthorName === "boolean"
          ? patch.shareAuthorName
          : existing.shareAuthorName ?? false;
    }

    if (
      !patch.name &&
      !patch.provider &&
      !patch.model &&
      typeof patch.variability !== "number" &&
      typeof patch.systemPrompt !== "string" &&
      !patch.builderState &&
      typeof patch.assistedAuthoringMode !== "boolean" &&
      typeof patch.communitySubject !== "string" &&
      !patch.communityTags &&
      !patch.publishedAt &&
      !patch.publicSlug &&
      !patch.projectShareSlug &&
      !patch.projectSharedAt
    ) {
      return NextResponse.json(
        { error: "No settings changes provided" },
        { status: 400 }
      );
    }

    const app = await updateApp(appId, patch, existing.ownerId);
    if (!app) {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }

    return NextResponse.json({
      app: await toOwnerAppSettings(app),
      role: access.role,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Failed to update app settings";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  try {
    const { appId } = await params;
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const existing = await getAppById(appId, userId);
    if (!existing) {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }

    // Permission (d): prefer explicit workspaceId (body or query); else placements.
    let workspaceId: string | undefined;
    const queryWorkspaceId = req.nextUrl.searchParams.get("workspaceId");
    if (queryWorkspaceId?.trim()) {
      workspaceId = queryWorkspaceId.trim();
    } else {
      try {
        const body = (await req.json()) as { workspaceId?: unknown };
        if (typeof body?.workspaceId === "string" && body.workspaceId.trim()) {
          workspaceId = body.workspaceId.trim();
        }
      } catch {
        // DELETE with empty body is valid
      }
    }

    const deleteGate = await assertDeleteOwnBotGate({
      userId,
      appId,
      workspaceId,
    });
    if (!deleteGate.ok) {
      return NextResponse.json(
        { error: deleteGate.error },
        { status: deleteGate.status }
      );
    }

    const removed = await deleteApp(appId, userId);
    if (!removed) {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }

    try {
      await deleteSharingForApp(removed.id);
    } catch (error) {
      console.error("Failed to clear sharing for deleted app:", error);
    }

    return NextResponse.json({ ok: true, app: { id: removed.id, name: removed.name } });
  } catch (error: unknown) {
    const message =
      error instanceof Error && error.message
        ? error.message
        : "Failed to delete app";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}