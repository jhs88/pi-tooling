import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { isPinnedSubagentsSource } from "./index.ts";
import {
  isReviewedSubagentsVersion,
  REVIEWED_SUBAGENTS_VERSIONS,
} from "./versions.ts";

test("only the exact scoped 0.27.0 release is reviewed", () => {
  assert.deepEqual(REVIEWED_SUBAGENTS_VERSIONS, ["0.27.0"]);
  assert.equal(isReviewedSubagentsVersion("0.27.0"), true);
  for (const version of [
    undefined,
    "0.24.0",
    "0.26.2",
    "0.26.3",
    "0.26.4",
    "0.27.1",
    "0.28.0",
    "^0.27.0",
    "0.27.0-beta.1",
    "^0.26.3",
    "0.26.3-beta.1",
  ])
    assert.equal(isReviewedSubagentsVersion(version), false);
});

test("the development dependency upgrade has been reviewed for adapter compatibility", () => {
  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  );
  const version = manifest.devDependencies["@tintinweb/pi-subagents"];
  assert.ok(
    isReviewedSubagentsVersion(version),
    `${version} is not reviewed. Inspect upstream changes, update subagents/versions.ts, and run npm run verify:subagents.`,
  );
});

test("the installed upstream package is eligible for the actual adapter", () => {
  const source = fileURLToPath(
    new URL(
      "../node_modules/@tintinweb/pi-subagents/src/index.ts",
      import.meta.url,
    ),
  );
  assert.ok(
    isPinnedSubagentsSource(source),
    "Installed upstream release is unreviewed; aliases would be inactive.",
  );
});
