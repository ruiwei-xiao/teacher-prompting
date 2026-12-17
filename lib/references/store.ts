/**
 * Original reference files (syllabus PDFs, fetched links) kept so the chat
 * can open them beside an answer and highlight the quoted passage.
 * Postgres when POSTGRES_URL is set, otherwise files under .data/references.
 */
import fs from "fs/promises";
import path from "path";
import { randomUUID } from "crypto";
import { sql } from "@vercel/postgres";

export type ReferenceFileMeta = {
  id: string;
  ownerId: string;
  appId: string;
  name: string;
  mime: string;
  sourceUrl: string | null;
  createdAt: string;
};

export type ReferenceFile = ReferenceFileMeta & { bytes: Buffer };

const DATA_DIR = path.join(process.cwd(), ".data", "references");

function shouldUsePostgres() {
  return Boolean(
    process.env.POSTGRES_URL ||
      process.env.POSTGRES_URL_NON_POOLING ||
      process.env.POSTGRES_PRISMA_URL
  );
}

let ready: Promise<void> | null = null;

async function ensurePostgres() {
  if (!ready) {
    ready = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS reference_files (
          id TEXT PRIMARY KEY,
          owner_id TEXT NOT NULL,
          app_id TEXT NOT NULL,
          name TEXT NOT NULL,
          mime TEXT NOT NULL,
          source_url TEXT,
          data_base64 TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

/** Ids look like ref_<32 hex>; anything else is rejected before a lookup. */
export function isReferenceId(id: string): boolean {
  return /^ref_[a-f0-9]{32}$/.test(id);
}

export async function saveReferenceFile(input: {
  ownerId: string;
  appId: string;
  name: string;
  mime: string;
  bytes: Buffer;
  sourceUrl?: string | null;
}): Promise<string> {
  const id = `ref_${randomUUID().replace(/-/g, "")}`;
  const meta: ReferenceFileMeta = {
    id,
    ownerId: input.ownerId,
    appId: input.appId,
    name: input.name.slice(0, 200),
    mime: input.mime,
    sourceUrl: input.sourceUrl ?? null,
    createdAt: new Date().toISOString(),
  };
  if (shouldUsePostgres()) {
    await ensurePostgres();
    await sql`
      INSERT INTO reference_files (id, owner_id, app_id, name, mime, source_url, data_base64)
      VALUES (${id}, ${meta.ownerId}, ${meta.appId}, ${meta.name}, ${meta.mime}, ${meta.sourceUrl},
              ${input.bytes.toString("base64")})
    `;
    return id;
  }
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(path.join(DATA_DIR, `${id}.bin`), input.bytes);
  await fs.writeFile(path.join(DATA_DIR, `${id}.json`), JSON.stringify(meta));
  return id;
}

export async function getReferenceFile(id: string): Promise<ReferenceFile | null> {
  if (!isReferenceId(id)) return null;
  if (shouldUsePostgres()) {
    await ensurePostgres();
    const { rows } = await sql`
      SELECT id, owner_id, app_id, name, mime, source_url, data_base64, created_at
      FROM reference_files WHERE id = ${id}
    `;
    const r = rows[0];
    if (!r) return null;
    return {
      id: r.id,
      ownerId: r.owner_id,
      appId: r.app_id,
      name: r.name,
      mime: r.mime,
      sourceUrl: r.source_url,
      createdAt: new Date(r.created_at).toISOString(),
      bytes: Buffer.from(r.data_base64, "base64"),
    };
  }
  try {
    const meta = JSON.parse(
      await fs.readFile(path.join(DATA_DIR, `${id}.json`), "utf-8")
    ) as ReferenceFileMeta;
    const bytes = await fs.readFile(path.join(DATA_DIR, `${id}.bin`));
    return { ...meta, bytes };
  } catch {
    return null;
  }
}
