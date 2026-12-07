// Copies a fixture app into tests/.tmp with node_modules/@zsuite/ui linked to this repo,
// the way an app sees the package after `bun add github:SirZach/zsuite-ui`.
import { cpSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";

export const repoRoot = join(import.meta.dir, "..");

export function stageFixture(name: string, options: { icons?: Record<string, string> } = {}): string {
  const dir = join(repoRoot, "tests/.tmp", name);
  rmSync(dir, { recursive: true, force: true });
  cpSync(join(repoRoot, "tests/fixtures", name), dir, { recursive: true });
  mkdirSync(join(dir, "node_modules/@zsuite"), { recursive: true });
  symlinkSync(repoRoot, join(dir, "node_modules/@zsuite/ui"), "dir");
  for (const [from, to] of Object.entries(options.icons ?? {})) {
    mkdirSync(join(dir, "public"), { recursive: true });
    cpSync(join(repoRoot, "assets/icons", from), join(dir, "public", to));
  }
  return dir;
}
