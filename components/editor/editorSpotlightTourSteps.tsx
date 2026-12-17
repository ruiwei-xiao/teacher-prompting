import type { ReactNode } from "react";

/** Canonical spotlight step id (matches title/body/target switch cases). */
export type EditorSpotlightStepId = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type EditorSpotlightStepDef = {
  id: EditorSpotlightStepId;
  /**
   * When true, the step requires test cases, mark-pass, or all-pass publish
   * and is omitted while Assisted Authoring Mode is OFF (Requirements 5.1, 5.2).
   */
  assistedOnly: boolean;
};

/**
 * Full ON-mode tour definition. Indices in title/body/target resolvers use `id`.
 */
export const EDITOR_SPOTLIGHT_STEPS: readonly EditorSpotlightStepDef[] = [
  { id: 0, assistedOnly: false }, // Final prompt
  { id: 1, assistedOnly: false }, // Attachment
  { id: 2, assistedOnly: false }, // Template Library tab — teaching templates
  { id: 3, assistedOnly: true }, // Simulated learner chat
  { id: 4, assistedOnly: true }, // Case 1
  { id: 5, assistedOnly: true }, // Case 2
  { id: 6, assistedOnly: true }, // Chat panel — edit bubbles & update prompt
  { id: 7, assistedOnly: true }, // Apply current prompt
  { id: 8, assistedOnly: true }, // Add your own cases
  { id: 9, assistedOnly: true }, // Mark pass
  { id: 10, assistedOnly: true }, // Publish & share (all-pass)
] as const;

/** Full tour length when Assisted Authoring Mode is ON. */
export const EDITOR_SPOTLIGHT_STEP_COUNT = EDITOR_SPOTLIGHT_STEPS.length;

/**
 * Pure helper: while mode is OFF, drop assisted-only steps so the tour only
 * covers Final Prompt / settings-relevant guidance.
 */
export function filterSpotlightStepsForMode(
  steps: readonly EditorSpotlightStepDef[],
  assistedAuthoringMode: boolean
): EditorSpotlightStepDef[] {
  if (assistedAuthoringMode) {
    return steps.map((step) => ({ ...step }));
  }
  return steps.filter((step) => !step.assistedOnly).map((step) => ({ ...step }));
}

export const editorSpotlightTourStorageKey = (appId: string) =>
  `editorSpotlightTourV6:${appId}`;

export function editorSpotlightTourTitle(step: number): string {
  switch (step) {
    case 0:
      return "Final prompt — how the bot answers";
    case 1:
      return "Attachment (reference files)";
    case 2:
      return "Template Library";
    case 3:
      return "Simulated learner chat";
    case 4:
      return "Regular student";
    case 5:
      return "Edge case";
    case 6:
      return "Chat panel — edit bubbles & update prompt";
    case 7:
      return "Apply current prompt";
    case 8:
      return "Add test";
    case 9:
      return "Approve";
    case 10:
      return "Publish & share";
    default:
      return "";
  }
}

export function editorSpotlightTourBody(step: number): ReactNode {
  switch (step) {
    case 0:
      return (
        <>
          This is your <strong className="font-medium text-slate-800 dark:text-zinc-200">system prompt</strong>{" "}
          area: where you specify <strong className="font-medium text-slate-800 dark:text-zinc-200">how the bot should talk to students</strong>{" "}
          (role, steps, tone, and guardrails). When you create a new bot, it often starts from the{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">description you typed at setup</strong>—edit
          it here into a complete teaching prompt.
        </>
      );
    case 1:
      return (
        <>
          Use <strong className="font-medium text-slate-800 dark:text-zinc-200">Attachment</strong> to{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">attach reference files</strong>{" "}
          (PDFs, readings, rubrics, etc.). They are included as context so your prompt and previews stay aligned with your real materials.
        </>
      );
    case 2:
      return (
        <>
          The <strong className="font-medium text-slate-800 dark:text-zinc-200">Template Library</strong> tab is a{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">gallery of teaching templates</strong>:
          step 1 of 3. Pick one template as your starting point (you can switch later), then edit it in step 2 and test it in step 3.
        </>
      );
    case 3:
      return (
        <>
          This bright panel is an{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">AI-simulated conversation</strong> between a
          practice student and your bot. It appears after you click Run on a test student; it is not real student data.
        </>
      );
    case 4:
      return (
        <>
          The <strong className="font-medium text-slate-800 dark:text-zinc-200">Regular student</strong> follows hints, asks ordinary
          questions and uses the bot the way you intend in a normal lesson. Click <strong className="font-medium text-slate-800 dark:text-zinc-200">Run</strong> to simulate them.
        </>
      );
    case 5:
      return (
        <>
          <strong className="font-medium text-slate-800 dark:text-zinc-200">Edge case</strong> is a harder student—for example a student who{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">keeps asking for the final answer</strong>,
          pushes back, or holds a misconception. Use it to stress-test your prompt.
        </>
      );
    case 6:
      return (
        <>
          This whole <strong className="font-medium text-slate-800 dark:text-zinc-200">chat panel</strong> is where you
          refine turns: use <strong className="font-medium text-slate-800 dark:text-zinc-200">Edit bubble</strong> on a
          learner message to change what the simulated student said, then save and run{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">Update prompt</strong> below the thread.
          That updates the <strong className="font-medium text-slate-800 dark:text-zinc-200">system prompt</strong> on
          the left to match your edited conversation. The next step shows{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">Apply current prompt</strong> to refresh
          previews.
        </>
      );
    case 7:
      return (
        <>
          Click <strong className="font-medium text-slate-800 dark:text-zinc-200">Apply current prompt</strong> (this
          button) after your system prompt has changed—whether from manual edits or from bubble edits plus{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">Update prompt</strong>. It clears the old
          test chats; click <strong className="font-medium text-slate-800 dark:text-zinc-200">Run</strong> on each student again to check the new version.
        </>
      );
    case 8:
      return (
        <>
          Use <strong className="font-medium text-slate-800 dark:text-zinc-200">Add test</strong> to describe another kind of
          student, for example one who only writes in Spanish, then click Run.
        </>
      );
    case 9:
      return (
        <>
          When a test chat looks good, press{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">Approve</strong>. Press again to{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">toggle off</strong> if you change your mind.
        </>
      );
    case 10:
      return (
        <>
          <strong className="font-medium text-slate-800 dark:text-zinc-200">Publish</strong> only works when{" "}
          <strong className="font-medium text-slate-800 dark:text-zinc-200">every</strong> test case is marked pass.
          <strong className="font-medium text-slate-800 dark:text-zinc-200"> Share</strong> stays disabled until the bot
          is published; after publishing you can copy share links.
        </>
      );
    default:
      return null;
  }
}
