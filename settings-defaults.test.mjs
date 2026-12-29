import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");

test("converter starts with the requested X3 defaults", () => {
  assert.match(html, /data-w="528" data-h="792" class="on">X3/);
  assert.match(html, /<div class="ctl" hidden>\s*<label>Format<\/label>/);
  assert.match(html, /data-fmt="bmp" class="on">BMP/);
  assert.doesNotMatch(html, /data-fmt="pxc" class="on"/);
  assert.match(html, /option value="stretch" selected/);
  assert.match(html, /option value="auto" selected>Auto \(detect per image\)/);
  assert.doesNotMatch(html, /option value="threshold" selected/);
  assert.match(html, /id="segContrast">[\s\S]*?data-v="1" class="on">On/);
  assert.match(html, /id="segInvert">[\s\S]*?data-v="0" class="on">Off/);
  assert.match(html, /id="segDither">[\s\S]*?data-v="solid" class="on">Solid/);
  assert.match(html, /const S = \{ w:528, h:792, fmt:"bmp", fit:"stretch", mode:"auto", contrast:1, invert:0, ditherStyle:"solid"/);
});

test("the dither picker offers Classic against Solid, on the page by default", () => {
  assert.match(html, /<div class="ctl" id="ctlDither">/);
  assert.doesNotMatch(html, /id="ctlDither" hidden/);
  assert.match(html, /data-v="classic">Classic/);
  assert.match(html, /data-v="solid" class="on">Solid/);
  assert.match(html, /data-v="clean" hidden>Clean/);
  assert.match(html, /data-v="smooth" hidden>Smooth/);
  assert.match(html, /querySelectorAll\('#segDither button\[hidden\]'\)/);
});

test("the per-image badge lists every rendering in one dropdown", () => {
  assert.match(html, /createElement\("select"\); tag\.className="pill pill-toggle pill-style"/);
  assert.match(html, /for\(const s of STYLES\)\{[\s\S]*?o\.textContent=STYLE_LABEL\[s\]/);
  assert.match(html, /tag\.value=knownStyle\(conv\.style\)/);
  assert.match(html, /tag\.addEventListener\("change"/);
  assert.match(html, /\.pill-style\{width:auto;min-height:0/);
});
