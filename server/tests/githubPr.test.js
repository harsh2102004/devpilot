import { describe, it, before, after } from "node:test";
import assert from "node:assert";
import mongoose from "mongoose";
import { app, request, generateTestToken } from "./testHelper.js";
import { initTestDb, closeTestDb } from "./testDb.js";
import {
    parseGitHubRepoUrl,
    formatBranchName,
    generatePrDescription,
    createAutomatedPullRequest,
} from "../src/services/githubPr.service.js";
import User from "../src/models/User.js";
import Project from "../src/models/project.js";

describe("GitHub PR Service & Controller: Mock Mode & Parameter Control", () => {
    let testUser;
    let userToken;
    let otherUser;
    let otherToken;
    let testProject;

    const originalEnv = { ...process.env };

    before(async () => {
        await initTestDb();

        const userId = new mongoose.Types.ObjectId();
        testUser = await User.create({
            _id: userId,
            fullName: "PR Tester",
            username: `pr_tester_${Date.now()}`,
            email: `pr_tester_${Date.now()}@example.com`,
            password: "SecurePassword123",
        });
        userToken = generateTestToken(userId.toString(), { email: testUser.email });

        const otherId = new mongoose.Types.ObjectId();
        otherUser = await User.create({
            _id: otherId,
            fullName: "Other PR User",
            username: `other_pr_${Date.now()}`,
            email: `other_pr_${Date.now()}@example.com`,
            password: "SecurePassword123",
        });
        otherToken = generateTestToken(otherId.toString(), { email: otherUser.email });

        testProject = await Project.create({
            name: "PR Integration Project",
            repoUrl: "https://github.com/devpilot-ai/test-repo",
            repoBranch: "main",
            owner: userId,
        });
    });

    after(async () => {
        process.env = { ...originalEnv };
        await closeTestDb();
    });

    describe("Unit: URL & Branch Utilities", () => {
        it("parseGitHubRepoUrl parses standard HTTPS GitHub URLs", () => {
            const { owner, repo } = parseGitHubRepoUrl("https://github.com/octocat/Hello-World.git");
            assert.strictEqual(owner, "octocat");
            assert.strictEqual(repo, "Hello-World");
        });

        it("parseGitHubRepoUrl parses shorthand GitHub URLs", () => {
            const { owner, repo } = parseGitHubRepoUrl("octocat/Shorthand-Repo");
            assert.strictEqual(owner, "octocat");
            assert.strictEqual(repo, "Shorthand-Repo");
        });

        it("parseGitHubRepoUrl parses SSH GitHub URLs", () => {
            const { owner, repo } = parseGitHubRepoUrl("git@github.com:facebook/react.git");
            assert.strictEqual(owner, "facebook");
            assert.strictEqual(repo, "react");
        });

        it("parseGitHubRepoUrl throws 400 on non-GitHub hosts", () => {
            assert.throws(
                () => parseGitHubRepoUrl("https://gitlab.com/owner/repo"),
                (err) => err.statusCode === 400 && err.message.includes("GitHub repository URL")
            );
        });

        it("formatBranchName generates sanitized branch names", () => {
            const branch = formatBranchName({
                filePath: "src/controllers/auth.controller.js",
            });
            assert.ok(branch.startsWith("devpilot/fix-auth-controller-"));

            const customBranch = formatBranchName({
                filePath: "src/utils/calc.js",
                customName: "My Feature Branch & Special #Chars",
            });
            assert.ok(!customBranch.includes(" "));
            assert.ok(!customBranch.includes("&"));
            assert.ok(!customBranch.includes("#"));
            assert.strictEqual(customBranch, "My-Feature-Branch-Special-Chars");
        });

        it("generatePrDescription formats complete Markdown report", () => {
            const description = generatePrDescription({
                projectName: "DevPilot",
                filePath: "src/auth.js",
                failure: {
                    testName: "Login Failure",
                    errorMessage: "Expected 200 got 401",
                },
                patch: {
                    explanation: "Fixed missing auth header",
                    unifiedDiff: "--- a/src/auth.js\n+++ b/src/auth.js",
                },
                verificationReport: {
                    status: "passed",
                    totalTests: 10,
                    passedTests: 10,
                    durationMs: 1500,
                },
            });

            assert.ok(description.includes("DevPilot Autonomous Bugfix"));
            assert.ok(description.includes("Fixed missing auth header"));
            assert.ok(description.includes("Expected 200 got 401"));
            assert.ok(description.includes("100% Passed"));
        });
    });

    describe("Unit: createAutomatedPullRequest Mock Mode & Decoupling", () => {
        it("returns mock PR result when mock: true", async () => {
            const result = await createAutomatedPullRequest({
                token: null,
                repoUrl: "https://github.com/example/repo",
                filePath: "src/index.js",
                modifiedContent: "console.log('fixed');",
                mock: true,
            });

            assert.strictEqual(result.success, true);
            assert.strictEqual(result.mock, true);
            assert.strictEqual(result.simulated, true);
            assert.strictEqual(result.owner, "example");
            assert.strictEqual(result.repo, "repo");
            assert.ok(typeof result.prNumber === "number");
            assert.ok(result.prUrl.includes("https://github.com/example/repo/pull/"));
            assert.ok(result.commitSha.startsWith("mock-sha-"));
        });

        it("returns mock PR result when token is 'mock-github-token'", async () => {
            const result = await createAutomatedPullRequest({
                token: "mock-github-token",
                repoUrl: "https://github.com/example/repo",
                filePath: "src/index.js",
                modifiedContent: "console.log('fixed');",
                mock: false,
            });

            assert.strictEqual(result.success, true);
            assert.strictEqual(result.mock, true);
            assert.strictEqual(result.simulated, true);
        });

        it("decouples process.env.NODE_ENV === 'test': throws 401 when mock is false and token is missing", async () => {
            // Even though process.env.NODE_ENV is 'test', setting mock: false must NOT auto-mock!
            assert.strictEqual(process.env.NODE_ENV, "test");
            await assert.rejects(
                async () => {
                    await createAutomatedPullRequest({
                        token: null,
                        repoUrl: "https://github.com/example/repo",
                        filePath: "src/index.js",
                        modifiedContent: "console.log('fixed');",
                        mock: false,
                    });
                },
                (err) => err.statusCode === 401 && err.message.includes("GitHub access token is required")
            );
        });
    });

    describe("Integration: POST /api/test/:projectId/create-pr", () => {
        it("rejects unauthorized caller with HTTP 401", async () => {
            const res = await request(app)
                .post(`/api/test/${testProject._id}/create-pr`)
                .send({
                    filePath: "src/index.js",
                    modifiedContent: "console.log('fix');",
                });

            assert.strictEqual(res.statusCode, 401);
        });

        it("rejects non-owner tenant with HTTP 404", async () => {
            const res = await request(app)
                .post(`/api/test/${testProject._id}/create-pr`)
                .set("Authorization", `Bearer ${otherToken}`)
                .send({
                    filePath: "src/index.js",
                    modifiedContent: "console.log('fix');",
                });

            assert.strictEqual(res.statusCode, 404);
        });

        it("rejects when requireLiveToken: true and no GitHub token is configured with HTTP 400", async () => {
            delete process.env.GITHUB_TOKEN;
            delete process.env.GITHUB_ACCESS_TOKEN;
            delete process.env.GH_TOKEN;

            const res = await request(app)
                .post(`/api/test/${testProject._id}/create-pr`)
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    filePath: "src/index.js",
                    modifiedContent: "console.log('fix');",
                    requireLiveToken: true,
                });

            assert.strictEqual(res.statusCode, 400);
            assert.ok(res.body.message.includes("Live GitHub Pull Request creation requested"));
            assert.ok(res.body.message.includes("Personal Access Token"));
        });

        it("returns simulated PR with HTTP 201 when dryRun: true", async () => {
            const res = await request(app)
                .post(`/api/test/${testProject._id}/create-pr`)
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    filePath: "src/index.js",
                    modifiedContent: "console.log('fix');",
                    dryRun: true,
                });

            assert.strictEqual(res.statusCode, 201);
            assert.strictEqual(res.body.data.mock, true);
            assert.strictEqual(res.body.data.simulated, true);
            assert.ok(res.body.message.includes("Simulated Pull Request generated successfully"));
        });

        it("returns simulated PR by default when no token is configured", async () => {
            delete process.env.GITHUB_TOKEN;
            delete process.env.GITHUB_ACCESS_TOKEN;
            delete process.env.GH_TOKEN;

            const res = await request(app)
                .post(`/api/test/${testProject._id}/create-pr`)
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    filePath: "src/index.js",
                    modifiedContent: "console.log('fix');",
                });

            assert.strictEqual(res.statusCode, 201);
            assert.strictEqual(res.body.data.mock, true);
            assert.strictEqual(res.body.data.simulated, true);
            assert.ok(typeof res.body.data.prNumber === "number");
        });

        it("resolves token from process.env.GH_TOKEN when present", async () => {
            process.env.GH_TOKEN = "mock-github-token";

            const res = await request(app)
                .post(`/api/test/${testProject._id}/create-pr`)
                .set("Authorization", `Bearer ${userToken}`)
                .send({
                    filePath: "src/index.js",
                    modifiedContent: "console.log('fix');",
                    requireLiveToken: true, // Should pass because GH_TOKEN is defined
                    dryRun: true,
                });

            assert.strictEqual(res.statusCode, 201);
            assert.strictEqual(res.body.data.mock, true);
            assert.strictEqual(res.body.data.simulated, true);

            delete process.env.GH_TOKEN;
        });
    });
});
