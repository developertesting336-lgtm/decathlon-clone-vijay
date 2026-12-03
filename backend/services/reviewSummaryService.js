import mongoose from "mongoose";
import Review from "../models/Review.js";
import Product from "../models/Product.js";
import { getCached, setCached, getNamespaceVersion } from "../utils/cache.js";

const APPROVED_VISIBILITY_FILTER = {
  $or: [{ moderationStatus: "approved" }, { moderationStatus: { $exists: false } }],
};

const SUMMARY_TTL_SECONDS = 900; // 15 minutes

const sanitizeList = (arr, maxItems = 5) => {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean)
    .slice(0, maxItems);
};

const parseGeminiJson = (rawText) => {
  if (!rawText || typeof rawText !== "string") return null;
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
};

/**
 * Deterministic fallback summary when Gemini is unavailable or unconfigured.
 */
export const buildFallbackSummary = (reviews = []) => {
  if (!Array.isArray(reviews) || reviews.length === 0) {
    return {
      available: false,
      reviewCount: 0,
      summary: "",
      pros: [],
      cons: [],
      source: "fallback",
    };
  }

  const total = reviews.length;
  const avg =
    reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) / total;
  const positiveReviews = reviews.filter((r) => Number(r.rating || 0) >= 4);
  const criticalReviews = reviews.filter((r) => Number(r.rating || 0) <= 2);
  const verifiedCount = reviews.filter((r) => r.isVerifiedPurchase).length;

  const pros = [];
  const cons = [];

  for (const r of positiveReviews) {
    const snippet = (r.title || r.comment || "").trim();
    if (snippet && pros.length < 3) {
      pros.push(snippet.length > 90 ? `${snippet.slice(0, 87)}...` : snippet);
    }
  }
  if (pros.length === 0 && positiveReviews.length > 0) {
    pros.push(`Rated ${avg.toFixed(1)}/5 across ${total} customer review(s)`);
  }
  if (verifiedCount > 0 && pros.length < 4) {
    pros.push(`Praised by ${verifiedCount} verified buyer(s)`);
  }

  for (const r of criticalReviews) {
    const snippet = (r.title || r.comment || "").trim();
    if (snippet && cons.length < 3) {
      cons.push(snippet.length > 90 ? `${snippet.slice(0, 87)}...` : snippet);
    }
  }

  const sentiment =
    avg >= 4
      ? "overwhelmingly positive"
      : avg >= 3
      ? "generally positive with mixed feedback"
      : "mixed to critical";

  return {
    available: true,
    reviewCount: total,
    averageRating: Math.round(avg * 10) / 10,
    summary: `Customer feedback is ${sentiment}, averaging ${avg.toFixed(1)} out of 5 across ${total} review${total === 1 ? "" : "s"}.`,
    pros,
    cons,
    source: "fallback",
  };
};

const callGeminiForSummary = async ({ productName, reviews }) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_CHAT_MODEL || "gemini-3.5-flash-lite";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  const reviewLines = reviews
    .slice(0, 40)
    .map((r, idx) => {
      const verifiedTag = r.isVerifiedPurchase ? " [Verified]" : "";
      const titlePart = r.title ? `${r.title} - ` : "";
      return `${idx + 1}. (${r.rating}/5${verifiedTag}) ${titlePart}${r.comment || ""}`.trim();
    })
    .join("\n");

  const prompt = `You are an e-commerce product analyst. Summarize the customer reviews below for "${productName}".
Return ONLY valid JSON matching this exact structure:
{
  "summary": "1-2 concise sentences summarizing overall customer sentiment.",
  "pros": ["short strength 1", "short strength 2"],
  "cons": ["short criticism 1"]
}
Rules:
- Base everything strictly on the provided reviews. Do not invent features or complaints.
- "pros": 2 to 4 concise bullet points (max 12 words each).
- "cons": 0 to 3 concise bullet points (max 12 words each). Return [] if there are no clear complaints.

Reviews:
${reviewLines}`;

  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 512,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini summary error ${response.status}: ${errText}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  const parsed = parseGeminiJson(rawText);

  if (!parsed || typeof parsed.summary !== "string" || !parsed.summary.trim()) {
    return null;
  }

  return {
    summary: parsed.summary.trim(),
    pros: sanitizeList(parsed.pros, 4),
    cons: sanitizeList(parsed.cons, 3),
  };
};

/**
 * Generate (or return cached) AI-powered Pros & Cons review summary for a product.
 */
export const generateReviewSummary = async (productId) => {
  const version = await getNamespaceVersion("reviews");
  const cacheKey = `cache:reviews:v${version}:summary:${productId}`;

  const cached = await getCached(cacheKey);
  if (cached && typeof cached === "object") {
    return cached;
  }

  const prodObjId = new mongoose.Types.ObjectId(productId);
  const [product, reviews] = await Promise.all([
    Product.findById(prodObjId).select("name").lean(),
    Review.find({ product: prodObjId, ...APPROVED_VISIBILITY_FILTER })
      .sort({ isVerifiedPurchase: -1, createdAt: -1 })
      .limit(50)
      .select("rating title comment isVerifiedPurchase")
      .lean(),
  ]);

  if (!reviews || reviews.length === 0) {
    const emptyResult = {
      available: false,
      reviewCount: 0,
      averageRating: 0,
      summary: "",
      pros: [],
      cons: [],
      source: "none",
    };
    await setCached(cacheKey, emptyResult, SUMMARY_TTL_SECONDS);
    return emptyResult;
  }

  const avg =
    Math.round(
      (reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
        reviews.length) *
        10,
    ) / 10;

  let result = null;
  try {
    const aiData = await callGeminiForSummary({
      productName: product?.name || "this product",
      reviews,
    });
    if (aiData) {
      result = {
        available: true,
        reviewCount: reviews.length,
        averageRating: avg,
        summary: aiData.summary,
        pros: aiData.pros,
        cons: aiData.cons,
        source: "ai",
      };
    }
  } catch (err) {
    console.warn("AI review summary fallback triggered:", err.message);
  }

  if (!result) {
    result = buildFallbackSummary(reviews);
  }

  await setCached(cacheKey, result, SUMMARY_TTL_SECONDS);
  return result;
};
