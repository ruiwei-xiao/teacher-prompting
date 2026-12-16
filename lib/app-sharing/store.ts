/**
 * AppSharingStore — dual persistence (Postgres + JSON fallback) for
 * Google-Docs-style project sharing.
 *
 * - Collaborators: one row per (appId, email) with a viewer/editor role.
 *   `via: "invite"` rows are added by the owner; `via: "link"` rows record a
 *   signed-in visitor who opened the project link, so it shows in their
 *   "Shared with me" list. Link rows never grant access by themselves.
 * - Link role: what "anyone with the link" gets when the project link is on
 *   (`projectShareVisibility === "public"`). Defaults to viewer.
 */
import fs from "fs/promises";
import path from "path";
import { sql } from "@vercel/postgres";
import type {
  AppCollaborator,
  AppSharingFileData,
  CollaboratorRole,
  CollaboratorVia,
} from "./types";

export type {
  AppCollaborator,
  AppSharingFileData,
  CollaboratorRole,
  CollaboratorVia,
} from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const DEFAULT_FILE = path.join(DATA_DIR, "app-sharing.json");

type CollaboratorRow = {
  app_id: string;
  email: string;
  role: string;
  via: string;
  added_at: string | Date;
  last_opened_at: string | Date | null;
};

let postgresReadyPromise: Promise<void> | null = null;

function sharingFilePath(): string {
  return process.env.APP_SHARING_DATA_FILE || DEFAULT_FILE;
}

function shouldUsePostgres() {
  return Boolean(
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.POSTGRES_PRISMA_URL,
  );
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toRole(value: string): CollaboratorRole {
  return value === "editor" ? "editor" : "viewer";
}

function rowToCollaborator(row: CollaboratorRow): AppCollaborator {
  return {
    appId: row.app_id,
    email: row.email,
    role: toRole(row.role),
    via: row.via === "link" ? "link" : "invite",
    addedAt: new Date(row.added_at).toISOString(),
    lastOpenedAt: row.last_opened_at
      ? new Date(row.last_opened_at).toISOString()
      : null,
  };
}

function sortByAddedAt(a: AppCollaborator, b: AppCollaborator): number {
  return new Date(a.addedAt).getTime() - new Date(b.addedAt).getTime();
}

// --- File store ---

async function readFileData(): Promise<AppSharingFileData> {
  try {
    const raw = await fs.readFile(sharingFilePath(), "utf-8");
    const parsed = JSON.parse(raw) as Partial<AppSharingFileData>;
    return {
      collaborators: Array.isArray(parsed.collaborators)
        ? parsed.collaborators
        : [],
      linkRoles:
        parsed.linkRoles && typeof parsed.linkRoles === "object"
          ? parsed.linkRoles
          : {},
    };
  } catch {
    return { collaborators: [], linkRoles: {} };
  }
}

async function writeFileData(data: AppSharingFileData) {
  const filePath = sharingFilePath();
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), "utf-8");
}

// --- Postgres store ---

async function ensurePostgresStore() {
  if (!postgresReadyPromise) {
    postgresReadyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS app_collaborators (
          app_id TEXT NOT NULL,
          email TEXT NOT NULL,
          role TEXT NOT NULL,
          via TEXT NOT NULL,
          added_at TIMESTAMPTZ NOT NULL,
          last_opened_at TIMESTAMPTZ,
          PRIMARY KEY (app_id, email)
        )
      `;
      await sql`
        CREATE INDEX IF NOT EXISTS app_collaborators_email_idx
        ON app_collaborators (email)
      `;
      await sql`
        CREATE TABLE IF NOT EXISTS app_link_roles (
          app_id TEXT PRIMARY KEY,
          link_role TEXT NOT NULL
        )
      `;
    })().catch((error) => {
      postgresReadyPromise = null;
      throw error;
    });
  }
  return postgresReadyPromise;
}

// --- Public façade ---

export async function listCollaborators(
  appId: string,
): Promise<AppCollaborator[]> {
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    const result = await sql<CollaboratorRow>`
      SELECT app_id, email, role, via, added_at, last_opened_at
      FROM app_collaborators
      WHERE app_id = ${appId}
      ORDER BY added_at ASC
    `;
    return result.rows.map(rowToCollaborator);
  }
  const data = await readFileData();
  return data.collaborators
    .filter((c) => c.appId === appId)
    .sort(sortByAddedAt);
}

export async function getCollaborator(
  appId: string,
  email: string,
): Promise<AppCollaborator | null> {
  const key = normalizeEmail(email);
  if (!key) return null;
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    const result = await sql<CollaboratorRow>`
      SELECT app_id, email, role, via, added_at, last_opened_at
      FROM app_collaborators
      WHERE app_id = ${appId} AND email = ${key}
      LIMIT 1
    `;
    return result.rows[0] ? rowToCollaborator(result.rows[0]) : null;
  }
  const data = await readFileData();
  return (
    data.collaborators.find((c) => c.appId === appId && c.email === key) ?? null
  );
}

export async function listSharesForEmail(
  email: string,
): Promise<AppCollaborator[]> {
  const key = normalizeEmail(email);
  if (!key) return [];
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    const result = await sql<CollaboratorRow>`
      SELECT app_id, email, role, via, added_at, last_opened_at
      FROM app_collaborators
      WHERE email = ${key}
    `;
    return result.rows.map(rowToCollaborator);
  }
  const data = await readFileData();
  return data.collaborators.filter((c) => c.email === key);
}

/**
 * Add or change an invited collaborator. An invite always wins over a link
 * visit record for the same email.
 */
export async function upsertInvite(
  appId: string,
  email: string,
  role: CollaboratorRole,
  at: Date = new Date(),
): Promise<AppCollaborator> {
  const key = normalizeEmail(email);
  const addedAt = at.toISOString();
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    const result = await sql<CollaboratorRow>`
      INSERT INTO app_collaborators (app_id, email, role, via, added_at)
      VALUES (${appId}, ${key}, ${role}, 'invite', ${addedAt})
      ON CONFLICT (app_id, email)
      DO UPDATE SET
        role = EXCLUDED.role,
        via = 'invite',
        added_at = CASE
          WHEN app_collaborators.via = 'invite' THEN app_collaborators.added_at
          ELSE EXCLUDED.added_at
        END
      RETURNING app_id, email, role, via, added_at, last_opened_at
    `;
    return rowToCollaborator(result.rows[0]);
  }
  const data = await readFileData();
  const idx = data.collaborators.findIndex(
    (c) => c.appId === appId && c.email === key,
  );
  const previous = idx === -1 ? null : data.collaborators[idx];
  const record: AppCollaborator = {
    appId,
    email: key,
    role,
    via: "invite",
    addedAt: previous && previous.via === "invite" ? previous.addedAt : addedAt,
    lastOpenedAt: previous?.lastOpenedAt ?? null,
  };
  if (idx === -1) data.collaborators.push(record);
  else data.collaborators[idx] = record;
  await writeFileData(data);
  return record;
}

/**
 * Note that a signed-in user opened the project. Creates a link visit row when
 * the email has no invite, so the project shows under "Shared with me".
 */
export async function recordProjectOpened(
  appId: string,
  email: string,
  at: Date = new Date(),
): Promise<void> {
  const key = normalizeEmail(email);
  if (!key) return;
  const openedAt = at.toISOString();
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    await sql`
      INSERT INTO app_collaborators (app_id, email, role, via, added_at, last_opened_at)
      VALUES (${appId}, ${key}, 'viewer', 'link', ${openedAt}, ${openedAt})
      ON CONFLICT (app_id, email)
      DO UPDATE SET last_opened_at = EXCLUDED.last_opened_at
    `;
    return;
  }
  const data = await readFileData();
  const existing = data.collaborators.find(
    (c) => c.appId === appId && c.email === key,
  );
  if (existing) {
    existing.lastOpenedAt = openedAt;
  } else {
    data.collaborators.push({
      appId,
      email: key,
      role: "viewer",
      via: "link",
      addedAt: openedAt,
      lastOpenedAt: openedAt,
    });
  }
  await writeFileData(data);
}

export async function removeCollaborator(
  appId: string,
  email: string,
): Promise<void> {
  const key = normalizeEmail(email);
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    await sql`
      DELETE FROM app_collaborators
      WHERE app_id = ${appId} AND email = ${key}
    `;
    return;
  }
  const data = await readFileData();
  data.collaborators = data.collaborators.filter(
    (c) => !(c.appId === appId && c.email === key),
  );
  await writeFileData(data);
}

export async function getLinkRole(appId: string): Promise<CollaboratorRole> {
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    const result = await sql<{ link_role: string }>`
      SELECT link_role FROM app_link_roles WHERE app_id = ${appId} LIMIT 1
    `;
    return toRole(result.rows[0]?.link_role ?? "viewer");
  }
  const data = await readFileData();
  return toRole(data.linkRoles[appId] ?? "viewer");
}

export async function setLinkRole(
  appId: string,
  role: CollaboratorRole,
): Promise<void> {
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    await sql`
      INSERT INTO app_link_roles (app_id, link_role)
      VALUES (${appId}, ${role})
      ON CONFLICT (app_id) DO UPDATE SET link_role = EXCLUDED.link_role
    `;
    return;
  }
  const data = await readFileData();
  data.linkRoles[appId] = role;
  await writeFileData(data);
}

export async function deleteSharingForApp(appId: string): Promise<void> {
  if (shouldUsePostgres()) {
    await ensurePostgresStore();
    await sql`DELETE FROM app_collaborators WHERE app_id = ${appId}`;
    await sql`DELETE FROM app_link_roles WHERE app_id = ${appId}`;
    return;
  }
  const data = await readFileData();
  data.collaborators = data.collaborators.filter((c) => c.appId !== appId);
  delete data.linkRoles[appId];
  await writeFileData(data);
}
