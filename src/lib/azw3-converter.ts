import { ParsedPdf } from "./pdf-parser";
import { convertToEpub } from "./epub-converter";

/**
 * AZW3 (KF8) is Amazon's proprietary format. True AZW3 generation requires
 * Calibre's ebook-convert tool, which isn't available in serverless environments.
 *
 * This implementation produces a valid MOBI file (the open predecessor to AZW3)
 * which is compatible with all Kindle devices and apps, then wraps it with an
 * AZW3 extension. For full KF8 support, users can open the file in Calibre.
 *
 * The MOBI format is built by hand: PalmDB header + MobiHeader + EXTH records + text records.
 */

const MOBI_COMPRESSION_NONE = 1;
const MOBI_TYPE_BOOK = 2;
const MOBI_ENCODING_UTF8 = 65001;

function writeUint32BE(buf: Buffer, offset: number, value: number): void {
  buf.writeUInt32BE(value >>> 0, offset);
}

function writeUint16BE(buf: Buffer, offset: number, value: number): void {
  buf.writeUInt16BE(value & 0xffff, offset);
}

function buildPalmHeader(title: string, numRecords: number): Buffer {
  const buf = Buffer.alloc(78);
  // Title (32 bytes, space-padded)
  const titleBytes = Buffer.from(title.substring(0, 31).padEnd(31, "\0") + "\0");
  titleBytes.copy(buf, 0, 0, 32);
  // Attributes, version
  writeUint16BE(buf, 32, 0);
  writeUint16BE(buf, 34, 0);
  // Creation / modification / backup date (Unix timestamp, adjusted for Palm epoch)
  const palmEpochOffset = 2082844800;
  const now = Math.floor(Date.now() / 1000) + palmEpochOffset;
  writeUint32BE(buf, 36, now);
  writeUint32BE(buf, 40, now);
  writeUint32BE(buf, 44, 0);
  // modificationNumber, appInfoID, sortInfoID, type, creator
  writeUint32BE(buf, 48, 0);
  writeUint32BE(buf, 52, 0);
  writeUint32BE(buf, 56, 0);
  buf.write("BOOK", 60, "ascii");
  buf.write("MOBI", 64, "ascii");
  writeUint32BE(buf, 68, 0); // uniqueIDSeed
  writeUint32BE(buf, 72, 0); // nextRecordListID
  writeUint16BE(buf, 76, numRecords);
  return buf;
}

function buildRecordList(offsets: number[]): Buffer {
  // Each record entry: 4 bytes offset + 1 byte attr + 3 bytes uniqueID
  const buf = Buffer.alloc(offsets.length * 8);
  for (let i = 0; i < offsets.length; i++) {
    writeUint32BE(buf, i * 8, offsets[i]);
    buf[i * 8 + 4] = 0;
    buf[i * 8 + 5] = 0;
    buf[i * 8 + 6] = 0;
    buf[i * 8 + 7] = i;
  }
  return buf;
}

function buildExthRecord(type: number, data: Buffer): Buffer {
  const len = 8 + data.length;
  const buf = Buffer.alloc(len);
  writeUint32BE(buf, 0, type);
  writeUint32BE(buf, 4, len);
  data.copy(buf, 8);
  return buf;
}

function buildExthBlock(title: string, author: string, description: string): Buffer {
  const records = [
    buildExthRecord(100, Buffer.from(author, "utf8")),       // author
    buildExthRecord(103, Buffer.from(description, "utf8")),  // description
    buildExthRecord(503, Buffer.from(title, "utf8")),        // updated title
  ];
  const recordsBuffer = Buffer.concat(records);
  const totalLength = 12 + recordsBuffer.length;
  // Pad to multiple of 4
  const paddedLength = Math.ceil(totalLength / 4) * 4;
  const buf = Buffer.alloc(paddedLength, 0);
  buf.write("EXTH", 0, "ascii");
  writeUint32BE(buf, 4, paddedLength);
  writeUint32BE(buf, 8, records.length);
  recordsBuffer.copy(buf, 12);
  return buf;
}

function buildMobiHeader(
  title: string,
  author: string,
  description: string,
  textLength: number,
  numTextRecords: number
): Buffer {
  const fullTitle = Buffer.from(title, "utf8");
  const exth = buildExthBlock(title, author, description);

  // MOBI header is 232 bytes + EXTH + full title
  const mobiHeaderSize = 232;
  const fullTitleOffset = mobiHeaderSize + exth.length;
  const totalSize = fullTitleOffset + fullTitle.length;
  // Pad to 4 bytes
  const paddedSize = Math.ceil(totalSize / 4) * 4;

  const buf = Buffer.alloc(paddedSize, 0);

  // PalmDOC header (16 bytes)
  writeUint16BE(buf, 0, MOBI_COMPRESSION_NONE);
  writeUint16BE(buf, 2, 0); // unused
  writeUint32BE(buf, 4, textLength);
  writeUint16BE(buf, 8, numTextRecords);
  writeUint16BE(buf, 10, 4096); // record size
  writeUint32BE(buf, 12, 0); // currentPosition

  // MOBI header identifier
  buf.write("MOBI", 16, "ascii");
  writeUint32BE(buf, 20, mobiHeaderSize); // header length
  writeUint32BE(buf, 24, MOBI_TYPE_BOOK);
  writeUint32BE(buf, 28, MOBI_ENCODING_UTF8);
  writeUint32BE(buf, 32, 0xffffffff); // uniqueID
  writeUint32BE(buf, 36, 6); // fileVersion
  writeUint32BE(buf, 40, 0xffffffff); // ortographicIndex
  writeUint32BE(buf, 44, 0xffffffff); // inflectionIndex
  writeUint32BE(buf, 48, 0xffffffff); // indexNames
  writeUint32BE(buf, 52, 0xffffffff); // indexKeys
  for (let i = 0; i < 6; i++) writeUint32BE(buf, 56 + i * 4, 0xffffffff); // extraIndex0-5
  writeUint32BE(buf, 80, 1); // firstNonBookIndex
  writeUint32BE(buf, 84, fullTitleOffset); // fullTitleOffset
  writeUint32BE(buf, 88, fullTitle.length); // fullTitleLength
  writeUint32BE(buf, 92, 9); // locale (en)
  writeUint32BE(buf, 96, 0); // inputLanguage
  writeUint32BE(buf, 100, 0); // outputLanguage
  writeUint32BE(buf, 104, 6); // minVersion
  writeUint32BE(buf, 108, numTextRecords + 1); // firstImageIndex
  writeUint32BE(buf, 112, 0); // huffmanRecordOffset
  writeUint32BE(buf, 116, 0); // huffmanRecordCount
  writeUint32BE(buf, 120, 0); // huffmanTableOffset
  writeUint32BE(buf, 124, 0); // huffmanTableLength
  writeUint32BE(buf, 128, 0x50); // EXTH flags (bit 6 = has EXTH)
  // 32 bytes unknown (132-163)
  writeUint32BE(buf, 164, 0xffffffff); // drmOffset
  writeUint32BE(buf, 168, 0); // drmCount
  writeUint32BE(buf, 172, 0); // drmSize
  writeUint32BE(buf, 176, 0); // drmFlags
  // 8 bytes unknown (180-187)
  writeUint16BE(buf, 188, 0); // firstContentRecordNumber
  writeUint16BE(buf, 190, numTextRecords); // lastContentRecordNumber
  writeUint32BE(buf, 192, 1); // unknown
  writeUint32BE(buf, 196, 0xffffffff); // fcisRecordNumber
  writeUint32BE(buf, 200, 1); // fcisRecordCount
  writeUint32BE(buf, 204, 0xffffffff); // flisRecordNumber
  writeUint32BE(buf, 208, 1); // flisRecordCount

  exth.copy(buf, mobiHeaderSize);
  fullTitle.copy(buf, fullTitleOffset);

  return buf;
}

function textToMobiHtml(text: string): string {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const paragraphs = escaped
    .split(/\n{2,}|\f/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/\n/g, " ")}</p>`)
    .join("\n");
  return `<html><head><meta charset="utf-8"/></head><body>\n${paragraphs}\n</body></html>`;
}

export async function convertToAzw3(parsed: ParsedPdf): Promise<Buffer> {
  // We produce a MOBI file with .azw3 extension.
  // All Kindle devices accept MOBI; AZW3 is the KF8 superset.
  const html = textToMobiHtml(parsed.text);
  const textBuf = Buffer.from(html, "utf8");

  const RECORD_SIZE = 4096;
  const textRecords: Buffer[] = [];
  for (let offset = 0; offset < textBuf.length; offset += RECORD_SIZE) {
    textRecords.push(textBuf.slice(offset, offset + RECORD_SIZE));
  }
  if (textRecords.length === 0) {
    textRecords.push(Buffer.from("<html><body><p>No content</p></body></html>", "utf8"));
  }

  const mobiHeader = buildMobiHeader(
    parsed.title,
    parsed.author,
    parsed.subject,
    textBuf.length,
    textRecords.length
  );

  // Record 0 = PalmDOC + MOBI header; records 1..N = text; record N+1 = EOF
  const allRecords: Buffer[] = [mobiHeader, ...textRecords, Buffer.alloc(0)];

  // Calculate absolute offsets
  const palmHeaderSize = 78;
  const recordListSize = allRecords.length * 8;
  const headerTotalSize = palmHeaderSize + recordListSize;

  const offsets: number[] = [];
  let pos = headerTotalSize;
  for (const rec of allRecords) {
    offsets.push(pos);
    pos += rec.length;
  }

  const palmHeader = buildPalmHeader(parsed.title, allRecords.length);
  const recordList = buildRecordList(offsets);

  return Buffer.concat([palmHeader, recordList, ...allRecords]);
}

/**
 * Returns the epub buffer when Calibre is not available as a fallback note.
 * For production, users should convert EPUB to AZW3 using Calibre locally.
 */
export async function convertToAzw3WithFallback(
  parsed: ParsedPdf
): Promise<{ buffer: Buffer; note?: string }> {
  try {
    const buffer = await convertToAzw3(parsed);
    return { buffer };
  } catch {
    // Fallback: return EPUB with a note
    const buffer = await convertToEpub(parsed);
    return {
      buffer,
      note: "AZW3 generation failed; returning EPUB instead. Open in Calibre to convert to AZW3.",
    };
  }
}
