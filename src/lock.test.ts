import { readFileSync } from "node:fs";
import { expect, test } from "bun:test";
import { pin } from "./core.ts";

function fixture(path: string) {
  return readFileSync(new URL(`../testdata/${path}`, import.meta.url), "utf8");
}

function manifest(path: string, dependencies: Record<string, string>) {
  return { path, content: JSON.stringify({ dependencies }) };
}

test("invalid resolution types cannot silently skip a dependency", () => {
  const pkg = manifest("package.json", { foo: "^1" });
  for (const [manager, source] of [
    ["npm", '{"packages":{"node_modules/foo":{"version":123}}}'],
    ["bun", '{"lockfileVersion":1,"packages":{"foo":[123]}}'],
    ["deno", '{"specifiers":{"npm:foo@^1":123}}'],
    [
      "pnpm",
      "importers:\n  .:\n    dependencies:\n      foo: {specifier: ^1}\n",
    ],
  ] as const) {
    expect(() => pin(manager, source, [pkg])).toThrow();
  }
});

test("legacy lockfiles without workspace importers still pin the root", () => {
  const pkg = manifest("package.json", { foo: "^1" });
  for (const [manager, source] of [
    ["npm", '{"lockfileVersion":1,"dependencies":{"foo":{"version":"1.2.3"}}}'],
    ["pnpm", "dependencies:\n  foo: 1.2.3_peer@2.0.0\n"],
  ] as const) {
    const [result] = pin(manager, source, [pkg]);
    expect(result.content).toBe(pkg.content.replace("^1", "1.2.3"));
  }
});

for (const [manager, lockfile] of [
  ["bun", "bun.lock"],
  ["deno", "deno.lock"],
  ["npm", "package-lock.json"],
  ["pnpm", "pnpm-lock.yaml"],
  ["yarn", "yarn.lock"],
] as const) {
  test(`${manager} pins scoped and unscoped packages from ${lockfile}`, () => {
    const expected: Record<string, string> = {
      "@hono/react-compat": "0.0.3",
      "jsonc-parser": "3.3.1",
      enogu: "0.6.2",
    };
    if (manager !== "deno" && manager !== "yarn") expected.react = "19.1.1";
    const deps = Object.fromEntries(
      Object.keys(expected).map((name) => [name, "*"]),
    );
    const [result] = pin(manager, fixture(`polyrepo/${lockfile}`), [
      manifest("package.json", deps),
    ]);
    expect(result.missing).toEqual([]);
    expect(JSON.parse(result.content!).dependencies).toEqual(expected);
  });

  if (manager === "bun" || manager === "npm" || manager === "yarn") {
    test(`${manager} resolves local overrides and falls back to the global version`, () => {
      const results = pin(
        manager,
        fixture(`${manager}-workspace/${lockfile}`),
        [
          manifest("package.json", { react: "*" }),
          manifest("packages/react1/package.json", { react: "*" }),
          manifest("packages/react2/package.json", { react: "*" }),
          manifest("packages/react3/package.json", { react: "*" }),
        ],
      );
      expect(results.map((result) => result.changes[0].version)).toEqual([
        "19.1.4",
        "19.1.4",
        "19.0.3",
        "19.2.3",
      ]);
    });
  }

  if (manager === "pnpm" || manager === "yarn") {
    test(`${manager} resolves JSR packages`, () => {
      const [result] = pin(manager, fixture(`jsr/${lockfile}`), [
        { path: "package.json", content: fixture("jsr/package.json") },
      ]);
      expect(result.changes[0].version).toBe("jsr:@ryu/enogu@0.6.2");
    });
  }
}

test("npm resolves a JSR alias by its canonical npm name", () => {
  const [result] = pin("npm", fixture("jsr-npm/package-lock.json"), [
    { path: "package.json", content: fixture("jsr-npm/package.json") },
  ]);
  expect(JSON.parse(result.content!).dependencies).toEqual({
    "@ryu/enogu": "npm:@jsr/ryu__enogu@0.6.2",
  });
});

test("Deno resolves both JSR and npm imports and leaves local files alone", () => {
  const [result] = pin("deno", fixture("deno/deno.lock"), [
    { path: "deno.json", content: fixture("deno/deno.json") },
  ]);
  expect(JSON.parse(result.content!).imports).toEqual({
    "@ryu/enogu": "jsr:@ryu/enogu@0.6.2",
    enogu: "npm:enogu@0.6.2",
    main: "./main.ts",
  });
});

test("Deno resolves workspace package.json and deno.json independently", () => {
  const results = pin("deno", fixture("deno-workspace/deno.lock"), [
    manifest("package.json", { react: "*" }),
    manifest("packages/react1/package.json", { react: "*" }),
    {
      path: "packages/react2/deno.json",
      content: fixture("deno-workspace/packages/react2/deno.json"),
    },
  ]);
  expect(results.map((result) => result.changes[0].version)).toEqual([
    "19.2.3",
    "19.0.3",
    "npm:react@19.2.3",
  ]);
});

test("pnpm resolves each importer and falls back to global versions", () => {
  const results = pin("pnpm", fixture("pnpm-workspace/pnpm-lock.yaml"), [
    manifest("package.json", { enogu: "*", react: "*" }),
    manifest("apps/api/package.json", { react: "*" }),
    manifest("apps/web/package.json", { react: "*" }),
    manifest("packages/ui/package.json", { clsx: "*", react: "*" }),
    manifest("other/package.json", { enogu: "*", clsx: "*" }),
  ]);
  expect(
    results.map((result) => JSON.parse(result.content!).dependencies),
  ).toEqual([
    { enogu: "0.6.2", react: "19.1.1" },
    { react: "17.0.2" },
    { react: "18.3.1" },
    { clsx: "1.2.1", react: "18.3.1" },
    { enogu: "0.6.2", clsx: "1.2.1" },
  ]);
});

test("pnpm resolves default and named catalog versions", () => {
  const content = fixture("pnpm-workspace/pnpm-workspace.yaml");
  const [result] = pin("pnpm", fixture("pnpm-workspace/pnpm-lock.yaml"), [
    { path: "pnpm-workspace.yaml", content },
  ]);
  expect(result.content).toBe(
    content
      .replace("^0.6.0", "0.6.2")
      .replace("^18.2.0", "18.3.1")
      .replace("^19.0.0", "19.1.1"),
  );
});
