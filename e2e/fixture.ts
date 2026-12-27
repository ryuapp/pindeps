import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

export const BIN_PATH = join(import.meta.dirname, "..", "bin");

export function fixture(name: string) {
  const cwd = mkdtempSync(join(tmpdir(), "pindeps-e2e-"));
  cpSync(join(import.meta.dirname, "../testdata", name), cwd, {
    recursive: true,
    filter: (src) =>
      basename(src) !== "node_modules" && !basename(src).startsWith("."),
  });

  function readText(path: string) {
    return readFileSync(join(cwd, path), "utf8");
  }

  return {
    run(...args: string[]) {
      const result = spawnSync("node", [BIN_PATH, ...args], {
        cwd,
        encoding: "utf8",
      });
      if (result.error) throw result.error;
      return result;
    },
    readText,
    writeText(path: string, content: string) {
      writeFileSync(join(cwd, path), content);
    },
    readJson(path: string) {
      return JSON.parse(readText(path));
    },
    snapshot() {
      const files: Record<string, { text: string; mtimeMs: number }> = {};
      for (const path of readdirSync(cwd, {
        recursive: true,
        encoding: "utf8",
      })) {
        const stat = statSync(join(cwd, path));
        if (stat.isFile()) {
          files[path] = { text: readText(path), mtimeMs: stat.mtimeMs };
        }
      }
      return files;
    },
    [Symbol.dispose]() {
      rmSync(cwd, { recursive: true, force: true });
    },
  };
}
