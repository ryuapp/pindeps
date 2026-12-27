import { expect, test } from "bun:test";
import { pin } from "./core.ts";

// A pinnable specifier without a lock entry is reported as missing.
function shouldPinVersion(spec: string): boolean {
  const [result] = pin(
    "npm",
    '{"dependencies":{"other":{"version":"1.0.0"}}}',
    [
      {
        path: "package.json",
        content: JSON.stringify({ dependencies: { dep: spec } }),
      },
    ],
  );
  return result.missing.includes("dep");
}

test("shouldPinVersion - range operators", () => {
  expect(shouldPinVersion("^1.0.0")).toBe(true);
  expect(shouldPinVersion("~1.0.0")).toBe(true);
  expect(shouldPinVersion(">1.0.0")).toBe(true);
  expect(shouldPinVersion("<1.0.0")).toBe(true);
  expect(shouldPinVersion(">=1.0.0")).toBe(true);
  expect(shouldPinVersion("<=1.0.0")).toBe(true);
});

test("shouldPinVersion - complex ranges", () => {
  expect(shouldPinVersion("1.0.0 - 2.0.0")).toBe(true);
  expect(shouldPinVersion("1.0.0 || 2.0.0")).toBe(true);
});

test("shouldPinVersion - wildcards and special values", () => {
  expect(shouldPinVersion("*")).toBe(true);
  expect(shouldPinVersion("latest")).toBe(true);
});

test("shouldPinVersion - partial versions", () => {
  expect(shouldPinVersion("1")).toBe(true);
  expect(shouldPinVersion("1.0")).toBe(true);
  expect(shouldPinVersion("1.0.0")).toBe(false); // Full semver version
});

test("shouldPinVersion - exact versions", () => {
  expect(shouldPinVersion("1.0.0")).toBe(false);
  expect(shouldPinVersion("2.3.4")).toBe(false);
  expect(shouldPinVersion("10.20.30")).toBe(false);
});

test("shouldPinVersion - workspace references", () => {
  expect(shouldPinVersion("workspace:*")).toBe(false);
  expect(shouldPinVersion("workspace:^1.0.0")).toBe(false);
  expect(shouldPinVersion("workspace:~1.0.0")).toBe(false);
});

test("shouldPinVersion - catalog references", () => {
  expect(shouldPinVersion("catalog:")).toBe(false);
  expect(shouldPinVersion("catalog:react18")).toBe(false);
});

test("shouldPinVersion - prerelease versions", () => {
  expect(shouldPinVersion("1.0.0-beta3")).toBe(false);
  expect(shouldPinVersion("10.20.30-rc1")).toBe(false);
  expect(shouldPinVersion("16.0.0-beta.0")).toBe(false);
  expect(shouldPinVersion("0.0.0-experimental-1235")).toBe(false);
});

test("shouldPinVersion - jsr: protocol", () => {
  expect(shouldPinVersion("jsr:^0.6.2")).toBe(true);
  expect(shouldPinVersion("jsr:~1.0.0")).toBe(true);
  expect(shouldPinVersion("jsr:0.6.2")).toBe(false);
  expect(shouldPinVersion("jsr:1.0.0")).toBe(false);
  expect(shouldPinVersion("jsr:1.0.0-beta.0")).toBe(false);
  expect(shouldPinVersion("jsr:@ryu/enogu@^0.6.2")).toBe(true);
  expect(shouldPinVersion("jsr:@ryu/enogu@~1.0.0")).toBe(true);
  expect(shouldPinVersion("jsr:@ryu/enogu@0.6.2")).toBe(false);
  expect(shouldPinVersion("jsr:@ryu/enogu@1.0.0")).toBe(false);
});

test("shouldPinVersion - npm: protocol", () => {
  expect(shouldPinVersion("npm:@jsr/ryu__enogu@^0.6.2")).toBe(true);
  expect(shouldPinVersion("npm:@jsr/ryu__enogu@~1.0.0")).toBe(true);
  expect(shouldPinVersion("npm:@jsr/ryu__enogu@0.6.2")).toBe(false);
  expect(shouldPinVersion("npm:@jsr/ryu__enogu@1.0.0")).toBe(false);
  expect(shouldPinVersion("npm:package@^1.0.0")).toBe(true);
  expect(shouldPinVersion("npm:package@1.0.0")).toBe(false);
  expect(shouldPinVersion("npm:react@0.0.0-experimental-1235")).toBe(false);
});

test("shouldPinVersion - HTTP/HTTPS URLs", () => {
  expect(shouldPinVersion("https://deno.land/x/enogu@0.6.0/mod.ts")).toBe(
    false,
  );
  expect(shouldPinVersion("http://example.com/example.js")).toBe(false);
  expect(shouldPinVersion("https://esm.sh/react@^18.0.0")).toBe(false);
  expect(shouldPinVersion("https://cdn.skypack.dev/react")).toBe(false);
});

test("shouldPinVersion - non-package specifiers", () => {
  expect(shouldPinVersion("./main.ts")).toBe(false);
  expect(shouldPinVersion("../mod.ts")).toBe(false);
  expect(shouldPinVersion("/src/main.ts")).toBe(false);
  expect(shouldPinVersion("file:///tmp/main.ts")).toBe(false);
});
