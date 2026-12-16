import assert from "node:assert/strict";
import { TEACHING_AGENT_TEMPLATES as T } from "./teaching-agent-templates";
import { applyTemplateToPrompt, findSelectedTemplateId } from "./template-selection";

const syllabus = T.find((t) => t.id === "syllabus-bot")!;
const exam = T.find((t) => t.id === "exam-prep")!;

// Placeholder prompt is replaced outright.
let p = applyTemplateToPrompt("Default text", syllabus, T, true);
assert.equal(findSelectedTemplateId(p, T), "syllabus-bot");
assert.ok(!p.includes("Default text"));

// No template yet: new one goes on top, teacher text kept.
p = applyTemplateToPrompt("Course: CSC111.\nBe kind.", syllabus, T);
assert.ok(p.startsWith("## Teaching template: Syllabus Bot"));
assert.ok(p.includes("Course: CSC111.\nBe kind."));

// Swapping keeps text before and after, and leaves exactly one template.
const withNotes = `Intro line.\n\n${syllabus.body.trim()}\n- My extra rule.\n\n## Notes\nKeep it short.\n`;
p = applyTemplateToPrompt(withNotes, exam, T);
assert.equal(findSelectedTemplateId(p, T), "exam-prep");
assert.equal(p.split("## Teaching template:").length - 1, 1);
assert.ok(p.startsWith("Intro line."));
assert.ok(p.includes("- My extra rule."), "text after an unedited template survives");
assert.ok(p.includes("## Notes\nKeep it short."));

// Edited template: removed up to the next heading.
const edited = `## Teaching template: Syllabus Bot\nMy own version.\n\n## Notes\nX\n`;
p = applyTemplateToPrompt(edited, exam, T);
assert.ok(!p.includes("My own version."));
assert.ok(p.includes("## Notes\nX"));
assert.equal(findSelectedTemplateId(p, T), "exam-prep");

// Glued heading from older inserts.
p = applyTemplateToPrompt(`objectives${syllabus.body.trim()}\n`, exam, T);
assert.ok(p.startsWith("objectives\n\n## Teaching template: Exam Preparation Bot"));

// Removing.
p = applyTemplateToPrompt(`A\n\n${exam.body.trim()}\n\nB\n`, null, T);
assert.equal(findSelectedTemplateId(p, T), null);
assert.equal(p, "A\n\nB\n");

console.log("template-selection selftest ok");
