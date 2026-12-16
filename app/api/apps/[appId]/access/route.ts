import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getAppById, updateApp } from "@/lib/app-store/store";
import type { AppConfig } from "@/lib/app-store/types";
import { buildUniqueProjectShareSlug } from "@/lib/app-store/share-slugs";
import { getUserByEmail, getUserById } from "@/lib/auth/user-store";
import { getGeneralAccess, resolveAppAccess } from "@/lib/app-sharing/access";
import {
  listCollaborators,
  normalizeEmail,
  removeCollaborator,
  setLinkRole,
  upsertInvite,
} from "@/lib/app-sharing/store";
import type {
  AppAccessRole,
  CollaboratorRole,
  GeneralAccess,
} from "@/lib/app-sharing/types";
import { assertEducatorOutwardShareGate } from "@/lib/workspace-api/apps-gates";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PEOPLE = 100;

type Person = {
  email: string;
  name: string | null;
  image: string | null;
  role: AppAccessRole;
};

type AccessResponse = {
  role: AppAccessRole;
  generalAccess: GeneralAccess;
  projectShareSlug: string | null;
  owner: Person;
  people: Person[];
};

type Gate =
  | { ok: true; app: AppConfig; role: AppAccessRole; userId: string }
  | { ok: false; response: NextResponse };

function fail(
  status: number,
  error: string,
): { ok: false; response: NextResponse } {
  return { ok: false, response: NextResponse.json({ error }, { status }) };
}

async function requireAccess(appId: string, ownerOnly: boolean): Promise<Gate> {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return fail(401, "Unauthorized");

  const app = await getAppById(appId);
  if (!app) return fail(404, "App not found");

  const role = await resolveAppAccess(app, session.user);
  if (role !== "owner" && role !== "editor") return fail(404, "App not found");
  if (ownerOnly && role !== "owner") {
    return fail(403, "Only the owner can change who has access");
  }
  return { ok: true, app, role, userId };
}

function parseRole(value: unknown): CollaboratorRole | null {
  return value === "viewer" || value === "editor" ? value : null;
}

function parseGeneralAccess(value: unknown): GeneralAccess | null {
  return value === "restricted" ? "restricted" : parseRole(value);
}

async function buildResponse(
  app: AppConfig,
  role: AppAccessRole,
): Promise<AccessResponse> {
  const owner = app.ownerId ? await getUserById(app.ownerId) : null;
  const invited = (await listCollaborators(app.id)).filter(
    (c) => c.via === "invite",
  );
  const people = await Promise.all(
    invited.map(async (c): Promise<Person> => {
      const user = await getUserByEmail(c.email);
      return {
        email: c.email,
        name: user?.name || null,
        image: user?.image || null,
        role: c.role,
      };
    }),
  );
  return {
    role,
    generalAccess: await getGeneralAccess(app),
    projectShareSlug: app.projectShareSlug || null,
    owner: {
      email: owner?.email || "",
      name: owner?.name || null,
      image: owner?.image || null,
      role: "owner",
    },
    people,
  };
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ appId: string }> },
) {
  const { appId } = await params;
  const gate = await requireAccess(appId, false);
  if (!gate.ok) return gate.response;
  return NextResponse.json(await buildResponse(gate.app, gate.role));
}

/** Invite people: `{ emails: string[] | string, role }`. */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ appId: string }> },
) {
  const { appId } = await params;
  const gate = await requireAccess(appId, true);
  if (!gate.ok) return gate.response;

  const body = (await req.json().catch(() => ({}))) as {
    emails?: unknown;
    role?: unknown;
  };
  const role = parseRole(body.role);
  if (!role) {
    return NextResponse.json(
      { error: "Choose Viewer or Editor" },
      { status: 400 },
    );
  }
  const raw = Array.isArray(body.emails)
    ? body.emails.map(String)
    : String(body.emails ?? "").split(/[\s,;]+/);
  const emails = Array.from(new Set(raw.map(normalizeEmail).filter(Boolean)));
  if (emails.length === 0) {
    return NextResponse.json(
      { error: "Enter an email address" },
      { status: 400 },
    );
  }
  const invalid = emails.filter((email) => !EMAIL_PATTERN.test(email));
  if (invalid.length > 0) {
    return NextResponse.json(
      { error: `Not a valid email: ${invalid.join(", ")}` },
      { status: 400 },
    );
  }
  const owner = gate.app.ownerId ? await getUserById(gate.app.ownerId) : null;
  const ownerEmail = owner?.email ? normalizeEmail(owner.email) : "";
  const existing = await listCollaborators(appId);
  if (
    existing.filter((c) => c.via === "invite").length + emails.length >
    MAX_PEOPLE
  ) {
    return NextResponse.json(
      { error: `A project can be shared with up to ${MAX_PEOPLE} people` },
      { status: 400 },
    );
  }

  for (const email of emails) {
    if (email === ownerEmail) continue;
    await upsertInvite(appId, email, role);
  }

  return NextResponse.json(await buildResponse(gate.app, gate.role));
}

/**
 * Change one person's role `{ email, role }` or the general access
 * `{ generalAccess: "restricted" | "viewer" | "editor", workspaceId? }`.
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ appId: string }> },
) {
  const { appId } = await params;
  const gate = await requireAccess(appId, true);
  if (!gate.ok) return gate.response;

  const body = (await req.json().catch(() => ({}))) as {
    email?: unknown;
    role?: unknown;
    generalAccess?: unknown;
    workspaceId?: unknown;
  };

  let app = gate.app;

  if (body.generalAccess !== undefined) {
    const general = parseGeneralAccess(body.generalAccess);
    if (!general) {
      return NextResponse.json(
        { error: "Unknown access option" },
        { status: 400 },
      );
    }
    const visibility = general === "restricted" ? "private" : "public";
    const shareGate = await assertEducatorOutwardShareGate({
      userId: gate.userId,
      workspaceId:
        typeof body.workspaceId === "string" ? body.workspaceId : null,
      body: { projectShareVisibility: visibility },
    });
    if (!shareGate.ok) {
      return NextResponse.json(
        { error: shareGate.error },
        { status: shareGate.status },
      );
    }

    const patch: Partial<AppConfig> = { projectShareVisibility: visibility };
    if (!app.projectShareSlug) {
      patch.projectShareSlug = await buildUniqueProjectShareSlug(
        app.name,
        app.id,
      );
      patch.projectSharedAt = new Date().toISOString();
      patch.shareAuthorName = app.shareAuthorName ?? false;
    }
    if (general !== "restricted") {
      await setLinkRole(app.id, general);
    }
    const updated = await updateApp(app.id, patch, app.ownerId);
    if (!updated) {
      return NextResponse.json({ error: "App not found" }, { status: 404 });
    }
    app = updated;
  } else {
    const role = parseRole(body.role);
    const email =
      typeof body.email === "string" ? normalizeEmail(body.email) : "";
    if (!role || !email) {
      return NextResponse.json(
        { error: "Missing email or role" },
        { status: 400 },
      );
    }
    const invited = (await listCollaborators(appId)).some(
      (c) => c.email === email && c.via === "invite",
    );
    if (!invited) {
      return NextResponse.json(
        { error: "That person has no access" },
        { status: 404 },
      );
    }
    await upsertInvite(appId, email, role);
  }

  return NextResponse.json(await buildResponse(app, gate.role));
}

/** Remove someone: `?email=`. */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ appId: string }> },
) {
  const { appId } = await params;
  const gate = await requireAccess(appId, true);
  if (!gate.ok) return gate.response;
  const email = normalizeEmail(req.nextUrl.searchParams.get("email") || "");
  if (!email) {
    return NextResponse.json({ error: "Missing email" }, { status: 400 });
  }
  await removeCollaborator(appId, email);
  return NextResponse.json(await buildResponse(gate.app, gate.role));
}
