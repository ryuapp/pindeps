#!/usr/bin/env node

import { bold, brightRed } from "enogu";
import { parseFlags } from "./core.ts";
import { runPinCommand } from "./commands/pin.ts";
import { showHelp } from "./commands/help.ts";
import { showVersion } from "./commands/version.ts";

function main(): number {
  try {
    const flags = parseFlags(process.argv.slice(2));
    if (flags.version) {
      showVersion();
      return 0;
    }
    if (flags.help) {
      showHelp();
      return 0;
    }
    return runPinCommand(flags);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${bold(brightRed("error"))}: ${message}`);
    if (message.startsWith("unexpected argument")) {
      console.error("\nRun 'pindeps --help' for usage information.");
    }
    return 1;
  }
}

process.exitCode = main();
