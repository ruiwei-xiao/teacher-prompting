/**
 * Glue between sendChat and the ledger: checks the cap before a call and
 * records tokens after it. Recording failures never break a chat.
 */
import { getUsageContext, UsageCapError } from "./context";
import { costUsd, usageCapUsd } from "./pricing";
import { recordUsage, totalCostUsd } from "./store";

export async function assertUnderUsageCap(): Promise<void> {
  const ctx = getUsageContext();
  if (!ctx) return;
  let spent = 0;
  try {
    spent = await totalCostUsd(ctx.ownerId);
  } catch (error) {
    console.error("[usage] could not read usage total", error);
    return;
  }
  const cap = usageCapUsd();
  if (spent >= cap) throw new UsageCapError(cap);
}

export async function meterCall(entry: {
  provider: string;
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  images?: number;
}): Promise<void> {
  const ctx = getUsageContext();
  if (!ctx) return;
  const inputTokens = Math.max(0, Math.round(entry.inputTokens ?? 0));
  const outputTokens = Math.max(0, Math.round(entry.outputTokens ?? 0));
  const images = Math.max(0, entry.images ?? 0);
  if (!inputTokens && !outputTokens && !images) return;
  try {
    await recordUsage({
      ownerId: ctx.ownerId,
      appId: ctx.appId ?? null,
      provider: entry.provider,
      model: entry.model,
      source: ctx.source,
      inputTokens,
      outputTokens,
      images,
      costUsd: costUsd(entry.provider, entry.model, inputTokens, outputTokens, images),
    });
  } catch (error) {
    console.error("[usage] could not record usage", error);
  }
}
