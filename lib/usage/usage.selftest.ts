import assert from "node:assert/strict";
import { costUsd, priceFor, usageCapUsd } from "./pricing";
import { summarizeRecords } from "./store";

// 1M input + 1M output on GPT-5.4 mini = 0.75 + 4.50.
assert.equal(costUsd("openai", "gpt-5.4-mini", 1_000_000, 1_000_000), 5.25);
assert.equal(priceFor("openai", "gpt-5.4-mini-2026-03-17").label, "GPT-5.4 mini");
assert.equal(priceFor("openai", "mystery-model").estimate, true);
assert.ok(Math.abs(costUsd("openai", "gpt-5.4", 0, 0, 2) - 0.08) < 1e-9);
assert.equal(usageCapUsd(), 5);

const base = { ownerId: "u1", appId: "a", source: "chat", images: 0 };
const s = summarizeRecords([
  { ...base, provider: "openai", model: "gpt-5.4-mini", inputTokens: 100, outputTokens: 50, costUsd: 0.1, createdAt: "2026-12-02T00:00:00Z" },
  { ...base, provider: "openai", model: "gpt-5.4-mini", inputTokens: 10, outputTokens: 5, costUsd: 0.2, createdAt: "2026-12-01T00:00:00Z" },
  { ...base, provider: "anthropic", model: "claude-opus-4-6", inputTokens: 1, outputTokens: 1, costUsd: 1, createdAt: "2026-12-03T00:00:00Z" },
]);
assert.equal(s.byModel[0].label, "Claude Opus 4.6", "most expensive first");
assert.equal(s.byModel[1].calls, 2);
assert.equal(s.byModel[1].inputTokens, 110);
assert.ok(Math.abs(s.totalUsd - 1.3) < 1e-9);
assert.equal(s.since, "2026-12-01T00:00:00Z");
console.log("usage selftest ok");
