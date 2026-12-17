/**
 * List prices in USD per 1M tokens (standard tier, no batch or caching),
 * checked December 2026. Rows marked `estimate` could not be confirmed
 * against the provider's page; update them when prices change.
 */
export type ModelPrice = {
  label: string;
  inputPerM: number;
  outputPerM: number;
  estimate?: boolean;
};

export const MODEL_PRICES: Record<string, ModelPrice> = {
  "openai:gpt-5.4-mini": { label: "GPT-5.4 mini", inputPerM: 0.75, outputPerM: 4.5 },
  "openai:gpt-5.4": { label: "GPT-5.4", inputPerM: 2.5, outputPerM: 15 },
  "anthropic:claude-sonnet-4-6": { label: "Claude Sonnet 4.6", inputPerM: 3, outputPerM: 15 },
  "anthropic:claude-opus-4-6": { label: "Claude Opus 4.6", inputPerM: 5, outputPerM: 25 },
  "google:gemini-2.5-flash": { label: "Gemini 2.5 Flash", inputPerM: 0.3, outputPerM: 2.5, estimate: true },
  "google:gemini-2.5-pro": { label: "Gemini 2.5 Pro", inputPerM: 1.25, outputPerM: 10, estimate: true },
  "google:gemini-3.1-flash-lite-preview": { label: "Gemini 3.1 Flash Lite", inputPerM: 0.25, outputPerM: 1.5 },
  "google:gemini-3-flash-preview": { label: "Gemini 3 Flash", inputPerM: 0.5, outputPerM: 3 },
  "google:gemini-3.1-pro-preview": { label: "Gemini 3.1 Pro", inputPerM: 2, outputPerM: 12, estimate: true },
};

/** gpt-image-1.5, 1024x1024, medium quality (estimate). */
export const IMAGE_PRICE_USD = 0.04;

/** Unknown models are charged like the most expensive listed model, to stay safe under the cap. */
const FALLBACK_PRICE: ModelPrice = { label: "Other model", inputPerM: 5, outputPerM: 25, estimate: true };

export function priceFor(provider: string, model: string): ModelPrice {
  const exact = MODEL_PRICES[`${provider}:${model}`];
  if (exact) return exact;
  // Dated snapshots such as gpt-5.4-mini-2026-03-17.
  const prefix = Object.keys(MODEL_PRICES).find((key) => `${provider}:${model}`.startsWith(key));
  return prefix ? MODEL_PRICES[prefix] : { ...FALLBACK_PRICE, label: model };
}

export function costUsd(
  provider: string,
  model: string,
  inputTokens: number,
  outputTokens: number,
  images = 0
): number {
  const price = priceFor(provider, model);
  return (
    (inputTokens / 1_000_000) * price.inputPerM +
    (outputTokens / 1_000_000) * price.outputPerM +
    images * IMAGE_PRICE_USD
  );
}

/** Per-account spending cap in USD. Override with USAGE_CAP_USD. */
export function usageCapUsd(): number {
  const raw = Number(process.env.USAGE_CAP_USD);
  return Number.isFinite(raw) && raw > 0 ? raw : 5;
}
