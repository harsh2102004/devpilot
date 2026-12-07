import asyncHandler from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Project } from "../models/project.js";
import { Job } from "../models/job.js";
import { CodeGraph } from "../models/codeGraph.js";
import { addScanJob } from "../queues/scan.queue.js";
import { searchCodebase } from "../services/vectorDb.service.js";
import { validateRepoUrl, validateRepoBranch } from "../services/repoCloner.service.js";

// Start repository scan
const startScan = asyncHandler(async (req, res) => {
    const projectId = req.params.projectId || req.params.id;

    // Task 6: Filter query by owner, returning 404 for not found and not yours
    const project = await Project.findOne({
        _id: projectId,
        owner: req.user._id
    });

    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    const repoUrl = project.repoUrl;
    if (!repoUrl || !repoUrl.trim()) {
        throw new ApiError(400, "Repository url is required to scan the project");
    }

    // Validate repoUrl and repoBranch (Task 3)
    validateRepoUrl(repoUrl.trim());
    if (project.repoBranch) {
        validateRepoBranch(project.repoBranch.trim());
    }

    const activeScans = await Job.find({
        projectId: projectId,
        status: { $in: ["queued", "active"] }
    });

    if (activeScans.length > 0) {
        throw new ApiError(409, "A scan is already in progress for this project");
    }

    const job = await Job.create({
        projectId: projectId,
        userId: req.user._id,
        type: "scan",
        status: "queued",
        progress: 0,
        logs: [{ level: "info", message: "Scan job queued" }]
    });

    let bullJob = null;
    let fallbackToInProcess = false;

    try {
        const { redisConnection } = await import("../config/redis.js");
        if (redisConnection && redisConnection.status === "ready") {
            const timeoutPromise = new Promise((_, reject) =>
                setTimeout(() => reject(new Error("Redis enqueue timeout")), 2000)
            );
            bullJob = await Promise.race([
                addScanJob({
                    projectId: project._id,
                    userId: req.user._id,
                    repoUrl: project.repoUrl,
                    repoBranch: project.repoBranch || "main",
                    jobRecordId: job._id
                }),
                timeoutPromise
            ]);
            job.bullJobId = bullJob.id;
        } else {
            fallbackToInProcess = true;
            job.bullJobId = `local-${job._id}`;
        }
    } catch (enqueueErr) {
        console.warn("[ScanController] BullMQ enqueue unavailable, falling back to in-process execution:", enqueueErr.message);
        fallbackToInProcess = true;
        job.bullJobId = `local-${job._id}`;
    }

    await job.save();

    if (fallbackToInProcess) {
        setImmediate(async () => {
            try {
                const { processScanJob } = await import("../workers/scanner.worker.js");
                await processScanJob({
                    id: String(job._id),
                    data: {
                        projectId: project._id,
                        userId: req.user._id,
                        repoUrl: project.repoUrl,
                        repoBranch: project.repoBranch || "main",
                        jobRecordId: job._id
                    }
                });
            } catch (err) {
                console.error("[ScanController] Direct in-process scan error:", err);
            }
        });
    }

    return res.status(202).json(
        new ApiResponse(202, job, "Scan job started successfully")
    );
});

// Polling status for a specific job
const getjobstatus = asyncHandler(async (req, res) => {
    const { jobId } = req.params;

    // Task 6: Filter by userId in database query, returning 404 for not found and not yours
    const job = await Job.findOne({
        _id: jobId,
        userId: req.user._id
    });

    if (!job) {
        throw new ApiError(404, "Job not found");
    }

    return res.status(200).json(
        new ApiResponse(200, job, "Job fetched successfully")
    );
});

// Scan history for a specific project
const getprojectscanhistory = asyncHandler(async (req, res) => {
    const projectId = req.params.projectId || req.params.id;

    // Task 6: Filter query by owner, returning 404 for not found and not yours
    const project = await Project.findOne({
        _id: projectId,
        owner: req.user._id
    });

    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    const jobs = await Job.find({ projectId: projectId }).sort({ createdAt: -1 });

    return res.status(200).json(
        new ApiResponse(200, jobs, "Scan history fetched successfully")
    );
});

// Fetch latest code graph for a specific project
const getProjectCodeGraph = asyncHandler(async (req, res) => {
    const projectId = req.params.projectId || req.params.id;

    // Task 6: Filter query by owner, returning 404 for not found and not yours
    const project = await Project.findOne({
        _id: projectId,
        owner: req.user._id
    });

    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    const codeGraph = await CodeGraph.findOne({ projectId: projectId });

    if (!codeGraph) {
        throw new ApiError(404, "No code graph found for this project. Please run a scan first.");
    }

    return res.status(200).json(
        new ApiResponse(200, codeGraph, "Code graph fetched successfully")
    );
});

// Semantic search within project codebase vectors
const searchProjectCode = asyncHandler(async (req, res) => {
    const projectId = req.params.projectId || req.params.id;
    const { query, topK = 5, filter } = req.body;

    if (!query || typeof query !== "string" || !query.trim()) {
        throw new ApiError(400, "Search query is required");
    }

    // Task 6: Filter query by owner, returning 404 for not found and not yours
    const project = await Project.findOne({
        _id: projectId,
        owner: req.user._id
    });

    if (!project) {
        throw new ApiError(404, "Project not found");
    }

    const limit = Math.min(Math.max(parseInt(topK, 10) || 5, 1), 20);
    const results = await searchCodebase({
        projectId: project._id.toString(),
        query: query.trim(),
        topK: limit,
        filter,
    });

    return res.status(200).json(
        new ApiResponse(
            200,
            {
                projectId: project._id,
                query: query.trim(),
                totalMatches: results.length,
                matches: results,
            },
            "Semantic code search executed successfully"
        )
    );
});

export {
    startScan,
    getjobstatus,
    getprojectscanhistory,
    getProjectCodeGraph,
    searchProjectCode,
};

