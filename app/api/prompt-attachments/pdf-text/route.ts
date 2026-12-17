import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getAppForEditor } from "@/lib/app-sharing/access";
import { extractPdfText } from "@/lib/references/extract";
import { saveReferenceFile } from "@/lib/references/store";

export const runtime = "nodejs";

const MAX_PDF_BYTES = 15 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing file" }, { status: 400 });
  }

  const name = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || name.endsWith(".pdf");
  if (!isPdf) {
    return NextResponse.json({ error: "PDF files only" }, { status: 400 });
  }

  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: "PDF must be about 15MB or smaller." },
      { status: 400 }
    );
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  let text: string;
  try {
    text = await extractPdfText(new Uint8Array(bytes));
  } catch (error) {
    console.error("[pdf-text] extraction failed", error);
    return NextResponse.json(
      { error: "Could not read that PDF. If it is a scanned document, try a text PDF or paste the text." },
      { status: 422 }
    );
  }

  // Keep the original when it belongs to a bot, so chats can open it beside answers.
  let sourceId: string | null = null;
  const appId = formData.get("appId");
  if (typeof appId === "string" && appId) {
    const access = await getAppForEditor(appId, session.user);
    if (access) {
      try {
        sourceId = await saveReferenceFile({
          ownerId: access.app.ownerId || session.user.id,
          appId,
          name: file.name,
          mime: "application/pdf",
          bytes,
        });
      } catch (error) {
        console.error("[pdf-text] could not store the original", error);
      }
    }
  }

  return NextResponse.json({ text, sourceId });
}
