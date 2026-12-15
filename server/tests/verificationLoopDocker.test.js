import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "fs/promises";
import path from "path";
import os from "os";
import {
    createIsolatedWorkspace,
    detectEnvironmentSetupError,
} from "../src/services/verificationLoop.service.js";
import { buildDockerRunArgs } from "../src/services/sandbox.service.js";

describe("Unit: Docker Dependency Mounts & Setup Error Detection", () => {
    it("creates an empty node_modules placeholder and RO mount in Docker mode without changing local mode", async () => {
        const repoDir = await fs.mkdtemp(path.join(os.tmpdir(), "devpilot-mount-src-"));
        let dockerWs = null;
        let localWs = null;

        try {
            await fs.mkdir(path.join(repoDir, "node_modules", ".bin"), { recursive: true });
            await fs.writeFile(path.join(repoDir, "node_modules", ".bin", "mocha"), "#!/bin/sh\n");
            await fs.writeFile(path.join(repoDir, "index.js"), "export const x = 1;\n");

            // Docker mode: empty placeholder + extraMounts
            dockerWs = await createIsolatedWorkspace({ repoDir, preferDocker: true });
            const dockerNmStat = await fs.lstat(path.join(dockerWs.workspaceDir, "node_modules"));
            assert.strictEqual(dockerNmStat.isSymbolicLink(), false);
            assert.strictEqual(dockerNmStat.isDirectory(), true);
            const entries = await fs.readdir(path.join(dockerWs.workspaceDir, "node_modules"));
            assert.strictEqual(entries.length, 0);
            assert.strictEqual(dockerWs.extraMounts.length, 1);
            assert.strictEqual(dockerWs.extraMounts[0].containerPath, "/workspace/node_modules");
            assert.strictEqual(dockerWs.extraMounts[0].readOnly, true);

            // buildDockerRunArgs includes -v <real_node_modules>:/workspace/node_modules:ro
            const args = buildDockerRunArgs({
                containerId: "test-c",
                workingDir: dockerWs.workspaceDir,
                command: "npm test",
                extraMounts: dockerWs.extraMounts,
            });
            const expectedHost = path.resolve(path.join(repoDir, "node_modules")).replace(/\\/g, "/");
            assert.ok(args.includes(`${expectedHost}:/workspace/node_modules:ro`));

            // Local mode: unchanged (symlink/junction, no extraMounts)
            localWs = await createIsolatedWorkspace({ repoDir, preferDocker: false });
            assert.strictEqual(localWs.extraMounts.length, 0);
            const localNmStat = await fs.lstat(path.join(localWs.workspaceDir, "node_modules"));
            assert.strictEqual(localNmStat.isSymbolicLink(), true);
        } finally {
            if (dockerWs) await dockerWs.cleanup().catch(() => {});
            if (localWs) await localWs.cleanup().catch(() => {});
            await fs.rm(repoDir, { recursive: true, force: true }).catch(() => {});
        }
    });

    it("detects setup/binary errors (exit 127, Linux ELF mismatch) and ignores normal test failures", () => {
        const cmdNotFound = detectEnvironmentSetupError({
            passed: false,
            exitCode: 127,
            rawOutput: "sh: mocha: not found\n",
        });
        assert.ok(cmdNotFound && cmdNotFound.includes("not found"));

        const elfErr = detectEnvironmentSetupError({
            passed: false,
            exitCode: 1,
            rawOutput: "Error: /workspace/node_modules/esbuild/bin/esbuild: Exec format error\n",
        });
        assert.ok(elfErr && elfErr.includes("cannot execute on Linux"));

        const normalAssertion = detectEnvironmentSetupError({
            passed: false,
            exitCode: 1,
            rawOutput: "AssertionError: expected 1 to equal 2\n",
        });
        assert.strictEqual(normalAssertion, null);
    });
});
