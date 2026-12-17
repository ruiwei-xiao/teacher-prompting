/**
 * Reference files a teacher uploads are stored inside the prompt as
 * "### Reference (attached: name)" sections, closed by an end line.
 * These helpers list and remove them.
 */

const START = "### Reference (attached: ";
const endLine = (name: string) => `### End of reference: ${name}`;

export type PromptReference = {
  name: string;
  start: number;
  end: number;
  chars: number;
};

export function wrapReference(name: string, block: string): string {
  return `\n\n${START}${name})\n\n${block.trim()}\n\n${endLine(name)}\n`;
}

export function listReferences(prompt: string): PromptReference[] {
  const refs: PromptReference[] = [];
  let from = 0;
  while (true) {
    const start = prompt.indexOf(START, from);
    if (start === -1) break;
    const lineEnd = prompt.indexOf("\n", start);
    const header = prompt.slice(start, lineEnd === -1 ? prompt.length : lineEnd);
    const name = header.slice(START.length).replace(/\)\s*$/, "");
    const bodyStart = lineEnd === -1 ? prompt.length : lineEnd + 1;
    const close = prompt.indexOf(endLine(name), bodyStart);
    const nextStart = prompt.indexOf(START, bodyStart);
    let end: number;
    if (close !== -1 && (nextStart === -1 || close < nextStart)) {
      end = close + endLine(name).length;
    } else {
      // Older uploads have no end line: run to the next reference or the end.
      end = nextStart === -1 ? prompt.length : nextStart;
    }
    refs.push({ name, start, end, chars: prompt.slice(bodyStart, end).trim().length });
    from = end;
  }
  return refs;
}

export function removeReference(prompt: string, index: number): string {
  const ref = listReferences(prompt)[index];
  if (!ref) return prompt;
  const out = (prompt.slice(0, ref.start).replace(/\s+$/, "") + "\n\n" + prompt.slice(ref.end).replace(/^\s+/, ""))
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return out ? `${out}\n` : "";
}

/**
 * Split a prompt into the teacher's instructions (what the prompt box shows)
 * and the reference sections (kept out of sight, still sent to the bot).
 * joinReferences(split.instructions, split.references) puts them back, with
 * references at the end; for such prompts the round trip is exact.
 */
export function splitReferences(prompt: string): { instructions: string; references: string } {
  const refs = listReferences(prompt);
  if (refs.length === 0) return { instructions: prompt, references: "" };
  let instructions = "";
  let references = "";
  let cursor = 0;
  for (const ref of refs) {
    let cut = ref.start;
    // Take up to two newlines before the heading with the reference.
    for (let i = 0; i < 2 && cut > cursor && prompt[cut - 1] === "\n"; i++) cut--;
    let after = ref.end;
    if (prompt[after] === "\n") after++;
    instructions += prompt.slice(cursor, cut);
    references += `\n\n${prompt.slice(ref.start, ref.end).replace(/\s+$/, "")}\n`;
    cursor = after;
  }
  instructions += prompt.slice(cursor);
  return { instructions, references };
}

export function joinReferences(instructions: string, references: string): string {
  return instructions + references;
}
