#!/usr/bin/env node

import { readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import { parseArgs } from "node:util";
import { parseJUnitXML } from "./parser.js";
import { analyze } from "./analyzer.js";
import { format, formatQuarantine, type Format } from "./formatter.js";

function usage(): void {
  console.log(`flakefence - Detect flaky tests from JUnit XML reports

Usage: flakefence <path> [options]

Arguments:
  <path>              Directory containing JUnit XML files (scanned recursively)

Options:
  -f, --format <fmt>  Output format: table (default), json, markdown
  -t, --top <n>       Show top N flakiest tests (default: 20)
  --threshold <n>     Min flakiness score 0-1 (default: 0.1)
  --quarantine        Output quarantine list (just test names)
  --ci                Exit with code 1 if flaky tests found
  -h, --help          Show this help
`);
  process.exit(0);
}

function findXMLFiles(dir: string): string[] {
  const files: string[] = [];
  function walk(d: string) {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith(".xml")) {
        files.push(full);
      }
    }
  }
  walk(dir);
  return files;
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      format: { type: "string", short: "f", default: "table" },
      top: { type: "string", short: "t", default: "20" },
      threshold: { type: "string", default: "0.1" },
      quarantine: { type: "boolean", default: false },
      ci: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help || positionals.length === 0) usage();

  const target = resolve(positionals[0]);
  const stat = statSync(target);

  let xmlFiles: string[];
  if (stat.isDirectory()) {
    xmlFiles = findXMLFiles(target);
  } else {
    xmlFiles = [target];
  }

  if (xmlFiles.length === 0) {
    console.error("No XML files found in", target);
    process.exit(1);
  }

  const suites = xmlFiles.map((f) => parseJUnitXML(f));
  const result = analyze(suites, {
    threshold: parseFloat(values.threshold as string),
    top: parseInt(values.top as string, 10),
  });

  if (values.quarantine) {
    console.log(formatQuarantine(result.flakyTests));
  } else {
    console.log(format(result, (values.format as Format) ?? "table"));
  }

  if (values.ci && result.flakyTests.length > 0) {
    process.exit(1);
  }
} catch (err: any) {
  console.error("Error:", err.message);
  process.exit(1);
}
