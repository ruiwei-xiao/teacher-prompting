/**
 * Server-only lookup for the AI provider keys PAICraft pays for.
 * Keys come from the deployment environment, never from users.
 */
import type { SupportedProvider } from "../app-store/types";

const KEY_VARIABLE: Record<SupportedProvider, string> = {
  openai: "OPENAI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  google: "GEMINI_API_KEY",
};

/**
 * Deployment key for the provider. A key stored before shared keys existed is
 * used only when the deployment has none. Returns "" when neither is set.
 */
export function resolveModelApiKey(
  provider: string,
  storedKey?: string | null
): string {
  const variable = KEY_VARIABLE[provider as SupportedProvider];
  const shared = variable ? process.env[variable]?.trim() : "";
  return shared || storedKey?.trim() || "";
}
