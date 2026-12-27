import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { discover, pin } from "./core.ts";

function fixture(path: string) {
  return readFileSync(new URL("../testdata/" + path, import.meta.url), "utf8");
}

const npmLock = fixture("polyrepo/package-lock.json");
const denoLock = fixture("deno/deno.lock");

test("discover accepts both package.json workspace forms and JSONC", () => {
  const root = fixture("polyrepo/package.json");
  expect(discover({ root }).workspaces).toEqual([
    { dir: "packages", mode: "children", exclude: false },
    { dir: "apps", mode: "children", exclude: false },
  ]);
  const object =
    '{ "workspaces": { /* patterns */ "packages": ["lib/**","tools",], "nohoist": [] } }';
  expect(discover({ root: object }).workspaces).toEqual([
    { dir: "lib", mode: "recursive", exclude: false },
    { dir: "tools", mode: "direct", exclude: false },
  ]);
});

test("discover reads pnpm patterns and Deno lock members", () => {
  const workspace = fixture("pnpm-workspace/pnpm-workspace.yaml");
  expect(discover({ workspace }).workspaces).toEqual([
    { dir: "apps", mode: "children", exclude: false },
    { dir: "packages", mode: "children", exclude: false },
  ]);
  const deno = fixture("e2e/deno-catalog/deno.lock");
  expect(discover({ deno }).members.sort()).toEqual([
    "packages/a",
    "packages/b",
  ]);
});

test("pnpm respects explicit packages and falls back to workspace or lock members only when omitted", () => {
  const pnpm = [
    "importers:",
    "  .: {}",
    "  api: {}",
    "  ../outside: {}",
    "  node_modules/dep: {}",
  ].join("\n");
  const workspace = "autoInstallPeers: true\n";
  const root = '{"workspaces":["web"]}';
  expect(discover({ workspace, pnpm }).workspaces).toEqual([
    { dir: "api", mode: "direct", exclude: false },
  ]);
  expect(discover({ workspace, root, pnpm }).workspaces).toEqual([
    { dir: "web", mode: "direct", exclude: false },
  ]);
  expect(
    discover({ workspace: "packages: []", root, pnpm }).workspaces,
  ).toEqual([]);
  expect(discover({ workspace: 'packages: ["**"]', pnpm }).workspaces).toEqual([
    { dir: ".", mode: "recursive", exclude: false },
  ]);
});

test("flat manifest ranges keep repeated names in different sections independent", () => {
  const content = [
    "{",
    '  "devDependencies": { "enogu": "~0.6.0" },',
    '  "peerDependencies": { "enogu": "^0.6.0" },',
    '  "dependencies": { "enogu": "^0.6.1" }',
    "}",
  ].join("\n");
  const file = { path: "package.json", content };
  const [all] = pin("npm", npmLock, [file]);
  const [dev] = pin("npm", npmLock, [file], { dev: true });
  const devOnly = content.replace("~0.6.0", "0.6.2");
  expect(all.total).toBe(2);
  expect(all.content).toBe(devOnly.replace("^0.6.1", "0.6.2"));
  expect(dev.content).toBe(devOnly);
});

test("package.json pins dependencies and devDependencies, leaving peers and other fields untouched", () => {
  const file = {
    path: "package.json",
    content: fixture("polyrepo/package.json"),
  };
  const [result] = pin("npm", npmLock, [file]);
  expect(result.content).toBe(
    file.content
      .replace("^0.0.3", "0.0.3")
      .replace("^3.3.1", "3.3.1")
      .replace("~0.6.0", "0.6.2"),
  );
  expect(result.total).toBe(3);
  const [again] = pin("npm", npmLock, [
    { path: file.path, content: result.content! },
  ]);
  expect(again.content).toBeNull();
  expect(again.changes).toEqual([]);
});

test("--dev selects only devDependencies and --check reports the same edits", () => {
  const file = {
    path: "package.json",
    content: fixture("polyrepo/package.json"),
  };
  const [result] = pin("npm", npmLock, [file], { dev: true });
  expect(result.content).toBe(file.content.replace("~0.6.0", "0.6.2"));
  expect(result.changes).toEqual([
    { name: "enogu", previous: "~0.6.0", version: "0.6.2" },
  ]);
  const [check] = pin("npm", npmLock, [file], { dev: true, check: true });
  expect(check.content).toBeNull();
  expect(check.total).toBe(1);
  expect(check.changes).toEqual(result.changes);
});

test("JSONC edits keep BOM, Unicode, CRLF, escaped keys and trailing commas", () => {
  const content = [
    "\uFEFF{",
    '  "name": "日本語", // "enogu": "~0.6.0"',
    '  "description": "\\"quoted\\" /* literal */ https://example.org",',
    '  "dependencies": {',
    '    "en\\u006fgu": /* 全角 */ "\\u007e0.6.0", // dependency',
    "  }, /* end */",
    "}",
    "",
  ].join("\r\n");
  const [result] = pin("npm", npmLock, [{ path: "package.json", content }]);
  expect(result.content).toBe(content.replace("\\u007e0.6.0", "0.6.2"));
  expect(result.changes[0].name).toBe("enogu");
});

test("deno.jsonc aliases keep subpaths, blank lines, comments and indentation", () => {
  const content = [
    "{",
    "    // Deno imports",
    '    "imports": {',
    '        "colors": "jsr:@ryu/enogu@^0.6.0/colors", // JSR',
    "",
    "        // npm alias",
    '        "paint": "npm:enogu@~0.6.0",',
    '        "local": "./main.ts",',
    "        // end of imports",
    "    },",
    "}",
    "",
  ].join("\r\n");
  const [result] = pin("deno", denoLock, [{ path: "deno.jsonc", content }]);
  expect(result.content).toBe(
    content.replace("^0.6.0", "0.6.2").replace("~0.6.0", "0.6.2"),
  );
  expect(result.missing).toEqual([]);
});

test("deno.json catalog edits preserve comments and the catalog references", () => {
  const lock = fixture("e2e/deno-catalog/deno.lock");
  const content = [
    "{",
    '  "catalog": { "enogu": "^0.6.0", "unused": "^1" },',
    '  "catalogs": {',
    '    "react18": { "react": "^18" }, // older',
    '    "react19": { "react": "^19" }',
    "  }",
    "}",
  ].join("\n");
  const [root, a, b] = pin("deno", lock, [
    { path: "deno.json", content },
    {
      path: "packages/a/package.json",
      content: fixture("e2e/deno-catalog/packages/a/package.json"),
    },
    {
      path: "packages/b/package.json",
      content: fixture("e2e/deno-catalog/packages/b/package.json"),
    },
  ]);
  expect(root.content).toBe(
    content
      .replace("^0.6.0", "0.6.2")
      .replace("^18", "18.3.1")
      .replace("^19", "19.2.6"),
  );
  expect(a.content).toBeNull();
  expect(b.content).toBeNull();
});

test("pnpm updates only the selected catalog, preserving quotes and comments", () => {
  const content =
    "catalog:\n  '@scope/lib': '^1' # keep\ncatalogs:\n  next:\n    '@scope/lib': '^1'\n";
  const lock =
    "catalogs:\n  default:\n    '@scope/lib':\n      version: 1.2.3\n";
  const [result] = pin("pnpm", lock, [
    { path: "pnpm-workspace.yaml", content },
  ]);
  expect(result.content).toBe(content.replace("'^1' # keep", "'1.2.3' # keep"));
});

test("pinning escaped values and aliases preserves YAML anchors and comments", () => {
  const content = 'catalog:\n  base: &v ^1\n  a: *v\n  b: "\\u005e1" # keep\n';
  const lock =
    "catalogs:\n  default:\n    a: {version: 1.2.3}\n    b: {version: 1.3.0}\n";
  const [result] = pin("pnpm", lock, [
    { path: "pnpm-workspace.yaml", content },
  ]);
  expect(result.content).toBe(
    content.replace("*v", "1.2.3").replace("\\u005e1", "1.3.0"),
  );
});

test("editing a catalog entry leaves unrelated YAML aliases in place", () => {
  const content = "catalog:\n  a: &version 1.0.0\n  b: *version\n  c: ^2\n";
  const lock = "catalogs:\n  default:\n    c:\n      version: 2.0.1\n";
  const [result] = pin("pnpm", lock, [
    { path: "pnpm-workspace.yaml", content },
  ]);
  expect(result.content).toBe(content.replace("^2", "2.0.1"));
});

for (const content of [
  '{"dependencies": {"enogu": "~0.6.0",,}}',
  '{"dependencies": {,}}',
  '{"dependencies": {"enogu": false}}',
  '{"devDependencies": ["enogu"]}',
  '{"workspaces": {"packages": [2]}}',
  "{} /* unterminated",
  "{} // comment\n{}",
]) {
  test("rejects malformed package.json: " + content, () => {
    expect(() =>
      pin("npm", npmLock, [{ path: "package.json", content }]),
    ).toThrow();
  });
}

test("rejects invalid Deno imports and nested catalog shapes", () => {
  for (const content of [
    '{"imports":null}',
    '{"catalogs":{"test":{"a":[]}}}',
  ]) {
    expect(() =>
      pin("deno", denoLock, [{ path: "deno.json", content }]),
    ).toThrow();
  }
});
