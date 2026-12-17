import { NextRequest, NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { auth } from "@/auth";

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

  try {
    // unpdf ships a pdf.js build for serverless runtimes: no canvas or
    // DOM polyfills needed, unlike pdf-parse on Vercel.
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    const { text } = await extractText(pdf, { mergePages: true });
    return NextResponse.json({ text: String(text || "").trim() });
  } catch (error) {
    console.error("[pdf-text] extraction failed", error);
    return NextResponse.json(
      { error: "Could not read that PDF. If it is a scanned document, try a text PDF or paste the text." },
      { status: 422 }
    );
  }
}
