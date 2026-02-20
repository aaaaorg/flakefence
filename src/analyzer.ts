import type { ParsedSuite, TestResult } from "./parser.js";

export interface FlakyTest {
  name: string;
  classname: string;
  totalRuns: number;
  failures: number;
  passes: number;
  errors: number;
  skips: number;
  flakiness: number; // 0-1, higher = more flaky
  lastFailureMessage?: string;
  avgTime: number;
}

export interface AnalysisResult {
  totalFiles: number;
  totalTests: number;
  uniqueTests: number;
  flakyTests: FlakyTest[];
}

export function analyze(
  suites: ParsedSuite[],
  options: { threshold?: number; top?: number } = {}
): AnalysisResult {
  const { threshold = 0.1, top = 20 } = options;

  // Group results by test identity (classname + name)
  const map = new Map<
    string,
    {
      name: string;
      classname: string;
      results: TestResult[];
    }
  >();

  let totalTests = 0;

  for (const suite of suites) {
    for (const test of suite.tests) {
      totalTests++;
      const key = `${test.classname}::${test.name}`;
      let entry = map.get(key);
      if (!entry) {
        entry = { name: test.name, classname: test.classname, results: [] };
        map.set(key, entry);
      }
      entry.results.push(test);
    }
  }

  const flakyTests: FlakyTest[] = [];

  for (const entry of map.values()) {
    const runs = entry.results.length;
    if (runs < 2) continue; // Need multiple runs to detect flakiness

    const failures = entry.results.filter((r) => r.status === "failed").length;
    const errors = entry.results.filter((r) => r.status === "error").length;
    const passes = entry.results.filter((r) => r.status === "passed").length;
    const skips = entry.results.filter((r) => r.status === "skipped").length;

    const failOrError = failures + errors;
    // A test is flaky if it both passes AND fails across runs
    if (failOrError === 0 || passes === 0) continue;

    // Flakiness = how unpredictable the test is (max at 50/50)
    const failRate = failOrError / runs;
    const flakiness = 1 - Math.abs(failRate - 0.5) * 2; // Peaks at 0.5 fail rate

    if (flakiness < threshold) continue;

    const lastFailure = [...entry.results]
      .reverse()
      .find((r) => r.status === "failed" || r.status === "error");

    const avgTime =
      entry.results.reduce((s, r) => s + r.time, 0) / entry.results.length;

    flakyTests.push({
      name: entry.name,
      classname: entry.classname,
      totalRuns: runs,
      failures,
      passes,
      errors,
      skips,
      flakiness,
      lastFailureMessage: lastFailure?.message,
      avgTime,
    });
  }

  // Sort by flakiness descending, then by total runs descending
  flakyTests.sort(
    (a, b) => b.flakiness - a.flakiness || b.totalRuns - a.totalRuns
  );

  return {
    totalFiles: suites.length,
    totalTests,
    uniqueTests: map.size,
    flakyTests: flakyTests.slice(0, top),
  };
}
