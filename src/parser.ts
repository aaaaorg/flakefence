import { XMLParser } from "fast-xml-parser";
import { readFileSync } from "node:fs";

export interface TestResult {
  name: string;
  classname: string;
  time: number;
  status: "passed" | "failed" | "skipped" | "error";
  message?: string;
}

export interface ParsedSuite {
  file: string;
  tests: TestResult[];
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) => name === "testcase" || name === "testsuite",
});

export function parseJUnitXML(filePath: string): ParsedSuite {
  const xml = readFileSync(filePath, "utf-8");
  const parsed = parser.parse(xml);

  const tests: TestResult[] = [];

  const suites = parsed.testsuites?.testsuite ?? parsed.testsuite ?? [];
  const suitesArr = Array.isArray(suites) ? suites : [suites];

  for (const suite of suitesArr) {
    const cases = suite.testcase ?? [];
    const casesArr = Array.isArray(cases) ? cases : [cases];

    for (const tc of casesArr) {
      const name = tc["@_name"] ?? "unknown";
      const classname = tc["@_classname"] ?? "";
      const time = parseFloat(tc["@_time"] ?? "0") || 0;

      let status: TestResult["status"] = "passed";
      let message: string | undefined;

      if (tc.failure) {
        status = "failed";
        message =
          typeof tc.failure === "string"
            ? tc.failure
            : tc.failure["@_message"] ?? tc.failure["#text"] ?? "";
      } else if (tc.error) {
        status = "error";
        message =
          typeof tc.error === "string"
            ? tc.error
            : tc.error["@_message"] ?? tc.error["#text"] ?? "";
      } else if (tc.skipped !== undefined) {
        status = "skipped";
      }

      tests.push({ name, classname, time, status, message });
    }
  }

  return { file: filePath, tests };
}
