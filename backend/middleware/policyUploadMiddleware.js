import multer from "multer";
import path from "path";

const ALLOWED_EXTENSIONS = new Set([".pdf", ".docx", ".txt"]);
const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
]);

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || "").toLowerCase();
  const mime = (file.mimetype || "").toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return cb(
      new Error("Invalid file extension. Only .pdf, .docx, and .txt files are allowed."),
      false
    );
  }

  if (!ALLOWED_MIME_TYPES.has(mime)) {
    return cb(
      new Error("Invalid MIME type. Only PDF, DOCX, and TXT documents are allowed."),
      false
    );
  }

  cb(null, true);
};

/**
 * Verify actual file buffer signatures (magic bytes) to prevent spoofed extensions/MIME types.
 */
export function validatePolicyFileContent(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
    throw new Error("Uploaded file is empty.");
  }

  const ext = path.extname(file.originalname || "").toLowerCase();
  const header = file.buffer.subarray(0, 8);

  if (ext === ".pdf") {
    if (header.subarray(0, 5).toString("ascii") !== "%PDF-") {
      throw new Error("File content does not match a valid PDF document.");
    }
    return "pdf";
  }

  if (ext === ".docx") {
    // DOCX is a ZIP archive starting with PK\x03\x04 (or PK\x05\x06 for empty zip)
    const isZip =
      header[0] === 0x50 &&
      header[1] === 0x4b &&
      (header[2] === 0x03 || header[2] === 0x05);
    if (!isZip) {
      throw new Error("File content does not match a valid DOCX document.");
    }
    return "docx";
  }

  if (ext === ".txt") {
    // Reject binary files masquerading as .txt (null bytes)
    if (file.buffer.includes(0x00)) {
      throw new Error("File content does not match a valid plain text document.");
    }
    return "txt";
  }

  throw new Error("Unsupported policy document type.");
}

const policyUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10 MB max
  },
});

export default policyUpload;
