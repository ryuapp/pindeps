import { readFileSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import { bold, brightRed, gray, green, red } from "enogu";
import { discover, pin, type Manager, type Manifest } from "../core.ts";
import { findDenoJson, findLockFile, findPackages, isFile } from "../utils.ts";

function readManifests(manager: Manager, lockfile: string): Manifest[] {
  const root = isFile("package.json")
    ? readFileSync("package.json", "utf8")
    : undefined;
  const workspace = isFile("pnpm-workspace.yaml")
    ? readFileSync("pnpm-workspace.yaml", "utf8")
    : undefined;
  const { workspaces, members } = discover({
    root,
    workspace,
    deno: manager === "deno" ? lockfile : undefined,
    pnpm: manager === "pnpm" && workspace !== undefined ? lockfile : undefined,
  });
  const paths = findPackages(workspaces);
  if (manager === "deno") {
    for (const dir of members) {
      const path = join(dir, "package.json");
      if (isFile(path)) paths.add(path);
    }
    for (const dir of [".", ...members]) {
      const path = findDenoJson(dir);
      if (path) paths.add(path);
    }
  }

  const files = Array.from(paths, (path) => ({
    path: path.replaceAll(sep, "/"),
    content:
      path === "package.json" && root !== undefined
        ? root
        : readFileSync(path, "utf8"),
  }));
  if (manager === "pnpm" && workspace !== undefined) {
    files.push({ path: "pnpm-workspace.yaml", content: workspace });
  }
  return files;
}

export function runPinCommand({
  dev,
  check,
}: {
  dev: boolean;
  check: boolean;
}): number {
  if (
    !isFile("package.json") &&
    !findDenoJson(".") &&
    !isFile("pnpm-workspace.yaml")
  ) {
    throw new Error("package.json or deno.json/deno.jsonc not found");
  }
  const lock = findLockFile();
  if (!lock) {
    throw new Error(
      "No lockfile found (package-lock.json, yarn.lock, pnpm-lock.yaml, deno.lock or bun.lock)",
    );
  }
  const lockfile = readFileSync(lock.path, "utf8");
  const files = readManifests(lock.type, lockfile);
  const reports = pin(lock.type, lockfile, files, { dev, check });
  let total = 0;
  let count = 0;
  let nameWidth = 0;
  let versionWidth = 0;
  for (const report of reports) {
    total += report.total;
    count += report.changes.length;
    for (const { name, previous } of report.changes) {
      nameWidth = Math.max(nameWidth, name.length);
      versionWidth = Math.max(versionWidth, previous.length);
    }
  }

  const color = check ? red : gray;
  for (const [index, report] of reports.entries()) {
    const { path } = files[index];
    for (const name of report.missing) {
      console.error(
        `${bold(brightRed("error"))}: ${name}: no locked version found`,
      );
    }
    if (report.changes.length) console.log(`\n${path}:`);
    for (const { name, previous, version } of report.changes) {
      console.log(
        `   ${name.padEnd(nameWidth)}: ${color(previous.padEnd(versionWidth))} -> ${green(version)}`,
      );
    }
    if (!check && report.content != null) writeFileSync(path, report.content);
  }

  if (!count) {
    console.log(`Checked ${total} dependencies`);
    return 0;
  }
  if (check) {
    console.error(
      `\n${bold(brightRed("error"))}: Found ${count} not pinned dependencies in ${total} dependencies`,
    );
    return 1;
  }

  const install = lock.type === "yarn" ? "yarn" : `${lock.type} install`;
  console.log(`\nℹ️ Run \`${install}\` to update ${lock.path}`);
  const summary = count === total ? count : `${count} out of ${total}`;
  console.log(`📌 Pinned ${summary} dependencies`);
  return 0;
}
