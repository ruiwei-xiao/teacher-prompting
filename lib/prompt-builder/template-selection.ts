/**
 * One teaching template per prompt: find which template a prompt uses and
 * swap it for another (or remove it) without touching the rest of the text.
 */
import type { TeachingAgentTemplate } from "./teaching-agent-templates";

const HEADING = "## Teaching template: ";

function headingLabel(text: string, from: number): string {
  const start = from + HEADING.length;
  const end = text.indexOf("\n", start);
  return text.slice(start, end === -1 ? text.length : end).trim();
}

/** Id of the first template whose heading appears in the prompt, if any. */
export function findSelectedTemplateId(
  prompt: string,
  templates: readonly TeachingAgentTemplate[]
): string | null {
  const at = prompt.indexOf(HEADING);
  if (at === -1) return null;
  const label = headingLabel(prompt, at);
  return templates.find((t) => matchesLabel(t, label))?.id ?? null;
}

function matchesLabel(t: TeachingAgentTemplate, label: string): boolean {
  return t.label === label || Boolean(t.aliases?.includes(label));
}

type Block = { start: number; end: number };

/**
 * Where each template section sits. An unedited template is matched exactly;
 * an edited one runs from its heading to the next heading or the end.
 */
function templateBlocks(
  prompt: string,
  templates: readonly TeachingAgentTemplate[]
): Block[] {
  const blocks: Block[] = [];
  let from = 0;
  while (true) {
    const at = prompt.indexOf(HEADING, from);
    if (at === -1) break;
    const label = headingLabel(prompt, at);
    const body = templates.find((t) => matchesLabel(t, label))?.body.trim();
    let end: number;
    if (body && prompt.startsWith(body, at)) {
      end = at + body.length;
    } else {
      const next = prompt.slice(at + HEADING.length).search(/\n#{1,6} /);
      end = next === -1 ? prompt.length : at + HEADING.length + next;
    }
    blocks.push({ start: at, end });
    from = end;
  }
  return blocks;
}

function tidy(text: string): string {
  return text.replace(/\n{3,}/g, "\n\n").replace(/^\s+/, "").replace(/\s+$/, "");
}

/**
 * Replace the prompt's template with `next` (or remove it when `next` is
 * null). The new template goes where the old one was, else at the top.
 * `isPlaceholder` lets a still-default prompt be replaced outright.
 */
export function applyTemplateToPrompt(
  prompt: string,
  next: TeachingAgentTemplate | null,
  templates: readonly TeachingAgentTemplate[],
  isPlaceholder = false
): string {
  const insert = next ? next.body.trim() : "";
  if (isPlaceholder && next) return `${insert}\n`;

  const blocks = templateBlocks(prompt, templates);
  if (blocks.length === 0) {
    if (!next) return prompt;
    const rest = prompt.trim();
    return rest ? `${insert}\n\n${rest}\n` : `${insert}\n`;
  }

  let out = "";
  let cursor = 0;
  blocks.forEach((block, index) => {
    let before = prompt.slice(cursor, block.start);
    // A heading glued to the previous line ("objectives## Teaching…").
    if (before && !before.endsWith("\n")) before += "\n\n";
    out += before;
    if (index === 0 && insert) out += `${insert}\n\n`;
    cursor = block.end;
  });
  out += prompt.slice(cursor);
  const result = tidy(out);
  return result ? `${result}\n` : "";
}
