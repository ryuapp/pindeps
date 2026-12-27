import wasm from "../core/pindeps.wasm" with { type: "bytes" };

export type Manager = "npm" | "bun" | "deno" | "pnpm" | "yarn";

export interface Manifest {
  path: string;
  content: string;
}

export interface Workspace {
  dir: string;
  mode: "direct" | "children" | "recursive";
  exclude: boolean;
}

interface Report {
  content: string | null;
  total: number;
  changes: { name: string; previous: string; version: string }[];
  missing: string[];
}

interface Core extends WebAssembly.Exports {
  memory: WebAssembly.Memory;
  __wasm_call_ctors(): void;
  blood_alloc(size: number, alignment: number): number;
  blood_free(ptr: number, size: number): void;
  pin(
    action: number,
    input: number,
    size: number,
    output: number,
    capacity: number,
  ): number;
}

const core = new WebAssembly.Instance(new WebAssembly.Module(wasm))
  .exports as Core;
core.__wasm_call_ctors();

// Only the transport envelope is encoded here. Manifest and lockfile
// contents cross the boundary as unmodified strings.
function invoke<T>(action: number, request: unknown, capacity = 4096): T {
  const input = Buffer.from(JSON.stringify(request));
  const ptr = core.blood_alloc(input.length, 16) >>> 0;
  if (!ptr) throw new Error("Could not allocate Wasm input");
  try {
    new Uint8Array(core.memory.buffer).set(input, ptr);
    for (;;) {
      const out = core.blood_alloc(capacity, 16) >>> 0;
      if (!out) throw new Error("Could not allocate Wasm output");
      let size: number;
      try {
        size = core.pin(action, ptr, input.length, out, capacity) >>> 0;
        if (!size) throw new Error("Invalid input to Wasm pinning core");
        if (size <= capacity) {
          // A Wasm call can grow memory, invalidating previous views.
          const response = JSON.parse(
            Buffer.from(core.memory.buffer, out, size).toString(),
          );
          if (response.error) throw new Error(response.error);
          return response;
        }
      } finally {
        core.blood_free(out, capacity);
      }
      capacity = size;
    }
  } finally {
    core.blood_free(ptr, input.length);
  }
}

export function parseFlags(args: string[]) {
  return invoke<{
    help: boolean;
    version: boolean;
    dev: boolean;
    check: boolean;
  }>(0, args);
}

export function discover(roots: {
  root?: string;
  workspace?: string;
  deno?: string;
  pnpm?: string;
}) {
  return invoke<{ workspaces: Workspace[]; members: string[] }>(1, roots);
}

export function pin(
  manager: Manager,
  lockfile: string,
  files: Manifest[],
  { dev = false, check = false } = {},
) {
  const capacity = files.reduce(
    (bytes, file) => bytes + Buffer.byteLength(file.content),
    4096,
  );
  return invoke<Report[]>(
    2,
    { manager, lockfile, files, dev, check },
    capacity,
  );
}
