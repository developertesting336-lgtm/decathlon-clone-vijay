import { Pinecone } from "@pinecone-database/pinecone";

const DEFAULT_INDEX_NAME = "decathlon-policies";
const DEFAULT_NAMESPACE = "policies";
const UPSERT_BATCH_SIZE = 100;

let pineconeClient = null;

export function isPineconeConfigured() {
  return Boolean(process.env.PINECONE_API_KEY && (process.env.PINECONE_INDEX_NAME || DEFAULT_INDEX_NAME));
}

function getPineconeNamespace() {
  if (!process.env.PINECONE_API_KEY) {
    throw new Error("PINECONE_API_KEY is not configured.");
  }

  if (!pineconeClient) {
    pineconeClient = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
  }

  const indexName = process.env.PINECONE_INDEX_NAME || DEFAULT_INDEX_NAME;
  const namespace = process.env.PINECONE_NAMESPACE || DEFAULT_NAMESPACE;
  return pineconeClient.index(indexName).namespace(namespace);
}

/**
 * Upsert chunk vectors into Pinecone in batches with minimal metadata.
 * Expected record shape: { id, values, metadata: { documentId, documentName, category, chunkIndex, content } }
 */
export async function upsertPolicyVectors(records = []) {
  if (!Array.isArray(records) || records.length === 0) return;

  const ns = getPineconeNamespace();

  for (let i = 0; i < records.length; i += UPSERT_BATCH_SIZE) {
    const batch = records.slice(i, i + UPSERT_BATCH_SIZE).map((r) => ({
      id: r.id,
      values: r.values,
      metadata: {
        documentId: String(r.metadata.documentId),
        documentName: String(r.metadata.documentName),
        category: String(r.metadata.category),
        chunkIndex: Number(r.metadata.chunkIndex),
        content: String(r.metadata.content),
      },
    }));

    await ns.upsert({ records: batch });
  }
}

/**
 * Query Pinecone for top-K policy chunks above the configured similarity threshold.
 */
export async function queryPolicyVectors(embedding, options = {}) {
  const ns = getPineconeNamespace();
  const topK = Number(options.topK || process.env.RAG_TOP_K || 5);
  const minScore = Number(
    options.minScore ?? process.env.RAG_SIMILARITY_THRESHOLD ?? 0.7
  );

  const queryParams = {
    vector: embedding,
    topK,
    includeMetadata: true,
  };

  if (options.category) {
    queryParams.filter = { category: { $eq: options.category } };
  }

  const result = await ns.query(queryParams);
  const matches = Array.isArray(result?.matches) ? result.matches : [];

  return matches
    .filter((m) => typeof m.score === "number" && m.score >= minScore && m.metadata?.content)
    .map((m) => ({
      id: m.id,
      score: m.score,
      documentId: m.metadata.documentId,
      documentName: m.metadata.documentName,
      category: m.metadata.category,
      chunkIndex: m.metadata.chunkIndex,
      content: m.metadata.content,
    }));
}

/**
 * Delete specific vector IDs from Pinecone (used for safe replacement and document deletion).
 */
export async function deletePolicyVectors(vectorIds = []) {
  if (!Array.isArray(vectorIds) || vectorIds.length === 0) return;
  if (!isPineconeConfigured()) return;

  const ns = getPineconeNamespace();

  for (let i = 0; i < vectorIds.length; i += UPSERT_BATCH_SIZE) {
    const batch = vectorIds.slice(i, i + UPSERT_BATCH_SIZE);
    await ns.deleteMany({ ids: batch });
  }
}
