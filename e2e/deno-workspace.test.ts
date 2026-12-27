import { expect, test } from "bun:test";
import { fixture } from "./fixture.ts";

test("E2E: Pin deno workspace with package.json and deno.json", () => {
  using project = fixture("e2e/deno-workspace");
  const result = project.run();
  expect(result.status, result.stderr).toBe(0);

  const react = project.readJson("packages/react1/package.json").dependencies
    .react;
  expect(react).toMatch(/^\d+\.\d+\.\d+$/);
  expect(react).toBe("19.0.3");
  expect(project.readJson("packages/react2/deno.json").imports.react).toBe(
    "npm:react@19.2.3",
  );
});

test("E2E: --check fails when deno workspace dependencies are not pinned", () => {
  using project = fixture("e2e/deno-workspace");
  expect(project.run("--check").status).toBe(1);

  expect(
    project.readJson("packages/react1/package.json").dependencies.react,
  ).toBe(">=19.0.0 && <19.1.0");
  expect(project.readJson("packages/react2/deno.json").imports.react).toBe(
    "npm:react@^19.2.3",
  );
});

test("E2E: --check succeeds when deno workspace dependencies are pinned", () => {
  using project = fixture("e2e/deno-workspace");
  expect(project.run().status).toBe(0);
  expect(project.run("--check").status).toBe(0);
});

test("E2E: Pin deno catalog definitions", () => {
  using project = fixture("e2e/deno-catalog");
  const result = project.run();
  expect(result.status, result.stderr).toBe(0);

  const denoJson = project.readJson("deno.json");
  expect(denoJson.catalog.enogu).toBe("0.6.2");
  expect(denoJson.catalogs.dev.clsx).toBe("1.2.1");
  expect(denoJson.catalogs.react18.react).toBe("18.3.1");
  expect(denoJson.catalogs.react19.react).toBe("19.2.6");

  const packageJson = project.readJson("packages/a/package.json");
  expect(packageJson.dependencies.enogu).toBe("catalog:");
  expect(packageJson.dependencies.react).toBe("catalog:react18");
});

test("E2E: --check fails when deno catalog definitions are not pinned", () => {
  using project = fixture("e2e/deno-catalog");
  expect(project.run("--check").status).toBe(1);

  const denoJson = project.readJson("deno.json");
  expect(denoJson.catalog.enogu).toBe("^0.6.0");
  expect(denoJson.catalogs.dev.clsx).toBe("^1.2.1");
  expect(denoJson.catalogs.react18.react).toBe("^18.2.0");
  expect(denoJson.catalogs.react19.react).toBe("^19.0.0");
});

test("E2E: --dev pins only deno catalogs used by devDependencies", () => {
  using project = fixture("e2e/deno-catalog");
  const result = project.run("--dev");
  expect(result.status, result.stderr).toBe(0);

  const denoJson = project.readJson("deno.json");
  expect(denoJson.catalog.enogu).toBe("^0.6.0");
  expect(denoJson.catalogs.dev.clsx).toBe("1.2.1");
  expect(denoJson.catalogs.react18.react).toBe("^18.2.0");
  expect(denoJson.catalogs.react19.react).toBe("^19.0.0");
});
