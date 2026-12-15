import { describe, it } from "node:test";
import assert from "node:assert";
import { parseTestOutput, parseMochaOutput, parsePytestOutput } from "../src/services/testParser.service.js";

describe("Unit: Test Output Parser (Mocha & Pytest)", () => {
    it("parses Pytest summary including passed, failed, skipped, and failure trace", () => {
        const samplePytest = [
            "============================= test session starts ==============================",
            "FAILED tests/test_auth.py::test_login - AssertionError: expected 200 got 401",
            "tests/test_auth.py:42: AssertionError",
            "=================== 1 failed, 3 passed, 2 skipped in 0.45s ===================",
        ].join("\n");

        const result = parseTestOutput({ rawOutput: samplePytest, exitCode: 1 });
        assert.strictEqual(result.runner, "pytest");
        assert.strictEqual(result.summary.passed, 3);
        assert.strictEqual(result.summary.failed, 1);
        assert.strictEqual(result.summary.skipped, 2);
        assert.strictEqual(result.summary.total, 6);
        assert.strictEqual(result.summary.durationMs, 450);
        assert.strictEqual(result.failures.length, 1);
        assert.strictEqual(result.failures[0].filePath, "tests/test_auth.py");
        assert.strictEqual(result.failures[0].line, 42);
    });

    it("parses Mocha summary with seconds duration, pending tests, and multi-line failure title", () => {
        const sampleMocha = [
            "  1285 passing (11s)",
            "  4 pending",
            "  1 failing",
            "",
            "  1) utils.etag(body, encoding)",
            "       should support strings:",
            "     AssertionError: expected 'W/\"abc\"' to equal '\"abc\"'",
            "      at Context.<anonymous> (test/utils.js:18:14)",
        ].join("\n");

        const result = parseTestOutput({ rawOutput: sampleMocha, exitCode: 1 });
        assert.strictEqual(result.runner, "mocha");
        assert.strictEqual(result.summary.passed, 1285);
        assert.strictEqual(result.summary.failed, 1);
        assert.strictEqual(result.summary.skipped, 4);
        assert.strictEqual(result.summary.total, 1290);
        assert.strictEqual(result.summary.durationMs, 11000);
        assert.strictEqual(result.failures.length, 1);
        assert.strictEqual(result.failures[0].testTitle, "utils.etag(body, encoding) should support strings");
        assert.strictEqual(result.failures[0].filePath, "test/utils.js");
        assert.strictEqual(result.failures[0].line, 18);
    });

    it("auto-detects passing Mocha output with seconds duration", () => {
        const samplePass = "\n  20 passing (2s)\n  1 pending\n";
        const result = parseTestOutput({ rawOutput: samplePass, exitCode: 0 });
        assert.strictEqual(result.runner, "mocha");
        assert.strictEqual(result.summary.passed, 20);
        assert.strictEqual(result.summary.skipped, 1);
        assert.strictEqual(result.summary.failed, 0);
        assert.strictEqual(result.summary.total, 21);
    });
});
