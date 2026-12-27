import { expect, test } from "bun:test";
import { fixture } from "./fixture.ts";

for (const [manager, lockfile] of [
  ["npm", "package-lock.json"],
  ["yarn", "yarn.lock"],
  ["bun", "bun.lock"],
  ["pnpm", "pnpm-lock.yaml"],
] as const) {
  test(`E2E: ${manager} pins each workspace using its own locked versions`, () => {
    using project = fixture(`${manager}-workspace`);
    const original = project.snapshot();
    expect(project.run("--check").status).toBe(1);
    expect(project.snapshot()).toEqual(original);

    const result = project.run();
    expect(result.status, result.stderr).toBe(0);
    const pinned = project.snapshot();
    expect(pinned[lockfile]).toEqual(original[lockfile]);

    if (manager === "pnpm") {
      expect(project.readJson("package.json").dependencies).toEqual({
        enogu: "catalog:",
        react: "catalog:react19",
      });
      expect(project.readJson("apps/api/package.json").dependencies.react).toBe(
        "17.0.2",
      );
      expect(project.readJson("apps/web/package.json").dependencies).toEqual({
        "@workspace/ui": "workspace:*",
        react: "catalog:react18",
      });
      expect(project.readJson("packages/ui/package.json").dependencies).toEqual(
        {
          clsx: "1.2.1",
          react: "catalog:react18",
        },
      );
      expect(project.readText("pnpm-workspace.yaml")).toBe(
        original["pnpm-workspace.yaml"].text
          .replace("^0.6.0", "0.6.2")
          .replace("^18.2.0", "18.3.1")
          .replace("^19.0.0", "19.1.1"),
      );
    } else {
      expect(
        project.readJson("packages/react1/package.json").dependencies.react,
      ).toBe("19.1.4");
      expect(
        project.readJson("packages/react2/package.json").dependencies.react,
      ).toBe("19.0.3");
      expect(
        project.readJson("packages/react3/package.json").dependencies.react,
      ).toBe("19.2.3");
    }

    expect(project.run("--check").status).toBe(0);
    expect(project.run().status).toBe(0);
    expect(project.snapshot()).toEqual(pinned);
  });
}
