import { expect, it } from "bun:test";
import { boardTheme } from "#/lib/preferences";

const publicDir = `${import.meta.dir}/../../public`;

it("keeps The Pilferer available to the default deck", async () => {
  const styles = await Bun.file(`${import.meta.dir}/pearl.css`).text();
  expect(styles).toContain("/tide/pilferer.webp");
  expect(Bun.file(`${publicDir}/tide/pilferer.webp`).size).toBeGreaterThan(0);
});

it.each(boardTheme.values)("resolves the %s board artwork and picker previews", async (theme) => {
  const isDefault = theme === boardTheme.defaultValue;
  const folder = isDefault ? "/tide" : `/themes/${theme}`;
  const stylesheet = isDefault ? "coast.css" : `themes/${theme}.css`;
  const css = await Bun.file(`${import.meta.dir}/${stylesheet}`).text();

  // Match both theme declarations and the default artwork in var() fallbacks.
  const art = new Map(
    Array.from(css.matchAll(/--([\w-]+)[:,]\s*url\(["']?([^"')]+)["']?\)/g), ([, key, url]) => [
      key,
      url,
    ]),
  );
  const scenes = ["scene-day", "scene-night", "scene-day-portrait", "scene-night-portrait"];
  const keys = [...scenes, ...scenes.map((key) => `${key}-4k`)];
  if (!isDefault) keys.push("joker-art", "back-art", "edge-art", "pip-art");

  for (const key of keys) {
    const url = art.get(key);
    expect(url?.startsWith(`${folder}/`)).toBe(true);
    expect(Bun.file(`${publicDir}${url}`).size).toBeGreaterThan(0);
  }
  expect(new Set(keys.map((key) => art.get(key))).size).toBe(keys.length);
  for (const preview of ["day", "night", "joker"]) {
    expect(Bun.file(`${publicDir}${folder}/preview-${preview}.webp`).size).toBeGreaterThan(0);
  }
});
