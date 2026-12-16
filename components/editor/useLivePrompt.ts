"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import type * as Y from "yjs";
import {
  diffToSplice,
  transformIndex,
  type YDeltaOp,
} from "@/lib/app-sharing/text-binding";

export type LivePromptPeer = {
  connectionId: number;
  name: string;
  color: string;
  avatar?: string;
};

export type LivePromptStatus = "off" | "connecting" | "live" | "unavailable";

const LOCAL_ORIGIN = "paicraft-textarea";

/**
 * Bind the prompt textarea to a shared Yjs text in the Liveblocks room
 * `prompt:{appId}`. Local edits go out as small splices; remote edits replace
 * the value and keep the local caret in place.
 *
 * `onRemoteText` is called with text that came from someone else, so the
 * caller can skip its own autosave (the author's client saves it).
 */
export function useLivePrompt({
  appId,
  enabled,
  value,
  serverPrompt,
  textareaRef,
  onRemoteText,
}: {
  appId: string | undefined;
  enabled: boolean;
  value: string;
  /** Last prompt read from the database, used to seed or refresh the room. */
  serverPrompt: string | null;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onRemoteText: (text: string) => void;
}) {
  const [status, setStatus] = useState<LivePromptStatus>("off");
  const [peers, setPeers] = useState<LivePromptPeer[]>([]);
  const ytextRef = useRef<Y.Text | null>(null);
  const valueRef = useRef(value);
  const serverPromptRef = useRef(serverPrompt);
  const onRemoteTextRef = useRef(onRemoteText);
  valueRef.current = value;
  serverPromptRef.current = serverPrompt;
  onRemoteTextRef.current = onRemoteText;

  useEffect(() => {
    if (!enabled || !appId) {
      setStatus("off");
      return;
    }
    let cancelled = false;
    let cleanup: (() => void) | null = null;
    setStatus("connecting");

    void (async () => {
      try {
        const [{ createClient }, { getYjsProviderForRoom }] = await Promise.all(
          [import("@liveblocks/client"), import("@liveblocks/yjs")],
        );
        if (cancelled) return;

        const client = createClient({
          authEndpoint: `/api/apps/${encodeURIComponent(appId)}/liveblocks-auth`,
        });
        const { room, leave } = client.enterRoom(`prompt:${appId}`, {
          initialPresence: {},
        });
        const provider = getYjsProviderForRoom(room);
        const ytext = provider.getYDoc().getText("prompt");

        const readPeers = () => {
          const seen = new Set<string>();
          const next: LivePromptPeer[] = [];
          for (const other of room.getOthers()) {
            const key = other.id || String(other.connectionId);
            if (seen.has(key)) continue;
            seen.add(key);
            const info = (other.info ?? {}) as {
              name?: string;
              color?: string;
              avatar?: string;
            };
            next.push({
              connectionId: other.connectionId,
              name: info.name || "Someone",
              color: info.color || "#64748b",
              avatar: info.avatar,
            });
          }
          setPeers(next);
        };

        const observer = (event: Y.YTextEvent, transaction: Y.Transaction) => {
          if (transaction.origin === LOCAL_ORIGIN) return;
          const text = ytext.toString();
          if (text === valueRef.current) return;
          const textarea = textareaRef.current;
          const delta = event.delta as YDeltaOp[];
          let selection: [number, number] | null = null;
          if (textarea && document.activeElement === textarea) {
            selection = [
              transformIndex(delta, textarea.selectionStart),
              transformIndex(delta, textarea.selectionEnd),
            ];
          }
          valueRef.current = text;
          onRemoteTextRef.current(text);
          if (selection && textarea) {
            const [start, end] = selection;
            requestAnimationFrame(() => {
              if (document.activeElement === textarea) {
                textarea.setSelectionRange(start, end);
              }
            });
          }
        };

        const onSynced = (synced: boolean) => {
          if (!synced || cancelled) return;
          const shared = ytext.toString();
          const local = valueRef.current;
          const fromDb = serverPromptRef.current;
          const alone = room.getOthers().length === 0;
          // Seed an empty room, or refresh it from the database when nobody
          // else is here (the database may have moved on, e.g. after a revert).
          const seed = !shared
            ? local
            : alone && fromDb && fromDb !== shared
              ? local
              : null;
          if (seed !== null && seed !== shared) {
            const splice = diffToSplice(shared, seed);
            if (splice) {
              provider.getYDoc().transact(() => {
                if (splice.deleteCount)
                  ytext.delete(splice.index, splice.deleteCount);
                if (splice.insert) ytext.insert(splice.index, splice.insert);
              }, LOCAL_ORIGIN);
            }
          } else if (shared && shared !== local) {
            valueRef.current = shared;
            onRemoteTextRef.current(shared);
          }
          ytextRef.current = ytext;
          setStatus("live");
        };

        ytext.observe(observer);
        provider.on("sync", onSynced);
        if (provider.synced) onSynced(true);
        const unsubOthers = room.subscribe("others", readPeers);
        const unsubError = room.subscribe("error", () => {
          if (!cancelled) setStatus("unavailable");
        });
        readPeers();

        cleanup = () => {
          ytextRef.current = null;
          ytext.unobserve(observer);
          provider.off("sync", onSynced);
          unsubOthers();
          unsubError();
          leave();
        };
        if (cancelled) cleanup();
      } catch (error) {
        console.error("Live prompt editing unavailable:", error);
        if (!cancelled) setStatus("unavailable");
      }
    })();

    return () => {
      cancelled = true;
      cleanup?.();
      setPeers([]);
    };
  }, [appId, enabled, textareaRef]);

  // Push local edits (typing, inserted strategies, applied suggestions).
  useEffect(() => {
    const ytext = ytextRef.current;
    if (!ytext) return;
    const shared = ytext.toString();
    const splice = diffToSplice(shared, value);
    if (!splice) return;
    ytext.doc?.transact(() => {
      if (splice.deleteCount) ytext.delete(splice.index, splice.deleteCount);
      if (splice.insert) ytext.insert(splice.index, splice.insert);
    }, LOCAL_ORIGIN);
  }, [value, status]);

  return { status, peers };
}
