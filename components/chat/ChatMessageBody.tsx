"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import { parseCitations } from "@/lib/references/citations";
import type { OpenSource } from "@/components/references/SourceViewer";

export default function ChatMessageBody({
  content,
  className = "",
  onOpenSource,
  activeSource,
}: {
  content: string;
  className?: string;
  /** Opens a cited reference file beside the chat. Without it, chips open the file in a new tab. */
  onOpenSource?: (source: OpenSource) => void;
  activeSource?: OpenSource | null;
}) {
  const { text, citations } = parseCitations(content);
  return (
    <div className={["chat-message-markdown", className].filter(Boolean).join(" ")}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkBreaks, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, errorColor: "transparent" }]]}
        components={{
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-600 underline underline-offset-2 dark:text-sky-400"
            >
              {children}
            </a>
          ),
          img: ({ src, alt }) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={src}
              alt={alt || "Generated illustration"}
              className="my-2 max-h-[min(24rem,70vh)] max-w-full rounded-xl border border-slate-200 object-contain dark:border-zinc-600"
            />
          ),
          p: ({ children }) => (
            <p className="mb-2 whitespace-pre-wrap break-words last:mb-0">{children}</p>
          ),
        }}
      >
        {text}
      </ReactMarkdown>
      {citations.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {citations.map((c) => {
            const active = activeSource?.id === c.id && activeSource.quote === c.quote;
            const chip = (
              <>
                <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                  <path d="M4 1.5h5.5L13 5v9.5H4z" strokeLinejoin="round" />
                  <path d="M9.5 1.5V5H13M6 8.5h4.5M6 11h4.5" strokeLinejoin="round" strokeLinecap="round" />
                </svg>
                <span className="truncate">“{c.quote}”</span>
              </>
            );
            const cls = [
              "inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-1 text-left text-xs transition",
              active
                ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100"
                : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800",
            ].join(" ");
            return onOpenSource ? (
              <button
                key={`${c.id}-${c.quote}`}
                type="button"
                onClick={() => onOpenSource(c)}
                className={cls}
                title="Show this in the source file"
              >
                {chip}
              </button>
            ) : (
              <a
                key={`${c.id}-${c.quote}`}
                href={`/api/references/${c.id}`}
                target="_blank"
                rel="noopener noreferrer"
                className={cls}
                title="Open the source file"
              >
                {chip}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}
