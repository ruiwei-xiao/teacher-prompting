import assert from "node:assert/strict";
import { upgradeLegacyPrompt } from "./legacy-prompt";
import { TEACHING_AGENT_TEMPLATES } from "./teaching-agent-templates";
import { listFillIns } from "./fill-ins";

const syllabus = TEACHING_AGENT_TEMPLATES.find((t) => t.id === "syllabus-bot")!;
const oldSyllabus = syllabus.body
  .replace("for [course code and name]. Answer", "for this course. Answer")
  .replace(" at [contact email or office hours]. Never", ". Never");
assert.ok(!oldSyllabus.includes("["));

const saved = `${oldSyllabus}\n\nSupport for course learning objectives\n`;
const upgraded = upgradeLegacyPrompt(saved);
assert.equal(listFillIns(upgraded).length, 2);
assert.ok(!upgraded.includes("Support for course learning objectives"));

// Edited text is left alone; already-current text is unchanged.
const edited = oldSyllabus.replace("Keep answers short", "Keep answers very short");
assert.equal(upgradeLegacyPrompt(edited), edited);
assert.equal(upgradeLegacyPrompt(syllabus.body), syllabus.body);
console.log("legacy-prompt selftest ok");
