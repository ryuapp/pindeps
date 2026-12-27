import { expect, test } from "bun:test";
import { parseFlags, pin } from "./core.ts";

test("pin aliases by package name and preserve import subpaths", () => {
  const content = JSON.stringify({
    imports: {
      jsx: "npm:react@^19/jsx-runtime",
      path: "jsr:@std/path@^1/join",
      fixed: "npm:react@19.0.0/jsx-runtime",
      missing: "~1",
    },
  });
  const [result] = pin(
    "deno",
    JSON.stringify({
      specifiers: { "npm:react@^19": "19.1.4", "jsr:@std/path@^1": "1.1.6" },
    }),
    [{ path: "deno.json", content }],
  );
  expect(JSON.parse(result.content!).imports).toEqual({
    jsx: "npm:react@19.1.4/jsx-runtime",
    path: "jsr:@std/path@1.1.6/join",
    fixed: "npm:react@19.0.0/jsx-runtime",
    missing: "~1",
  });
  expect(result.missing).toEqual(["missing"]);
});

test("Wasm handles UTF-8 and a result larger than its initial output buffer", () => {
  const names = Array.from({ length: 2000 }, (_, i) => `パッケージ-${i}`);
  const packages = Object.fromEntries(
    names.map((name) => [`node_modules/${name}`, { version: "1.2.3" }]),
  );
  const dependencies = Object.fromEntries(names.map((name) => [name, "^1"]));
  const [result] = pin("npm", JSON.stringify({ packages }), [
    { path: "日本語/package.json", content: JSON.stringify({ dependencies }) },
  ]);
  expect(JSON.parse(result.content!).dependencies).toEqual(
    Object.fromEntries(names.map((name) => [name, "1.2.3"])),
  );
  expect(result.missing).toEqual([]);
});

test("parse CLI flags in Wasm", () => {
  expect(parseFlags(["--dev", "--check", "--dev=false", "-h"])).toEqual({
    help: true,
    check: true,
    dev: false,
    version: false,
  });
  expect(parseFlags(["--version", "--", "--unknown"]).version).toBe(true);
  expect(() => parseFlags(["--check=typo"])).toThrow("unexpected argument");
});

for (const manager of ["npm", "bun", "deno", "pnpm", "yarn"] as const) {
  test(`reject malformed ${manager} lockfiles`, () => {
    expect(() => pin(manager, "{invalid", [])).toThrow();
  });
}
