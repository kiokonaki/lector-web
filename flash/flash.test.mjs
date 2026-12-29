import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const readJson = (p) => JSON.parse(read(p));

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const redirect = read("./index.html");
const update = readJson("./manifest-update.json");
const full = readJson("./manifest-full.json");

const OFFSET = { bootloader: 0, partitions: 0x8000, boot_app0: 0xe000, app: 0x10000 };

test("update manifest keeps user data: no erase, no bootloader/partition write", () => {
  assert.equal(update.erase, false);
  const c3 = update.builds.find((b) => b.chipFamily === "ESP32-C3");
  const s3 = update.builds.find((b) => b.chipFamily === "ESP32-S3");
  assert.ok(c3 && s3, "update must name both chips");
  const byPath = Object.fromEntries(c3.parts.map((p) => [p.path, p.offset]));
  assert.deepEqual(Object.keys(byPath).sort(), [
    "firmware/latest/boot_app0.bin",
    "firmware/latest/firmware.bin",
  ]);
  assert.equal(byPath["firmware/latest/boot_app0.bin"], OFFSET.boot_app0);
  assert.equal(byPath["firmware/latest/firmware.bin"], OFFSET.app);
  const s3Paths = s3.parts.map((p) => p.path).sort();
  assert.deepEqual(s3Paths, [
    "firmware/latest/boot_app0.bin",
    "firmware/latest/firmware-x4pro.bin",
  ]);
});

test("full manifest reflashes all four parts at the correct offsets, erase first", () => {
  assert.equal(full.erase, true);
  const c3 = full.builds.find((b) => b.chipFamily === "ESP32-C3");
  const s3 = full.builds.find((b) => b.chipFamily === "ESP32-S3");
  assert.ok(c3 && s3, "full install must name both chips");
  assert.equal(c3.parts.length, 4);
  const byPath = Object.fromEntries(c3.parts.map((p) => [p.path, p.offset]));
  assert.equal(byPath["firmware/latest/bootloader.bin"], OFFSET.bootloader);
  assert.equal(byPath["firmware/latest/partitions.bin"], OFFSET.partitions);
  assert.equal(byPath["firmware/latest/boot_app0.bin"], OFFSET.boot_app0);
  assert.equal(byPath["firmware/latest/firmware.bin"], OFFSET.app);
  assert.deepEqual(
    c3.parts.map((p) => p.offset).sort((a, b) => a - b),
    [0, 32768, 57344, 65536],
  );
  const s3ByPath = Object.fromEntries(s3.parts.map((p) => [p.path, p.offset]));
  assert.equal(s3ByPath["firmware/latest/bootloader-x4pro.bin"], OFFSET.bootloader);
  assert.equal(s3ByPath["firmware/latest/partitions-x4pro.bin"], OFFSET.partitions);
  assert.equal(s3ByPath["firmware/latest/firmware-x4pro.bin"], OFFSET.app);
});

test("only full installs erase; every Update mode keeps data", () => {
  assert.match(html, /const erase\s*=\s*mode\s*===\s*"rescue"/);
  assert.match(html, /eraseAll\s*:\s*erase/);
  assert.doesNotMatch(html, /esp-web-tools/);
});

test("writes stay compressed — esptool-js 0.5.7 has no uncompressed path", () => {
  assert.match(html, /compress\s*:\s*true/);
  assert.doesNotMatch(html, /compress\s*:\s*false/);
});

test("reboot uses loader.after() and never fails a completed flash", () => {
  assert.match(html, /loader\.after\(/);
  assert.match(html, /catch\s*\(\s*resetErr\s*\)/);
});

test("page exposes the Flasher tab wired to esptool-js", () => {
  assert.match(html, /data-view="flash"/);
  assert.match(html, /id="view-flash"/);
  assert.match(html, /esptool-js@0\.5\.7\/bundle\.js/);
  assert.match(html, /id="btnUpdate"/);
  assert.match(html, /id="btnRescue"/);
  assert.match(html, /id="flashDevice"/);
  assert.match(html, /data-chip="ESP32-C3"/);
  assert.match(html, /data-chip="ESP32-S3"/);
  assert.match(html, /Nothing was written/);
  assert.match(html, /flash\/manifest-update\.json/);
  assert.match(html, /flash\/manifest-full\.json/);
});

test("Flasher tab opens from a #flash deep link", () => {
  assert.match(html, /location\.hash===?"#flash"/);
});

test("the old /flash/ URL redirects into the tab", () => {
  assert.match(redirect, /url=\.\.\/#flash/);
  assert.match(redirect, /location\.replace\("\.\.\/#flash"\)/);
});

test("version.txt is a stable lector version string", () => {
  const v = read("./version.txt").trim();
  assert.match(v, /^lector \d+\.\d+\.\d+$/);
});

test("the full-erase flash is presented as a first-time install, not only a rescue", () => {
  assert.match(html, /Install on a new device/i);
  assert.match(html, /does not have Lector yet/i);
  assert.match(html, /already be[\s\S]*?running Lector/i);
});

test("a completed flash tells the user to reboot by hand", () => {
  assert.match(html, /press Reset, then Power/i);
  assert.doesNotMatch(html, /is rebooting into the new build/);
});

const hasExperimental = existsSync(new URL("./manifest-experimental.json", import.meta.url));
const experimental = hasExperimental ? readJson("./manifest-experimental.json") : null;

test("experimental manifest keeps user data and is fully separate from the stable build", { skip: !hasExperimental }, () => {
  assert.equal(experimental.erase, false);
  assert.equal(experimental.builds[0].chipFamily, "ESP32-C3");
  const parts = experimental.builds[0].parts;
  const byPath = Object.fromEntries(parts.map((p) => [p.path, p.offset]));
  assert.deepEqual(Object.keys(byPath).sort(), [
    "firmware/experimental/boot_app0.bin",
    "firmware/experimental/firmware.bin",
  ]);
  assert.equal(byPath["firmware/experimental/boot_app0.bin"], OFFSET.boot_app0);
  assert.equal(byPath["firmware/experimental/firmware.bin"], OFFSET.app);
  for (const p of parts) assert.ok(!p.path.includes("firmware/latest/"), p.path);
});

test("the page offers exactly one stable flash plus the erase rescue", () => {
  assert.doesNotMatch(html, /btnExperimental/);
  assert.doesNotMatch(html, /experimentalPanel/);
  assert.doesNotMatch(html, /manifest-experimental/);
  assert.doesNotMatch(html, /experimental-version\.txt/);
  assert.match(html, /id="btnUpdate"/);
  assert.match(html, /id="btnRescue"/);
});

test("a busy flash disables both flash buttons", () => {
  const fn = html.slice(html.indexOf("function setButtonsDisabled"));
  assert.match(fn.slice(0, 400), /btnUpdate/);
  assert.match(fn.slice(0, 400), /btnRescue/);
});

test("the SD card download points at the published app image", () => {
  assert.match(html, /id="btnDownloadBin"[^>]*/);
  assert.match(html, /href="flash\/firmware\/latest\/firmware\.bin"/);
  assert.match(html, /id="btnDownloadBinX4Pro"/);
  assert.match(html, /href="flash\/firmware\/latest\/firmware-x4pro\.bin"/);
  assert.ok(existsSync(new URL("./firmware/latest/firmware.bin", import.meta.url)),
            "the download link has no file behind it");
  assert.ok(existsSync(new URL("./firmware/latest/firmware-x4pro.bin", import.meta.url)),
            "the X4 Pro download has no file behind it");
});

test("experimental-version.txt is an experimental lector version string", { skip: !hasExperimental }, () => {
  const v = read("./experimental-version.txt").trim();
  assert.match(v, /^lector\.exp\.\d+$/);
  assert.notEqual(v, read("./version.txt").trim());
});

const DEVICES = {
  x4: { files: ["./manifest-update.json", "./manifest-full.json"], chip: "ESP32-C3",
        app: "firmware.bin", bootloader: "bootloader.bin", partitions: "partitions.bin" },
  x4pro: { files: ["./manifest-update.json", "./manifest-full.json"], chip: "ESP32-S3",
           app: "firmware-x4pro.bin", bootloader: "bootloader-x4pro.bin", partitions: "partitions-x4pro.bin" },
  x4c: { files: ["./manifest-x4c-update.json", "./manifest-x4c-full.json"], chip: "ESP32-S3",
         app: "firmware-x4c.bin", bootloader: "bootloader-x4pro.bin", partitions: "partitions-x4pro.bin" },
};
const siteVersion = read("./version.txt").trim();
const versionNum = siteVersion.replace(/^lector /, "").split(".").map(Number);
const x4cRequired = versionNum[0] > 0 || versionNum[1] >= 66;
const fileExists = (p) => existsSync(new URL("./" + p, import.meta.url));

for (const [device, d] of Object.entries(DEVICES)) {
  test(`${device}: manifests name the right files at the right offsets`, () => {
    const [upd, ful] = d.files.map(readJson);
    for (const m of [upd, ful]) assert.equal(m.version, siteVersion, `${device} manifest version`);
    assert.equal(upd.erase, false);
    assert.equal(ful.erase, true);
    const pick = (m) => {
      const b = m.builds.filter((x) => x.chipFamily === d.chip);
      assert.equal(b.length, 1, `${device}: one ${d.chip} build`);
      return Object.fromEntries(b[0].parts.map((p) => [p.path, p.offset]));
    };
    const L = "firmware/latest/";
    assert.deepEqual(pick(upd), { [L + "boot_app0.bin"]: OFFSET.boot_app0, [L + d.app]: OFFSET.app });
    assert.deepEqual(pick(ful), {
      [L + d.bootloader]: OFFSET.bootloader,
      [L + d.partitions]: OFFSET.partitions,
      [L + "boot_app0.bin"]: OFFSET.boot_app0,
      [L + d.app]: OFFSET.app,
    });
  });

  test(`${device}: every file its manifests name is on the site`, () => {
    for (const m of d.files.map(readJson)) {
      for (const b of m.builds.filter((x) => x.chipFamily === d.chip)) {
        for (const p of b.parts) {
          if (device === "x4c" && p.path.endsWith("firmware-x4c.bin") && !x4cRequired) continue;
          assert.ok(fileExists(p.path), `${device}: ${p.path} is missing`);
        }
      }
    }
  });
}

test("the X4 Classic pair serves only the S3 build and never the X4 Pro app", () => {
  for (const f of DEVICES.x4c.files) {
    const m = readJson(f);
    assert.deepEqual(m.builds.map((b) => b.chipFamily), ["ESP32-S3"]);
    assert.ok(!JSON.stringify(m).includes("firmware-x4pro.bin"), f);
  }
  for (const f of DEVICES.x4.files) assert.ok(!read(f).includes("firmware-x4c.bin"), f);
});

test("firmware-x4c.bin is published from lector 0.66.0 on", { skip: !x4cRequired }, () => {
  assert.ok(fileExists("firmware/latest/firmware-x4c.bin"));
});

test("the page offers three readers, each wired to its own manifests", () => {
  assert.match(html, /data-chip="ESP32-C3" data-device="x4"/);
  assert.match(html, /data-chip="ESP32-S3" data-device="x4pro"/);
  assert.match(html, /data-chip="ESP32-S3" data-device="x4c"/);
  assert.match(html, /x4c:\s*\{[^}]*update:"flash\/manifest-x4c-update\.json"[^}]*full:"flash\/manifest-x4c-full\.json"/);
  assert.match(html, /x4pro:\s*\{[^}]*update:"flash\/manifest-update\.json"[^}]*full:"flash\/manifest-full\.json"/);
  assert.match(html, /const manifestPath = erase \? device\.full : device\.update;/);
  assert.match(html, /href="flash\/firmware\/latest\/firmware-x4c\.bin"/);
});

test("the X4 Classic is labelled untested and links to lector's issues", () => {
  const note = html.slice(html.indexOf('id="flashX4cNote"'), html.indexOf("</p>", html.indexOf('id="flashX4cNote"')));
  assert.match(note, /new, untested on a real device/i);
  assert.match(note, /Feedback welcome/);
  assert.match(note, /href="https:\/\/github\.com\/kiokonaki\/lector\/issues"/);
});

test("the page does not claim the chip check tells the two S3 readers apart", () => {
  assert.doesNotMatch(html, /a mismatch is refused before anything is written/);
  assert.doesNotMatch(html, /The wrong image is refused before a write/);
});
