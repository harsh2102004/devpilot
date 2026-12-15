/**
 * DevPilot Embedding Service
 * Converts code chunks and user queries into high-dimensional vector embeddings.
 * Matches Pinecone index dimensions (3072 dimensions).
 */

export const EMBEDDING_DIMENSIONS = 3072;

/**
 * Checks whether offline fallback is allowed based on environment configuration.
 * Defaults to true in non-production environments (development, test), false in production.
 * Explicitly controlled via process.env.ALLOW_OFFLINE_FALLBACK ("true" | "false").
 */
export const isOfflineFallbackAllowed = () => {
    if (process.env.ALLOW_OFFLINE_FALLBACK !== undefined) {
        const val = process.env.ALLOW_OFFLINE_FALLBACK;
        return val !== "false" && val !== false;
    }
    return process.env.NODE_ENV !== "production";
};

/**
 * Computes cosine similarity between two equal-length vectors.
 * Returns a score between -1.0 and 1.0 (1.0 = identical direction).
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number}
 */
export const cosineSimilarity = (vecA, vecB) => {
    if (!vecA || !vecB || vecA.length !== vecB.length) {
        throw new Error(`Vectors must be non-empty and of identical length (${vecA?.length} vs ${vecB?.length})`);
    }

    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        normA += vecA[i] * vecA[i];
        normB += vecB[i] * vecB[i];
    }

    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
};

/**
 * Deterministic offline embedding generator.
 * Produces unit-normalized vectors matching EMBEDDING_DIMENSIONS (3072).
 * Enables seamless local development, testing, and CI without third-party API dependencies.
 * @param {string} text
 * @param {number} [dimensions=3072]
 * @returns {number[]}
 */
export const generateOfflineEmbedding = (text, dimensions = EMBEDDING_DIMENSIONS) => {
    const vector = new Array(dimensions).fill(0);
    if (!text || typeof text !== "string") return vector;

    // Tokenize into lowercase words and code identifiers
    const tokens = text.toLowerCase().match(/[a-z0-9_]+/g) || [];
    if (tokens.length === 0) return vector;

    for (const token of tokens) {
        // Deterministic polynomial rolling hash across dimensions
        let hash = 0;
        for (let i = 0; i < token.length; i++) {
            hash = (hash << 5) - hash + token.charCodeAt(i);
            hash |= 0;
        }
        const index = Math.abs(hash) % dimensions;
        vector[index] += 1;
    }

    // Normalize to unit vector (L2 norm)
    let norm = 0;
    for (let i = 0; i < dimensions; i++) {
        norm += vector[i] * vector[i];
    }
    norm = Math.sqrt(norm);

    if (norm > 0) {
        for (let i = 0; i < dimensions; i++) {
            vector[i] = vector[i] / norm;
        }
    }

    return vector;
};

/**
 * Calls Google Gemini gemini-embedding-001 to generate a 3072-dimensional vector.
 * @param {string} text
 * @param {string} apiKey
 * @returns {Promise<number[]>}
 */
const generateGeminiEmbedding = async (text, apiKey) => {
    const model = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:embedContent?key=${encodeURIComponent(apiKey.trim())}`;

    const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            model: `models/${model}`,
            content: { parts: [{ text }] },
            outputDimensionality: EMBEDDING_DIMENSIONS,
        }),
    });

    if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Gemini Embedding API error (${response.status}): ${errBody}`);
    }

    const data = await response.json();
    const values = data?.embedding?.values;
    if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) {
        throw new Error(`Gemini Embedding returned unexpected dimension (${values?.length})`);
    }
    return values;
};

/**
 * Batch-embeds multiple texts using Google Gemini batchEmbedContents (up to 100 per call).
 * @param {string[]} texts
 * @param {string} apiKey
 * @returns {Promise<number[][]>}
 */
const generateGeminiBatchEmbeddings = async (texts, apiKey) => {
    const model = process.env.GEMINI_EMBEDDING_MODEL || "gemini-embedding-001";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:batchEmbedContents?key=${encodeURIComponent(apiKey.trim())}`;

    const requests = texts.map((text) => ({
        model: `models/${model}`,
        content: { parts: [{ text }] },
        outputDimensionality: EMBEDDING_DIMENSIONS,
    }));

    for (let attempt = 0; attempt < 2; attempt++) {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ requests }),
        });

        if (response.status === 429 && attempt === 0) {
            const errBody = await response.text();
            const retryMatch = errBody.match(/"retryDelay"\s*:\s*"(\d+)s"/);
            const waitSec = Math.min(Math.max(parseInt(retryMatch?.[1] || "5", 10), 2), 15);
            console.warn(`[Embedding] Gemini 429 quota hit; retrying batch in ${waitSec}s...`);
            await new Promise((r) => setTimeout(r, waitSec * 1000));
            continue;
        }

        if (!response.ok) {
            const errBody = await response.text();
            throw new Error(`Gemini Batch Embedding API error (${response.status}): ${errBody}`);
        }

        const data = await response.json();
        if (!Array.isArray(data?.embeddings) || data.embeddings.length !== texts.length) {
            throw new Error("Gemini Batch Embedding returned mismatched embedding count");
        }

        return data.embeddings.map((e) => e.values);
    }
};

/**
 * Generates vector embedding for a single string.
 * Priority: OpenAI text-embedding-3-large -> Gemini gemini-embedding-001 (3072-dim) -> Offline hash fallback.
 * @param {string} text
 * @returns {Promise<number[]>} 3072-dimensional float vector
 */
export const generateEmbedding = async (text) => {
    const openaiKey = process.env.OPENAI_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;

    if (openaiKey && openaiKey.trim()) {
        try {
            const response = await fetch("https://api.openai.com/v1/embeddings", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${openaiKey.trim()}`,
                },
                body: JSON.stringify({
                    model: "text-embedding-3-large",
                    dimensions: EMBEDDING_DIMENSIONS,
                    input: text,
                }),
            });

            if (!response.ok) {
                const errBody = await response.text();
                throw new Error(`OpenAI API error (${response.status}): ${errBody}`);
            }

            const data = await response.json();
            return data.data[0].embedding;
        } catch (err) {
            if (!isOfflineFallbackAllowed()) {
                throw new Error(`Embedding generation failed: ${err.message}`);
            }
            console.warn(`[Embedding] OpenAI API request failed, using offline fallback: ${err.message}`);
            return generateOfflineEmbedding(text);
        }
    }

    if (geminiKey && geminiKey.trim()) {
        try {
            return await generateGeminiEmbedding(text, geminiKey);
        } catch (err) {
            if (!isOfflineFallbackAllowed()) {
                throw new Error(`Embedding generation failed: ${err.message}`);
            }
            console.warn(`[Embedding] Gemini Embedding API request failed, using offline fallback: ${err.message}`);
            return generateOfflineEmbedding(text);
        }
    }

    if (!isOfflineFallbackAllowed()) {
        throw new Error("Embedding generation failed: OPENAI_API_KEY is missing and offline fallback is disabled.");
    }

    return generateOfflineEmbedding(text);
};

/**
 * Embeds an array of code chunks in batches to prevent rate-limiting and timeouts.
 * Attaches the computed vector to chunk.embedding.
 * @param {Array<object>} chunks - Array of chunk objects from chunker.service.js
 * @param {number} [batchSize=50] - Chunks per batch
 * @returns {Promise<Array<object>>} The same chunks with .embedding vectors attached
 */
export const embedChunksBatch = async (chunks, batchSize = 50) => {
    if (!chunks || chunks.length === 0) {
        return [];
    }

    const openaiKey = process.env.OPENAI_API_KEY;
    const geminiKey = process.env.GEMINI_API_KEY;
    const useGeminiBatch = (!openaiKey || !openaiKey.trim()) && Boolean(geminiKey && geminiKey.trim());

    const embeddedChunks = [];

    for (let i = 0; i < chunks.length; i += batchSize) {
        const batch = chunks.slice(i, i + batchSize);

        if (useGeminiBatch) {
            try {
                const vectors = await generateGeminiBatchEmbeddings(
                    batch.map((c) => c.content),
                    geminiKey
                );
                batch.forEach((chunk, idx) => {
                    embeddedChunks.push({ ...chunk, embedding: vectors[idx] });
                });
                continue;
            } catch (err) {
                if (!isOfflineFallbackAllowed()) {
                    throw new Error(`Batch embedding generation failed: ${err.message}`);
                }
                console.warn(`[Embedding] Gemini batch embedding failed, falling back per-chunk: ${err.message}`);
            }
        }

        // Process batch items in parallel
        const batchResults = await Promise.all(
            batch.map(async (chunk) => {
                const vector = await generateEmbedding(chunk.content);
                return {
                    ...chunk,
                    embedding: vector,
                };
            })
        );

        embeddedChunks.push(...batchResults);
    }

    return embeddedChunks;
};

export default {
    EMBEDDING_DIMENSIONS,
    isOfflineFallbackAllowed,
    cosineSimilarity,
    generateOfflineEmbedding,
    generateEmbedding,
    embedChunksBatch,
};
