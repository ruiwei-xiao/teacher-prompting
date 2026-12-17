/**
 * Email/password sign-up is invite-only. Valid codes come from the
 * SIGNUP_INVITE_CODES environment variable (comma-separated). With no codes
 * set, sign-up is closed.
 */
import { timingSafeEqual } from "node:crypto";

function normalize(code: string): string {
  return code.trim().toUpperCase();
}

export function inviteCodes(raw = process.env.SIGNUP_INVITE_CODES): string[] {
  return (raw || "")
    .split(",")
    .map(normalize)
    .filter((code) => code.length >= 4);
}

export function signUpOpen(raw = process.env.SIGNUP_INVITE_CODES): boolean {
  return inviteCodes(raw).length > 0;
}

export function isValidInviteCode(
  code: unknown,
  raw = process.env.SIGNUP_INVITE_CODES,
): boolean {
  if (typeof code !== "string") return false;
  const given = Buffer.from(normalize(code));
  let ok = false;
  for (const valid of inviteCodes(raw)) {
    const expected = Buffer.from(valid);
    if (expected.length === given.length && timingSafeEqual(expected, given)) ok = true;
  }
  return ok;
}
