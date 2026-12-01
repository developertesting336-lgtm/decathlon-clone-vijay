import crypto from "crypto";
import mammoth from "mammoth";

const DEFAULT_CHUNK_SIZE = 800;
const DEFAULT_CHUNK_OVERLAP = 150;

/**
 * Extract raw text from an uploaded PDF, DOCX, or TXT buffer.
 */
export async function extractTextFromBuffer(buffer, fileType) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Cannot extract text from an empty file buffer.");
  }

  if (fileType === "txt") {
    return buffer.toString("utf8");
  }

  if (fileType === "docx") {
    const result = await mammoth.extractRawText({ buffer });
    return result?.value || "";
  }

  if (fileType === "pdf") {
    const pdfModule = await import("pdf-parse");
    if (typeof pdfModule.default === "function") {
      const parsed = await pdfModule.default(buffer);
      return parsed?.text || "";
    }
    if (typeof pdfModule.PDFParse === "function") {
      const parser = new pdfModule.PDFParse({ data: buffer });
      try {
        const parsed = await parser.getText();
        return parsed?.text || "";
      } finally {
        if (typeof parser.destroy === "function") {
          await parser.destroy().catch(() => {});
        }
      }
    }
    throw new Error("Unsupported pdf-parse module export.");
  }

  throw new Error(`Unsupported file type for extraction: ${fileType}`);
}

/**
 * Clean and normalize extracted policy text for consistent hashing and chunking.
 */
export function normalizePolicyText(rawText = "") {
  if (typeof rawText !== "string") return "";

  return rawText
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    // Remove control characters except newline and tab
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, " ")
    // Normalize smart quotes and dashes
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    // Collapse horizontal whitespace
    .replace(/[ \t]+/g, " ")
    // Trim spaces around newlines
    .replace(/ *\n */g, "\n")
    // Collapse 3+ consecutive newlines into double newline
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Compute deterministic SHA-256 hash of normalized text for duplicate detection.
 */
export function computeContentHash(normalizedText = "") {
  return crypto.createHash("sha256").update(normalizedText, "utf8").digest("hex");
}

/**
 * Split normalized policy text into overlapping chunks, preferring paragraph/sentence boundaries.
 */
export function chunkPolicyText(normalizedText = "", options = {}) {
  const chunkSize = Math.max(
    100,
    Number(options.chunkSize || process.env.RAG_CHUNK_SIZE || DEFAULT_CHUNK_SIZE)
  );
  const chunkOverlap = Math.min(
    Math.floor(chunkSize / 2),
    Math.max(0, Number(options.chunkOverlap || process.env.RAG_CHUNK_OVERLAP || DEFAULT_CHUNK_OVERLAP))
  );

  const text = (normalizedText || "").trim();
  if (!text) return [];
  if (text.length <= chunkSize) return [text];

  const chunks = [];
  let start = 0;

  while (start < text.length) {
    let end = Math.min(start + chunkSize, text.length);

    // Try to break at a natural boundary (paragraph, sentence, or space) if not at end of text
    if (end < text.length) {
      const slice = text.slice(start, end);
      const minBreak = Math.floor(chunkSize * 0.5);

      const paraBreak = slice.lastIndexOf("\n\n");
      const lineBreak = slice.lastIndexOf("\n");
      const sentenceBreak = Math.max(
        slice.lastIndexOf(". "),
        slice.lastIndexOf("? "),
        slice.lastIndexOf("! ")
      );
      const spaceBreak = slice.lastIndexOf(" ");

      if (paraBreak >= minBreak) {
        end = start + paraBreak + 2;
      } else if (sentenceBreak >= minBreak) {
        end = start + sentenceBreak + 2;
      } else if (lineBreak >= minBreak) {
        end = start + lineBreak + 1;
      } else if (spaceBreak >= minBreak) {
        end = start + spaceBreak + 1;
      }
    }

    const chunk = text.slice(start, end).trim();
    if (chunk) {
      chunks.push(chunk);
    }

    if (end >= text.length) break;

    const nextStart = end - chunkOverlap;
    start = nextStart > start ? nextStart : end;
  }

  return chunks;
}
