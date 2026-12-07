// Typechecks a consumer app with a plain bundler tsconfig (no allowImportingTsExtensions),
// since apps compile @zsuite/ui/react from source under their own settings.
import { expect, test } from "bun:test";
import { join } from "node:path";
import { repoRoot, stageFixture } from "./stage.ts";

test("@zsuite/ui/react typechecks in a consumer's strict bundler setup", () => {
  const dir = stageFixture("consumer");
  const run = Bun.spawnSync([join(repoRoot, "node_modules/.bin/tsc"), "-p", dir], { stderr: "pipe" });
  expect(run.stdout.toString() + run.stderr.toString()).toBe("");
  expect(run.exitCode).toBe(0);
}, 30_000);
