"use client";

import { useEffect, useRef, useState } from "react";
import { matchQuote, type PieceRange } from "@/lib/references/match-quote";

export type OpenSource = { id: string; quote: string };

type Loaded =
  | { kind: "pdf"; name: string; url: string | null; data: ArrayBuffer }
  | { kind: "text"; name: string; url: string | null; text: string };

type HighlightBox = { left: number; top: number; width: number; height: number };

/**
 * A reference file opened beside the chat: the original PDF pages (or the
 * text of a linked page), scrolled to the quoted passage and highlighted.
 */
export default function SourceViewer({
  source,
  onClose,
  className = "",
}: {
  source: OpenSource;
  onClose: () => void;
  className?: string;
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setLoaded(null);
    setError("");
    (async () => {
      const res = await fetch(`/api/references/${source.id}`);
      if (!res.ok) throw new Error("This file is no longer available.");
      const name = decodeURIComponent(res.headers.get("X-Reference-Name") || "Source");
      const linkHeader = res.headers.get("X-Reference-Url");
      const url = linkHeader ? decodeURIComponent(linkHeader) : null;
      const type = res.headers.get("Content-Type") || "";
      const next: Loaded = type.includes("pdf")
        ? { kind: "pdf", name, url, data: await res.arrayBuffer() }
        : { kind: "text", name, url, text: await res.text() };
      if (!cancelled) setLoaded(next);
    })().catch((e) => {
      if (!cancelled) setError(e instanceof Error ? e.message : "Couldn't open this file.");
    });
    return () => {
      cancelled = true;
    };
  }, [source.id]);

  return (
    <aside
      className={[
        "flex min-h-0 flex-col overflow-hidden border-slate-200 bg-slate-100 dark:border-zinc-800 dark:bg-zinc-950",
        className,
      ].join(" ")}
      aria-label="Source file"
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
        <svg viewBox="0 0 16 16" className="h-4 w-4 shrink-0 text-slate-500" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
          <path d="M4 1.5h5.5L13 5v9.5H4z" strokeLinejoin="round" />
          <path d="M9.5 1.5V5H13" strokeLinejoin="round" />
        </svg>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800 dark:text-zinc-100" title={loaded?.name}>
          {loaded?.name ?? "Opening source…"}
        </span>
        {loaded?.kind === "pdf" && (
          <div className="flex shrink-0 items-center rounded-md border border-slate-200 dark:border-zinc-700">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(1, +(z - 0.5).toFixed(1)))}
              disabled={zoom <= 1}
              className="h-7 w-7 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
              aria-label="Zoom out"
            >
              −
            </button>
            <span className="tabular w-10 text-center text-[11px] text-slate-500">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.5).toFixed(1)))}
              disabled={zoom >= 3}
              className="h-7 w-7 text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-zinc-300 dark:hover:bg-zinc-800"
              aria-label="Zoom in"
            >
              +
            </button>
          </div>
        )}
        {loaded?.url && (
          <a
            href={loaded.url}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 text-xs font-medium text-sky-700 hover:underline dark:text-sky-400"
          >
            Open link
          </a>
        )}
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          aria-label="Close source"
        >
          <svg viewBox="0 0 20 20" className="h-4 w-4" aria-hidden>
            <path d="M6.2 6.2a.75.75 0 011.06 0L10 8.94l2.74-2.74a.75.75 0 111.06 1.06L11.06 10l2.74 2.74a.75.75 0 11-1.06 1.06L10 11.06l-2.74 2.74a.75.75 0 11-1.06-1.06L8.94 10 6.2 7.26a.75.75 0 010-1.06z" fill="currentColor" />
          </svg>
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        {error ? (
          <p className="p-4 text-sm text-rose-700 dark:text-rose-300">{error}</p>
        ) : !loaded ? (
          <div className="flex items-center gap-2 p-4 text-sm text-slate-500">
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-slate-400 border-t-transparent" aria-hidden />
            Loading…
          </div>
        ) : loaded.kind === "pdf" ? (
          <PdfPages data={loaded.data} quote={source.quote} zoom={zoom} />
        ) : (
          <TextSource text={loaded.text} quote={source.quote} />
        )}
      </div>
    </aside>
  );
}

const HIGHLIGHT_CLASS =
  "pointer-events-none absolute rounded-[2px] bg-amber-300/55 mix-blend-multiply ring-1 ring-amber-400/60";

function PdfPages({ data, quote, zoom }: { data: ArrayBuffer; quote: string; zoom: number }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [status, setStatus] = useState<"rendering" | "found" | "not-found" | "error">("rendering");

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;
    host.innerHTML = "";
    setStatus("rendering");

    (async () => {
      const pdfjs = await import("pdfjs-dist");
      pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      const doc = await pdfjs.getDocument({ data: data.slice(0) }).promise;
      const width = Math.max(240, host.parentElement!.clientWidth - 24) * zoom;

      type PageText = { pageIndex: number; items: { str: string; transform: number[]; width: number }[] };
      const pageTexts: PageText[] = [];
      const pageEls: { el: HTMLDivElement; viewport: { transform: number[]; scale: number } }[] = [];

      for (let n = 1; n <= doc.numPages; n++) {
        if (cancelled) return;
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: width / base.width });
        const wrap = document.createElement("div");
        wrap.className = "relative mx-auto mb-3 bg-white shadow-sm ring-1 ring-black/5";
        wrap.style.width = `${viewport.width}px`;
        wrap.style.height = `${viewport.height}px`;
        const canvas = document.createElement("canvas");
        const ratio = window.devicePixelRatio || 1;
        canvas.width = Math.floor(viewport.width * ratio);
        canvas.height = Math.floor(viewport.height * ratio);
        canvas.style.width = `${viewport.width}px`;
        canvas.style.height = `${viewport.height}px`;
        wrap.appendChild(canvas);
        host.appendChild(wrap);
        await page.render({
          canvas,
          canvasContext: canvas.getContext("2d")!,
          viewport,
          transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
        }).promise;
        const content = await page.getTextContent();
        const items = content.items
          .filter((it): it is typeof it & { str: string; transform: number[]; width: number } => "str" in it)
          .map((it) => ({ str: it.str, transform: it.transform, width: it.width }));
        pageTexts.push({ pageIndex: n - 1, items });
        pageEls.push({ el: wrap, viewport: { transform: viewport.transform, scale: viewport.scale } });
      }
      if (cancelled) return;

      // Match across the whole document, then map ranges back to pages.
      const flat = pageTexts.flatMap((p) => p.items.map((item) => ({ ...item, page: p.pageIndex })));
      const ranges: PieceRange[] = matchQuote(flat, quote);
      if (ranges.length === 0) {
        setStatus("not-found");
        return;
      }
      let first: HTMLElement | null = null;
      for (const r of ranges) {
        const item = flat[r.piece];
        if (!item.str.length) continue;
        const { el, viewport } = pageEls[item.page];
        const box = itemBox(item, viewport, r.start / item.str.length, r.end / item.str.length);
        const mark = document.createElement("div");
        mark.className = HIGHLIGHT_CLASS;
        Object.assign(mark.style, {
          left: `${box.left}px`,
          top: `${box.top}px`,
          width: `${box.width}px`,
          height: `${box.height}px`,
        });
        el.appendChild(mark);
        first ??= mark;
      }
      first?.scrollIntoView({ block: "center", behavior: "smooth" });
      setStatus("found");
    })().catch((e) => {
      console.error("[source-viewer] could not render PDF", e);
      if (!cancelled) setStatus("error");
    });

    return () => {
      cancelled = true;
    };
  }, [data, quote, zoom]);

  return (
    <div className="p-3">
      {status === "not-found" && (
        <p className="mb-2 rounded-md bg-white px-3 py-2 text-xs text-slate-600 ring-1 ring-slate-200 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700">
          Couldn&apos;t find the exact passage. Quoted: “{quote}”
        </p>
      )}
      {status === "error" && (
        <p className="mb-2 text-xs text-rose-700 dark:text-rose-300">Couldn&apos;t display this PDF.</p>
      )}
      <div ref={hostRef} />
    </div>
  );
}

/** Box of a text item on the page, optionally a slice of it (0..1 of its width). */
function itemBox(
  item: { transform: number[]; width: number },
  viewport: { transform: number[]; scale: number },
  from: number,
  to: number,
): HighlightBox {
  const [a, b, c, d, e, f] = viewport.transform;
  const [ia, ib, ic, id, ie, iff] = item.transform;
  // viewport.transform × item.transform
  const tx = [
    a * ia + c * ib,
    b * ia + d * ib,
    a * ic + c * id,
    b * ic + d * id,
    a * ie + c * iff + e,
    b * ie + d * iff + f,
  ];
  const height = Math.hypot(tx[2], tx[3]);
  const width = item.width * viewport.scale;
  return {
    left: tx[4] + width * from - 1,
    top: tx[5] - height * 0.95,
    width: Math.max(4, width * (to - from) + 2),
    height: height * 1.2,
  };
}

function TextSource({ text, quote }: { text: string; quote: string }) {
  const markRef = useRef<HTMLElement | null>(null);
  const [range] = matchQuote([{ str: text }], quote);
  useEffect(() => {
    markRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [quote]);
  return (
    <div className="m-3 whitespace-pre-wrap rounded-lg bg-white p-4 text-[13px] leading-6 text-slate-800 shadow-sm ring-1 ring-black/5 dark:bg-zinc-900 dark:text-zinc-100">
      {range ? (
        <>
          {text.slice(0, range.start)}
          <mark ref={markRef} className="rounded-[2px] bg-amber-200 px-0.5 text-inherit dark:bg-amber-500/40">
            {text.slice(range.start, range.end)}
          </mark>
          {text.slice(range.end)}
        </>
      ) : (
        <>
          <p className="mb-3 text-xs text-slate-500">Couldn&apos;t find the exact passage. Quoted: “{quote}”</p>
          {text}
        </>
      )}
    </div>
  );
}
