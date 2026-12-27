import { expect, test } from "bun:test";
import { fixture } from "./fixture.ts";

test("E2E: pnpm pins root dependencies and catalog without a packages list", () => {
  using project = fixture("e2e/pnpm-single");
  const before = project.snapshot();
  expect(project.run("--check").status).toBe(1);
  expect(project.snapshot()).toEqual(before);

  const result = project.run();
  expect(result.status, result.stderr).toBe(0);
  const pinned = project.snapshot();
  expect(pinned["package.json"].text).toBe(
    before["package.json"].text
      .replace("^1.2.0", "1.2.1")
      .replace("~3.3.0", "3.3.1"),
  );
  expect(pinned["pnpm-workspace.yaml"].text).toBe(
    before["pnpm-workspace.yaml"].text.replace("^0.6.0", "0.6.2"),
  );
  expect(pinned["pnpm-lock.yaml"]).toEqual(before["pnpm-lock.yaml"]);
  expect(project.run("--check").status).toBe(0);
  expect(project.run().status).toBe(0);
  expect(project.snapshot()).toEqual(pinned);
});

test("E2E: pnpm --dev leaves the production catalog untouched", () => {
  using project = fixture("e2e/pnpm-single");
  const before = project.snapshot();
  expect(project.run("--dev").status).toBe(0);
  const pinned = project.snapshot();
  expect(pinned["package.json"].text).toBe(
    before["package.json"].text.replace("~3.3.0", "3.3.1"),
  );
  expect(pinned["pnpm-workspace.yaml"]).toEqual(before["pnpm-workspace.yaml"]);
  expect(pinned["pnpm-lock.yaml"]).toEqual(before["pnpm-lock.yaml"]);
  expect(project.run("--check", "--dev").status).toBe(0);
  expect(project.run("--check").status).toBe(1);
});
