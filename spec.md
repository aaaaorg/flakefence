# FlakeFence — CLI Spec

## One-liner
CLI tool that analyzes JUnit XML test reports across multiple runs to detect and rank flaky tests.

## What it does
1. Takes a directory of JUnit XML files (from multiple CI runs)
2. Parses test results, groups by test name
3. Identifies flaky tests (tests that both pass and fail across runs)
4. Ranks by flakiness score (fail rate, recency, frequency)
5. Outputs a ranked report (table, JSON, or markdown)

## CLI Interface
```
flakefence <glob-or-dir> [options]

Options:
  --format, -f    Output format: table (default), json, markdown
  --top, -t       Show top N flakiest tests (default: 20)
  --threshold     Min flakiness score to report (0-1, default: 0.1)
  --quarantine    Output a quarantine list (test names to skip)
  --ci            CI-friendly output (exit code 1 if flaky tests found)
  --help, -h      Show help
```

## Example
```
# Analyze all JUnit XMLs in test-results/
flakefence ./test-results/

# JSON output of top 10 flakiest
flakefence ./test-results/ -f json -t 10

# CI mode: fail if any test is >50% flaky
flakefence ./test-results/ --ci --threshold 0.5
```

## Tech
- Node.js, zero/minimal deps
- JUnit XML parsing (fast-xml-parser or custom)
- TypeScript compiled to JS

## Monetization
- Free open-source CLI on npm
- Drives traffic to potential future SaaS version
- GitHub stars → credibility for @aaaaorg
