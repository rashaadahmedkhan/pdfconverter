import pdfParse from "pdf-parse";

export interface ParsedPdf {
  text: string;
  numPages: number;
  title: string;
  author: string;
  subject: string;
}

export async function parsePdf(buffer: Buffer): Promise<ParsedPdf> {
  const data = await pdfParse(buffer);

  const title =
    (data.info?.Title as string | undefined) ||
    "Untitled Document";
  const author =
    (data.info?.Author as string | undefined) ||
    "Unknown Author";
  const subject =
    (data.info?.Subject as string | undefined) ||
    "";

  return {
    text: data.text,
    numPages: data.numpages,
    title,
    author,
    subject,
  };
}
