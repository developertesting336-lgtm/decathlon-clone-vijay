import test from "node:test";
import assert from "node:assert/strict";
import {
  extractTextFromBuffer,
  normalizePolicyText,
  computeContentHash,
  chunkPolicyText,
} from "../services/rag/documentProcessorService.js";
import {
  formatDocumentForEmbedding,
  formatQueryForEmbedding,
} from "../services/rag/embeddingService.js";
import { validatePolicyFileContent } from "../middleware/policyUploadMiddleware.js";
import { POLICY_CATEGORIES } from "../models/PolicyDocument.js";
import { answerPolicyQuestion, POLICY_NOT_FOUND_FALLBACK } from "../services/rag/policyRagService.js";

test("POLICY_CATEGORIES includes all 8 required Decathlon policy categories", () => {
  const expected = [
    "Return and Refund Policy",
    "Exchange Policy",
    "Shipping and Delivery Policy",
    "Order Cancellation Policy",
    "Warranty Policy",
    "Payment Policy",
    "Privacy Policy",
    "Terms and Conditions",
  ];
  assert.deepEqual(POLICY_CATEGORIES, expected);
});

test("normalizePolicyText cleans whitespace, smart quotes, and control chars", () => {
  const raw = "  Decathlon\u2019s \u201CReturn\u201D Policy\r\n\r\n\r\n  30 days\t\treturn window.\x00  ";
  const normalized = normalizePolicyText(raw);
  assert.equal(normalized, 'Decathlon\'s "Return" Policy\n\n30 days return window.');
});

test("computeContentHash produces deterministic SHA-256 hashes", () => {
  const h1 = computeContentHash("Return within 30 days.");
  const h2 = computeContentHash("Return within 30 days.");
  const h3 = computeContentHash("Return within 14 days.");
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(h1.length, 64);
});

test("chunkPolicyText splits long text with configured overlap", () => {
  const sentence = "Customers can return unused items within 30 days with original tags. ";
  const longText = sentence.repeat(20).trim();
  const chunks = chunkPolicyText(longText, { chunkSize: 250, chunkOverlap: 50 });

  assert.ok(chunks.length > 1, "Expected multiple chunks");
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 250, `Chunk exceeded max size: ${chunk.length}`);
    assert.ok(chunk.length > 0);
  }
});

test("extractTextFromBuffer extracts UTF-8 text from TXT buffer", async () => {
  const buf = Buffer.from("Exchange Policy: Items can be exchanged within 30 days.", "utf8");
  const text = await extractTextFromBuffer(buf, "txt");
  assert.equal(text, "Exchange Policy: Items can be exchanged within 30 days.");
});

test("validatePolicyFileContent verifies magic bytes and rejects spoofed files", () => {
  assert.equal(
    validatePolicyFileContent({
      originalname: "returns.pdf",
      buffer: Buffer.from("%PDF-1.7 sample pdf content"),
    }),
    "pdf"
  );

  assert.throws(
    () =>
      validatePolicyFileContent({
        originalname: "fake.pdf",
        buffer: Buffer.from("NOT_A_PDF_HEADER"),
      }),
    /valid PDF/i
  );

  assert.equal(
    validatePolicyFileContent({
      originalname: "warranty.docx",
      buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00]),
    }),
    "docx"
  );

  assert.throws(
    () =>
      validatePolicyFileContent({
        originalname: "fake.docx",
        buffer: Buffer.from("plain text pretending to be docx"),
      }),
    /valid DOCX/i
  );

  assert.throws(
    () =>
      validatePolicyFileContent({
        originalname: "binary.txt",
        buffer: Buffer.from([0x41, 0x00, 0x42]),
      }),
    /plain text/i
  );
});

test("embedding formatters include in-text retrieval instructions", () => {
  const docPrompt = formatDocumentForEmbedding("Refunds take 5-7 business days.", {
    title: "Refund Policy",
    category: "Return and Refund Policy",
  });
  assert.match(docPrompt, /Category: Return and Refund Policy/);
  assert.match(docPrompt, /Document: Refund Policy/);

  const queryPrompt = formatQueryForEmbedding("How long do refunds take?");
  assert.match(queryPrompt, /Instruct:/);
  assert.match(queryPrompt, /Query: How long do refunds take\?/);
});

test("answerPolicyQuestion returns unavailable=true safely when Pinecone is not configured", async () => {
  const prevPinecone = process.env.PINECONE_API_KEY;
  delete process.env.PINECONE_API_KEY;

  try {
    const res = await answerPolicyQuestion("What is your return policy?");
    assert.equal(res.found, false);
    assert.equal(res.unavailable, true);
    assert.equal(res.reply, null);
    assert.deepEqual(res.sources, []);
  } finally {
    if (prevPinecone !== undefined) process.env.PINECONE_API_KEY = prevPinecone;
  }
});

test("POLICY_NOT_FOUND_FALLBACK does not invent policy timelines", () => {
  assert.doesNotMatch(POLICY_NOT_FOUND_FALLBACK, /\b\d+\s*(day|days|week|year)\b/i);
});
