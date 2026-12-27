import { build, write } from "bun";

// Bundle the Wasm bytes so the published CLI remains a single Node executable.
const { outputs } = await build({
  entrypoints: ["./src/main.ts"],
  target: "node",
  format: "esm",
});

await write("bin", outputs[0], { mode: 0o755 });
