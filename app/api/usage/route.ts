import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { usageCapUsd } from "@/lib/usage/pricing";
import { summarizeUsage } from "@/lib/usage/store";

export const dynamic = "force-dynamic";

/** The signed-in account's AI usage: total, cap, and a per-model breakdown. */
export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json({ error: "Sign in to see usage." }, { status: 401 });
  }
  try {
    const summary = await summarizeUsage(userId);
    return NextResponse.json({ ...summary, capUsd: usageCapUsd() });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load usage.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
