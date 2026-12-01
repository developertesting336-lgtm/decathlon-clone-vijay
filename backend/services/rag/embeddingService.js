const DEFAULT_EMBEDDING_MODEL = "gemini-embedding-2";
const DEFAULT_EMBEDDING_DIMENSIONS = 768;
const EMBED_BATCH_SIZE = 50;
const REQUEST_TIMEOUT_MS = 15000;
const MAX_RETRIES = 2;

function getEmbeddingConfig() {
  const apiKey = process.env.GEMINI_API_KEY;
  const model = process.env.GEMINI_EMBEDDING_MODEL || DEFAULT_EMBEDDING_MODEL;
  const dimensions = Number(
    process.env.GEMINI_EMBEDDING_DIMENSIONS || DEFAULT_EMBEDDING_DIMENSIONS
  );
  return { apiKey, model, dimensions };
}

async function fetchWithRetry(url, options, retries = MAX_RETRIES) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });

      if (response.ok) {
        return await response.json();
      }

      const errBody = await response.text();
      const isRetryable = response.status === 429 || response.status >= 500;
      lastError = new Error(`Gemini Embedding API error (${response.status}): ${errBody}`);

      if (!isRetryable || attempt === retries) {
        throw lastError;
      }
    } catch (err) {
      lastError = err;
      if (attempt === retries) throw lastError;
    }

    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
  throw lastError;
}

/**
 * Format document chunk with retrieval-oriented context (gemini-embedding-2 uses in-text instructions).
 */
export function formatDocumentForEmbedding(chunkText, { title = "", category = "" } = {}) {
  const prefix = [
    category ? `Category: ${category}` : null,
    title ? `Document: ${title}` : null,
  ]
    .filter(Boolean)
    .join(" | ");

  return prefix ? `${prefix}\n${chunkText}` : chunkText;
}

/**
 * Format customer query with retrieval instruction (gemini-embedding-2 does not use taskType).
 */
export function formatQueryForEmbedding(query) {
  return `Instruct: Given a customer question about store policies, retrieve relevant Decathlon policy passages.\nQuery: ${query}`;
}

/**
 * Generate a single embedding vector for a customer search query.
 */
export async function generateQueryEmbedding(query) {
  const { apiKey, model, dimensions } = getEmbeddingConfig();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:embedContent?key=${apiKey}`;
  const formattedText = formatQueryForEmbedding(query);

  const data = await fetchWithRetry(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      content: {
        parts: [{ text: formattedText }],
      },
      outputDimensionality: dimensions,
    }),
  });

  const values = data?.embedding?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error("Gemini Embedding API returned an empty embedding vector.");
  }

  return values;
}

/**
 * Generate embeddings in batches for an array of policy document chunks.
 */
export async function generateDocumentEmbeddings(chunks, metadata = {}) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return [];
  }

  const { apiKey, model, dimensions } = getEmbeddingConfig();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:batchEmbedContents?key=${apiKey}`;
  const allVectors = [];

  for (let i = 0; i < chunks.length; i += EMBED_BATCH_SIZE) {
    const batch = chunks.slice(i, i + EMBED_BATCH_SIZE);
    const requests = batch.map((chunk) => ({
      model: `models/${model}`,
      content: {
        parts: [{ text: formatDocumentForEmbedding(chunk, metadata) }],
      },
      outputDimensionality: dimensions,
    }));

    const data = await fetchWithRetry(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requests }),
    });

    const embeddings = data?.embeddings;
    if (!Array.isArray(embeddings) || embeddings.length !== batch.length) {
      throw new Error(
        `Gemini batchEmbedContents returned ${embeddings?.length || 0} embeddings for ${batch.length} chunks.`
      );
    }

    for (const emb of embeddings) {
      if (!Array.isArray(emb?.values) || emb.values.length === 0) {
        throw new Error("Gemini batchEmbedContents returned an invalid embedding vector.");
      }
      allVectors.push(emb.values);
    }
  }

  return allVectors;
}
