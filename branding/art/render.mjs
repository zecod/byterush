// Draws scenes.ts into src/assets and extension/art.   node branding/art/render.mjs [name]
// Needs Chromium through Playwright (npm i -g playwright) and ffmpeg.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire, stripTypeScriptTypes } from "node:module";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const { chromium } = createRequire(import.meta.url)("playwright");
const tmp = fs.mkdtempSync(path.join(root, "branding/art/.tmp-"));
try {
  // the modules, as plain JavaScript the page can import from data: addresses
  const js = (file, swap = {}) => {
    let code = stripTypeScriptTypes(fs.readFileSync(path.join(root, file), "utf8"), { mode: "transform" });
    for (const [from, to] of Object.entries(swap)) code = code.replaceAll(`"${from}"`, `"${to}"`);
    return "data:text/javascript;base64," + Buffer.from(code).toString("base64");
  };
  const pencil = js("branding/art/pencil.ts");
  const scenes = js("branding/art/scenes.ts", { "./pencil": pencil });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(e));
  const out = await page.evaluate(
    async ({ scenes, pencil, only }) => {
      const [all, { tint, grain, paper }] = await Promise.all([import(scenes), import(pencil)]);
      const make = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
      const tile = paper(make);
      const done = {};
      await Promise.all(Object.entries(all).map(async ([name, s]) => {
        if (!s?.draw || (only && name !== only)) return;
        const k = s.scale ?? 2;
        const el = make(s.w * k, s.h * k);
        const c = el.getContext("2d");
        c.scale(k, k);
        s.draw(c);
        c.setTransform(1, 0, 0, 1, 0, 0);
        if (s.colour) tint(c, s.colour, 0, 0, el.width, el.height);
        grain(c, tile, el.width, el.height);
        done[name] = [s.dir ?? ["src/assets"], el.toDataURL("image/png")];
      }));
      return done;
    },
    { scenes, pencil, only: process.argv[2] },
  );
  await browser.close();
  for (const [name, [dirs, url]] of Object.entries(out)) {
    const png = path.join(tmp, name + ".png");
    fs.writeFileSync(png, Buffer.from(url.split(",")[1], "base64"));
    for (const dir of dirs) {
      const to = path.join(root, dir, `${name}.webp`);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      execFileSync("ffmpeg", ["-y", "-v", "error", "-i", png, "-c:v", "libwebp", "-quality", "50", "-compression_level", "6", to]);
      console.log(path.relative(root, to), (fs.statSync(to).size / 1024).toFixed(0) + " KB");
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true });
}
