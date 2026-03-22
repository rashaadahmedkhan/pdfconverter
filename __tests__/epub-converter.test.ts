import { convertToEpub } from "@/lib/epub-converter";
import type { ParsedPdf } from "@/lib/pdf-parser";

jest.mock("epub-gen-memory", () =>
  jest.fn().mockResolvedValue(Buffer.from("PK\x03\x04fake-epub-zip-content"))
);

const makeParsed = (overrides?: Partial<ParsedPdf>): ParsedPdf => ({
  text: "Introduction\n\nThis is chapter one content.\n\nChapter two starts here.",
  numPages: 3,
  title: "My Book",
  author: "Jane Doe",
  subject: "A great subject",
  ...overrides,
});

describe("convertToEpub", () => {
  it("returns a Buffer", async () => {
    const result = await convertToEpub(makeParsed());
    expect(Buffer.isBuffer(result)).toBe(true);
  });

  it("calls epub-gen-memory with correct title and author", async () => {
    const epubGen = require("epub-gen-memory");
    await convertToEpub(makeParsed());
    const [options] = epubGen.mock.calls[epubGen.mock.calls.length - 1];
    expect(options.title).toBe("My Book");
    expect(options.author).toBe("Jane Doe");
  });

  it("includes content chapters", async () => {
    const epubGen = require("epub-gen-memory");
    await convertToEpub(makeParsed());
    const [, content] = epubGen.mock.calls[epubGen.mock.calls.length - 1];
    expect(Array.isArray(content)).toBe(true);
    expect(content.length).toBeGreaterThan(0);
  });

  it("handles empty text gracefully", async () => {
    const epubGen = require("epub-gen-memory");
    await convertToEpub(makeParsed({ text: "" }));
    const [, content] = epubGen.mock.calls[epubGen.mock.calls.length - 1];
    expect(content[0].content).toContain("No readable text found");
  });
});
