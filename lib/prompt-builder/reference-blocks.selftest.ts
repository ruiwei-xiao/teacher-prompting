import assert from "node:assert/strict";
import {
  joinReferences,
  listReferences,
  removeReference,
  splitReferences,
  wrapReference,
} from "./reference-blocks";

let p = "Be kind." + wrapReference("syllabus.pdf", "Midterm week 7.\n## Grading\n25%") + "\nAfter text.\n";
p += wrapReference("exam.txt", "Q1. Recursion");
let refs = listReferences(p);
assert.deepEqual(refs.map((r) => r.name), ["syllabus.pdf", "exam.txt"]);
assert.ok(refs[0].chars > 0);

let q = removeReference(p, 0);
assert.ok(!q.includes("Midterm week 7."));
assert.ok(!q.includes("## Grading"), "headings inside a file are removed with it");
assert.ok(q.includes("Be kind.") && q.includes("After text.") && q.includes("Q1. Recursion"));
assert.deepEqual(listReferences(q).map((r) => r.name), ["exam.txt"]);

// Legacy upload without end line runs to the end.
const legacy = "Intro\n\n### Reference (attached: old.txt)\n\nold content\n";
assert.equal(listReferences(legacy)[0].name, "old.txt");
assert.equal(removeReference(legacy, 0), "Intro\n");

console.log("reference-blocks selftest ok");

{
  const instr = "Background\nYou are a tutor.\n";
  const full = instr.replace(/\s+$/, "") + wrapReference("a.txt", "AAA") + wrapReference("b.txt", "BBB");
  const split = splitReferences(full);
  assert.equal(split.instructions, "Background\nYou are a tutor.");
  assert.equal(joinReferences(split.instructions, split.references), full, "round trip is exact");
  // Typing in the box keeps the references.
  const edited = joinReferences(split.instructions + " Be brief.", split.references);
  assert.deepEqual(listReferences(edited).map((r) => r.name), ["a.txt", "b.txt"]);
  assert.equal(splitReferences(edited).instructions, "Background\nYou are a tutor. Be brief.");
  // A reference in the middle (older prompts) moves to the end.
  const mid = `Top\n${wrapReference("m.txt", "MMM")}\nBottom\n`;
  const s2 = splitReferences(mid);
  assert.ok(!s2.instructions.includes("MMM") && s2.instructions.includes("Top") && s2.instructions.includes("Bottom"));
  assert.ok(s2.references.includes("MMM"));
  console.log("reference split selftest ok");
}
