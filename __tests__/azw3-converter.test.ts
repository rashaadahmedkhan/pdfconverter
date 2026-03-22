import { convertToAzw3, convertToAzw3WithFallback } from "@/lib/azw3-converter";
import type { ParsedPdf } from "@/lib/pdf-parser";

// Minimal mock for epub fallback path
jest.mock("epub-gen-memory", () =>
  jest.fn().mockResolvedValue(Buffer.from("PK\x03\x04fake-epub-content"))
);

const makeParsed = (overrides?: Partial<ParsedPdf>): ParsedPdf => ({
  text: "This is the document text.\n\nSecond paragraph here.",
  numPages: 1,
  title: "Test Book",
  author: "Author Name",
  subject: "",
  ...overrides,
});

describe("convertToAzw3", () => {
  it("returns a Buffer", async () => {
    const result = await convertToAzw3(makeParsed());
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  it("starts with valid PalmDB header magic (BOOKMOBI)", async () => {
    const result = await convertToAzw3(makeParsed());
    // PalmDB record type+creator is at bytes 60-67
    const type = result.slice(60, 64).toString("ascii");
    const creator = result.slice(64, 68).toString("ascii");
    expect(type).toBe("BOOK");
    expect(creator).toBe("MOBI");
  });

  it("produces output larger than 100 bytes", async () => {
    const result = await convertToAzw3(makeParsed());
    expect(result.length).toBeGreaterThan(100);
  });

  it("handles empty text", async () => {
    const result = await convertToAzw3(makeParsed({ text: "" }));
    expect(Buffer.isBuffer(result)).toBe(true);
    expect(result.length).toBeGreaterThan(0);
  });

  it("embeds title in file", async () => {
    const result = await convertToAzw3(makeParsed({ title: "UniqueBookTitle" }));
    expect(result.toString("binary")).toContain("UniqueBookTitle");
  });
});

describe("convertToAzw3WithFallback", () => {
  it("returns buffer and no note on success", async () => {
    const { buffer, note } = await convertToAzw3WithFallback(makeParsed());
    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(note).toBeUndefined();
  });
});
