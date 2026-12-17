/**
 * Bots cite stored reference files with a marker at the end of a reply:
 *   [[source:ref_<id>|"exact quote from the file"]]
 * The chat hides the marker and shows a source chip that opens the file
 * beside the answer with the quote highlighted.
 */
import { listReferences } from "@/lib/prompt-builder/reference-blocks";

const SOURCE_LINE = /^Source id: (ref_[a-f0-9]{32})\s*$/m;
const MARKER = /\[\[source:(ref_[a-f0-9]{32})\|\s*["“]?([\s\S]*?)["”]?\s*\]\]/g;
// A marker cut off mid-stream, or one the model left unclosed at the very end.
const TRAILING_PARTIAL = /\[\[source:[^\]]*\]?$/;

export type Citation = { id: string; quote: string };
export type SourceFile = { id: string; name: string };

/** Reference files with a stored original, in prompt order. */
export function listSourceFiles(prompt: string): SourceFile[] {
  const out: SourceFile[] = [];
  for (const ref of listReferences(prompt)) {
    const match = prompt.slice(ref.start, ref.end).match(SOURCE_LINE);
    if (match) out.push({ id: match[1], name: ref.name });
  }
  return out;
}

/** System-prompt addition that asks the bot to quote its source. */
export function citationInstruction(prompt: string): string {
  const files = listSourceFiles(prompt);
  if (files.length === 0) return "";
  const list = files.map((f) => `- ${f.name}: ${f.id}`).join("\n");
  return [
    "## Citing reference files",
    "Some reference files above have a Source id:",
    list,
    "When your reply uses information from one of these files, end the reply with one line per file used, exactly in this form:",
    '[[source:<Source id>|"<short quote copied word for word from the file>"]]',
    "The quote must be 5 to 25 words copied exactly from the file text (same words, numbers and punctuation), from the passage that supports your answer. Do not mention the marker or the id in your reply text. Add no marker when you did not use a file.",
  ].join("\n");
}

/** Split a reply into display text and its citations. */
export function parseCitations(content: string): { text: string; citations: Citation[] } {
  const citations: Citation[] = [];
  const text = content
    .replace(MARKER, (_m, id: string, quote: string) => {
      const q = quote.trim();
      if (q && !citations.some((c) => c.id === id && c.quote === q)) citations.push({ id, quote: q });
      return "";
    })
    .replace(TRAILING_PARTIAL, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, citations };
}
