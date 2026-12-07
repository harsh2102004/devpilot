import { describe, it, before, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert";
import {
    getLlmConfig,
    isOfflineFallbackAllowed,
    streamChatCompletion,
    generateCodebaseAnswer,
    CompletionResult,
} from "../src/services/llm.service.js";
import {
    generateEmbedding,
    generateOfflineEmbedding,
    EMBEDDING_DIMENSIONS,
} from "../src/services/embedding.service.js";

describe("AI Fallbacks & Provider Reporting Transparency", () => {
    const originalEnv = { ...process.env };
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
        // Reset to clean test env
        delete process.env.OPENAI_API_KEY;
        delete process.env.MOONSHOT_API_KEY;
        delete process.env.GEMINI_API_KEY;
        delete process.env.GEMINI_MODEL;
        delete process.env.LLM_PROVIDER;
        delete process.env.LLM_BASE_URL;
        delete process.env.LLM_MODEL;
        delete process.env.ALLOW_OFFLINE_FALLBACK;
        process.env.NODE_ENV = "test";
        globalThis.fetch = originalFetch;
    });

    afterEach(() => {
        globalThis.fetch = originalFetch;
    });

    after(() => {
        process.env = { ...originalEnv };
        globalThis.fetch = originalFetch;
    });

    describe("Unit: LLM Key Validation & Configuration", () => {
        it("relaxes OpenAI key validation: accepts non-sk- prefixed keys", () => {
            process.env.OPENAI_API_KEY = "custom-proxy-token-12345";
            const config = getLlmConfig();
            assert.strictEqual(config.provider, "openai");
            assert.strictEqual(config.apiKey, "custom-proxy-token-12345");
            assert.strictEqual(config.baseUrl, "https://api.openai.com/v1");
        });

        it("supports LLM_BASE_URL for custom/proxy endpoints", () => {
            process.env.LLM_BASE_URL = "http://localhost:11434/v1";
            process.env.OPENAI_API_KEY = "ollama-local";
            process.env.LLM_MODEL = "llama3:latest";

            const config = getLlmConfig();
            assert.strictEqual(config.provider, "custom");
            assert.strictEqual(config.baseUrl, "http://localhost:11434/v1");
            assert.strictEqual(config.apiKey, "ollama-local");
            assert.strictEqual(config.model, "llama3:latest");
        });

        it("returns offline provider when no API keys are configured", () => {
            const config = getLlmConfig();
            assert.strictEqual(config.provider, "offline");
            assert.strictEqual(config.model, "offline-code-analyst");
            assert.strictEqual(config.apiKey, "");
        });

        it("isOfflineFallbackAllowed evaluates ALLOW_OFFLINE_FALLBACK flag accurately", () => {
            process.env.ALLOW_OFFLINE_FALLBACK = "false";
            assert.strictEqual(isOfflineFallbackAllowed(), false);

            process.env.ALLOW_OFFLINE_FALLBACK = "true";
            assert.strictEqual(isOfflineFallbackAllowed(), true);

            delete process.env.ALLOW_OFFLINE_FALLBACK;
            process.env.NODE_ENV = "production";
            assert.strictEqual(isOfflineFallbackAllowed(), false);

            process.env.NODE_ENV = "development";
            assert.strictEqual(isOfflineFallbackAllowed(), true);

            process.env.NODE_ENV = "test";
            assert.strictEqual(isOfflineFallbackAllowed(), true);
        });
    });

    describe("Unit: streamChatCompletion Fallback Policies & Metadata", () => {
        it("throws 503 ApiError when keys missing and ALLOW_OFFLINE_FALLBACK is false", async () => {
            process.env.ALLOW_OFFLINE_FALLBACK = "false";

            await assert.rejects(
                async () => {
                    await streamChatCompletion({
                        messages: [{ role: "user", content: "Explain auth flow" }],
                    });
                },
                (err) => err.statusCode === 503 && err.message.includes("offline fallback is disabled")
            );
        });

        it("gracefully falls back and reports provider: 'offline' when fallback is allowed", async () => {
            process.env.ALLOW_OFFLINE_FALLBACK = "true";

            let capturedMeta = null;
            const result = await streamChatCompletion({
                messages: [{ role: "user", content: "How does scanning work?" }],
                onMetadata: (meta) => {
                    capturedMeta = meta;
                },
            });

            assert.ok(result instanceof CompletionResult || typeof result === "string");
            assert.strictEqual(result.provider, "offline");
            assert.strictEqual(result.model, "offline-code-analyst");
            assert.strictEqual(result.isFallback, true);
            assert.ok(result.fallbackReason.includes("Missing or unconfigured LLM API credentials"));

            assert.strictEqual(capturedMeta.provider, "offline");
            assert.strictEqual(capturedMeta.isFallback, true);
        });

        it("throws explicit error when upstream API fails (401) and ALLOW_OFFLINE_FALLBACK is false", async () => {
            process.env.OPENAI_API_KEY = "test-key";
            process.env.ALLOW_OFFLINE_FALLBACK = "false";

            globalThis.fetch = async () => ({
                ok: false,
                status: 401,
                text: async () => "Incorrect API key provided",
            });

            await assert.rejects(
                async () => {
                    await streamChatCompletion({
                        messages: [{ role: "user", content: "Hello" }],
                    });
                },
                (err) => err.statusCode === 401 && err.message.includes("Incorrect API key provided")
            );
        });

        it("falls back with accurate provider: 'offline' metadata when upstream API fails and fallback is allowed", async () => {
            process.env.OPENAI_API_KEY = "test-key";
            process.env.ALLOW_OFFLINE_FALLBACK = "true";

            globalThis.fetch = async () => ({
                ok: false,
                status: 429,
                text: async () => "Rate limit exceeded: quota depleted",
            });

            let capturedMeta = null;
            const result = await streamChatCompletion({
                messages: [{ role: "user", content: "Hello" }],
                onMetadata: (meta) => {
                    capturedMeta = meta;
                },
            });

            // Metadata must NOT deceptively report "openai"!
            assert.strictEqual(result.provider, "offline");
            assert.strictEqual(result.model, "offline-code-analyst");
            assert.strictEqual(result.isFallback, true);
            assert.ok(result.fallbackReason.includes("429"));

            assert.strictEqual(capturedMeta.provider, "offline");
            assert.strictEqual(capturedMeta.isFallback, true);
        });

        it("throws explicit 502 ApiError on network error when ALLOW_OFFLINE_FALLBACK is false", async () => {
            process.env.OPENAI_API_KEY = "test-key";
            process.env.ALLOW_OFFLINE_FALLBACK = "false";

            globalThis.fetch = async () => {
                throw new Error("ENOTFOUND api.openai.com");
            };

            await assert.rejects(
                async () => {
                    await streamChatCompletion({
                        messages: [{ role: "user", content: "Hello" }],
                    });
                },
                (err) => err.statusCode === 502 && err.message.includes("ENOTFOUND")
            );
        });
    });

    describe("Unit: generateCodebaseAnswer Provider Reporting", () => {
        it("accurately reports provider: 'offline' on fallback rather than claiming 'openai'", async () => {
            process.env.OPENAI_API_KEY = "test-key";
            process.env.ALLOW_OFFLINE_FALLBACK = "true";

            globalThis.fetch = async () => ({
                ok: false,
                status: 401,
                text: async () => "Unauthorized",
            });

            const response = await generateCodebaseAnswer({
                projectId: "proj-123",
                query: "Where is auth handled?",
            });

            assert.strictEqual(response.provider, "offline");
            assert.strictEqual(response.model, "offline-code-analyst");
            assert.strictEqual(response.isFallback, true);
            assert.ok(response.fallbackReason.includes("401"));
            assert.ok(typeof response.answer === "string");
        });
    });

    describe("Unit: Embedding Service Key Validation & Fallback Policies", () => {
        it("throws explicit Error when OPENAI_API_KEY missing and ALLOW_OFFLINE_FALLBACK is false", async () => {
            process.env.ALLOW_OFFLINE_FALLBACK = "false";

            await assert.rejects(
                async () => {
                    await generateEmbedding("sample code string");
                },
                (err) => err.message.includes("OPENAI_API_KEY is missing and offline fallback is disabled")
            );
        });

        it("generates 3072-dim polynomial hash embedding when fallback is allowed", async () => {
            process.env.ALLOW_OFFLINE_FALLBACK = "true";

            const vector = await generateEmbedding("sample code string");
            assert.strictEqual(vector.length, EMBEDDING_DIMENSIONS);

            const directOffline = generateOfflineEmbedding("sample code string");
            assert.deepStrictEqual(vector, directOffline);
        });

        it("relaxes OpenAI embedding key check: invokes fetch with non-sk- prefixed key", async () => {
            process.env.OPENAI_API_KEY = "custom-embedding-key";
            let calledUrl = null;
            let calledHeaders = null;

            globalThis.fetch = async (url, opts) => {
                calledUrl = url;
                calledHeaders = opts.headers;
                return {
                    ok: true,
                    json: async () => ({
                        data: [{ embedding: new Array(EMBEDDING_DIMENSIONS).fill(0.1) }],
                    }),
                };
            };

            const vector = await generateEmbedding("function test() {}");
            assert.strictEqual(calledUrl, "https://api.openai.com/v1/embeddings");
            assert.strictEqual(calledHeaders.Authorization, "Bearer custom-embedding-key");
            assert.strictEqual(vector.length, EMBEDDING_DIMENSIONS);
            assert.strictEqual(vector[0], 0.1);
        });

        it("throws explicit Error on fetch error when ALLOW_OFFLINE_FALLBACK is false", async () => {
            process.env.OPENAI_API_KEY = "custom-embedding-key";
            process.env.ALLOW_OFFLINE_FALLBACK = "false";

            globalThis.fetch = async () => ({
                ok: false,
                status: 401,
                text: async () => "Invalid embedding key",
            });

            await assert.rejects(
                async () => {
                    await generateEmbedding("function test() {}");
                },
                (err) => err.message.includes("Embedding generation failed")
            );
        });

        it("falls back to offline hash vector on fetch error when fallback is allowed", async () => {
            process.env.OPENAI_API_KEY = "custom-embedding-key";
            process.env.ALLOW_OFFLINE_FALLBACK = "true";

            globalThis.fetch = async () => ({
                ok: false,
                status: 429,
                text: async () => "Rate limit",
            });

            const vector = await generateEmbedding("function test() {}");
            assert.strictEqual(vector.length, EMBEDDING_DIMENSIONS);
            const expected = generateOfflineEmbedding("function test() {}");
            assert.deepStrictEqual(vector, expected);
        });
    });
});
