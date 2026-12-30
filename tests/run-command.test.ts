import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { run } from "../src/commands/run.js";
import { runClaude } from "../src/core/claude.js";

vi.mock("../src/core/claude.js", () => ({ runClaude: vi.fn() }));

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "loopflow-command-"));
  const dir = path.join(root, ".loopflow", "loops");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, "demo.yaml"),
    "name: demo\ndescription: Preview\nsteps:\n  - id: check\n    prompt: Check it.\n",
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

it.each([true, false])("prints only the run result and preserves the exit code (ok=%s)", async (ok) => {
  const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.mocked(runClaude).mockResolvedValue({
    ok,
    output: "sample output",
    costUsd: 0.25,
    sessionId: "demo-session",
    numTurns: 1,
    durationMs: 42,
    errorMessage: ok ? undefined : "failed check",
  });

  expect(await run(root, "demo", { json: true, verbose: true })).toBe(ok ? 0 : 1);
  expect(stdout).toHaveBeenCalledTimes(1);
  const result = JSON.parse(stdout.mock.calls[0]![0]);
  expect(result).toEqual({
    outcome: ok ? "success" : "error",
    iterationsUsed: 1,
    costUsd: 0.25,
    steps: [{ stepId: "check", iteration: 1, ok, costUsd: 0.25, sessionId: "demo-session" }],
    ...(!ok && { errorMessage: expect.stringContaining("failed check") }),
  });
});

it("suppresses the dry-run prompt only in JSON mode", async () => {
  const stdout = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(await run(root, "demo", { dryRun: true, json: true })).toBe(0);
  expect(stdout).toHaveBeenCalledTimes(1);
  expect(JSON.parse(stdout.mock.calls[0]![0])).toMatchObject({ outcome: "success", steps: [] });

  stdout.mockClear();
  expect(await run(root, "demo", { dryRun: true })).toBe(0);
  expect(stdout).toHaveBeenCalledWith(expect.stringContaining("Check it."));
  expect(runClaude).not.toHaveBeenCalled();
});
