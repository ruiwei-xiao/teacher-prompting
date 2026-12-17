/**
 * API usage ledger — one row per model call, billed to the bot owner.
 * Postgres when POSTGRES_URL is set, otherwise .data/api-usage.json.
 * Cost is computed when the call is recorded, so later price changes do not
 * rewrite history.
 */
import fs from "fs/promises";
import path from "path";
import { sql } from "@vercel/postgres";
import { priceFor } from "./pricing";

export type UsageRecord = {
  ownerId: string;
  appId: string | null;
  provider: string;
  model: string;
  source: string;
  inputTokens: number;
  outputTokens: number;
  images: number;
  costUsd: number;
  createdAt: string;
};

export type UsageByModel = {
  provider: string;
  model: string;
  label: string;
  estimate: boolean;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  images: number;
  costUsd: number;
};

export type UsageSummary = {
  totalUsd: number;
  byModel: UsageByModel[];
  since: string | null;
};

const DATA_DIR = path.join(process.cwd(), ".data");
const DEFAULT_FILE = path.join(DATA_DIR, "api-usage.json");

function usageFilePath(): string {
  return process.env.API_USAGE_DATA_FILE || DEFAULT_FILE;
}

function shouldUsePostgres() {
  return Boolean(
    process.env.POSTGRES_URL ||
      process.env.POSTGRES_URL_NON_POOLING ||
      process.env.POSTGRES_PRISMA_URL
  );
}

let postgresReadyPromise: Promise<void> | null = null;

async function ensurePostgres() {
  if (!postgresReadyPromise) {
    postgresReadyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS api_usage (
          id BIGSERIAL PRIMARY KEY,
          owner_id TEXT NOT NULL,
          app_id TEXT,
          provider TEXT NOT NULL,
          model TEXT NOT NULL,
          source TEXT NOT NULL,
          input_tokens INTEGER NOT NULL DEFAULT 0,
          output_tokens INTEGER NOT NULL DEFAULT 0,
          images INTEGER NOT NULL DEFAULT 0,
          cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `;
      await sql`CREATE INDEX IF NOT EXISTS api_usage_owner_idx ON api_usage (owner_id)`;
    })().catch((error) => {
      postgresReadyPromise = null;
      throw error;
    });
  }
  return postgresReadyPromise;
}

async function readFileRecords(): Promise<UsageRecord[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(usageFilePath(), "utf-8"));
    return Array.isArray(parsed?.records) ? parsed.records : [];
  } catch {
    return [];
  }
}

async function writeFileRecords(records: UsageRecord[]) {
  await fs.mkdir(path.dirname(usageFilePath()), { recursive: true });
  await fs.writeFile(usageFilePath(), JSON.stringify({ records }, null, 2));
}

export async function recordUsage(record: Omit<UsageRecord, "createdAt">): Promise<void> {
  const row: UsageRecord = { ...record, createdAt: new Date().toISOString() };
  if (shouldUsePostgres()) {
    await ensurePostgres();
    await sql`
      INSERT INTO api_usage (owner_id, app_id, provider, model, source, input_tokens, output_tokens, images, cost_usd)
      VALUES (${row.ownerId}, ${row.appId}, ${row.provider}, ${row.model}, ${row.source},
              ${row.inputTokens}, ${row.outputTokens}, ${row.images}, ${row.costUsd})
    `;
    return;
  }
  const records = await readFileRecords();
  records.push(row);
  await writeFileRecords(records);
}

export async function totalCostUsd(ownerId: string): Promise<number> {
  if (shouldUsePostgres()) {
    await ensurePostgres();
    const { rows } = await sql`SELECT COALESCE(SUM(cost_usd), 0) AS total FROM api_usage WHERE owner_id = ${ownerId}`;
    return Number(rows[0]?.total ?? 0);
  }
  const records = await readFileRecords();
  return records.filter((r) => r.ownerId === ownerId).reduce((sum, r) => sum + r.costUsd, 0);
}

export function summarizeRecords(records: UsageRecord[]): UsageSummary {
  const groups = new Map<string, UsageByModel>();
  let since: string | null = null;
  for (const r of records) {
    if (!since || r.createdAt < since) since = r.createdAt;
    const key = `${r.provider}:${r.model}`;
    const price = priceFor(r.provider, r.model);
    const g =
      groups.get(key) ??
      {
        provider: r.provider,
        model: r.model,
        label: price.label,
        estimate: Boolean(price.estimate),
        calls: 0,
        inputTokens: 0,
        outputTokens: 0,
        images: 0,
        costUsd: 0,
      };
    g.calls += 1;
    g.inputTokens += r.inputTokens;
    g.outputTokens += r.outputTokens;
    g.images += r.images;
    g.costUsd += r.costUsd;
    groups.set(key, g);
  }
  const byModel = [...groups.values()].sort((a, b) => b.costUsd - a.costUsd);
  return { totalUsd: byModel.reduce((s, g) => s + g.costUsd, 0), byModel, since };
}

export async function summarizeUsage(ownerId: string): Promise<UsageSummary> {
  if (shouldUsePostgres()) {
    await ensurePostgres();
    const { rows } = await sql`
      SELECT owner_id, app_id, provider, model, source, input_tokens, output_tokens, images, cost_usd, created_at
      FROM api_usage WHERE owner_id = ${ownerId}
    `;
    return summarizeRecords(
      rows.map((r) => ({
        ownerId: r.owner_id,
        appId: r.app_id,
        provider: r.provider,
        model: r.model,
        source: r.source,
        inputTokens: Number(r.input_tokens),
        outputTokens: Number(r.output_tokens),
        images: Number(r.images),
        costUsd: Number(r.cost_usd),
        createdAt: new Date(r.created_at).toISOString(),
      }))
    );
  }
  const records = await readFileRecords();
  return summarizeRecords(records.filter((r) => r.ownerId === ownerId));
}
