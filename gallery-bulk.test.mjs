import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("./index.html", import.meta.url), "utf8");


test("gallery reads from the wallpapers repo and still renders in this page", () => {
  assert.match(html, /const GALLERY_REMOTE="https:\/\/wallpapers\.ddmo\.dev\/gallery\/";/);
  assert.match(html, /const galleryUrl=file=>GALLERY_BASE\+file;/);
  assert.match(html, /for\(const base of \["gallery\/",GALLERY_REMOTE\]\)/);
  assert.doesNotMatch(html, /fetch\("gallery\/"\+/);
  assert.doesNotMatch(html, /href="gallery\/"\+/);
  assert.equal(html.match(/galleryUrl\(/g).length, 4);
  assert.doesNotMatch(html, /gdl-main[\s\S]{0,200}target="_blank"/);
});

test("gallery reshuffles on first load and on every re-entry", () => {
  assert.match(html, /function shuffleGallery\(\)/);
  assert.match(html, /const j=Math\.floor\(Math\.random\(\)\*\(i\+1\)\);/);
  assert.match(html, /shuffleGallery\(\);\s*\n\s*applyGalleryQuery\(\);/);
  assert.match(html, /else if\(galleryEntries\.length && !galleryQuery\)\{ shuffleGallery\(\);/);
});

test("gallery loads only one small batch and supports mixed master sizes", () => {
  assert.match(html, /const GALLERY_BATCH_SIZE=24;/);
  assert.match(html, /id="gloadMore"/);
  assert.match(html, /id="gprev"/);
  assert.match(html, /Download · \$\{masterDevice\} PXC/);
  assert.match(html, /const OFFER_PXC=false;/);
  assert.match(html, /if\(OFFER_PXC\) card\.append\(main\);/);
  assert.match(html, /renderGalleryBatch/);
  assert.match(html, /async function renderGalleryBatch\(start\)[\s\S]*?grid\.replaceChildren\(\)/);
  assert.match(html, /previewPxc/);
  assert.match(html, /loadGalleryMaster/);
  assert.match(html, /aria-live="polite"/);
  assert.doesNotMatch(html, /for\(const entry of list\)/);
});

const ZIP_URL = "https://github.com/kiokonaki/lector-wallpapers/releases/download/gallery-latest/lector-wallpapers-gallery.zip";

test("the gallery offers the whole set as one prebuilt zip", () => {
  assert.match(html, /id="gdlAll"/);
  assert.ok(html.includes(`href="${ZIP_URL}"`), "the button must point at the release asset");
  const zipTag = html.match(/<a[^>]*id="gdlAll"[\s\S]*?>/)[0];
  assert.doesNotMatch(zipTag, /\sdownload[\s=>]/);
  assert.match(html, /const GALLERY_ZIP_SIZE="176 MB";/);
});

test("the zip button states the real wallpaper count once the manifest is in", () => {
  assert.match(html, /function updateGalleryZipNote\(\)/);
  assert.match(html, /galleryEntries\.length\.toLocaleString\(\)/);
  assert.match(html, /GALLERY_ZIP_SIZE/g);
  assert.match(html, /galleryEntries=\(manifest && manifest\.wallpapers\) \|\| \[\];[\s\S]{0,200}updateGalleryZipNote\(\);/);
  assert.match(html, /^updateGalleryZipNote\(\);$/m);
  assert.ok(html.indexOf("let galleryEntries=") < html.search(/^updateGalleryZipNote\(\);$/m));
});

test("the gallery waits for its base before reading the manifest", () => {
  assert.match(html, /const galleryBaseReady=\(async\(\)=>\{/);
  assert.match(html, /await galleryBaseReady;\s*try\{\s*const res=await fetch\(galleryUrl\("manifest\.json"\)/);
});
