/**
 * Upgrades prompts saved before templates had fill-ins: an unedited old
 * template block is replaced by the current one (with its [fill-ins]), and
 * the create form's old placeholder line is dropped.
 */
import { DEFAULT_BOT_DESCRIPTION } from "@/lib/app-store/default-description";
import { TEACHING_AGENT_TEMPLATES } from "./teaching-agent-templates";

/** [old wording, current wording] per template, as changed in Dec 2026. */
const FILL_IN_EDITS: Record<string, [string, string][]> = {
  "syllabus-bot": [
    ["for this course. Answer students'", "for [course code and name]. Answer students'"],
    [
      "suggest asking the instructor or TA. Never guess",
      "suggest asking the instructor or TA at [contact email or office hours]. Never guess",
    ],
  ],
  "exam-prep": [
    [
      "for this course. Help students get ready using the attached exam topics, past questions or course notes.\n",
      "for [course code and name]. Help students get ready using the attached exam topics, past questions or course notes.\n\nThe exam is [exam name and date] and covers [topics or chapters].\n",
    ],
  ],
  "instructional-design": [
    [
      "Help the instructor plan a lesson, unit or course with",
      "Help the instructor plan [course, unit or lesson] with",
    ],
  ],
  "music-staff": [
    ["You are a **music staff coach**. Use", "You are a **music staff coach** for [students' level, e.g. beginner piano]. Use"],
  ],
  "dyslexia-support": [
    ["for **students with dyslexia**. Prioritize", "for **students with dyslexia** in [grade level and subject]. Prioritize"],
  ],
};

function legacyBody(body: string, edits: [string, string][]): string {
  return edits.reduce((text, [old, current]) => text.replace(current, old), body);
}

export function upgradeLegacyPrompt(prompt: string): string {
  let next = prompt;
  for (const template of TEACHING_AGENT_TEMPLATES) {
    const edits = FILL_IN_EDITS[template.id];
    if (!edits) continue;
    // Compare without the trailing blank lines, which vary once saved.
    const old = legacyBody(template.body, edits).trimEnd();
    if (next.includes(old)) next = next.replace(old, template.body.trimEnd());
  }
  const lines = next.split("\n");
  const kept = lines.filter((line) => line.trim() !== DEFAULT_BOT_DESCRIPTION);
  if (kept.length !== lines.length) {
    next = kept.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  }
  return next;
}
