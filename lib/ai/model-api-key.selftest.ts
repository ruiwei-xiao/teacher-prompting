/**
 * Self-test: shared provider keys.
 * Run: npx tsx lib/ai/model-api-key.selftest.ts
 */
import { resolveModelApiKey } from "./model-api-key";
import { resolveFacilitatorApiKey } from "../calibration-api/facilitator-key";
import type { AppConfig } from "../app-store/types";

let failures = 0;

function assertEqual(actual: string, expected: string, message: string): void {
  if (actual !== expected) {
    failures += 1;
    console.error(`FAIL: ${message}: expected ${expected}, got ${actual}`);
  }
}

async function main(): Promise<void> {
  delete process.env.OPENAI_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.GEMINI_API_KEY;
  assertEqual(resolveModelApiKey("openai", null), "", "no key anywhere");
  assertEqual(resolveModelApiKey("openai", " old "), "old", "stored key is the fallback");

  process.env.OPENAI_API_KEY = " shared-openai ";
  process.env.ANTHROPIC_API_KEY = "shared-anthropic";
  process.env.GEMINI_API_KEY = "shared-gemini";
  assertEqual(resolveModelApiKey("openai", "old"), "shared-openai", "shared key wins");
  assertEqual(resolveModelApiKey("anthropic"), "shared-anthropic", "anthropic key");
  assertEqual(resolveModelApiKey("google", ""), "shared-gemini", "google key");
  assertEqual(resolveModelApiKey("other"), "", "unknown provider has no key");

  assertEqual(
    await resolveFacilitatorApiKey(
      { aiProvider: "anthropic", sampleAppId: "bot", operatorUserId: "op" },
      { getAppById: async () => ({ apiKey: "bot-key" }) as AppConfig }
    ),
    "shared-anthropic",
    "facilitator uses the key for its own provider"
  );

  if (failures > 0) process.exit(1);
  console.log("model-api-key selftest passed");
}

void main();
