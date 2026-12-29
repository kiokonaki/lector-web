import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";


const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");
const publishedVersion = readFileSync(new URL("./flash/version.txt", import.meta.url), "utf8").trim();

const numberOf = (display) => display.replace(/^lector\s+/, "");

test("the published version string is well formed", () => {
  assert.match(publishedVersion, /^lector \d+\.\d+\.\d+$/, `flash/version.txt reads "${publishedVersion}"`);
});

test("no version is hardcoded into the flasher prose", () => {
  const proseVersions = html.match(/The build on this site is <strong>lector[^<]*<\/strong>/g);
  assert.equal(proseVersions, null, "the flasher prose names a version literally instead of reading version.txt");
  assert.match(html, /id="flashVersionInline"/, "the prose lost the element that fills it from version.txt");
  assert.match(html, /id="flashVersion"/, "the headline lost the element that fills it from version.txt");
});

test("the release summary names the build being served", () => {
  const match = html.match(/What (lector \d+\.\d+\.\d+) does/);
  assert.ok(match, "no release summary heading found in the flasher panel");
  assert.equal(
    match[1],
    publishedVersion,
    `the summary describes ${match[1]} while the site serves ${publishedVersion}`,
  );
});

test("the on-device version claim matches what is served", () => {
  const match = html.match(/Reports version <strong>(lector \d+\.\d+\.\d+)<\/strong> on device/);
  assert.ok(match, "the panel no longer says which version the reader will report");
  assert.equal(match[1], publishedVersion);
});

test("no earlier release is described on the page", () => {
  const others = [...html.matchAll(/lector (\d+\.\d+\.\d+)/g)]
    .map((m) => m[1])
    .filter((v) => v !== numberOf(publishedVersion));
  assert.deepEqual(others, [], `the page still describes ${others.join(", ")}`);
  assert.match(
    html,
    /github\.com\/kiokonaki\/lector\/releases/,
    "nothing points readers at the releases page for older notes",
  );
});

test("the experimental channel is not offered", () => {
  assert.doesNotMatch(html, /btnExperimental/, "the experimental button is back on the page");
  assert.doesNotMatch(html, /manifest-experimental/, "the page still fetches the experimental manifest");
});

test("the SD card download serves the app image and says what it cannot do", () => {
  assert.match(html, /id="btnDownloadBin"/, "the SD download button is gone");
  assert.match(
    html,
    /href="flash\/firmware\/latest\/firmware\.bin"/,
    "the download must serve the same app image the Update button writes",
  );
  assert.match(html, /id="btnDownloadBinX4Pro"/);
  assert.match(
    html,
    /href="flash\/firmware\/latest\/firmware-x4pro\.bin"/,
    "X4 Pro SD download must serve firmware-x4pro.bin",
  );
  assert.match(html, /already running Lector/i);
  assert.match(html, /cannot install onto a stock reader/i);
});
