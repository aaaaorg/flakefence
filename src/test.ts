import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseJUnitXML } from "./parser.js";
import { analyze } from "./analyzer.js";
import { format } from "./formatter.js";

const TMP = join(import.meta.dirname, "..", ".test-tmp");

function setup() {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
}

function writeXML(name: string, content: string) {
  writeFileSync(join(TMP, name), content);
}

// Run 1: testA passes, testB fails
const run1 = `<?xml version="1.0"?>
<testsuite name="suite" tests="2" failures="1">
  <testcase name="testA" classname="com.example.Foo" time="0.5"/>
  <testcase name="testB" classname="com.example.Foo" time="1.2">
    <failure message="timeout">Connection timed out</failure>
  </testcase>
</testsuite>`;

// Run 2: testA passes, testB passes (flaky!)
const run2 = `<?xml version="1.0"?>
<testsuite name="suite" tests="2" failures="0">
  <testcase name="testA" classname="com.example.Foo" time="0.4"/>
  <testcase name="testB" classname="com.example.Foo" time="0.9"/>
</testsuite>`;

// Run 3: testA passes, testB fails again
const run3 = `<?xml version="1.0"?>
<testsuite name="suite" tests="2" failures="1">
  <testcase name="testA" classname="com.example.Foo" time="0.6"/>
  <testcase name="testB" classname="com.example.Foo" time="1.5">
    <failure message="flaky">Random failure</failure>
  </testcase>
</testsuite>`;

describe("parser", () => {
  it("parses JUnit XML correctly", () => {
    setup();
    writeXML("run1.xml", run1);
    const result = parseJUnitXML(join(TMP, "run1.xml"));
    assert.equal(result.tests.length, 2);
    assert.equal(result.tests[0].status, "passed");
    assert.equal(result.tests[1].status, "failed");
    assert.ok(result.tests[1].message);
  });
});

describe("analyzer", () => {
  it("detects flaky test (passes + fails across runs)", () => {
    setup();
    writeXML("r1.xml", run1);
    writeXML("r2.xml", run2);
    writeXML("r3.xml", run3);
    const suites = [
      parseJUnitXML(join(TMP, "r1.xml")),
      parseJUnitXML(join(TMP, "r2.xml")),
      parseJUnitXML(join(TMP, "r3.xml")),
    ];
    const result = analyze(suites, { threshold: 0 });
    // testB is flaky (2 fails, 1 pass), testA is not (3 passes)
    assert.equal(result.flakyTests.length, 1);
    assert.equal(result.flakyTests[0].name, "testB");
    assert.equal(result.flakyTests[0].failures, 2);
    assert.equal(result.flakyTests[0].passes, 1);
    assert.ok(result.flakyTests[0].flakiness > 0);
  });

  it("ignores consistently passing/failing tests", () => {
    setup();
    // All pass
    const allPass = `<testsuite><testcase name="ok" classname="X" time="0.1"/></testsuite>`;
    writeXML("p1.xml", allPass);
    writeXML("p2.xml", allPass);
    const suites = [
      parseJUnitXML(join(TMP, "p1.xml")),
      parseJUnitXML(join(TMP, "p2.xml")),
    ];
    const result = analyze(suites, { threshold: 0 });
    assert.equal(result.flakyTests.length, 0);
  });
});

describe("formatter", () => {
  it("formats JSON output", () => {
    setup();
    writeXML("r1.xml", run1);
    writeXML("r2.xml", run2);
    const suites = [
      parseJUnitXML(join(TMP, "r1.xml")),
      parseJUnitXML(join(TMP, "r2.xml")),
    ];
    const result = analyze(suites, { threshold: 0 });
    const json = format(result, "json");
    const parsed = JSON.parse(json);
    assert.ok(Array.isArray(parsed.flakyTests));
  });

  it("formats table output", () => {
    setup();
    writeXML("r1.xml", run1);
    writeXML("r2.xml", run2);
    const suites = [
      parseJUnitXML(join(TMP, "r1.xml")),
      parseJUnitXML(join(TMP, "r2.xml")),
    ];
    const result = analyze(suites, { threshold: 0 });
    const table = format(result, "table");
    assert.ok(table.includes("FlakeFence Report"));
    assert.ok(table.includes("testB"));
  });
});

describe("edge cases", () => {
  it("handles nested testsuites (testsuites wrapper)", () => {
    setup();
    const nested = `<?xml version="1.0"?>
<testsuites>
  <testsuite name="s1" tests="1">
    <testcase name="a" classname="X" time="0.1"/>
  </testsuite>
  <testsuite name="s2" tests="1">
    <testcase name="b" classname="Y" time="0.2">
      <failure message="oops">bad</failure>
    </testcase>
  </testsuite>
</testsuites>`;
    writeXML("nested.xml", nested);
    const result = parseJUnitXML(join(TMP, "nested.xml"));
    assert.equal(result.tests.length, 2);
    assert.equal(result.tests[0].status, "passed");
    assert.equal(result.tests[1].status, "failed");
  });

  it("handles empty testsuite", () => {
    setup();
    const empty = `<?xml version="1.0"?><testsuite name="empty" tests="0"></testsuite>`;
    writeXML("empty.xml", empty);
    const result = parseJUnitXML(join(TMP, "empty.xml"));
    assert.equal(result.tests.length, 0);
  });

  it("handles skipped and error test cases", () => {
    setup();
    const mixed = `<?xml version="1.0"?>
<testsuite name="mixed" tests="3">
  <testcase name="skip1" classname="X" time="0"><skipped/></testcase>
  <testcase name="err1" classname="X" time="0.1">
    <error message="NPE">NullPointerException</error>
  </testcase>
  <testcase name="ok1" classname="X" time="0.2"/>
</testsuite>`;
    writeXML("mixed.xml", mixed);
    const result = parseJUnitXML(join(TMP, "mixed.xml"));
    assert.equal(result.tests.length, 3);
    assert.equal(result.tests[0].status, "skipped");
    assert.equal(result.tests[1].status, "error");
    assert.equal(result.tests[2].status, "passed");
  });

  it("handles single testcase (not array)", () => {
    setup();
    const single = `<?xml version="1.0"?>
<testsuite name="one" tests="1">
  <testcase name="solo" classname="Z" time="0.3"/>
</testsuite>`;
    writeXML("single.xml", single);
    const result = parseJUnitXML(join(TMP, "single.xml"));
    assert.equal(result.tests.length, 1);
    assert.equal(result.tests[0].name, "solo");
  });

  it("CLI runs with --help", async () => {
    const { execSync } = await import("node:child_process");
    const out = execSync("node dist/cli.js --help", { cwd: join(import.meta.dirname, ".."), encoding: "utf-8" });
    assert.ok(out.includes("flakefence") || out.includes("Usage") || out.includes("help"));
  });
});

// Cleanup
rmSync(TMP, { recursive: true, force: true });
