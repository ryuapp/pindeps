import { statSync } from "node:fs";
import { expect, test } from "bun:test";
import { BIN_PATH, fixture } from "./fixture.ts";

test("E2E: Binary exists and is executable", () => {
  expect(statSync(BIN_PATH).isFile()).toBe(true);
  using project = fixture("e2e/simple");
  const result = project.run("--version");
  expect(result.status, result.stderr).toBe(0);
});

test("E2E: Pin dependencies in a simple project", () => {
  using project = fixture("e2e/simple");
  const result = project.run();
  expect(result.status, result.stderr).toBe(0);

  const enogu = project.readJson("package.json").dependencies.enogu;
  expect(enogu).toMatch(/^\d+\.\d+\.\d+$/);
  expect(enogu).toBe("0.6.2");
});

test("E2E: --check fails when dependencies are not pinned", () => {
  using project = fixture("e2e/simple");
  expect(project.run("--check").status).toBe(1);
  expect(project.readJson("package.json").dependencies.enogu).toBe("^0.6.0");
});

test("E2E: --check succeeds when dependencies are already pinned", () => {
  using project = fixture("e2e/simple");
  expect(project.run().status).toBe(0);
  expect(project.run("--check").status).toBe(0);
});

test("E2E: --check --dev fails when devDependencies are not pinned", () => {
  using project = fixture("e2e/simple-dev");
  expect(project.run("--check", "--dev").status).toBe(1);

  const packageJson = project.readJson("package.json");
  expect(packageJson.dependencies.enogu).toBe("0.6.2");
  expect(packageJson.devDependencies.typescript).toBe("^5.0.0");
});

test("E2E: --check --dev succeeds when devDependencies are pinned", () => {
  using project = fixture("e2e/simple-dev");
  expect(project.run("--dev").status).toBe(0);
  expect(project.readJson("package.json").devDependencies.typescript).toBe(
    "5.7.2",
  );
  expect(project.run("--check", "--dev").status).toBe(0);
});

test("E2E: Unknown flag should fail with error", () => {
  using project = fixture("e2e/simple");
  const result = project.run("--heck");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("unexpected argument");
  expect(result.stderr).toContain("'--heck'");
});

test("E2E: Invalid boolean values cannot accidentally enable writes", () => {
  using project = fixture("e2e/simple-dev");
  const original = project.snapshot();
  for (const arg of ["--check=typo", "--dev=1"]) {
    const result = project.run(arg);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("unexpected argument");
    expect(project.snapshot()).toEqual(original);
  }
});
