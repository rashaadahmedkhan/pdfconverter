import { NextRequest, NextResponse } from "next/server";
import { parsePdf } from "@/lib/pdf-parser";
import { convertToEpub } from "@/lib/epub-converter";
import { convertToAzw3WithFallback } from "@/lib/azw3-converter";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

export async function POST(req: NextRequest) {
  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const file = formData.get("file");
  const format = formData.get("format");

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }

  if (!["epub", "azw3"].includes(String(format))) {
    return NextResponse.json({ error: "Invalid format. Choose epub or azw3." }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json(
      { error: `File too large. Maximum size is 15 MB.` },
      { status: 413 }
    );
  }

  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return NextResponse.json({ error: "Only PDF files are accepted." }, { status: 415 });
  }

  const arrayBuffer = await file.arrayBuffer();
  const pdfBuffer = Buffer.from(arrayBuffer);

  let parsed;
  try {
    parsed = await parsePdf(pdfBuffer);
  } catch {
    return NextResponse.json(
      { error: "Failed to parse PDF. The file may be corrupted or password-protected." },
      { status: 422 }
    );
  }

  const targetFormat = String(format) as "epub" | "azw3";
  let outputBuffer: Buffer;
  let contentType: string;
  let filename: string;
  const baseName = file.name.replace(/\.pdf$/i, "");

  if (targetFormat === "epub") {
    try {
      outputBuffer = await convertToEpub(parsed);
    } catch {
      return NextResponse.json({ error: "EPUB conversion failed." }, { status: 500 });
    }
    contentType = "application/epub+zip";
    filename = `${baseName}.epub`;
  } else {
    const { buffer, note } = await convertToAzw3WithFallback(parsed);
    outputBuffer = buffer;
    contentType = note ? "application/epub+zip" : "application/x-mobipocket-ebook";
    filename = note ? `${baseName}.epub` : `${baseName}.azw3`;
  }

  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="${filename}"`,
    "Content-Length": String(outputBuffer.length),
    "Cache-Control": "no-store",
  });

  return new NextResponse(new Uint8Array(outputBuffer), { status: 200, headers });
}
