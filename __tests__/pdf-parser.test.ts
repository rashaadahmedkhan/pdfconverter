import { parsePdf } from "@/lib/pdf-parser";

// Mock pdf-parse to avoid needing a real PDF in tests
jest.mock("pdf-parse", () =>
  jest.fn().mockResolvedValue({
    text: "Hello World\n\nThis is a test document.",
    numpages: 1,
    info: {
      Title: "Test PDF",
      Author: "Test Author",
      Subject: "Test Subject",
    },
  })
);

describe("parsePdf", () => {
  const fakeBuffer = Buffer.from("fake pdf content");

  it("extracts text from PDF", async () => {
    const result = await parsePdf(fakeBuffer);
    expect(result.text).toContain("Hello World");
  });

  it("extracts title from PDF metadata", async () => {
    const result = await parsePdf(fakeBuffer);
    expect(result.title).toBe("Test PDF");
  });

  it("extracts author from PDF metadata", async () => {
    const result = await parsePdf(fakeBuffer);
    expect(result.author).toBe("Test Author");
  });

  it("extracts subject from PDF metadata", async () => {
    const result = await parsePdf(fakeBuffer);
    expect(result.subject).toBe("Test Subject");
  });

  it("returns page count", async () => {
    const result = await parsePdf(fakeBuffer);
    expect(result.numPages).toBe(1);
  });
});

describe("parsePdf with missing metadata", () => {
  beforeEach(() => {
    const pdfParse = require("pdf-parse");
    pdfParse.mockResolvedValueOnce({
      text: "Some text",
      numpages: 2,
      info: {},
    });
  });

  it("falls back to default title when metadata is missing", async () => {
    const result = await parsePdf(Buffer.from("data"));
    expect(result.title).toBe("Untitled Document");
  });

  it("falls back to default author when metadata is missing", async () => {
    // Need a second call with missing info
    const pdfParse = require("pdf-parse");
    pdfParse.mockResolvedValueOnce({
      text: "Some text",
      numpages: 2,
      info: {},
    });
    const result = await parsePdf(Buffer.from("data"));
    expect(result.author).toBe("Unknown Author");
  });
});
