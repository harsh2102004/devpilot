import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Project } from "../models/project.js";
import { User } from "../models/User.js";
import { Job } from "../models/job.js";
import { TestRun } from "../models/testRun.js";
import { addTestJob } from "../queues/test.queue.js";
import { executeAutonomousVerificationLoop } from "../services/verificationLoop.service.js";
import { prepareRepoDirectory, cleanupRepoDirectory } from "../services/repoCloner.service.js";
import { createAutomatedPullRequest } from "../services/githubPr.service.js";
import { isDockerAvailable, ALLOWED_TEST_COMMANDS } from "../services/sandbox.service.js";
import { decryptToken } from "../services/tokenEncryption.service.js";

/**
 * Trigger an asynchronous sandboxed test execution
 * POST /api/test/:projectId/run
 */
export const runProjectTests = asyncHandler(async (req, res) => {
    const projectId = req.params.projectId || req.params.id;
    const { testCommand, timeoutMs = 60000, preferDocker = true, readOnly = true } = req.body || {};

    // 1. Enforce fixed allow-list on testCommand to prevent arbitrary command injection (Task 2)
    let validatedTestCommand = null;
    if (testCommand !== undefined && testCommand !== null && testCommand !== "") {
        if (typeof testCommand !== "string" || !ALLOWED_TEST_COMMANDS.includes(testCommand.trim())) {
            throw new ApiError(
                400,
                `Invalid testCommand "${testCommand}". Command must be one of: ${ALLOWED_TEST_COMMANDS.join(", ")} (or omit for auto-detection)`
            );
        }
        validatedTestCommand = testCommand.trim();
    }

    // 2. Task 6: Filter query by owner first, returning 404 for not found and not yours
    const project = await Project.findOne({
        _id: projectId,
        owner: req.user._id,
    });
    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    // 3. Verify sandbox availability before accepting execution request (Task 2)
    const dockerStatus = await isDockerAvailable();
    const allowUnsafeLocal = process.env.ALLOW_UNSAFE_LOCAL_SANDBOX === "true" && process.env.NODE_ENV !== "production";

    if (!dockerStatus.available && !allowUnsafeLocal) {
        throw new ApiError(503, "sandbox unavailable: Docker daemon is not running or accessible");
    }

    if (!project.repoUrl) {
        throw new ApiError(400, "Repository URL is required on the project to execute tests");
    }

    // Check if a test is already running or queued
    const activeTest = await TestRun.findOne({
        projectId,
        status: { $in: ["queued", "running"] },
    });

    if (activeTest) {
        throw new ApiError(409, "A test run is already queued or currently running for this project");
    }

    // 1. Create TestRun record in MongoDB
    const testRun = await TestRun.create({
        projectId,
        userId: req.user._id,
        trigger: "manual",
        status: "queued",
        testCommand: validatedTestCommand || "",
        environment: dockerStatus.available ? "docker" : "local-process",
    });

    // 2. Create Job lifecycle record in MongoDB
    const job = await Job.create({
        projectId,
        userId: req.user._id,
        type: "test-run",
        status: "queued",
        progress: 0,
        logs: [{ level: "info", message: "Test run queued in sandbox pipeline" }],
    });

    // 3. Dispatch to BullMQ test queue (with in-process fallback when Redis is offline)
    const testJobPayload = {
        projectId: project._id,
        userId: req.user._id,
        repoUrl: project.repoUrl,
        repoBranch: project.repoBranch || "main",
        testRunId: testRun._id,
        jobRecordId: job._id,
        testCommand: validatedTestCommand,
        timeoutMs,
        preferDocker: dockerStatus.available,
        readOnly: readOnly !== false,
    };

    let bullJob = null;
    let fallbackToInProcess = false;

    try {
        const { redisConnection } = await import("../config/redis.js");
        if (redisConnection && redisConnection.status === "ready") {
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error("Redis enqueue timeout")), 2000)
            );
            bullJob = await Promise.race([addTestJob(testJobPayload), timeoutPromise]);
            testRun.jobId = bullJob.id;
            job.bullJobId = bullJob.id;
        } else {
            fallbackToInProcess = true;
        }
    } catch (enqueueErr) {
        console.warn("[TestController] BullMQ enqueue unavailable, falling back to in-process execution:", enqueueErr.message);
        fallbackToInProcess = true;
    }

    let localJobId = null;
    if (fallbackToInProcess) {
        localJobId = `local-${job._id}`;
        testRun.jobId = localJobId;
        job.bullJobId = localJobId;
    }

    testRun.jobRecordId = job._id;
    await testRun.save();
    await job.save();

    if (fallbackToInProcess) {
        setImmediate(async () => {
            try {
                const { processTestJob } = await import("../workers/test.worker.js");
                await processTestJob({
                    id: localJobId,
                    data: testJobPayload,
                    updateProgress: async () => {},
                });
            } catch (err) {
                console.error("[TestController] Direct in-process test execution error:", err);
            }
        });
    }

    return res.status(202).json(
        new ApiResponse(
            202,
            {
                testRunId: testRun._id,
                jobId: testRun.jobId,
                status: "queued",
            },
            "Test run enqueued successfully"
        )
    );
});

/**
 * Get historical test runs for a project (summary list without heavy logs)
 * GET /api/test/:projectId/runs
 */
export const getProjectTestRuns = asyncHandler(async (req, res) => {
    const projectId = req.params.projectId || req.params.id;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));

    // Task 6: Filter query by owner, returning 404 for not found and not yours
    const project = await Project.findOne({
        _id: projectId,
        owner: req.user._id,
    });
    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    const totalRuns = await TestRun.countDocuments({ projectId });
    const runs = await TestRun.find({ projectId })
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select("-rawOutput");

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                runs,
                pagination: {
                    page,
                    limit,
                    totalRuns,
                    totalPages: Math.ceil(totalRuns / limit) || 1,
                },
            },
            "Historical test runs retrieved successfully"
        )
    );
});

/**
 * Get detailed test run report (with parsed failures and terminal output)
 * GET /api/test/run/:runId
 */
export const getTestRunById = asyncHandler(async (req, res) => {
    const { runId } = req.params;

    // Task 6: Filter by userId in database query, returning 404 for not found and not yours
    const testRun = await TestRun.findOne({
        _id: runId,
        userId: req.user._id,
    });
    if (!testRun) {
        throw new ApiError(404, "Test run record not found");
    }

    return res.status(200).json(
        new ApiResponse(200, testRun, "Test run details retrieved successfully")
    );
});

/**
 * Delete a test run record
 * DELETE /api/test/run/:runId
 */
export const deleteTestRun = asyncHandler(async (req, res) => {
    const { runId } = req.params;

    // Task 6: Filter by userId in database query, returning 404 for not found and not yours
    const testRun = await TestRun.findOneAndDelete({
        _id: runId,
        userId: req.user._id,
    });
    if (!testRun) {
        throw new ApiError(404, "Test run record not found");
    }

    return res.status(200).json(
        new ApiResponse(200, { deletedId: runId }, "Test run deleted successfully")
    );
});

/**
 * Run autonomous AI debugging and sandbox verification loop on a test failure
 * POST /api/test/:projectId/verify-fix
 */
export const verifyAutonomousFix = asyncHandler(async (req, res) => {
    const projectId = req.params.projectId || req.params.id;
    const {
        testRunId,
        failureIndex = 0,
        customFailure = null,
        maxAttempts = 3,
        preferDocker = false,
        timeoutMs = 60000,
    } = req.body || {};

    const project = await Project.findOne({
        _id: projectId,
        owner: req.user._id,
    });
    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    // Resolve failure evidence
    let failureEvidence = customFailure;
    if (!failureEvidence && testRunId) {
        const testRun = await TestRun.findById(testRunId);
        if (testRun && testRun.failures && testRun.failures.length > failureIndex) {
            failureEvidence = testRun.failures[failureIndex];
        }
    }

    if (!failureEvidence) {
        throw new ApiError(400, "Failure evidence or valid testRunId with parsed failures is required");
    }

    // Verify sandbox availability before triggering autonomous verification loop (Task 2)
    const dockerStatus = await isDockerAvailable();
    const allowUnsafeLocal = process.env.ALLOW_UNSAFE_LOCAL_SANDBOX === "true" && process.env.NODE_ENV !== "production";

    if (!dockerStatus.available && !allowUnsafeLocal) {
        throw new ApiError(503, "sandbox unavailable: Docker daemon is not running or accessible");
    }

    // Resolve repository directory
    const repoInfo = await prepareRepoDirectory({
        repoUrl: project.repoUrl,
        repoBranch: project.repoBranch || "main",
    });

    try {
        const verificationReport = await executeAutonomousVerificationLoop({
            projectId: project._id,
            projectName: project.name,
            repoDir: repoInfo.repoDir,
            failure: failureEvidence,
            maxAttempts,
            preferDocker,
            timeoutMs,
        });

        // If verification passed, create an 'ai-debug' TestRun record in MongoDB documenting the verified fix
        if (verificationReport.verified && verificationReport.finalTestResult) {
            await TestRun.create({
                projectId: project._id,
                userId: req.user._id,
                trigger: "ai-debug",
                status: "passed",
                environment: verificationReport.finalTestResult.environment || "local-process",
                testCommand: project.testCommand || "",
                summary: verificationReport.finalTestResult.summary,
                rawOutput: verificationReport.finalTestResult.rawOutput,
            });
        }

        return res.status(200).json(
            new ApiResponse(
                200,
                verificationReport,
                verificationReport.verified
                    ? "Autonomous fix successfully synthesized and verified in sandbox!"
                    : "Autonomous verification loop completed without full pass"
            )
        );
    } finally {
        if (repoInfo.isTemp) {
            await cleanupRepoDirectory(repoInfo.repoDir);
        }
    }
});

/**
 * Automate branch creation, fix commit, and GitHub Pull Request opening
 * POST /api/test/:projectId/create-pr
 */
export const createPullRequestForFix = asyncHandler(async (req, res) => {
    const projectId = req.params.projectId || req.params.id;
    const {
        filePath,
        modifiedContent,
        patch = null,
        failure = null,
        verificationReport = null,
        branchName = null,
        customTitle = null,
        customBody = null,
        dryRun = false,
        requireLiveToken = false,
    } = req.body || {};

    const project = await Project.findOne({
        _id: projectId,
        owner: req.user._id,
    });
    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    if (!project.repoUrl) {
        throw new ApiError(400, "Project does not have a connected GitHub repository URL");
    }

    // Retrieve user's GitHub access token from DB (decrypt if encrypted)
    const userWithToken = await User.findById(req.user._id).select("+githubAccessToken");
    const rawUserToken = userWithToken?.getDecryptedGitHubToken
        ? userWithToken.getDecryptedGitHubToken()
        : (userWithToken?.githubAccessToken ? decryptToken(userWithToken.githubAccessToken) : null);

    const token =
        rawUserToken ||
        process.env.GITHUB_TOKEN ||
        process.env.GITHUB_ACCESS_TOKEN ||
        process.env.GH_TOKEN ||
        null;

    if (requireLiveToken && !token) {
        throw new ApiError(
            400,
            "Live GitHub Pull Request creation requested, but no GitHub Personal Access Token is configured. Please connect your GitHub account or configure GITHUB_TOKEN."
        );
    }

    const isMock = Boolean(dryRun || !token);

    const prResult = await createAutomatedPullRequest({
        token,
        repoUrl: project.repoUrl,
        baseBranch: project.repoBranch || "main",
        branchName,
        filePath,
        modifiedContent,
        patch,
        failure,
        verificationReport,
        customTitle,
        customBody,
        mock: isMock,
    });

    return res.status(201).json(
        new ApiResponse(
            201,
            prResult,
            prResult.mock
                ? "Simulated Pull Request generated successfully (Connect live GitHub token to publish directly to GitHub)"
                : `GitHub Pull Request #${prResult.prNumber} opened successfully!`
        )
    );
});

export default {
    runProjectTests,
    getProjectTestRuns,
    getTestRunById,
    deleteTestRun,
    verifyAutonomousFix,
    createPullRequestForFix,
};
