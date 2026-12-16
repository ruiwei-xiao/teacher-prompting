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
