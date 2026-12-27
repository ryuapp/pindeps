import { expect, test } from "bun:test";
import { pin } from "./core.ts";

const lock = JSON.stringify({
  specifiers: { "npm:react@19": "19.2.6", "npm:clsx@1": "1.2.1" },
});

test("Deno treats catalog:default as the default catalog", () => {
  const [catalog, pkg] = pin("deno", lock, [
    { path: "deno.json", content: '{"catalog":{"react":"^19"}}' },
    {
      path: "package.json",
      content: '{"dependencies":{"react":"catalog:default"}}',
    },
  ]);
  expect(catalog.content).toBe('{"catalog":{"react":"19.2.6"}}');
  expect(pkg.content).toBeNull();
});

test("Deno pins only catalog entries referenced by the selected dependency sections", () => {
  const [catalog] = pin(
    "deno",
    lock,
    [
      {
        path: "deno.json",
        content: JSON.stringify({
          catalog: { clsx: "^1.2.0" },
          catalogs: { dev: { clsx: "^1.2.0" }, react19: { react: "^19" } },
        }),
      },
      {
        path: "package.json",
        content: JSON.stringify({
          dependencies: { react: "catalog:react19" },
          devDependencies: { clsx: "catalog:dev" },
        }),
      },
    ],
    { dev: true },
  );
  expect(JSON.parse(catalog.content!)).toEqual({
    catalog: { clsx: "^1.2.0" },
    catalogs: { dev: { clsx: "1.2.1" }, react19: { react: "^19" } },
  });
  expect(catalog.missing).toEqual([]);
});
