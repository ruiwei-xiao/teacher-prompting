import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { issuePromptRoomToken } from "@/lib/app-sharing/liveblocks";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ appId: string }> },
) {
  try {
    const { appId } = await params;
    const session = await auth();
    const result = await issuePromptRoomToken({ appId, user: session?.user });
    // Liveblocks expects the raw authorize() body.
    return new Response(result.body, {
      status: result.status,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to authorize Liveblocks";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
