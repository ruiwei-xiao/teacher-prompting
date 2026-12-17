'use client';

import { promptSeedFromDescription } from '@/lib/app-store/default-description';
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type ReactNode,
} from 'react';
import type { CSSProperties, RefObject } from 'react';
import ChatMessageBody from '@/components/chat/ChatMessageBody';
import SyllabusCiteMini, { SyllabusCiteDemo } from '@/components/references/SyllabusCiteMini';
import DyslexiaReadMini, { DyslexiaReadDemo } from '@/components/references/DyslexiaReadMini';
import DesignChecklistMini, { DesignChecklistDemo } from '@/components/references/DesignChecklistMini';
import { useParams } from 'next/navigation';
import type { PromptBuilderState } from '@/lib/app-store/types';
import { useLivePrompt, type LivePromptPeer, type LivePromptStatus } from './useLivePrompt';
import RichPromptEditor from './RichPromptEditor';
import { listFillIns } from '@/lib/prompt-builder/fill-ins';
import { upgradeLegacyPrompt } from '@/lib/prompt-builder/legacy-prompt';
import {
  readLegacyBuilderState,
  readStoredPrompt,
  saveStoredPrompt,
} from '@/lib/prompt-storage/client';
import { stripTestCaseStudentsFromPrompt } from '@/lib/test-case-students';
import {
  buildTeacherPromptAttachmentBlock,
  buildLinkReferenceBlock,
  TEACHER_PROMPT_ATTACHMENT_ACCEPT,
} from '@/lib/chat-input/client';
import {
  TEACHING_AGENT_TEMPLATES,
  VISIBLE_TEACHING_AGENT_TEMPLATES,
  type TeachingAgentTemplate,
} from '@/lib/prompt-builder/teaching-agent-templates';
import {
  joinReferences,
  listReferences,
  removeReference,
  splitReferences,
  wrapReference,
} from '@/lib/prompt-builder/reference-blocks';
import {
  applyTemplateToPrompt,
  findSelectedTemplateId,
} from '@/lib/prompt-builder/template-selection';
import {
  readOwnerAppRecord,
  readResponseError,
  type OwnerPatchSettlement,
} from '@/components/editor/publish-state';
import {
  applyExternalPromptBeforeSave,
  autosaveIsCurrent,
  createAutosaveGate,
  isAbortError,
  openAutosave,
  promptTextMatchesStored,
} from '@/components/editor/version-history';
import {
  DEFAULT_INSTRUCTION_PROMPT as DEFAULT_PROMPT,
  isDefaultInstructionPrompt,
} from '@/lib/prompt-defaults';

export type InstructionDocTab = 'prompt' | 'templates' | 'testing';

const INSTRUCTION_DOC_TABS: { id: InstructionDocTab; label: string; hint: string }[] = [
  {
    id: 'templates',
    label: 'Template Library',
    hint: 'Pick one teaching template as the starting point. You can switch it later.',
  },
  {
    id: 'prompt',
    label: 'Prompt',
    hint: 'Write the instructions your bot follows, and upload reference files such as your syllabus or exam scope.',
  },
  {
    id: 'testing',
    label: 'Testing',
    hint: 'Click Run to let a simulated student chat with your bot. Read the chat on the right, then Approve it.',
  },
];

export type InstructionDocPromptController = {
  applyServerPrompt: (text: string) => void;
};

type PromptFeedbackChangedBlock = {
  heading: string;
};

type PromptFeedbackEventDetail = {
  updatedPrompt?: string;
  changedBlocks?: PromptFeedbackChangedBlock[];
  summary?: string;
};

type PromptDiffLine = {
  kind: 'added' | 'removed' | 'unchanged';
  text: string;
};

type PromptUpdateBroadcastOptions = {
  applyToAllTestCases?: boolean;
};

function normalizeText(value: string) {
  return value.replace(/\r\n/g, '\n');
}

function stripMarkdown(text: string) {
  return normalizeText(text)
    .replace(/```[\s\S]*?```/g, (block) =>
      block
        .replace(/```[\w-]*\n?/g, '')
        .replace(/```/g, '')
        .trim()
    )
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1: $2')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function savePromptText(text: string, appId?: string, options?: PromptUpdateBroadcastOptions) {
  if (typeof window === 'undefined') return;

  saveStoredPrompt(text, appId);
  window.dispatchEvent(
    new CustomEvent('instruction-doc-updated', {
      detail: {
        appId,
        applyToAllTestCases: Boolean(options?.applyToAllTestCases),
        promptText: text,
        markdown: text,
      },
    })
  );
}

function buildPlainPromptFromBuilder(state?: Partial<PromptBuilderState> | null) {
  if (!state) return '';

  const learningObjective = stripMarkdown(
    state.learningObjectivePrompt?.trim() || state.learningObjective?.trim() || ''
  );
  const learnerProfile = stripMarkdown(
    state.learnerProfilePrompt?.trim() ||
      [
        state.gradeLevel ? `Grade level: ${state.gradeLevel}` : '',
        state.language ? `Language: ${state.language}` : '',
        state.learnerNotes?.trim()
          ? `Additional learner notes: ${state.learnerNotes.trim()}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
  );
  const materials = stripMarkdown(
    state.exercisePrompt?.trim() ||
      [
        state.uploadedExerciseName?.trim()
          ? `Reference material name: ${state.uploadedExerciseName.trim()}`
          : '',
        state.uploadedExerciseText?.trim() || '',
      ]
        .filter(Boolean)
        .join('\n\n')
  );
  const templateSelection = stripMarkdown(
    [
      state.selectedTemplate?.trim()
        ? `Selected teaching template: ${state.selectedTemplate.trim()}`
        : '',
      state.templatePrompt?.trim() ? state.templatePrompt.trim() : '',
    ]
      .filter(Boolean)
      .join('\n\n')
  );

  const sections = [
    learningObjective ? `Learning objective\n${learningObjective}` : '',
    learnerProfile ? `Learner profile\n${learnerProfile}` : '',
    materials ? `Reference materials\n${materials}` : '',
    templateSelection ? `Template selection\n${templateSelection}` : '',
  ].filter(Boolean);

  if (!sections.length) return '';

  return [
    ...sections,
    'Final instruction\nUse the information above to guide the teaching agent. Keep responses aligned with the learning goal, adapt to the learner profile, reuse the provided materials when helpful, and follow the chosen teaching approach.',
  ].join('\n\n');
}

function buildPromptDiff(beforePrompt: string, afterPrompt: string): PromptDiffLine[] {
  const beforeLines = normalizeText(beforePrompt).split('\n');
  const afterLines = normalizeText(afterPrompt).split('\n');
  const dp = Array.from({ length: beforeLines.length + 1 }, () =>
    Array(afterLines.length + 1).fill(0)
  );

  for (let i = beforeLines.length - 1; i >= 0; i -= 1) {
    for (let j = afterLines.length - 1; j >= 0; j -= 1) {
      dp[i][j] =
        beforeLines[i] === afterLines[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const diff: PromptDiffLine[] = [];
  let i = 0;
  let j = 0;

  while (i < beforeLines.length && j < afterLines.length) {
    if (beforeLines[i] === afterLines[j]) {
      diff.push({ kind: 'unchanged', text: beforeLines[i] });
      i += 1;
      j += 1;
      continue;
    }

    if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ kind: 'removed', text: beforeLines[i] });
      i += 1;
    } else {
      diff.push({ kind: 'added', text: afterLines[j] });
      j += 1;
    }
  }

  while (i < beforeLines.length) {
    diff.push({ kind: 'removed', text: beforeLines[i] });
    i += 1;
  }

  while (j < afterLines.length) {
    diff.push({ kind: 'added', text: afterLines[j] });
    j += 1;
  }

  const changedIndexes = diff
    .map((line, index) => (line.kind === 'unchanged' ? -1 : index))
    .filter((index) => index >= 0);
  if (!changedIndexes.length) return [];

  const visible = new Set<number>();
  changedIndexes.forEach((index) => {
    for (
      let cursor = Math.max(0, index - 1);
      cursor <= Math.min(diff.length - 1, index + 1);
      cursor += 1
    ) {
      visible.add(cursor);
    }
  });

  const compact: PromptDiffLine[] = [];
  for (let index = 0; index < diff.length; index += 1) {
    if (visible.has(index)) {
      compact.push(diff[index]);
      continue;
    }

    const previous = compact[compact.length - 1];
    if (!previous || previous.text !== '...') {
      compact.push({ kind: 'unchanged', text: '...' });
    }
  }

  return compact;
}

function ToolbarIconFrame({
  children,
  compact,
  inline,
}: {
  children: ReactNode;
  compact?: boolean;
  /** When set with `compact`, drop bottom margin for horizontal toolbar buttons. */
  inline?: boolean;
}) {
  if (compact) {
    return (
      <div
        className={[
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-zinc-800',
          inline ? '' : 'mb-1.5',
        ].join(' ')}
      >
        <span className="text-slate-600 dark:text-zinc-300 [&>svg]:h-[18px] [&>svg]:w-[18px]">
          {children}
        </span>
      </div>
    );
  }
  return (
    <div className="mb-2.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 dark:bg-zinc-800">
      <span className="text-slate-600 dark:text-zinc-300">{children}</span>
    </div>
  );
}

function IconBranchTemplate() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[22px] w-[22px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <circle cx="12" cy="5.5" r="2.5" fill="currentColor" stroke="none" />
      <path d="M12 8v4M12 12H8.5M12 12h3.5" />
      <path d="M8.5 12v2.5a2 2 0 0 0 2 2M15.5 12v2.5a2 2 0 0 1-2 2" />
      <circle cx="8" cy="19" r="2" fill="currentColor" stroke="none" />
      <circle cx="16" cy="19" r="2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function IconAttachmentFile() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[22px] w-[22px]"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="9" y1="15" x2="15" y2="15" />
      <line x1="9" y1="11" x2="13" y2="11" />
    </svg>
  );
}

export default function InstructionDoc({
  appId: appIdProp,
  readOnly = false,
  initialBuilderState,
  initialPrompt,
  spotlightPromptRef,
  spotlightAttachmentRef,
  spotlightAgentRef,
  spotlightApplyPromptRef,
  onOwnerPatchSettled,
  promptControllerRef,
  externalPromptRevision = null,
  externalPrompt = null,
  activeTab = 'prompt',
  onTabChange,
  testingPanel,
  onInitialTemplateState,
}: {
  appId?: string;
  readOnly?: boolean;
  initialBuilderState?: PromptBuilderState | null;
  initialPrompt?: string;
  spotlightPromptRef?: RefObject<HTMLDivElement | null>;
  spotlightAttachmentRef?: RefObject<HTMLButtonElement | null>;
  spotlightAgentRef?: RefObject<HTMLButtonElement | null>;
  spotlightApplyPromptRef?: RefObject<HTMLButtonElement | null>;
  onOwnerPatchSettled?: (result: OwnerPatchSettlement) => void;
  promptControllerRef?: RefObject<InstructionDocPromptController | null>;
  externalPromptRevision?: number | null;
  externalPrompt?: string | null;
  // When onTabChange is given (and not read-only), the panel shows
  // Template Library / Prompt / Testing tabs instead of the single prompt view.
  activeTab?: InstructionDocTab;
  onTabChange?: (tab: InstructionDocTab) => void;
  testingPanel?: ReactNode;
  /** Called once after the prompt loads: whether it already has a template. */
  onInitialTemplateState?: (hasTemplate: boolean) => void;
}) {
  const tabsEnabled = Boolean(onTabChange) && !readOnly;
  const params = useParams<{ appId: string }>();
  const appId = appIdProp || params?.appId || '';
  const [value, setValue] = useState<string>(DEFAULT_PROMPT);
  const [hydrated, setHydrated] = useState(false);
  const [templateUndo, setTemplateUndo] = useState<{ prompt: string; message: string } | null>(null);
  const [previewTemplate, setPreviewTemplate] = useState<TeachingAgentTemplate | null>(null);
  const initialTemplateReportedRef = useRef(false);
  const onInitialTemplateStateRef = useRef(onInitialTemplateState);
  onInitialTemplateStateRef.current = onInitialTemplateState;
  const [highlightPrompt, setHighlightPrompt] = useState(false);
  const [diffPreviewLines, setDiffPreviewLines] = useState<PromptDiffLine[]>([]);
  const [diffSummary, setDiffSummary] = useState('');
  const valueRef = useRef<string>(DEFAULT_PROMPT);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [attachError, setAttachError] = useState('');
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [promptDropActive, setPromptDropActive] = useState(false);
  const promptDropZoneRef = useRef<HTMLDivElement | null>(null);
  const onOwnerPatchSettledRef = useRef(onOwnerPatchSettled);
  const autosaveAbortRef = useRef<AbortController | null>(null);
  const autosaveGateRef = useRef(createAutosaveGate());
  const persistedPromptRef = useRef<string | null>(null);
  const promptEpochRef = useRef(0);
  const appliedExternalRevisionRef = useRef<number | null>(null);
  const [sharing, setSharing] = useState<{ shared: boolean; live: boolean }>({
    shared: false,
    live: false,
  });
  const [serverPromptSnapshot, setServerPromptSnapshot] = useState<string | null>(null);
  const remoteTextRef = useRef<string | null>(null);
  const handleRemoteText = useCallback(
    (text: string) => {
      remoteTextRef.current = text;
      valueRef.current = text;
      setValue(text);
      setDiffPreviewLines([]);
      setDiffSummary('');
      savePromptText(text, appId);
    },
    [appId]
  );
  const livePrompt = useLivePrompt({
    appId,
    enabled: sharing.live && hydrated && !readOnly,
    value,
    serverPrompt: serverPromptSnapshot,
    textareaRef,
    onRemoteText: handleRemoteText,
  });

  useEffect(() => {
    onOwnerPatchSettledRef.current = onOwnerPatchSettled;
  }, [onOwnerPatchSettled]);

  const applyServerPrompt = useCallback(
    (text: string) => {
      const normalized = normalizeText(text);
      autosaveAbortRef.current?.abort();
      autosaveAbortRef.current = null;
      autosaveGateRef.current = applyExternalPromptBeforeSave(
        autosaveGateRef.current,
        normalized
      );
      persistedPromptRef.current = normalized;
      promptEpochRef.current += 1;
      valueRef.current = normalized;
      setValue(normalized);
      setHydrated(true);
      savePromptText(normalized, appId);
    },
    [appId]
  );

  useEffect(() => {
    if (!promptControllerRef) return;
    promptControllerRef.current = { applyServerPrompt };
    return () => {
      promptControllerRef.current = null;
    };
  }, [applyServerPrompt, promptControllerRef]);

  const insertIntoPrompt = useCallback(
    (insertion: string) => {
      if (readOnly || !insertion) return;
      setAttachError('');
      const ta = textareaRef.current;
      const cur = valueRef.current;
      if (!ta) {
        const spacer = cur.trim() ? '\n\n' : '';
        const next = `${cur}${spacer}${insertion}`;
        valueRef.current = next;
        setValue(next);
        setDiffPreviewLines([]);
        setDiffSummary('');
        savePromptText(next, appId);
        return;
      }
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      // In the step layout the box shows the prompt without reference files.
      const split = tabsEnabled ? splitReferences(cur) : { instructions: cur, references: '' };
      const shown = split.instructions;
      const before = shown.slice(0, start);
      // Keep inserted blocks on their own paragraph.
      const separator = before && !before.endsWith('\n') ? '\n\n' : '';
      const block = separator + insertion;
      const next = joinReferences(before + block + shown.slice(end), split.references);
      valueRef.current = next;
      setValue(next);
      setDiffPreviewLines([]);
      setDiffSummary('');
      savePromptText(next, appId);
      const caret = start + block.length;
      queueMicrotask(() => {
        ta.focus();
        ta.setSelectionRange(caret, caret);
      });
    },
    [appId, readOnly, tabsEnabled]
  );

  const selectedTemplateId = useMemo(
    () => findSelectedTemplateId(value, TEACHING_AGENT_TEMPLATES),
    [value]
  );
  const selectedTemplate = TEACHING_AGENT_TEMPLATES.find((t) => t.id === selectedTemplateId) ?? null;
  const references = useMemo(() => listReferences(value), [value]);
  // The formatted editor is used in the step layout. A live shared session
  // keeps the plain textarea, which the live sync is built on.
  const richPrompt = tabsEnabled && !sharing.live;
  const missingFile =
    tabsEnabled && !references.length ? selectedTemplate?.needsFile ?? '' : '';
  const fillIns = useMemo(
    () => (richPrompt ? listFillIns(splitReferences(value).instructions) : []),
    [richPrompt, value]
  );
  const onInstructionsChange = useCallback(
    (text: string) => {
      const nextValue = tabsEnabled
        ? joinReferences(text, splitReferences(valueRef.current).references)
        : text;
      valueRef.current = nextValue;
      setValue(nextValue);
      setDiffPreviewLines([]);
      setDiffSummary('');
      savePromptText(nextValue, appId);
    },
    [appId, tabsEnabled]
  );
  const [attaching, setAttaching] = useState(false);

  useEffect(() => {
    if (!hydrated || initialTemplateReportedRef.current) return;
    initialTemplateReportedRef.current = true;
    onInitialTemplateStateRef.current?.(Boolean(selectedTemplateId));
  }, [hydrated, selectedTemplateId]);

  const replacePromptText = useCallback(
    (next: string) => {
      valueRef.current = next;
      setValue(next);
      setDiffPreviewLines([]);
      setDiffSummary('');
      savePromptText(next, appId);
    },
    [appId]
  );

  const chooseTemplate = useCallback(
    (template: TeachingAgentTemplate | null) => {
      if (readOnly) return;
      const current = valueRef.current;
      const currentId = findSelectedTemplateId(current, TEACHING_AGENT_TEMPLATES);
      if (template && template.id === currentId) return;
      const placeholder = !current.trim() || isDefaultInstructionPrompt(current);
      const next = applyTemplateToPrompt(current, template, TEACHING_AGENT_TEMPLATES, placeholder);
      if (next === current) return;
      replacePromptText(next);
      const previous = TEACHING_AGENT_TEMPLATES.find((t) => t.id === currentId);
      setTemplateUndo({
        prompt: current,
        message: template
          ? previous
            ? `Switched from ${previous.label} to ${template.label}.`
            : `Added ${template.label} to your prompt.`
          : `Removed ${previous?.label ?? 'the template'} from your prompt.`,
      });
    },
    [readOnly, replacePromptText]
  );

  const promptHint = useMemo(
    () =>
      readOnly
        ? 'Read-only shared project view.'
        : 'Edit the final prompt.',
    [readOnly]
  );

  const applyPrompt = useCallback(
    (nextPrompt: string) => {
      // Prompts saved before templates had fill-ins get them now.
      const normalized = normalizeText(readOnly ? nextPrompt : upgradeLegacyPrompt(nextPrompt));
      valueRef.current = normalized;
      setValue(normalized);
      if (!readOnly) {
        savePromptText(normalized, appId);
      }
    },
    [appId, readOnly]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let cancelled = false;
    const epoch = promptEpochRef.current;

    const stillCurrent = () => !cancelled && promptEpochRef.current === epoch;

    async function hydratePrompt() {
      if (readOnly) {
        const raw =
          initialPrompt?.trim() ||
          buildPlainPromptFromBuilder(initialBuilderState) ||
          DEFAULT_PROMPT;
        const nextPrompt =
          stripTestCaseStudentsFromPrompt(raw).trim() || DEFAULT_PROMPT;
        if (stillCurrent()) {
          setValue(normalizeText(nextPrompt));
          setHydrated(true);
        }
        return;
      }

      const storedPrompt = readStoredPrompt(appId);
      const storedStripped =
        stripTestCaseStudentsFromPrompt(storedPrompt).trim() || '';
      const storedIsOnlyDefaultTemplate =
        !!storedStripped &&
        (isDefaultInstructionPrompt(storedPrompt) ||
          isDefaultInstructionPrompt(storedStripped));
      let useStoredPrompt = Boolean(storedStripped && !storedIsOnlyDefaultTemplate);

      let serverPrompt: string | null = null;
      let serverFallback = '';
      let serverBuilder: PromptBuilderState | null = null;
      if (appId) {
        try {
          const res = await fetch(`/api/apps/${appId}`);
          const body = await res.json();
          if (stillCurrent() && res.ok && body?.app) {
            if (typeof body.app.systemPrompt === 'string') {
              serverPrompt = body.app.systemPrompt;
            }
            serverFallback =
              promptSeedFromDescription(body.app.description);
            if (body.app.builderState && typeof body.app.builderState === 'object') {
              serverBuilder = body.app.builderState as PromptBuilderState;
            }
            const sharedInfo = body.sharing as { shared?: boolean; live?: boolean } | undefined;
            if (sharedInfo?.shared) {
              // Others edit this bot too: the saved prompt beats this browser's copy.
              if (serverPrompt?.trim()) useStoredPrompt = false;
              setSharing({ shared: true, live: Boolean(sharedInfo.live) });
              setServerPromptSnapshot(serverPrompt);
            }
          }
        } catch {}
      }
      if (!stillCurrent()) return;
      if (serverPrompt !== null) {
        persistedPromptRef.current = serverPrompt;
      }

      if (useStoredPrompt) {
        applyPrompt(storedStripped || DEFAULT_PROMPT);
        setHydrated(true);
        return;
      }

      if (serverPrompt !== null || serverFallback) {
        const raw =
          (serverPrompt ?? '').trim() ||
          serverFallback ||
          buildPlainPromptFromBuilder(serverBuilder || initialBuilderState) ||
          DEFAULT_PROMPT;
        const nextPrompt = stripTestCaseStudentsFromPrompt(raw).trim() || DEFAULT_PROMPT;
        applyPrompt(nextPrompt);
        setHydrated(true);
        return;
      }

      const legacyBuilder = readLegacyBuilderState(appId) as Partial<PromptBuilderState> | null;
      if (legacyBuilder) {
        const raw = buildPlainPromptFromBuilder(legacyBuilder) || DEFAULT_PROMPT;
        const nextPrompt = stripTestCaseStudentsFromPrompt(raw).trim() || DEFAULT_PROMPT;
        if (stillCurrent()) {
          applyPrompt(nextPrompt);
          setHydrated(true);
        }
        return;
      }

      if (stillCurrent()) {
        applyPrompt(DEFAULT_PROMPT);
        setHydrated(true);
      }
    }

    void hydratePrompt();

    return () => {
      cancelled = true;
    };
  }, [appId, applyPrompt, initialBuilderState, initialPrompt, readOnly]);

  useEffect(() => {
    if (readOnly) return;

    const onPromptFeedback = (event: Event) => {
      const customEvent = event as CustomEvent<PromptFeedbackEventDetail>;
      const updatedPrompt = customEvent.detail?.updatedPrompt?.trim();
      if (!updatedPrompt) return;

      setDiffPreviewLines(buildPromptDiff(valueRef.current, updatedPrompt));
      setDiffSummary(customEvent.detail?.summary || '');
      setHighlightPrompt(true);
      applyPrompt(updatedPrompt);
    };

    window.addEventListener('prompt-feedback-applied', onPromptFeedback);
    return () => {
      window.removeEventListener('prompt-feedback-applied', onPromptFeedback);
    };
  }, [applyPrompt, readOnly]);

  useEffect(() => {
    if (!highlightPrompt) return;
    const timer = window.setTimeout(() => setHighlightPrompt(false), 5000);
    return () => window.clearTimeout(timer);
  }, [highlightPrompt]);

  useEffect(() => {
    if (!templateModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTemplateModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [templateModalOpen]);

  const onTeacherAttachFiles = useCallback(
    async (files: FileList | null) => {
      if (readOnly || !files?.length) return;
      const list = Array.from(files);
      const input = fileInputRef.current;
      if (input) input.value = '';
      setAttachError('');
      setAttaching(true);
      try {
        for (const file of list) {
          const block = await buildTeacherPromptAttachmentBlock(file, { appId });
          if (tabsEnabled) {
            // Keep reference files below the teacher's instructions.
            replacePromptText(
              `${valueRef.current.replace(/\s+$/, '')}${wrapReference(file.name, block)}`
            );
          } else {
            insertIntoPrompt(wrapReference(file.name, block));
          }
        }
      } catch (err) {
        setAttachError(err instanceof Error ? err.message : 'Could not read that file.');
      } finally {
        setAttaching(false);
      }
    },
    [appId, insertIntoPrompt, readOnly, replacePromptText, tabsEnabled]
  );

  const onTeacherAddLink = useCallback(
    async (url: string): Promise<boolean> => {
      if (readOnly || !appId || !url.trim()) return false;
      setAttachError('');
      setAttaching(true);
      try {
        const { name, block } = await buildLinkReferenceBlock(url.trim(), appId);
        replacePromptText(`${valueRef.current.replace(/\s+$/, '')}${wrapReference(name, block)}`);
        return true;
      } catch (err) {
        setAttachError(err instanceof Error ? err.message : "Couldn't read that link.");
        return false;
      } finally {
        setAttaching(false);
      }
    },
    [appId, readOnly, replacePromptText]
  );

  const { promptFileDragProps, promptFileDropRelayProps } = useMemo(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer.types).includes('Files');

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      setPromptDropActive(false);
      void onTeacherAttachFiles(e.dataTransfer.files);
    };

    return {
      promptFileDragProps: {
        onDragEnter: (e: DragEvent) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setPromptDropActive(true);
        },
        onDragLeave: (e: DragEvent) => {
          const related = e.relatedTarget as Node | null;
          if (related && promptDropZoneRef.current?.contains(related)) return;
          setPromptDropActive(false);
        },
        onDragOver,
        onDrop,
      },
      promptFileDropRelayProps: { onDragOver, onDrop },
    };
  }, [onTeacherAttachFiles]);

  useEffect(() => {
    if (readOnly) return;
    if (externalPromptRevision == null || externalPrompt == null) return;
    if (appliedExternalRevisionRef.current === externalPromptRevision) return;
    appliedExternalRevisionRef.current = externalPromptRevision;
    applyServerPrompt(externalPrompt);
  }, [applyServerPrompt, externalPrompt, externalPromptRevision, readOnly]);

  useEffect(() => {
    if (readOnly) return;
    if (!hydrated || !appId) return;
    if (remoteTextRef.current !== null && value === remoteTextRef.current) {
      // A collaborator typed this; their editor saves it.
      persistedPromptRef.current = value;
      return;
    }

    const opened = openAutosave(autosaveGateRef.current, value);
    autosaveGateRef.current = opened.gate;
    const requestId = opened.requestId;
    const controller = new AbortController();
    autosaveAbortRef.current = controller;
    const savedPrompt = value;
    const timer = window.setTimeout(() => {
      if (!autosaveIsCurrent(autosaveGateRef.current, requestId)) return;
      if (controller.signal.aborted) return;
      const persisted = persistedPromptRef.current;
      if (persisted !== null && promptTextMatchesStored(persisted, savedPrompt)) return;
      void (async () => {
        try {
          const res = await fetch(`/api/apps/${appId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemPrompt: savedPrompt,
            }),
            signal: controller.signal,
          });
          const body: unknown = await res.json().catch(() => null);
          if (!autosaveIsCurrent(autosaveGateRef.current, requestId)) return;
          const ownerApp = readOwnerAppRecord(body);
          if (!res.ok || !ownerApp) {
            onOwnerPatchSettledRef.current?.({
              ok: false,
              error: readResponseError(body, 'Failed to update app settings'),
            });
            return;
          }
          persistedPromptRef.current = savedPrompt;
          onOwnerPatchSettledRef.current?.({
            ok: true,
            latestVersionId: ownerApp.latestVersionId,
            publishedVersionId: ownerApp.publishedVersionId,
          });
        } catch (error: unknown) {
          if (isAbortError(error) || controller.signal.aborted) return;
          if (!autosaveIsCurrent(autosaveGateRef.current, requestId)) return;
          onOwnerPatchSettledRef.current?.({
            ok: false,
            error: 'Failed to update app settings',
          });
        }
      })();
    }, 600);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [appId, hydrated, readOnly, value]);

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {tabsEnabled ? (
        <div className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-4 pt-2 dark:border-zinc-800 dark:bg-zinc-950">
          <div className="relative flex items-center justify-center gap-3">
            <ol role="tablist" aria-label="Bot setup steps" className="flex items-center gap-2 py-1.5">
              {INSTRUCTION_DOC_TABS.map((tab, index) => {
                const selected = activeTab === tab.id;
                const done = tab.id === 'templates' && Boolean(selectedTemplateId) && !selected;
                return (
                  <li key={tab.id} className="flex items-center gap-2">
                    {index > 0 && (
                      <span aria-hidden className="relative h-px w-10 overflow-hidden sm:w-16 bg-slate-200 dark:bg-zinc-800">
                        <span
                          className={[
                            'absolute inset-0 origin-left bg-slate-400 transition-transform duration-300 ease-[var(--ease-out)] dark:bg-zinc-500',
                            INSTRUCTION_DOC_TABS.findIndex((t) => t.id === activeTab) >= index ? 'scale-x-100' : 'scale-x-0',
                          ].join(' ')}
                        />
                      </span>
                    )}
                    <button
                      ref={tab.id === 'templates' ? spotlightAgentRef : undefined}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      aria-label={`Step ${index + 1}: ${tab.label}`}
                      onClick={() => onTabChange?.(tab.id)}
                      className={[
                        'flex items-center gap-2 whitespace-nowrap rounded-full py-1 pl-1 pr-3.5 text-sm font-medium transition-colors',
                        selected
                          ? 'bg-white text-slate-900 ring-1 ring-slate-300 dark:bg-zinc-900 dark:text-zinc-50 dark:ring-zinc-700'
                          : 'text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200',
                      ].join(' ')}
                    >
                      <span
                        className={[
                          'flex h-6 w-6 items-center justify-center rounded-full transition-colors duration-200',
                          selected
                            ? 'bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : done
                              ? 'bg-sky-600 text-white'
                              : 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300',
                        ].join(' ')}
                      >
                        <StepIcon id={tab.id} />
                      </span>
                      {tab.label}
                    </button>
                  </li>
                );
              })}
            </ol>
            <div className="absolute right-0 top-1/2 flex shrink-0 -translate-y-1/2 items-center gap-3">
              <LivePresence
                status={livePrompt.status}
                peers={livePrompt.peers}
                shared={sharing.shared}
              />
            </div>
          </div>
        </div>
      ) : (
      <div className="shrink-0 border-b border-slate-200 bg-slate-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-200">
              Final Prompt
            </span>
            <span className="text-sm text-slate-600 dark:text-zinc-300">{promptHint}</span>
          </div>
        </div>
        {!readOnly && (
          <p className="text-[11px] leading-snug text-slate-500 dark:text-zinc-400">
            The first time you open an app, a guided spotlight walks the Final Prompt, attachments, templates, then the
            test suite on the right. Tests always use the prompt as written here; editing it clears earlier
            test runs so you can run them again.
          </p>
        )}
      </div>
      )}
      {tabsEnabled && (
        <p className="shrink-0 border-b border-slate-200 px-4 py-2 text-[11px] leading-snug text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
          <span key={activeTab} className="anim-fade block">
            {INSTRUCTION_DOC_TABS.find((tab) => tab.id === activeTab)?.hint}
          </span>
        </p>
      )}

      <div
        className={[
          'min-h-0 flex-1 flex-col overflow-hidden',
          tabsEnabled && activeTab !== 'prompt' ? 'hidden' : 'flex',
          tabsEnabled ? 'anim-fade' : '',
        ].join(' ')}
      >
        <div
          className={[
            'flex min-h-0 flex-1 flex-col overflow-hidden px-6 pb-4 pt-4 transition',
            highlightPrompt
              ? 'bg-amber-50/60 dark:bg-amber-950/25'
              : 'bg-white dark:bg-zinc-900',
          ].join(' ')}
        >
          {readOnly ? (
            <div className="min-h-0 flex-1 overflow-auto whitespace-pre-wrap rounded-2xl border border-slate-200 bg-white px-4 py-4 text-sm leading-7 text-slate-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100">
              {value}
            </div>
          ) : (
            <div
              ref={spotlightPromptRef}
              className={[
                'flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border transition',
                highlightPrompt
                  ? 'border-amber-300 bg-amber-50/60 shadow-[inset_0_0_0_1px_rgba(245,158,11,0.18)] dark:border-amber-800 dark:bg-amber-950/30'
                  : 'border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900',
              ].join(' ')}
            >
              {!!diffPreviewLines.length && (
                <div className="border-b border-slate-200 bg-white/60 dark:border-zinc-800 dark:bg-zinc-900/90">
                  <div className="max-h-56 overflow-auto font-mono text-[12px] leading-6">
                    {diffPreviewLines.map((line, index) => (
                      <div
                        key={`${line.kind}-${index}-${line.text}`}
                        className={[
                          'flex gap-3 px-4 py-0.5',
                          line.kind === 'added'
                            ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200'
                            : line.kind === 'removed'
                              ? 'bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
                              : 'text-slate-500 dark:text-zinc-400',
                        ].join(' ')}
                      >
                        <span className="w-4 shrink-0 text-center">
                          {line.kind === 'added' ? '+' : line.kind === 'removed' ? '-' : ' '}
                        </span>
                        <span className="min-w-0 whitespace-pre-wrap break-words">{line.text || ' '}</span>
                      </div>
                    ))}
                  </div>
                  {diffSummary && (
                    <div className="border-t border-slate-200 px-4 py-2 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-300">
                      {diffSummary}
                    </div>
                  )}
                </div>
              )}
              <div
                ref={promptDropZoneRef}
                className={[
                  'flex min-h-0 flex-1 flex-col transition',
                  promptDropActive
                    ? 'ring-2 ring-inset ring-emerald-500/40 bg-emerald-50/25 dark:bg-emerald-950/25 dark:ring-emerald-400/35'
                    : '',
                ].join(' ')}
                {...promptFileDragProps}
              >
                {richPrompt ? (
                  <>
                    {(fillIns.length > 0 || missingFile) && (
                      <div className="anim-fade flex shrink-0 items-center gap-2 border-b border-rose-100 bg-rose-50/60 px-4 py-2 text-xs text-rose-700 dark:border-rose-950 dark:bg-rose-950/30 dark:text-rose-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden />
                        <span>{todoSummary(fillIns.length, Boolean(missingFile))}</span>
                      </div>
                    )}
                    <RichPromptEditor
                      value={splitReferences(value).instructions}
                      onChange={onInstructionsChange}
                      className="min-h-0 w-full flex-1 overflow-hidden"
                    />
                  </>
                ) : (
                  <textarea
                    ref={textareaRef}
                    value={tabsEnabled ? splitReferences(value).instructions : value}
                    onChange={(event) => onInstructionsChange(event.target.value)}
                    className="min-h-0 w-full flex-1 resize-none overflow-y-auto bg-transparent px-4 py-3 text-sm leading-7 text-slate-800 outline-none dark:text-zinc-100 dark:placeholder:text-zinc-400"
                    spellCheck={false}
                    {...promptFileDragProps}
                  />
                )}
                <div
                  className="shrink-0 border-t border-slate-200 bg-slate-50/90 dark:border-zinc-800 dark:bg-zinc-950/80"
                  {...promptFileDragProps}
                >
                  {tabsEnabled && (
                    <ReferencePanel
                      references={references}
                      requiredHint={missingFile}
                      attaching={attaching}
                      readOnly={readOnly}
                      uploadRef={spotlightAttachmentRef}
                      dropRelayProps={promptFileDropRelayProps}
                      onUpload={() => fileInputRef.current?.click()}
                      onAddLink={appId ? onTeacherAddLink : undefined}
                      onRemove={(index) => replacePromptText(removeReference(valueRef.current, index))}
                    />
                  )}
                  <div className={tabsEnabled ? 'hidden' : 'flex flex-wrap items-center gap-2 px-2.5 py-2'}>
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      accept={TEACHER_PROMPT_ATTACHMENT_ACCEPT}
                      multiple
                      onChange={(event) => void onTeacherAttachFiles(event.target.files)}
                    />
                    <button
                      ref={tabsEnabled ? undefined : spotlightAttachmentRef}
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex max-w-full flex-1 items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-slate-300 hover:shadow dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-600 sm:flex-none"
                      {...promptFileDropRelayProps}
                    >
                      <ToolbarIconFrame compact inline>
                        <IconAttachmentFile />
                      </ToolbarIconFrame>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-zinc-50">
                          Attachment
                        </span>
                        <span className="text-[10px] font-medium tracking-wide text-slate-400 dark:text-zinc-500">
                          Reference
                        </span>
                      </span>
                    </button>
                    {!tabsEnabled && (
                    <button
                      ref={spotlightAgentRef}
                      type="button"
                      onClick={() => setTemplateModalOpen(true)}
                      className="inline-flex max-w-full flex-1 items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-left transition hover:border-slate-300 hover:shadow dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-600 sm:flex-none"
                      {...promptFileDropRelayProps}
                    >
                      <ToolbarIconFrame compact inline>
                        <IconBranchTemplate />
                      </ToolbarIconFrame>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="text-xs font-semibold text-slate-900 dark:text-zinc-50">
                          Agent
                        </span>
                        <span className="text-[10px] font-medium tracking-wide text-slate-400 dark:text-zinc-500">
                          Template
                        </span>
                      </span>
                    </button>
                    )}
                  </div>
                  {attachError ? (
                    <p className="border-t border-slate-200 px-3 py-2 text-xs text-rose-600 dark:border-zinc-800 dark:text-rose-400">
                      {attachError}
                    </p>
                  ) : null}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {tabsEnabled && activeTab === 'templates' && (
        <div className="anim-fade min-h-0 flex-1 overflow-y-auto p-4">
          {templateUndo ? (
            <div key={templateUndo.message} className="anim-drop mb-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              <span>{templateUndo.message}</span>
              <button
                type="button"
                onClick={() => {
                  replacePromptText(templateUndo.prompt);
                  setTemplateUndo(null);
                }}
                className="shrink-0 font-medium text-sky-700 hover:underline dark:text-sky-400"
              >
                Undo
              </button>
            </div>
          ) : selectedTemplate ? (
            <div className="anim-drop mb-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
              <span>
                Using <span className="font-medium text-slate-900 dark:text-zinc-100">{selectedTemplate.label}</span>.
                Pick another to switch, or start from blank.
              </span>
            </div>
          ) : null}
          <div
            role="radiogroup"
            aria-label="Teaching template"
            className="grid grid-cols-[repeat(auto-fill,minmax(136px,1fr))] gap-x-4 gap-y-5"
          >
            <TemplateTile
              index={0}
              chosen={!selectedTemplateId}
              onChoose={() => chooseTemplate(null)}
              title="Start from blank"
              subtitle="No template"
              description="No template. Write your own prompt from the basic outline in step 2."
            >
              <span className="flex h-full items-center justify-center bg-white dark:bg-zinc-900">
                <svg viewBox="0 0 40 40" className="h-10 w-10 transition-transform duration-300 ease-[var(--ease-out)] group-hover:rotate-90" aria-hidden>
                  <path d="M20 8v24M8 20h24" stroke="#0284c7" strokeWidth="3.5" strokeLinecap="round" />
                </svg>
              </span>
            </TemplateTile>
            {VISIBLE_TEACHING_AGENT_TEMPLATES.map((t, cardIndex) => (
              <TemplateTile
                key={t.id}
                index={cardIndex + 1}
                chosen={t.id === selectedTemplateId}
                onChoose={() => chooseTemplate(t)}
                onPreview={() => setPreviewTemplate(t)}
                title={t.label}
                subtitle={t.audience === 'teachers' ? 'Teacher-facing' : 'Student-facing'}
                description={`${t.description} Intended user: ${t.intendedUser}`}
              >
                <TemplateThumbnail template={t} />
              </TemplateTile>
            ))}
          </div>
        </div>
      )}

      {tabsEnabled && (
        <div
          className={[
            'anim-fade min-h-0 flex-1 overflow-y-auto',
            activeTab === 'testing' ? 'block' : 'hidden',
          ].join(' ')}
        >
          {testingPanel}
        </div>
      )}

      {previewTemplate && (
        <TemplatePreviewDialog
          template={previewTemplate}
          selected={previewTemplate.id === selectedTemplateId}
          onUse={() => {
            chooseTemplate(previewTemplate);
            setPreviewTemplate(null);
          }}
          onClose={() => setPreviewTemplate(null)}
        />
      )}

      {tabsEnabled && (
        <StepNav activeTab={activeTab ?? 'prompt'} onTabChange={onTabChange} />
      )}

      {templateModalOpen && !readOnly ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4 dark:bg-black/55"
          role="presentation"
          onClick={() => setTemplateModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="template-picker-title"
            className="flex max-h-[min(560px,85vh)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
              <h2
                id="template-picker-title"
                className="text-lg font-semibold text-slate-900 dark:text-zinc-50"
              >
                Choose a template
              </h2>
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                className="shrink-0 rounded-lg px-2.5 py-1 text-sm text-slate-500 transition hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Close
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {VISIBLE_TEACHING_AGENT_TEMPLATES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      insertIntoPrompt(t.body);
                      setTemplateModalOpen(false);
                    }}
                    className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-400 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-500"
                  >
                    <span className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
                      {t.label} <AudienceBadge audience={t.audience} />
                    </span>
                    <p className="mt-1 text-xs leading-snug text-slate-500 dark:text-zinc-400">
                      {t.description}
                    </p>
                    <IntendedUser intendedUser={t.intendedUser} />
                    <span className="mt-2.5 text-[11px] font-medium tracking-wide text-slate-400 dark:text-zinc-500">
                      Template
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function LivePresence({
  status,
  peers,
  shared,
}: {
  status: LivePromptStatus;
  peers: LivePromptPeer[];
  shared: boolean;
}) {
  if (!shared) return null;
  if (status !== 'live') {
    return (
      <span
        className="text-xs text-slate-500 dark:text-zinc-400"
        title={
          status === 'connecting'
            ? 'Connecting to live editing'
            : 'Changes save automatically. Reload to see edits from others.'
        }
      >
        {status === 'connecting' ? 'Connecting…' : 'Shared'}
      </span>
    );
  }
  const shown = peers.slice(0, 4);
  return (
    <div className="flex items-center gap-2" aria-label="People editing now">
      <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Live
      </span>
      {shown.length > 0 && (
        <div className="flex -space-x-1.5">
          {shown.map((peer) => (
            <span
              key={peer.connectionId}
              title={`${peer.name} is editing`}
              className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-full border-2 border-white text-[10px] font-semibold text-white dark:border-zinc-950"
              style={{ backgroundColor: peer.color }}
            >
              {peer.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={peer.avatar} alt="" className="h-full w-full object-cover" referrerPolicy="no-referrer" />
              ) : (
                peer.name.slice(0, 1).toUpperCase()
              )}
            </span>
          ))}
          {peers.length > shown.length && (
            <span className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-[10px] font-semibold text-slate-700 dark:border-zinc-950">
              +{peers.length - shown.length}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function todoSummary(fillIns: number, needsFile: boolean): string {
  const parts: string[] = [];
  if (fillIns) parts.push(fillIns === 1 ? '1 spot to fill in' : `${fillIns} spots to fill in`);
  if (needsFile) parts.push('1 file to upload');
  const howTo = fillIns
    ? ' Click a highlighted part and type over it.'
    : '';
  return `${parts.join(' and ')} for your course.${howTo}`;
}

function ReferencePanel({
  references,
  requiredHint,
  attaching,
  readOnly,
  uploadRef,
  dropRelayProps,
  onUpload,
  onAddLink,
  onRemove,
}: {
  references: { name: string; chars: number }[];
  /** Set when the chosen template needs a file and none is attached yet. */
  requiredHint?: string;
  attaching: boolean;
  readOnly?: boolean;
  uploadRef?: RefObject<HTMLButtonElement | null>;
  dropRelayProps: Record<string, unknown>;
  onUpload: () => void;
  /** Reads a public link into a reference; resolves true when added. */
  onAddLink?: (url: string) => Promise<boolean>;
  onRemove: (index: number) => void;
}) {
  const [link, setLink] = useState('');
  const submitLink = async () => {
    if (!onAddLink || !link.trim()) return;
    if (await onAddLink(link)) setLink('');
  };
  return (
    <div className="px-3 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-slate-900 dark:text-zinc-50">Reference materials</span>
        <span className="text-[11px] text-slate-400 dark:text-zinc-500">
          {references.length
            ? `${references.length} file${references.length === 1 ? '' : 's'}`
            : requiredHint
              ? <span className="font-medium text-rose-600 dark:text-rose-400">Needed</span>
              : 'Optional'}
        </span>
      </div>
      <p
        className={[
          'mt-0.5 text-[11px] leading-snug',
          requiredHint ? 'text-rose-700 dark:text-rose-300' : 'text-slate-500 dark:text-zinc-400',
        ].join(' ')}
      >
        {requiredHint ||
          'The bot reads these along with your prompt. For example: your syllabus, the exam scope, practice questions.'}
      </p>
      {references.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {references.map((ref, index) => (
            <li
              key={`${ref.name}-${index}`}
              className="anim-pop flex max-w-full items-center gap-1.5 rounded-md border border-slate-200 bg-white py-1 pl-2 pr-1 text-xs text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <IconAttachmentFile />
              <span className="truncate" title={ref.name}>
                {ref.name}
              </span>
              <span className="shrink-0 text-[10px] text-slate-400">
                {ref.chars >= 1000 ? `${Math.round(ref.chars / 1000)}k chars` : `${ref.chars} chars`}
              </span>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  aria-label={`Remove ${ref.name}`}
                  className="rounded px-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800"
                >
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <button
          ref={uploadRef}
          type="button"
          onClick={onUpload}
          disabled={attaching}
          className={[
            'mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-2.5 text-xs transition disabled:opacity-60',
            requiredHint
              ? 'border-rose-300 bg-rose-50/70 text-rose-700 hover:border-rose-400 hover:bg-rose-50 dark:border-rose-800 dark:bg-rose-950/30 dark:text-rose-300'
              : 'border-slate-300 bg-white text-slate-600 hover:border-slate-400 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
          ].join(' ')}
          {...dropRelayProps}
        >
          <span className="font-medium text-sky-700 dark:text-sky-400">
            {attaching ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 animate-spin rounded-full border-[1.5px] border-sky-600 border-t-transparent" aria-hidden />
                Reading file…
              </span>
            ) : (
              'Upload files'
            )}
          </span>
          <span className="text-slate-400 dark:text-zinc-500">or drop here · PDF, text, images</span>
        </button>
      )}
      {!readOnly && onAddLink && (
        <form
          className="mt-2 flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            void submitLink();
          }}
        >
          <input
            type="url"
            inputMode="url"
            value={link}
            onChange={(e) => setLink(e.target.value)}
            placeholder="Or paste a link to a public syllabus page or PDF"
            disabled={attaching}
            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-slate-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          />
          <button
            type="submit"
            disabled={attaching || !link.trim()}
            className="h-8 shrink-0 rounded-lg border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            Add link
          </button>
        </form>
      )}
    </div>
  );
}

/** A portrait template tile with its name underneath, like a document template gallery. */
/** Step tab icons: template grid, pencil on a page, chat with a check. */
function StepIcon({ id }: { id: string }) {
  const common = {
    viewBox: '0 0 16 16',
    className: 'h-3.5 w-3.5',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.6,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  if (id === 'templates') {
    return (
      <svg {...common}>
        <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
        <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
        <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
        <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
      </svg>
    );
  }
  if (id === 'prompt') {
    return (
      <svg {...common}>
        <path d="M9.5 2.5H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7" />
        <path d="M12.2 2.3a1.1 1.1 0 0 1 1.5 1.5L8.5 9 6.5 9.5 7 7.5z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M2.5 4a1.5 1.5 0 0 1 1.5-1.5h8A1.5 1.5 0 0 1 13.5 4v5.5A1.5 1.5 0 0 1 12 11H7l-3 2.5V11a1.5 1.5 0 0 1-1.5-1.5z" />
      <path d="M5.8 6.8l1.4 1.4 3-3" />
    </svg>
  );
}

function TemplateTile({
  index,
  chosen,
  onChoose,
  onPreview,
  title,
  subtitle,
  description,
  children,
}: {
  index: number;
  chosen: boolean;
  onChoose: () => void;
  onPreview?: () => void;
  title: string;
  subtitle: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div style={{ '--i': index } as CSSProperties} className="anim-stagger group flex flex-col">
      <div className="relative">
        <button
          type="button"
          role="radio"
          aria-checked={chosen}
          aria-label={`${title}, ${subtitle}`}
          title={description}
          onClick={onChoose}
          className={[
            'lift relative block aspect-[3/4] w-full overflow-hidden rounded-lg border bg-white text-left dark:bg-zinc-900',
            chosen
              ? 'border-sky-600 ring-2 ring-sky-600/80 dark:border-sky-500 dark:ring-sky-500/80'
              : 'border-slate-200 group-hover:border-slate-300 dark:border-zinc-700 dark:group-hover:border-zinc-600',
          ].join(' ')}
        >
          {children}
        </button>
        {chosen && (
          <span
            aria-hidden
            className="anim-dot pointer-events-none absolute -right-2 -top-2 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-sky-600 text-white shadow-sm ring-2 ring-white dark:ring-zinc-950"
          >
            <svg viewBox="0 0 12 12" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="M2.5 6.5l2.2 2.2L9.5 3.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
        )}
        {onPreview && (
          <button
            type="button"
            onClick={onPreview}
            className="absolute inset-x-3 bottom-3 translate-y-1 rounded-md border border-slate-200 bg-white/95 py-1 text-[11px] font-medium text-slate-700 opacity-0 shadow-sm backdrop-blur transition duration-200 hover:bg-white focus-visible:translate-y-0 focus-visible:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-200"
          >
            Preview
          </button>
        )}
      </div>
      <button type="button" tabIndex={-1} aria-hidden onClick={onChoose} className="mt-2.5 text-left">
        <span className="block text-sm font-medium leading-snug text-slate-900 dark:text-zinc-50">{title}</span>
        <span className="mt-0.5 block text-xs text-slate-500 dark:text-zinc-400">{subtitle}</span>
      </button>
    </div>
  );
}

function AudienceBadge({ audience }: { audience: 'students' | 'teachers' }) {
  return (
    <span
      className={[
        'inline-block shrink-0 whitespace-nowrap rounded-full px-1.5 py-px align-middle text-[11px] font-medium leading-snug',
        audience === 'teachers'
          ? 'bg-slate-800 text-white dark:bg-zinc-200 dark:text-zinc-900'
          : 'bg-slate-100 text-slate-700 dark:bg-zinc-800 dark:text-zinc-200',
      ].join(' ')}
    >
      {audience === 'teachers' ? 'Teacher-facing' : 'Student-facing'}
    </span>
  );
}

function IntendedUser({ intendedUser }: { intendedUser: string }) {
  return (
    <span className="mt-2 block text-[11px] leading-snug text-slate-600 dark:text-zinc-300">
      <span className="font-medium text-slate-700 dark:text-zinc-200">Intended user:</span> {intendedUser}
    </span>
  );
}

function StepNav({
  activeTab,
  onTabChange,
}: {
  activeTab: InstructionDocTab;
  onTabChange?: (tab: InstructionDocTab) => void;
}) {
  const index = INSTRUCTION_DOC_TABS.findIndex((tab) => tab.id === activeTab);
  const previous = index > 0 ? INSTRUCTION_DOC_TABS[index - 1] : null;
  const next = index < INSTRUCTION_DOC_TABS.length - 1 ? INSTRUCTION_DOC_TABS[index + 1] : null;
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2 dark:border-zinc-800 dark:bg-zinc-950">
      {previous ? (
        <button
          type="button"
          onClick={() => onTabChange?.(previous.id)}
          className="pressable rounded-lg px-2 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          ← Back
        </button>
      ) : (
        <span />
      )}
      <span className="text-xs text-slate-400 dark:text-zinc-500">
        <span className="tabular">Step {index + 1} of {INSTRUCTION_DOC_TABS.length}</span>
      </span>
      {next ? (
        <button
          type="button"
          onClick={() => onTabChange?.(next.id)}
          className="pressable rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] hover:bg-sky-700"
        >
          Next: {next.label} →
        </button>
      ) : (
        <span />
      )}
    </div>
  );
}

/** Soft paper tint for each template's sample chat; user bubbles stay light blue. */
const TEMPLATE_TINTS: Record<string, string> = {
  'syllabus-bot': 'bg-amber-50 dark:bg-amber-950/30',
  'exam-prep': 'bg-rose-50 dark:bg-rose-950/30',
  'instructional-design': 'bg-emerald-50 dark:bg-emerald-950/30',
  'music-staff': 'bg-violet-50 dark:bg-violet-950/30',
  'dyslexia-support': 'bg-orange-50 dark:bg-orange-950/30',
  'virtual-lab': 'bg-teal-50 dark:bg-teal-950/30',
  'function-graph': 'bg-indigo-50 dark:bg-indigo-950/30',
  'spacing-testing': 'bg-lime-50 dark:bg-lime-950/30',
  'code-tracing': 'bg-stone-100 dark:bg-stone-900/40',
};
/** A short sample conversation, so each tile shows what the bot feels like. */
const TEMPLATE_TINT_FADE: Record<string, string> = {
  'syllabus-bot': 'from-amber-50 dark:from-amber-950/30',
  'exam-prep': 'from-rose-50 dark:from-rose-950/30',
  'instructional-design': 'from-emerald-50 dark:from-emerald-950/30',
  'music-staff': 'from-violet-50 dark:from-violet-950/30',
  'dyslexia-support': 'from-orange-50 dark:from-orange-950/30',
};

/** A small treble staff (B4 on the middle line, then C5, D5) for the music card. */
function MiniStaff() {
  const lines = [10, 16, 22, 28, 34];
  const notes = [
    { x: 58, y: 22, stemDown: true, accent: true },
    { x: 78, y: 19, stemDown: true, accent: false },
    { x: 98, y: 16, stemDown: true, accent: false },
  ];
  return (
    <span className="block self-stretch rounded-lg border border-black/5 bg-white px-1.5 py-1 shadow-[0_1px_1px_rgba(15,23,42,0.04)] dark:border-white/5 dark:bg-zinc-900">
      <svg viewBox="0 0 120 44" className="block h-auto w-full text-slate-800 dark:text-zinc-200" aria-hidden>
        {lines.map((y) => (
          <line key={y} x1="4" x2="116" y1={y} y2={y} stroke="currentColor" strokeWidth="0.7" opacity="0.55" />
        ))}
        <line x1="116" x2="116" y1="10" y2="34" stroke="currentColor" strokeWidth="0.9" />
        <text x="5" y="36" fontSize="31" fill="currentColor" fontFamily="'Apple Symbols','Segoe UI Symbol','Noto Music',serif">
          {'\u{1D11E}'}
        </text>
        <text x="28" y="21" fontSize="11" fontWeight="700" fill="currentColor">4</text>
        <text x="28" y="33" fontSize="11" fontWeight="700" fill="currentColor">4</text>
        {notes.map((n, i) => (
          <g
            key={n.x}
            className={['staff-note', `staff-note-${i + 1}`, n.accent ? 'text-violet-600 dark:text-violet-400' : ''].join(' ')}
          >
            <ellipse cx={n.x} cy={n.y} rx="3.6" ry="2.7" transform={`rotate(-20 ${n.x} ${n.y})`} fill="currentColor" />
            <line
              x1={n.stemDown ? n.x - 3.3 : n.x + 3.3}
              x2={n.stemDown ? n.x - 3.3 : n.x + 3.3}
              y1={n.y}
              y2={n.stemDown ? n.y + 16 : n.y - 16}
              stroke="currentColor"
              strokeWidth="0.9"
            />
          </g>
        ))}
        <line x1="72" x2="72" y1="10" y2="34" stroke="currentColor" strokeWidth="0.6" opacity="0.4" />
      </svg>
    </span>
  );
}

/** Templates whose preview shows a wide illustration instead of a sample chat. */
const WIDE_PREVIEW_TEMPLATES = new Set(['syllabus-bot', 'dyslexia-support', 'instructional-design']);

function TemplateThumbnail({ template }: { template: TeachingAgentTemplate }) {
  const chat = template.sampleChat ?? [];
  const tint = TEMPLATE_TINTS[template.id] ?? 'bg-slate-100 dark:bg-zinc-800';
  const fade = TEMPLATE_TINT_FADE[template.id] ?? 'from-slate-100 dark:from-zinc-800';
  if (template.id === 'syllabus-bot') {
    return (
      <span aria-hidden className={['relative block h-full overflow-hidden px-2.5 pt-3 pb-2', tint].join(' ')}>
        <SyllabusCiteMini />
      </span>
    );
  }
  if (template.id === 'dyslexia-support') {
    return (
      <span aria-hidden className={['relative block h-full overflow-hidden px-2.5 pt-3 pb-2', tint].join(' ')}>
        <DyslexiaReadMini />
      </span>
    );
  }
  if (template.id === 'instructional-design') {
    return (
      <span aria-hidden className={['relative block h-full overflow-hidden px-2.5 pt-3 pb-2', tint].join(' ')}>
        <DesignChecklistMini />
      </span>
    );
  }
  const showStaff = template.id === 'music-staff';
  // The music card shows the staff in place of the student's opening question.
  const turns = showStaff ? chat.filter((turn, index) => !(index === 0 && turn.from === 'user')) : chat;
  return (
    <span aria-hidden className={['relative block h-full overflow-hidden px-2.5 pt-3', tint].join(' ')}>
      <span className="flex flex-col gap-1.5">
        {showStaff && <MiniStaff />}
        {turns.map((turn, index) => (
          <Fragment key={index}>
            <span
              className={[
                'max-w-[88%] rounded-lg px-2 py-1.5 text-[9.5px] leading-[1.35] whitespace-pre-line',
                turn.from === 'user'
                  ? 'self-end rounded-br-sm border border-sky-200 bg-sky-50 text-slate-800 dark:border-sky-900 dark:bg-sky-950/60 dark:text-zinc-100'
                  : 'self-start rounded-bl-sm border border-black/5 bg-white text-slate-700 shadow-[0_1px_1px_rgba(15,23,42,0.04)] dark:border-white/5 dark:bg-zinc-900 dark:text-zinc-200',
              ].join(' ')}
            >
              {turn.text}
            </span>
          </Fragment>
        ))}
      </span>
      <span className={['pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t to-transparent', fade].join(' ')} />
    </span>
  );
}

function TemplatePreviewDialog({
  template,
  selected,
  onUse,
  onClose,
}: {
  template: TeachingAgentTemplate;
  selected: boolean;
  onUse: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div
      className="anim-fade fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/30 p-4 backdrop-blur-[2px] dark:bg-black/55"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Preview ${template.label}`}
        onClick={(event) => event.stopPropagation()}
        className={[
          'anim-pop flex max-h-[85vh] w-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_24px_64px_-24px_rgba(15,23,42,0.35)] dark:border-zinc-700 dark:bg-zinc-900',
          WIDE_PREVIEW_TEMPLATES.has(template.id) ? 'max-w-2xl' : 'max-w-xl',
        ].join(' ')}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-zinc-50">
              {template.label} <AudienceBadge audience={template.audience} />
            </h3>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-zinc-400">{template.description}</p>
            <IntendedUser intendedUser={template.intendedUser} />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="rounded-md px-2 py-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-zinc-800"
          >
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-5 py-4 dark:bg-zinc-950">
          {template.id === 'syllabus-bot' ? (
            <>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                What students see
              </p>
              <div className="mb-4">
                <SyllabusCiteDemo />
              </div>
            </>
          ) : template.id === 'dyslexia-support' ? (
            <>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                What students see
              </p>
              <div className="mb-4">
                <DyslexiaReadDemo />
              </div>
            </>
          ) : template.id === 'instructional-design' ? (
            <>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                What instructors see
              </p>
              <div className="mb-4">
                <DesignChecklistDemo />
              </div>
            </>
          ) : template.sampleChat?.length ? (
            <>
              <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
                Sample conversation
              </p>
              <div className="mb-4 flex flex-col gap-2">
                {template.sampleChat.map((turn, index) => (
                  <div
                    key={index}
                    className={[
                      'max-w-[85%] rounded-lg px-3 py-2 text-sm leading-6 whitespace-pre-line',
                      turn.from === 'user'
                        ? 'self-end border border-sky-200 bg-sky-50 text-slate-800 dark:border-sky-900 dark:bg-sky-950/40 dark:text-zinc-100'
                        : 'self-start border border-slate-200 bg-white text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200',
                    ].join(' ')}
                  >
                    {turn.text}
                  </div>
                ))}
              </div>
            </>
          ) : null}
          <p className="mb-2 text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Adds this to your prompt
          </p>
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm leading-6 text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 [&_h2]:mb-2 [&_h2]:text-[15px] [&_h2]:font-semibold [&_h2]:text-slate-900 dark:[&_h2]:text-zinc-50 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5 [&_strong]:font-semibold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
            <ChatMessageBody content={template.body.trim()} />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onUse}
            disabled={selected}
            className="rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-60"
          >
            {selected ? 'Selected' : 'Use this template'}
          </button>
        </div>
      </div>
    </div>
  );
}
