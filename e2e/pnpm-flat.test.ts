import { join } from "node:path";
import { expect, test } from "bun:test";
import { fixture } from "./fixture.ts";

test("E2E: pnpm uses locked members when the workspace omits packages", () => {
  using project = fixture("e2e/pnpm-flat");
  const path = "pnpm-workspace.yaml";
  const yaml = project.readText(path);
  project.writeText(path, yaml.slice(yaml.indexOf("catalogs:")));
  const ignored = project.readText("ignored/package.json");
  const result = project.run();
  expect(result.status, result.stderr).toBe(0);
  expect(project.readJson("api/package.json").dependencies.react).toBe(
    "17.0.2",
  );
  expect(project.readJson("web/package.json").dependencies.react).toBe(
    "18.3.1",
  );
  expect(project.readText("ignored/package.json")).toBe(ignored);
  expect(project.run("--check").status).toBe(0);
});

test("E2E: pnpm pins root and sibling packages and respects workspace exclusions", () => {
  using project = fixture("e2e/pnpm-flat");
  const before = project.snapshot();
  expect(project.run("--check").status).toBe(1);
  expect(project.snapshot()).toEqual(before);

  const { "pnpm-workspace.yaml": workspace, ...otherFiles } = before;
  expect(project.run("--dev").status).toBe(0);
  expect(project.readText("pnpm-workspace.yaml")).toBe(
    workspace.text.replace("^3.3.0", "3.3.1"),
  );
  expect(project.snapshot()).toMatchObject(otherFiles);

  const result = project.run();
  expect(result.status, result.stderr).toBe(0);
  expect(project.readJson("package.json").dependencies.react).toBe("19.1.1");
  expect(project.readJson("api/package.json").dependencies.react).toBe(
    "17.0.2",
  );
  const web = project.readJson("web/package.json");
  expect(web.dependencies.react).toBe("18.3.1");
  expect(web.devDependencies["jsonc-parser"]).toBe("catalog:dev");

  const pinned = project.snapshot();
  const ignored = join("ignored", "package.json");
  expect(pinned[ignored]).toEqual(before[ignored]);
  expect(project.run("--check").status).toBe(0);
  expect(project.run().status).toBe(0);
  expect(project.snapshot()).toEqual(pinned);
});
