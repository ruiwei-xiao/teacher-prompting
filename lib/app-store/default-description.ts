/** Placeholder description the create form pre-fills. It is not a prompt. */
export const DEFAULT_BOT_DESCRIPTION = "Support for course learning objectives";

/** A description worth seeding the prompt with, or "" for none/default. */
export function promptSeedFromDescription(description: unknown): string {
  const text = typeof description === "string" ? description.trim() : "";
  return text === DEFAULT_BOT_DESCRIPTION ? "" : text;
}
