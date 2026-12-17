"use client";

/**
 * Rich-text box for the bot prompt. The prompt is still stored and sent to
 * the model as Markdown; this editor only shows it formatted (headings, bold,
 * lists) so teachers never see `**` or `##`. Bracketed fill-ins such as
 * "[course code and name]" are highlighted until the teacher replaces them;
 * clicking one selects it so typing overwrites it.
 */

import { CodeNode } from "@lexical/code";
import { ListItemNode, ListNode } from "@lexical/list";
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
  BOLD_ITALIC_STAR,
  BOLD_STAR,
  HEADING,
  INLINE_CODE,
  ITALIC_STAR,
  ORDERED_LIST,
  QUOTE,
  UNORDERED_LIST,
  type Transformer,
} from "@lexical/markdown";
import { LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { HeadingNode, QuoteNode } from "@lexical/rich-text";
import { registerLexicalTextEntity } from "@lexical/text";
import {
  $getNearestNodeFromDOMNode,
  TextNode,
  type EditorConfig,
  type LexicalNode,
  type NodeKey,
  type SerializedTextNode,
} from "lexical";
import { useEffect, useRef } from "react";
import { findFillIn } from "@/lib/prompt-builder/fill-ins";

const TRANSFORMERS: Transformer[] = [
  HEADING,
  QUOTE,
  UNORDERED_LIST,
  ORDERED_LIST,
  INLINE_CODE,
  BOLD_ITALIC_STAR,
  BOLD_STAR,
  ITALIC_STAR,
];

const EXTERNAL_TAG = "prompt-external-value";

export class FillInNode extends TextNode {
  static getType(): string {
    return "prompt-fill-in";
  }

  static clone(node: FillInNode): FillInNode {
    return new FillInNode(node.__text, node.__key);
  }

  constructor(text: string, key?: NodeKey) {
    super(text, key);
  }

  static importJSON(json: SerializedTextNode): FillInNode {
    return $createFillInNode(json.text).updateFromJSON(json);
  }

  createDOM(config: EditorConfig): HTMLElement {
    const dom = super.createDOM(config);
    dom.classList.add("prompt-fill-in");
    dom.title = "Fill this in for your course";
    return dom;
  }

  canInsertTextBefore(): boolean {
    return false;
  }

  canInsertTextAfter(): boolean {
    return false;
  }

  isTextEntity(): true {
    return true;
  }
}

export function $createFillInNode(text: string): FillInNode {
  return new FillInNode(text);
}

function $isFillInNode(node: LexicalNode | null | undefined): node is FillInNode {
  return node instanceof FillInNode;
}

const THEME = {
  heading: {
    h1: "text-base font-semibold text-slate-900 dark:text-zinc-50",
    h2: "text-[15px] font-semibold text-slate-900 dark:text-zinc-50",
    h3: "text-sm font-semibold text-slate-900 dark:text-zinc-50",
    h4: "text-sm font-semibold text-slate-900 dark:text-zinc-50",
    h5: "text-sm font-semibold",
    h6: "text-sm font-semibold",
  },
  // Blank lines in the Markdown become empty paragraphs, which give the spacing.
  paragraph: "",
  quote: "border-l-2 border-slate-200 pl-3 text-slate-600 dark:border-zinc-700 dark:text-zinc-300",
  list: {
    ul: "list-disc pl-5",
    ol: "list-decimal pl-5",
    listitem: "pl-0.5",
    nested: { listitem: "list-none" },
  },
  text: {
    bold: "font-semibold text-slate-900 dark:text-zinc-50",
    italic: "italic",
    code: "rounded bg-slate-100 px-1 py-0.5 font-mono text-[12.5px] dark:bg-zinc-800",
  },
};

function SyncPlugin({
  value,
  onChange,
}: {
  value: string;
  onChange: (markdown: string) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const lastValueRef = useRef<string | null>(null);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Load a value that came from outside (template switch, undo, server).
  useEffect(() => {
    if (value === lastValueRef.current) return;
    lastValueRef.current = value;
    editor.update(
      () => {
        $convertFromMarkdownString(value, TRANSFORMERS, undefined, true);
      },
      { tag: EXTERNAL_TAG },
    );
  }, [editor, value]);

  // Report the teacher's own edits as Markdown.
  useEffect(
    () =>
      editor.registerUpdateListener(({ editorState, tags, dirtyElements, dirtyLeaves }) => {
        if (tags.has(EXTERNAL_TAG)) return;
        if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return;
        const markdown = editorState.read(() =>
          $convertToMarkdownString(TRANSFORMERS, undefined, true),
        );
        if (markdown === lastValueRef.current) return;
        lastValueRef.current = markdown;
        onChangeRef.current(markdown);
      }),
    [editor],
  );

  return null;
}

function FillInPlugin() {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const unregister = registerLexicalTextEntity(
      editor,
      findFillIn,
      FillInNode,
      (textNode) => $createFillInNode(textNode.getTextContent()),
    );
    return () => unregister.forEach((fn) => fn());
  }, [editor]);

  // Clicking a fill-in selects all of it, so typing replaces it.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest(".prompt-fill-in");
      if (!target) return;
      editor.update(() => {
        const node = $getNearestNodeFromDOMNode(target);
        if ($isFillInNode(node)) node.select(0, node.getTextContentSize());
      });
    };
    return editor.registerRootListener((root, prev) => {
      prev?.removeEventListener("click", onClick);
      root?.addEventListener("click", onClick);
    });
  }, [editor]);

  return null;
}

function EditablePlugin({ editable }: { editable: boolean }) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    editor.setEditable(editable);
  }, [editor, editable]);
  return null;
}

export default function RichPromptEditor({
  value,
  onChange,
  readOnly = false,
  className = "",
  ariaLabel = "Bot prompt",
}: {
  value: string;
  onChange: (markdown: string) => void;
  readOnly?: boolean;
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <LexicalComposer
      initialConfig={{
        namespace: "bot-prompt",
        theme: THEME,
        nodes: [HeadingNode, QuoteNode, ListNode, ListItemNode, CodeNode, FillInNode],
        editable: !readOnly,
        onError: (error: Error) => {
          console.error(error);
        },
      }}
    >
      <div className={["relative", className].join(" ")}>
        <RichTextPlugin
          contentEditable={
            <ContentEditable
              aria-label={ariaLabel}
              spellCheck
              className="rich-prompt h-full min-h-full overflow-y-auto px-4 py-3 text-sm leading-7 text-slate-800 outline-none dark:text-zinc-100"
            />
          }
          placeholder={
            <div className="pointer-events-none absolute left-4 top-3 text-sm leading-7 text-slate-400 dark:text-zinc-500">
              Describe how your bot should teach…
            </div>
          }
          ErrorBoundary={LexicalErrorBoundary}
        />
        <HistoryPlugin />
        <ListPlugin />
        <MarkdownShortcutPlugin transformers={TRANSFORMERS} />
        <SyncPlugin value={value} onChange={onChange} />
        <FillInPlugin />
        <EditablePlugin editable={!readOnly} />
      </div>
    </LexicalComposer>
  );
}
