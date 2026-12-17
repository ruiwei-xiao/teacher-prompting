"use client";

import { useState } from "react";
import { signIn } from "next-auth/react";

export default function SignInPanel({
  callbackUrl,
  googleEnabled,
  microsoftEnabled,
  signUpEnabled = false,
  appearance = "adaptive",
  variant = "card",
  description = "Continue with Google or Microsoft to access your bots.",
}: {
  callbackUrl: string;
  googleEnabled: boolean;
  microsoftEnabled: boolean;
  /** Show "Create an account" (email sign-up needs an invite code). */
  signUpEnabled?: boolean;
  appearance?: "adaptive" | "light";
  // "plain" drops the card border and shadow, for use inside a sidebar.
  variant?: "card" | "plain";
  description?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const socialConfigured = googleEnabled || microsoftEnabled;
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState("");

  async function handleEmail(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password, name, inviteCode }),
        });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          setError(body.error || "Could not create the account.");
          setBusy(false);
          return;
        }
      }
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });
      if (!result || result.error) {
        setError("Email or password is incorrect.");
        setBusy(false);
        return;
      }
      window.location.href = callbackUrl;
    } catch {
      setError("Could not sign in. Please try again.");
      setBusy(false);
    }
  }

  const fieldClass = [
    "h-11 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-sky-500 focus:shadow-[0_0_0_3px_rgba(2,132,199,0.15)]",
    appearance === "adaptive"
      ? "dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 dark:placeholder:text-zinc-500"
      : "",
  ].join(" ");

  async function handleSocial(provider: "google" | "microsoft-entra-id") {
    setBusy(true);
    setError("");
    try {
      await signIn(provider, { callbackUrl });
    } catch (e: any) {
      setError(e?.message || "Failed to start sign in.");
      setBusy(false);
    }
  }

  const adaptive = appearance === "adaptive";

  return (
    <div
      className={[
        variant === "plain"
          ? "w-full max-w-md"
          : "w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm",
        adaptive && variant !== "plain"
          ? "dark:border-zinc-700 dark:bg-zinc-900"
          : "",
      ].join(" ")}
    >
      <div
        className={[
          "text-xs font-medium tracking-wide text-sky-700",
          adaptive ? "dark:text-sky-400" : "",
        ].join(" ")}
      >
        PAICraft
      </div>
      <h1
        className={[
          "mt-2 text-2xl font-semibold text-slate-900",
          adaptive ? "dark:text-zinc-100" : "",
        ].join(" ")}
      >
        {mode === "signup" ? "Create an account" : "Sign in"}
      </h1>
      <p
        className={[
          "mt-2 text-sm text-slate-600",
          adaptive ? "dark:text-zinc-400" : "",
        ].join(" ")}
      >
        {mode === "signup"
          ? "Sign up with your email and the invite code you were given."
          : description}
      </p>

      <div className={mode === "signup" ? "hidden" : "mt-5 space-y-3"}>
        <button
          type="button"
          onClick={() => void handleSocial("google")}
          disabled={busy || !googleEnabled}
          className={[
            "pressable flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50",
            adaptive
              ? "dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              : "",
          ].join(" ")}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M21.6 12.23c0-.82-.07-1.43-.22-2.07H12v3.92h5.5c-.11.97-.73 2.43-2.1 3.41l-.02.13 3.07 2.33.21.02c1.92-1.74 2.94-4.3 2.94-7.74z"
            />
            <path
              fill="#34A853"
              d="M12 22c2.7 0 4.96-.87 6.62-2.36l-3.26-2.49c-.87.6-2.03 1.02-3.36 1.02-2.65 0-4.9-1.74-5.7-4.14l-.13.01-3.19 2.42-.04.12C4.6 19.84 8.02 22 12 22z"
            />
            <path
              fill="#FBBC05"
              d="M6.3 14.03A5.93 5.93 0 016 12c0-.7.12-1.37.3-2.03l-.01-.14-3.23-2.46-.11.05A9.83 9.83 0 002 12c0 1.59.38 3.09 1.05 4.42l3.25-2.39z"
            />
            <path
              fill="#EA4335"
              d="M12 5.83c1.67 0 2.8.71 3.45 1.3l2.52-2.42C16.95 3.78 14.7 3 12 3 8.02 3 4.6 5.16 3.05 8.58L6.3 11c.8-2.4 3.05-4.17 5.7-4.17z"
            />
          </svg>
          Continue with Google
        </button>

        <button
          type="button"
          onClick={() => void handleSocial("microsoft-entra-id")}
          disabled={busy || !microsoftEnabled}
          className={[
            "pressable flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50",
            adaptive
              ? "dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
              : "",
          ].join(" ")}
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
            <path fill="#F25022" d="M2 2h9.5v9.5H2z" />
            <path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" />
            <path fill="#00A4EF" d="M2 12.5h9.5V22H2z" />
            <path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" />
          </svg>
          Continue with Microsoft
        </button>

        {!socialConfigured && (
          <div
            className={[
              "rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800",
              adaptive
                ? "dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                : "",
            ].join(" ")}
          >
            Google and Microsoft sign-in are not configured yet. You can
            still sign in with email.
          </div>
        )}
      </div>

      {mode === "signin" && (
        <div
          className={[
            "mt-5 flex items-center gap-3 text-xs text-slate-400",
            adaptive ? "dark:text-zinc-500" : "",
          ].join(" ")}
        >
          <span className="h-px flex-1 bg-slate-200 dark:bg-zinc-700" />
          or with email
          <span className="h-px flex-1 bg-slate-200 dark:bg-zinc-700" />
        </div>
      )}

      <form onSubmit={(e) => void handleEmail(e)} className="mt-4 space-y-2.5">
        {mode === "signup" && (
          <input
            type="text"
            autoComplete="name"
            placeholder="Your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={fieldClass}
          />
        )}
        <input
          type="email"
          required
          autoComplete="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={fieldClass}
        />
        <input
          type="password"
          required
          minLength={mode === "signup" ? 8 : undefined}
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          placeholder={mode === "signup" ? "Password (at least 8 characters)" : "Password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={fieldClass}
        />
        {mode === "signup" && (
          <input
            type="text"
            required
            autoComplete="off"
            spellCheck={false}
            placeholder="Invite code"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value)}
            className={[fieldClass, "uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal"].join(" ")}
          />
        )}
        <button
          type="submit"
          disabled={busy}
          className="pressable h-11 w-full rounded-xl bg-sky-600 text-sm font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.15)] hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy
            ? mode === "signup"
              ? "Creating account…"
              : "Signing in…"
            : mode === "signup"
              ? "Create account"
              : "Sign in with email"}
        </button>
      </form>

      {(signUpEnabled || mode === "signup") && (
        <p
          className={[
            "mt-3 text-center text-xs text-slate-500",
            adaptive ? "dark:text-zinc-400" : "",
          ].join(" ")}
        >
          {mode === "signin" ? "Have an invite code? " : "Already have an account? "}
          <button
            type="button"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError("");
            }}
            className="font-medium text-sky-700 hover:underline dark:text-sky-400"
          >
            {mode === "signin" ? "Create an account" : "Sign in"}
          </button>
        </p>
      )}

      {error && (
        <div
          className={[
            "mt-5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700",
            adaptive
              ? "dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
              : "",
          ].join(" ")}
        >
          {error}
        </div>
      )}
    </div>
  );
}
