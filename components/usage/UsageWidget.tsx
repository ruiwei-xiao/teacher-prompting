"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type ModelRow = {
  provider: string;
  model: string;
  label: string;
  estimate: boolean;
  calls: number;
  inputTokens: number;
  outputTokens: number;
  images: number;
  costUsd: number;
};

type Usage = {
  totalUsd: number;
  capUsd: number;
  since: string | null;
  byModel: ModelRow[];
};

function money(value: number): string {
  if (value > 0 && value < 0.01) return "<$0.01";
  return `$${value.toFixed(2)}`;
}

function tokens(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`;
  return String(value);
}

/** Small pill showing this account's AI spend against its cap, with a per-model breakdown. */
export default function UsageWidget({ className = "" }: { className?: string }) {
  const [usage, setUsage] = useState<Usage | null>(null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/usage", { cache: "no-store" });
      if (!res.ok) return;
      setUsage((await res.json()) as Usage);
    } catch {
      // Usage is informational; ignore network hiccups.
    }
  }, []);

  useEffect(() => {
    void load();
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 60_000);
    return () => {
      window.removeEventListener("focus", onFocus);
      window.clearInterval(timer);
    };
  }, [load]);

  useEffect(() => {
    if (!open) return;
    void load();
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, load]);

  if (!usage) return null;

  const ratio = usage.capUsd > 0 ? Math.min(1, usage.totalUsd / usage.capUsd) : 0;
  const barColor =
    ratio >= 1 ? "bg-rose-500" : ratio >= 0.8 ? "bg-amber-500" : "bg-sky-500";
  const hasEstimate = usage.byModel.some((row) => row.estimate);

  return (
    <div ref={rootRef} className={["relative", className].join(" ")}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={`AI usage ${money(usage.totalUsd)} of ${money(usage.capUsd)}`}
        className="pressable inline-flex h-8 items-center gap-2 rounded-lg px-2 text-xs text-slate-500 hover-ok:bg-slate-100 hover-ok:text-slate-800 dark:text-zinc-400 dark:hover-ok:bg-zinc-800 dark:hover-ok:text-zinc-100"
      >
        <span className="tabular font-medium text-slate-700 dark:text-zinc-200">
          {money(usage.totalUsd)}
        </span>
        <span className="tabular hidden text-slate-400 sm:inline dark:text-zinc-500">
          / {money(usage.capUsd)}
        </span>
        <span
          className="relative h-1.5 w-8 overflow-hidden rounded-full bg-slate-200 dark:bg-zinc-700"
          aria-hidden
        >
          <span
            className={[
              "absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-[var(--ease-out)]",
              barColor,
            ].join(" ")}
            style={{ width: `${Math.max(ratio * 100, usage.totalUsd > 0 ? 6 : 0)}%` }}
          />
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="AI usage"
          className="anim-pop absolute right-0 top-full z-50 mt-2 w-80 origin-top-right rounded-xl border border-slate-200 bg-white p-4 text-left shadow-[0_16px_48px_-16px_rgba(15,23,42,0.3)] dark:border-zinc-700 dark:bg-zinc-900"
        >
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-slate-900 dark:text-zinc-50">
              AI usage
            </span>
            <span className="tabular text-xs text-slate-500 dark:text-zinc-400">
              {money(usage.totalUsd)} of {money(usage.capUsd)}
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
            <div
              className={["h-full rounded-full", barColor].join(" ")}
              style={{ width: `${ratio * 100}%` }}
            />
          </div>
          {ratio >= 1 && (
            <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">
              Limit reached. Your bots can&apos;t reply until the limit is raised.
            </p>
          )}

          {usage.byModel.length ? (
            <table className="tabular mt-3 w-full text-xs">
              <thead>
                <tr className="text-left text-[11px] text-slate-400 dark:text-zinc-500">
                  <th className="pb-1.5 font-medium">Model</th>
                  <th className="pb-1.5 text-right font-medium">In</th>
                  <th className="pb-1.5 text-right font-medium">Out</th>
                  <th className="pb-1.5 text-right font-medium">Cost</th>
                </tr>
              </thead>
              <tbody>
                {usage.byModel.map((row) => (
                  <tr
                    key={`${row.provider}:${row.model}`}
                    className="border-t border-slate-100 dark:border-zinc-800"
                  >
                    <td className="py-1.5 pr-2 text-slate-700 dark:text-zinc-200">
                      {row.label}
                      {row.estimate ? <span className="text-slate-400">*</span> : null}
                      <span className="block text-[10px] text-slate-400 dark:text-zinc-500">
                        {row.calls} call{row.calls === 1 ? "" : "s"}
                        {row.images
                          ? ` · ${row.images} image${row.images === 1 ? "" : "s"}`
                          : ""}
                      </span>
                    </td>
                    <td className="py-1.5 text-right text-slate-500 dark:text-zinc-400">
                      {tokens(row.inputTokens)}
                    </td>
                    <td className="py-1.5 text-right text-slate-500 dark:text-zinc-400">
                      {tokens(row.outputTokens)}
                    </td>
                    <td className="py-1.5 text-right font-medium text-slate-800 dark:text-zinc-100">
                      {money(row.costUsd)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-3 text-xs text-slate-500 dark:text-zinc-400">No AI calls yet.</p>
          )}

          <p className="mt-3 border-t border-slate-100 pt-2 text-[11px] leading-snug text-slate-400 dark:border-zinc-800 dark:text-zinc-500">
            Includes your test chats and students using your published bots, at list prices
            {hasEstimate ? " (* estimated price)" : ""}.
            {usage.since
              ? ` Counting since ${new Date(usage.since).toLocaleDateString()}.`
              : ""}
          </p>
        </div>
      )}
    </div>
  );
}
