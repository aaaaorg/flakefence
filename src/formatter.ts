import type { AnalysisResult, FlakyTest } from "./analyzer.js";

export type Format = "table" | "json" | "markdown";

export function format(result: AnalysisResult, fmt: Format): string {
  if (fmt === "json") {
    return JSON.stringify(result, null, 2);
  }

  if (fmt === "markdown") {
    return formatMarkdown(result);
  }

  return formatTable(result);
}

function formatMarkdown(r: AnalysisResult): string {
  const lines: string[] = [
    "# FlakeFence Report",
    "",
    `- **Files analyzed:** ${r.totalFiles}`,
    `- **Total test results:** ${r.totalTests}`,
    `- **Unique tests:** ${r.uniqueTests}`,
    `- **Flaky tests found:** ${r.flakyTests.length}`,
    "",
  ];

  if (r.flakyTests.length === 0) {
    lines.push("✅ No flaky tests detected!");
    return lines.join("\n");
  }

  lines.push(
    "| # | Test | Flakiness | Runs | Pass | Fail | Avg Time |",
    "|---|------|-----------|------|------|------|----------|"
  );

  r.flakyTests.forEach((t, i) => {
    const name = t.classname ? `${t.classname}.${t.name}` : t.name;
    const short = name.length > 50 ? "…" + name.slice(-49) : name;
    lines.push(
      `| ${i + 1} | ${short} | ${pct(t.flakiness)} | ${t.totalRuns} | ${t.passes} | ${t.failures + t.errors} | ${t.avgTime.toFixed(2)}s |`
    );
  });

  return lines.join("\n");
}

function formatTable(r: AnalysisResult): string {
  const lines: string[] = [
    `FlakeFence Report`,
    `═══════════════════`,
    `Files: ${r.totalFiles}  |  Results: ${r.totalTests}  |  Unique: ${r.uniqueTests}  |  Flaky: ${r.flakyTests.length}`,
    "",
  ];

  if (r.flakyTests.length === 0) {
    lines.push("✅ No flaky tests detected!");
    return lines.join("\n");
  }

  // Simple aligned output
  const header = `  #  Flakiness  Runs  Pass  Fail  Test`;
  lines.push(header);
  lines.push("  " + "─".repeat(header.length - 2));

  r.flakyTests.forEach((t, i) => {
    const name = t.classname ? `${t.classname}.${t.name}` : t.name;
    const short = name.length > 60 ? "…" + name.slice(-59) : name;
    lines.push(
      `  ${String(i + 1).padStart(2)}  ${pct(t.flakiness).padStart(9)}  ${String(t.totalRuns).padStart(4)}  ${String(t.passes).padStart(4)}  ${String(t.failures + t.errors).padStart(4)}  ${short}`
    );
  });

  return lines.join("\n");
}

export function formatQuarantine(tests: FlakyTest[]): string {
  return tests.map((t) => (t.classname ? `${t.classname}.${t.name}` : t.name)).join("\n");
}

function pct(n: number): string {
  return (n * 100).toFixed(1) + "%";
}
