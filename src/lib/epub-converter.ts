import Epub from "epub-gen-memory";
import { ParsedPdf } from "./pdf-parser";

/**
 * Splits raw PDF text into chapters by detecting page breaks or large gaps.
 * Returns an array of {title, content} objects for EPUB chapters.
 */
function buildChapters(text: string): { title: string; content: string }[] {
  // Split on form-feed characters (PDF page separators) or double newlines
  const rawChunks = text.split(/\f|\n{3,}/);
  const chunks = rawChunks.map((c) => c.trim()).filter(Boolean);

  if (chunks.length === 0) {
    return [{ title: "Content", content: "<p>No readable text found.</p>" }];
  }

  // Group chunks into chapters of ~3000 chars each
  const chapters: { title: string; content: string }[] = [];
  let current = "";
  let chapterIndex = 1;

  for (const chunk of chunks) {
    current += "\n\n" + chunk;
    if (current.length >= 3000) {
      chapters.push({
        title: `Chapter ${chapterIndex}`,
        content: `<p>${current.trim().replace(/\n/g, "</p><p>")}</p>`,
      });
      chapterIndex++;
      current = "";
    }
  }

  if (current.trim()) {
    chapters.push({
      title: chapters.length === 0 ? "Content" : `Chapter ${chapterIndex}`,
      content: `<p>${current.trim().replace(/\n/g, "</p><p>")}</p>`,
    });
  }

  return chapters;
}

export async function convertToEpub(parsed: ParsedPdf): Promise<Buffer> {
  const chapters = buildChapters(parsed.text);

  const content = chapters.map((ch) => ({
    title: ch.title,
    content: ch.content,
  }));

  const buffer = await Epub(
    {
      title: parsed.title,
      author: parsed.author,
      description: parsed.subject,
      lang: "en",
    },
    content
  );

  return Buffer.from(buffer);
}
