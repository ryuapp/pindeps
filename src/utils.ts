import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Manager, Workspace } from "./core.ts";

interface LockFile {
  path: string;
  type: Manager;
}

const lockFiles: LockFile[] = [
  { path: "deno.lock", type: "deno" },
  { path: "bun.lock", type: "bun" },
  { path: "pnpm-lock.yaml", type: "pnpm" },
  { path: "yarn.lock", type: "yarn" },
  { path: "package-lock.json", type: "npm" },
];

export function isFile(path: string): boolean {
  return statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;
}

export function findLockFile(): LockFile | undefined {
  return lockFiles.find(({ path }) => isFile(path));
}

export function findDenoJson(dir: string): string | undefined {
  return [join(dir, "deno.json"), join(dir, "deno.jsonc")].find(isFile);
}

export function findPackages(workspaces: Workspace[]): Set<string> {
  const files = new Set<string>();
  const excluded = new Set<string>();

  function add(dir: string, paths: Set<string>) {
    const path = join(dir, "package.json");
    if (isFile(path)) paths.add(path);
  }

  function visit(dir: string, recursive: boolean, paths: Set<string>) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (
        !entry.isDirectory() ||
        entry.name === "node_modules" ||
        entry.name.startsWith(".")
      )
        continue;
      const path = join(dir, entry.name);
      add(path, paths);
      if (recursive) visit(path, true, paths);
    }
  }

  add(".", files);
  for (const { dir, mode, exclude } of workspaces) {
    const paths = exclude ? excluded : files;
    if (mode === "direct") add(dir, paths);
    else if (statSync(dir, { throwIfNoEntry: false })?.isDirectory()) {
      visit(dir, mode === "recursive", paths);
    }
  }
  for (const path of excluded) {
    if (path !== "package.json") files.delete(path);
  }
  return files;
}
