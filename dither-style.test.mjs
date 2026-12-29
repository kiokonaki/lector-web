import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");

function extract(startMarker, endMarker) {
  const at = html.indexOf(startMarker);
  assert.notEqual(at, -1, `${startMarker} not found in index.html`);
  const end = html.indexOf(endMarker, at);
  assert.notEqual(end, -1, `end of ${startMarker} not found`);
  return html.slice(at, end);
}

const LEVELS = [0, 85, 170, 255];
const quantizeSrc = extract("function nearestLevel(v){", "// Strip stray specks");
const makeQuantize = new Function("LEVELS", "S", `${quantizeSrc}; return quantize;`);

function flat(w, h, fill) {
  const a = new Uint8Array(w * h);
  a.fill(fill);
  return a;
}

function referenceFloydSteinberg(g, w, h) {
  const nearest = v => (v >= 212 ? 3 : v >= 127 ? 2 : v >= 42 ? 1 : 0);
  const idx = new Uint8Array(w * h);
  const buf = Float32Array.from(g);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, old = buf[i], q = nearest(old);
      idx[i] = q;
      const err = old - LEVELS[q];
      if (x + 1 < w) buf[i + 1] += err * 7 / 16;
      if (y + 1 < h) {
        const n = (y + 1) * w + x;
        if (x > 0) buf[n - 1] += err * 3 / 16;
        buf[n] += err * 5 / 16;
        if (x + 1 < w) buf[n + 1] += err * 1 / 16;
      }
    }
  }
  return idx;
}

function ramp(w, h) {
  const a = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = Math.round((x / (w - 1)) * 255);
  return a;
}

test("Classic reproduces the pre-2026-08-05 Floyd-Steinberg exactly", () => {
  const w = 64, h = 64;
  const quantize = makeQuantize(LEVELS, { w, h, ditherStyle: "classic" });
  const g = ramp(w, h);
  assert.deepEqual(Array.from(quantize(g, true)), Array.from(referenceFloydSteinberg(g, w, h)));
});

test("Classic keeps the speckle on a flat field and Clean removes it", () => {
  const w = 64, h = 64;
  const g = flat(w, h, 245);

  const clean = makeQuantize(LEVELS, { w, h, ditherStyle: "clean" })(g, true);
  const classic = makeQuantize(LEVELS, { w, h, ditherStyle: "classic" })(g, true);

  const strays = out => out.reduce((n, v) => n + (v === 3 ? 0 : 1), 0);
  assert.equal(strays(clean), 0, "Clean must place a flat near-white field on one level");
  assert.ok(strays(classic) > 0, "Classic must keep the old grit — that is what it is for");
});

test("Smooth keeps flat fields clean, like Clean and unlike Classic", () => {
  const w = 64, h = 64;
  const g = flat(w, h, 245);
  const smooth = makeQuantize(LEVELS, { w, h, ditherStyle: "smooth" })(g, true);
  const strays = out => out.reduce((n, v) => n + (v === 3 ? 0 : 1), 0);
  assert.equal(strays(smooth), 0, "the flat-area snap must still apply under Smooth");
});

test("Smooth is its own pass: not Clean, not Classic", () => {
  const w = 64, h = 64;
  const g = ramp(w, h);
  const smooth = Array.from(makeQuantize(LEVELS, { w, h, ditherStyle: "smooth" })(g, true));
  const clean = Array.from(makeQuantize(LEVELS, { w, h, ditherStyle: "clean" })(g, true));
  const classic = Array.from(makeQuantize(LEVELS, { w, h, ditherStyle: "classic" })(g, true));
  assert.notDeepEqual(smooth, clean, "Smooth must differ from Clean — the kernel is the whole point");
  assert.notDeepEqual(smooth, classic, "Smooth keeps the serpentine scan and the snap; Classic has neither");
});

test("Smooth holds the average tone at least as well as Clean", () => {
  const w = 96, h = 96;
  const g = ramp(w, h);
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const rendered = style =>
    mean(Array.from(makeQuantize(LEVELS, { w, h, ditherStyle: style })(g, true)).map(i => LEVELS[i]));
  const target = mean(Array.from(g));
  const smoothErr = Math.abs(rendered("smooth") - target);
  const cleanErr = Math.abs(rendered("clean") - target);
  assert.ok(smoothErr <= cleanErr, `Smooth drifted ${smoothErr} vs Clean ${cleanErr}`);
});

test("an unset style behaves as Clean, so callers predating the setting are unchanged", () => {
  const w = 32, h = 32;
  const g = flat(w, h, 245);
  const unset = makeQuantize(LEVELS, { w, h })(g, true);
  const clean = makeQuantize(LEVELS, { w, h, ditherStyle: "clean" })(g, true);
  assert.deepEqual(Array.from(unset), Array.from(clean));
});

test("thresholding ignores the style entirely", () => {
  const w = 16, h = 16;
  const g = ramp(w, h);
  const clean = makeQuantize(LEVELS, { w, h, ditherStyle: "clean" })(g, false);
  const classic = makeQuantize(LEVELS, { w, h, ditherStyle: "classic" })(g, false);
  assert.deepEqual(Array.from(clean), Array.from(classic));
});


test("Solid clears the grey dots off a solid black ground", () => {
  const w = 64, h = 64;
  const g = flat(w, h, 18);

  const solid = makeQuantize(LEVELS, { w, h, ditherStyle: "solid" })(g, true);
  const classic = makeQuantize(LEVELS, { w, h, ditherStyle: "classic" })(g, true);

  const dots = out => out.reduce((n, v) => n + (v === 0 ? 0 : 1), 0);
  assert.equal(dots(solid), 0, "a flat near-black field must come out solid black");
  assert.ok(dots(classic) > 0, "Classic peppers it — that is the complaint Solid answers");
});

test("Solid clears the grey dots off a solid white ground", () => {
  const w = 64, h = 64;
  const g = flat(w, h, 240);
  const solid = makeQuantize(LEVELS, { w, h, ditherStyle: "solid" })(g, true);
  assert.equal(solid.reduce((n, v) => n + (v === 3 ? 0 : 1), 0), 0);
});

test("Solid is Classic byte for byte away from the two endpoints", () => {
  const w = 64, h = 64;
  for (const fill of [110, 150, 190]) {
    const solid = makeQuantize(LEVELS, { w, h, ditherStyle: "solid" })(flat(w, h, fill), true);
    const classic = makeQuantize(LEVELS, { w, h, ditherStyle: "classic" })(flat(w, h, fill), true);
    assert.deepEqual(Array.from(solid), Array.from(classic), `midtone ${fill} must be untouched`);
  }
});

test("Solid keeps a one-pixel line standing on a near-black ground", () => {
  const w = 64, h = 64;
  const g = flat(w, h, 18);
  for (let y = 0; y < h; y++) g[y * w + 32] = 250;

  const solid = makeQuantize(LEVELS, { w, h, ditherStyle: "solid" })(g, true);

  let kept = 0, dots = 0;
  for (let y = 0; y < h; y++) {
    if (solid[y * w + 32] >= 2) kept++;
    for (let x = 0; x < w; x++) if (Math.abs(x - 32) > 2 && solid[y * w + x] !== 0) dots++;
  }
  assert.equal(kept, h, "every pixel of the line must survive");
  assert.equal(dots, 0, "and the ground around it must still come out solid black");
});

test("Solid holds tone far better than Clean, which is why it is not just Clean", () => {
  const w = 96, h = 96;
  const g = ramp(w, h);
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const rendered = style =>
    mean(Array.from(makeQuantize(LEVELS, { w, h, ditherStyle: style })(g, true)).map(i => LEVELS[i]));
  const target = mean(Array.from(g));
  const solidErr = Math.abs(rendered("solid") - target);
  const cleanErr = Math.abs(rendered("clean") - target);
  assert.ok(solidErr < cleanErr, `Solid drifted ${solidErr} vs Clean ${cleanErr}`);
});


const styleListSrc = extract("const STYLES = [", "// ---------- state ----------");
const { STYLES, STYLE_LABEL, knownStyle } =
  new Function(`${styleListSrc}; return {STYLES, STYLE_LABEL, knownStyle};`)();

test("every style is offered once in the badge list, and each one has a label", () => {
  assert.equal(new Set(STYLES).size, STYLES.length, "a repeated entry would list a style twice");
  for (const k of STYLES) assert.ok(STYLE_LABEL[k], `${k} needs a label for the badge`);
  for (const k of STYLES) assert.equal(knownStyle(k), k, `${k} must survive the guard`);
  assert.equal(knownStyle("no-such-style"), STYLES[0], "a stale override must not blank a card");
});

test("every screened style leaves pure black and pure white alone", () => {
  const w = 32, h = 32;
  for (const style of ["halftone", "halftone45", "halftonefine", "linescreen"]) {
    const quantize = makeQuantize(LEVELS, { w, h, ditherStyle: style });
    assert.deepEqual([...new Set(quantize(flat(w, h, 0), true))], [0], `${style} dirtied pure black`);
    assert.deepEqual([...new Set(quantize(flat(w, h, 255), true))], [3], `${style} dirtied pure white`);
  }
});

test("Halftone repeats on an 8x8 tile, everywhere in the image", () => {
  const w = 64, h = 64;
  const out = makeQuantize(LEVELS, { w, h, ditherStyle: "halftone" })(flat(w, h, 128), true);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    assert.equal(out[y * w + x], out[(y & 7) * w + (x & 7)], `tile broke at ${x},${y}`);
  }
  assert.ok(new Set(out).size > 1, "a midtone must actually be carried by the pattern");
});

const { screenMatrix, SCREEN_ROUND45, SCREEN_FINE45, SCREEN_LINE } =
  new Function("LEVELS", "S", `${quantizeSrc}; return {screenMatrix, SCREEN_ROUND45, SCREEN_FINE45, SCREEN_LINE};`)(LEVELS, {});

test("every generated dot screen uses each threshold exactly once", () => {
  for (const [name, m, n] of [["round45", SCREEN_ROUND45, 12], ["fine45", SCREEN_FINE45, 6]]) {
    assert.equal(m.length, n * n, `${name} is not ${n}x${n}`);
    assert.deepEqual([...m].sort((a, b) => a - b), Array.from({ length: n * n }, (_, i) => i),
      `${name} is not a permutation of 0..${n * n - 1}`);
  }
});

test("every line screen spreads one threshold per band, evenly", () => {
  for (const [name, m, n] of [["diagonal", SCREEN_LINE, 10]]) {
    const cells = n * n;
    assert.equal(m.length, cells, `${name} is not ${n}x${n}`);
    const values = [...new Set(m)].sort((a, b) => a - b);
    assert.equal(values.length, n, `${name}: expected ${n} band thresholds, got ${values.length}`);
    assert.ok(values[0] < cells / n && values[n - 1] > cells - cells / n, `${name} must span the range`);
    const gaps = values.slice(1).map((v, i) => v - values[i]);
    assert.equal(new Set(gaps).size, 1, `${name} band spacing must be even, got ${gaps.join(",")}`);
  }
});

test("a generated screen grows outward from its dot centre", () => {
  const n = 12, m = SCREEN_ROUND45;
  const at = (x, y) => m[((y % n) + n) % n * n + ((x % n) + n) % n];
  const centre = m.indexOf(0), cx = centre % n, cy = (centre - cx) / n;
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 0], [0, -1]]) {
    assert.ok(at(cx + dx, cy + dy) < at(cx + 2 * dx, cy + 2 * dy),
      `ink at ${dx},${dy} must arrive before ${2 * dx},${2 * dy}`);
  }
});

test("the line screen renders bands in its own direction", () => {
  const w = 40, h = 40;
  for (const [style, dx, dy] of [["linescreen", 1, -1]]) {
    const out = makeQuantize(LEVELS, { w, h, ditherStyle: style })(flat(w, h, 128), true);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x + 1 < w; x++) {
      assert.equal(out[y * w + x], out[(y + dy) * w + x + dx], `${style} band broke at ${x},${y}`);
    }
    assert.ok(new Set(out).size > 1, `${style}: a midtone must be carried by the bands`);
  }
});

test("every style renders differently, so no badge step is a duplicate", () => {
  const w = 96, h = 96;
  const g = ramp(w, h);
  for (let y = 24; y < 72; y++) for (let x = 24; x < 72; x++) g[y * w + x] = (x * 37 + y * 91) % 256;
  const seen = new Map();
  for (const style of STYLES) {
    const dither = style !== "threshold";
    const key = Array.from(makeQuantize(LEVELS, { w, h, ditherStyle: style })(g, dither)).join("");
    const clash = seen.get(key);
    assert.equal(clash, undefined, `${style} renders identically to ${clash} — quantize() is not handling it`);
    seen.set(key, style);
  }
});

test("every diffusion style holds the average tone of a ramp", () => {
  const w = 96, h = 96;
  const g = ramp(w, h);
  const target = Array.from(g).reduce((s, v) => s + v, 0) / g.length;
  for (const style of ["solid", "classic", "smooth"]) {
    const out = makeQuantize(LEVELS, { w, h, ditherStyle: style })(g, true);
    const mean = Array.from(out).reduce((s, i) => s + LEVELS[i], 0) / out.length;
    assert.ok(Math.abs(mean - target) < 3, `${style} drifted to ${mean.toFixed(2)} from ${target.toFixed(2)}`);
  }
});
