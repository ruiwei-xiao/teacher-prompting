"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  detectVisualizationMode,
  getVisualizationTitle,
  type VisualizationState,
  VisualizationSurface,
} from "@/components/editor/AssistantPanel";
import ChatMessageBody from "@/components/chat/ChatMessageBody";
import SourceViewer, { type OpenSource } from "@/components/references/SourceViewer";
import { parseCitations } from "@/lib/references/citations";
import {
  buildFileAttachmentText,
  CHAT_ATTACHMENT_ACCEPT,
  getSpeechRecognitionConstructor,
  readImageDataUrl,
} from "@/lib/chat-input/client";
import { getWelcomeMessage } from "@/lib/chat/welcome-message";
import ChatPrivacyControls from "./ChatPrivacyControls";
import IdentityChoiceModal from "./IdentityChoiceModal";
import PublicChatIdentityStatus, {
  type PublicChatSignedInUser,
} from "./PublicChatIdentityStatus";
import PublicChatSignInControl from "./PublicChatSignInControl";
import { createPublicChatRecording } from "./chat-recording";
import { readPublicChatResume } from "./conversation-resume";
import {
  applySharingResult,
  buildSharingRequest,
  sharingResultFromHttpStatus,
} from "./chat-sharing";
import {
  publicChatCanParticipate,
  publicChatShouldClaimOnMount,
  publicChatShowsIdentityGate,
} from "./public-chat-gate";
import { loadResumedPublicChat } from "./resume-public-chat";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  imageUrl?: string;
};

const CLAIM_URL = "/api/public-chat/identity/claim";

export default function PublishedChatbot({
  appId,
  appName,
  systemPrompt,
  isSignedIn,
  signedInUser,
  chatCallbackUrl,
  googleEnabled,
  microsoftEnabled,
}: {
  appId: string;
  appName: string;
  systemPrompt: string;
  isSignedIn: boolean;
  signedInUser: PublicChatSignedInUser | null;
  chatCallbackUrl: string;
  googleEnabled: boolean;
  microsoftEnabled: boolean;
}) {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: getWelcomeMessage(appName),
    },
  ]);
  const [busy, setBusy] = useState(false);
  const [openSource, setOpenSource] = useState<OpenSource | null>(null);
  const [listening, setListening] = useState(false);
  const [composerError, setComposerError] = useState("");
  const [attachedFileName, setAttachedFileName] = useState("");
  const [attachedFileText, setAttachedFileText] = useState("");
  const [attachedImageName, setAttachedImageName] = useState("");
  const [attachedImageUrl, setAttachedImageUrl] = useState("");
  const [visualFullscreen, setVisualFullscreen] = useState(false);
  const [visualizationState, setVisualizationState] =
    useState<VisualizationState | null>(null);
  const [sharing, setSharing] = useState(true);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [sharingError, setSharingError] = useState("");
  const [continuedAnonymously, setContinuedAnonymously] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [resumePending, setResumePending] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const sharingRef = useRef(true);
  const recording = useMemo(() => createPublicChatRecording(), []);
  const gateState = {
    isSignedIn,
    continuedAnonymously,
    signingIn,
  };
  const canParticipate =
    publicChatCanParticipate(gateState) && !resumePending;
  const showIdentityGate = publicChatShowsIdentityGate(gateState);
  const composerLocked = !canParticipate || busy;
  const visualizationMode = useMemo(
    () => detectVisualizationMode(systemPrompt || ""),
    [systemPrompt]
  );
  const latestUserMessage = [...messages]
    .reverse()
    .find((message) => message.role === "user")?.content;
  const latestAssistantMessage = [...messages]
    .reverse()
    .find((message) => message.role === "assistant")?.content;
  const assistantTurnCount = messages.filter((message) => message.role === "assistant").length;

  useEffect(() => {
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, busy]);

  useLayoutEffect(() => {
    if (!publicChatShouldClaimOnMount(isSignedIn)) {
      return;
    }
    const resume = readPublicChatResume(window.sessionStorage);
    if (resume?.appId === appId) {
      setResumePending(true);
    }
    let cancelled = false;
    void loadResumedPublicChat({
      isSignedIn,
      appId,
      storage: window.sessionStorage,
      claim: async () => {
        const response = await fetch(CLAIM_URL, { method: "POST" });
        if (!response.ok) {
          throw new Error("Failed to claim anonymous visitor history");
        }
      },
      fetchTranscript: (sessionId) => fetch(`/api/sessions/${sessionId}`),
    })
      .then((resumed) => {
        if (cancelled) {
          return;
        }
        if (!resumed) {
          if (resume?.appId === appId) {
            recording.reset();
          }
          return;
        }
        recording.resumeConversation(resumed.sessionId, resumed.messageTimes);
        if (resumed.messages.length > 0) {
          setMessages(resumed.messages);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setResumePending(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isSignedIn, appId, recording]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop?.();
    };
  }, []);

  async function send(textOverride?: string) {
    if (!canParticipate) return;
    const baseText = (textOverride ?? input).trim();
    const text =
      attachedFileText && !attachedImageUrl
        ? [baseText, attachedFileText].filter(Boolean).join("\n\n")
        : baseText;
    const userContent =
      text.trim() || (attachedImageUrl ? "(See attached image.)" : "");
    if ((!userContent.trim() && !attachedImageUrl) || busy) return;

    const userMessage: ChatMessage = {
      role: "user",
      content: userContent,
      ...(attachedImageUrl ? { imageUrl: attachedImageUrl } : {}),
    };

    const nextMessages = [...messages, userMessage];

    setMessages(nextMessages);
    setComposerError("");
    setInput("");
    setAttachedFileName("");
    setAttachedFileText("");
    setAttachedImageName("");
    setAttachedImageUrl("");
    setBusy(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          appId,
          messages: nextMessages,
          visualizationState,
          recording: recording.buildPayload(nextMessages, {
            ownerSharing: sharingRef.current,
          }),
        }),
      });

      const body = await res.json();
      if (!res.ok) {
        throw new Error(body?.error || "Failed to send message");
      }

      const reply = String(body?.reply ?? "");
      setMessages((current) => [...current, { role: "assistant", content: reply }]);
      // Open the cited file beside the answer, scrolled to the quote.
      const [cited] = parseCitations(reply).citations;
      if (cited) setOpenSource(cited);
    } catch (e: any) {
      setMessages((current) => [
        ...current,
        {
          role: "assistant",
          content: `Sorry—something went wrong: ${e?.message || e}`,
        },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleSharing() {
    if (!canParticipate) return;
    if (sharingBusy) return;

    const previous = sharing;
    const requested = !sharing;
    sharingRef.current = requested;
    setSharing(requested);
    setSharingError("");
    recording.setOwnerSharing(requested);
    setSharingBusy(true);
    try {
      const request = buildSharingRequest(recording.sessionId, requested);
      const res = await fetch(request.url, {
        method: request.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request.body),
      });
      await res.json().catch(() => ({}));
      const next = applySharingResult(
        previous,
        requested,
        sharingResultFromHttpStatus(res.status)
      );
      sharingRef.current = next.sharing;
      setSharing(next.sharing);
      setSharingError(next.error ?? "");
      recording.setOwnerSharing(next.sharing);
    } catch {
      const next = applySharingResult(previous, requested, { ok: false });
      sharingRef.current = next.sharing;
      setSharing(next.sharing);
      setSharingError(next.error ?? "");
      recording.setOwnerSharing(next.sharing);
    } finally {
      setSharingBusy(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!canParticipate) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  }

  function toggleVoiceInput() {
    if (!canParticipate) return;
    const Recognition = getSpeechRecognitionConstructor();
    if (!Recognition) {
      setComposerError("Voice input is not supported in this browser.");
      return;
    }

    if (listening) {
      recognitionRef.current?.stop?.();
      setListening(false);
      return;
    }

    const recognition = new Recognition();
    recognitionRef.current = recognition;
    recognition.lang = navigator.language || "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;

    recognition.onstart = () => {
      setComposerError("");
      setListening(true);
    };
    recognition.onresult = (event: any) => {
      const transcript = Array.from(event.results)
        .map((result: any) => result[0]?.transcript || "")
        .join(" ");
      setInput(transcript.trim());
    };
    recognition.onerror = () => {
      setComposerError("Voice input failed. Please try again.");
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    if (!canParticipate) return;
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    try {
      if (file.type.startsWith("image/")) {
        const dataUrl = await readImageDataUrl(file);
        setAttachedImageName(file.name);
        setAttachedImageUrl(dataUrl);
        setAttachedFileName("");
        setAttachedFileText("");
      } else {
        const attachmentText = await buildFileAttachmentText(file);
        setAttachedFileName(file.name);
        setAttachedFileText(attachmentText);
        setAttachedImageName("");
        setAttachedImageUrl("");
      }
      setComposerError("");
    } catch (error: any) {
      setComposerError(error?.message || "Could not read that file.");
    }
  }

  return (
    <div className="flex h-dvh flex-row justify-center gap-4 overflow-hidden bg-slate-50 px-4 py-4 scheme-light">
      <div
        className={[
          "flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white",
          openSource ? "max-w-3xl" : "max-w-4xl",
        ].join(" ")}
      >
        <div className="shrink-0 border-b border-slate-200 bg-white px-6 py-4">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                  Published chatbot
                </div>
              </div>
              <h1 className="type-title mt-2 truncate text-2xl text-slate-900">
                {appName}
              </h1>
            </div>
            <PublicChatIdentityStatus
              signedInUser={signedInUser}
              anonymous={continuedAnonymously && !isSignedIn}
              callbackUrl={chatCallbackUrl}
              appId={appId}
              sessionId={recording.sessionId}
              googleEnabled={googleEnabled}
              microsoftEnabled={microsoftEnabled}
              onAnonymousLogIn={() => setSigningIn(true)}
            />
          </div>
          <ChatPrivacyControls
            sharing={sharing}
            busy={sharingBusy || !canParticipate}
            onToggle={() => void handleToggleSharing()}
          />
          {sharingError ? (
            <p className="mt-2 text-xs text-red-600">{sharingError}</p>
          ) : null}
        </div>

        <div
          ref={listRef}
          className="scroll-fade-y flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-slate-50/60 px-6 py-5"
        >
          {visualizationMode && visualizationMode !== "spacing-testing" && (
            <div
              className={[
                "border border-slate-200 bg-white shadow-sm",
                visualFullscreen
                  ? "fixed inset-4 z-50 flex flex-col overflow-hidden rounded-xl"
                  : "rounded-2xl",
              ].join(" ")}
            >
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                <div>
                  <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                    {visualFullscreen ? "Fullscreen visualization" : "Visualized element"}
                  </div>
                  <div className="mt-1 text-sm font-medium text-slate-800">
                    {getVisualizationTitle(visualizationMode, visualFullscreen)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setVisualFullscreen((current) => !current)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {visualFullscreen ? "Close" : "Fullscreen"}
                </button>
              </div>
              <div className={visualFullscreen ? "flex-1 overflow-auto bg-slate-50 p-6" : "p-4"}>
                <VisualizationSurface
                  mode={visualizationMode}
                  appId={appId}
                  latestUserMessage={latestUserMessage}
                  latestAssistantMessage={latestAssistantMessage}
                  assistantTurnCount={assistantTurnCount}
                  onStateChange={setVisualizationState}
                />
              </div>
            </div>
          )}

          {messages.map((message, index) => (
            <div
              key={index}
              className={[
                "anim-rise flex flex-col",
                message.role === "user" ? "items-end" : "items-start",
              ].join(" ")}
            >
              <div className="mb-1 px-2 text-xs font-medium text-slate-500">
                {message.role === "user" ? "You" : `${appName} buddy`}
              </div>
              <div className="flex items-end gap-2">
                {message.role === "assistant" && (
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-600">
                    AI
                  </div>
                )}
                <div
                  className={[
                    "max-w-[85%] space-y-2 rounded-xl border px-4 py-2.5 text-[15px] leading-7",
                    message.role === "user"
                      ? "border-sky-200 bg-sky-50 text-slate-800"
                      : "border-slate-200 bg-white text-slate-800",
                  ].join(" ")}
                >
                  {message.role === "user" && message.imageUrl ? (
                    <img
                      src={message.imageUrl}
                      alt="Your attachment"
                      className="max-h-48 max-w-full rounded-lg border border-sky-200 object-contain"
                    />
                  ) : null}
                  <ChatMessageBody
                    content={message.content}
                    onOpenSource={setOpenSource}
                    activeSource={openSource}
                  />
                </div>
              </div>
            </div>
          ))}

          {visualizationMode === "spacing-testing" && (
            <div className="flex flex-col items-start">
              <div className="mb-1 px-2 text-xs font-medium text-slate-500">
                {appName} buddy
              </div>
              <div className="flex items-end gap-2">
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-600">
                  AI
                </div>
                <VisualizationSurface
                  mode={visualizationMode}
                  appId={appId}
                  latestUserMessage={latestUserMessage}
                  latestAssistantMessage={latestAssistantMessage}
                  assistantTurnCount={assistantTurnCount}
                  embedded={true}
                  onStateChange={setVisualizationState}
                />
              </div>
            </div>
          )}

          {busy && (
            <div className="anim-rise flex items-end gap-2" role="status" aria-label="Bot is typing">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-semibold text-slate-600">
                AI
              </div>
              <div className="flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-4 text-slate-400">
                <span className="typing-dot" />
                <span className="typing-dot" />
                <span className="typing-dot" />
              </div>
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-white px-6 py-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={composerLocked}
              className="pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover-ok:bg-slate-50 hover-ok:text-slate-700 disabled:opacity-50"
              title="Upload file or image"
              aria-label="Upload file or image"
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M13.5 7.5l-5.3 5.3a1.8 1.8 0 01-2.5-2.5l5.6-5.6a3 3 0 014.2 4.2l-5.8 5.8a4.2 4.2 0 01-5.9-5.9l5.2-5.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>
            <button
              type="button"
              onClick={toggleVoiceInput}
              disabled={composerLocked}
              className={[
                "pressable flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border disabled:opacity-50",
                listening
                  ? "border-red-300 bg-red-50 text-red-600"
                  : "border-slate-200 text-slate-500 hover-ok:bg-slate-50 hover-ok:text-slate-700",
              ].join(" ")}
              title={listening ? "Stop voice input" : "Start voice input"}
              aria-label={listening ? "Stop voice input" : "Start voice input"}
            >
              <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="7.5" y="2.5" width="5" height="9" rx="2.5" /><path d="M4.5 9.5a5.5 5.5 0 0011 0M10 15v2.5" strokeLinecap="round" /></svg>
            </button>
            <input
              className="h-11 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-4 text-slate-800 outline-none placeholder:text-slate-400 focus:border-slate-400 focus:shadow-[0_0_0_3px_rgba(2,132,199,0.12)]"
              placeholder={
                listening ? "Listening..." : "Message, voice, file, or image"
              }
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              disabled={composerLocked}
            />
            <button
              type="button"
              onClick={() => void send()}
              disabled={composerLocked}
              className="pressable h-11 shrink-0 rounded-lg bg-sky-600 px-5 font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] hover-ok:bg-sky-700 disabled:opacity-50"
            >
              Send
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept={CHAT_ATTACHMENT_ACCEPT}
            onChange={handleFileChange}
          />
          {attachedFileName && (
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
                Attached: {attachedFileName}
              </span>
              <button
                type="button"
                onClick={() => {
                  setAttachedFileName("");
                  setAttachedFileText("");
                }}
                className="text-slate-500 hover:text-slate-700"
              >
                Remove
              </button>
            </div>
          )}
          {attachedImageName && attachedImageUrl && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1">
                Image: {attachedImageName}
              </span>
              <img
                src={attachedImageUrl}
                alt=""
                className="h-14 w-14 rounded-lg border border-slate-200 object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  setAttachedImageName("");
                  setAttachedImageUrl("");
                }}
                className="text-slate-500 hover:text-slate-700"
              >
                Remove
              </button>
            </div>
          )}
          {composerError && (
            <p className="mt-2 text-xs text-red-600">{composerError}</p>
          )}
          <p className="mt-2 text-xs text-slate-500">
            Text files, images, and voice are supported.
          </p>
        </div>
      </div>

      {openSource ? (
        <SourceViewer
          key={`${openSource.id}|${openSource.quote}`}
          source={openSource}
          onClose={() => setOpenSource(null)}
          className="fixed inset-0 z-40 lg:static lg:z-auto lg:w-[44%] lg:max-w-3xl lg:shrink-0 lg:rounded-xl lg:border"
        />
      ) : null}

      {showIdentityGate ? (
        <IdentityChoiceModal
          onLogIn={() => setSigningIn(true)}
          onContinueAnonymously={() => setContinuedAnonymously(true)}
        />
      ) : null}
      {signingIn && !isSignedIn ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/35 p-4">
          <PublicChatSignInControl
            variant="panel"
            callbackUrl={chatCallbackUrl}
            appId={appId}
            sessionId={recording.sessionId}
            googleEnabled={googleEnabled}
            microsoftEnabled={microsoftEnabled}
          />
        </div>
      ) : null}
      {visualizationMode && visualizationMode !== "spacing-testing" && visualFullscreen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/45"
          onClick={() => setVisualFullscreen(false)}
        />
      )}
    </div>
  );
}
