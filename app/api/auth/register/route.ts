import { NextRequest, NextResponse } from "next/server";
import { hash } from "bcryptjs";
import { registerUser } from "@/auth";
import { isValidInviteCode, signUpOpen } from "@/lib/auth/invite-codes";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Creates an email/password account. Invite-only: needs a valid invite code. */
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      name?: string;
      inviteCode?: string;
    };

    if (!signUpOpen()) {
      return NextResponse.json(
        { error: "Sign-up with email is not open right now." },
        { status: 403 }
      );
    }
    if (!isValidInviteCode(body.inviteCode)) {
      return NextResponse.json(
        { error: "That invite code isn't valid." },
        { status: 403 }
      );
    }

    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const name = String(body.name || "").trim().slice(0, 80);

    if (!EMAIL.test(email)) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }
    if (password.length > 200) {
      return NextResponse.json({ error: "Password is too long." }, { status: 400 });
    }

    const passwordHash = await hash(password, 10);
    const user = await registerUser({
      email,
      passwordHash,
      name: name || undefined,
    });

    return NextResponse.json({
      ok: true,
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : "";
    if (/already exists/i.test(message)) {
      return NextResponse.json(
        { error: "An account with that email already exists. Sign in instead." },
        { status: 409 }
      );
    }
    console.error("[register] failed", e);
    return NextResponse.json({ error: "Failed to create account." }, { status: 500 });
  }
}
