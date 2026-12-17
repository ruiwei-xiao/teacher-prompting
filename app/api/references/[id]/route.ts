import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getAppById } from "@/lib/app-store/store";
import { resolveAppAccess } from "@/lib/app-sharing/access";
import { getReferenceFile } from "@/lib/references/store";

export const runtime = "nodejs";

/**
 * Serve a stored reference file to anyone who may chat with or view its
 * bot: students of a published bot, and the bot's owner and collaborators.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const file = await getReferenceFile(id);
  if (!file) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const app = await getAppById(file.appId);
  if (!app) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!app.publishedAt) {
    const session = await auth();
    const role = await resolveAppAccess(app, session?.user ?? null);
    if (!role) return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "X-Reference-Name": encodeURIComponent(file.name),
      ...(file.sourceUrl ? { "X-Reference-Url": encodeURIComponent(file.sourceUrl) } : {}),
    },
  });
}
