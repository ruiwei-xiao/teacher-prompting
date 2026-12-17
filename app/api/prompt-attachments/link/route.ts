import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getAppForEditor } from "@/lib/app-sharing/access";
import { extractPdfText, htmlToText } from "@/lib/references/extract";
import { fetchPublicLink, LinkFetchError } from "@/lib/references/safe-fetch";
import { saveReferenceFile } from "@/lib/references/store";

export const runtime = "nodejs";

/** Read a public syllabus link (PDF or web page) and keep a copy for the bot. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  let body: { url?: unknown; appId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
  const rawUrl = typeof body.url === "string" ? body.url : "";
  const appId = typeof body.appId === "string" ? body.appId : "";
  const access = appId ? await getAppForEditor(appId, session.user) : null;
  if (!access) {
    return NextResponse.json({ error: "Bot not found" }, { status: 404 });
  }

  try {
    const { url, contentType, bytes } = await fetchPublicLink(rawUrl);
    const isPdf =
      contentType.includes("application/pdf") ||
      bytes.subarray(0, 5).toString("latin1") === "%PDF-";
    const fileName = decodeURIComponent(url.pathname.split("/").filter(Boolean).pop() || url.hostname);

    let name: string;
    let text: string;
    let stored: { mime: string; bytes: Buffer };
    if (isPdf) {
      name = fileName.toLowerCase().endsWith(".pdf") ? fileName : `${fileName}.pdf`;
      text = await extractPdfText(new Uint8Array(bytes));
      stored = { mime: "application/pdf", bytes };
    } else if (contentType.includes("html") || contentType.startsWith("text/") || !contentType) {
      const raw = bytes.toString("utf-8");
      const page = contentType.includes("html") || /<html|<body/i.test(raw) ? htmlToText(raw) : { title: "", text: raw.trim() };
      name = page.title || url.hostname;
      text = page.text;
      stored = { mime: "text/plain; charset=utf-8", bytes: Buffer.from(text, "utf-8") };
    } else {
      return NextResponse.json(
        { error: "That link isn't a web page or a PDF. Download the file and upload it instead." },
        { status: 422 }
      );
    }
    if (!text.trim()) {
      return NextResponse.json(
        { error: "No readable text on that page. It may need a sign-in; try uploading the file instead." },
        { status: 422 }
      );
    }

    const sourceId = await saveReferenceFile({
      ownerId: access.app.ownerId || session.user.id,
      appId,
      name,
      mime: stored.mime,
      bytes: stored.bytes,
      sourceUrl: url.toString(),
    });
    return NextResponse.json({ name, text, sourceId, url: url.toString() });
  } catch (error) {
    if (error instanceof LinkFetchError) {
      return NextResponse.json({ error: error.message }, { status: 422 });
    }
    console.error("[link] could not read link", error);
    return NextResponse.json(
      { error: "Couldn't read that link. Try again, or upload the file instead." },
      { status: 422 }
    );
  }
}
