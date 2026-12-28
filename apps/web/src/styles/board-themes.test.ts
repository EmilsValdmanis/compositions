import { expect, it } from "bun:test";
import { boardTheme } from "#/lib/preferences";

const publicDir = `${import.meta.dir}/../../public`;

it("keeps The Pilferer available to the default deck", async () => {
  const styles = await Bun.file(`${import.meta.dir}/pearl.css`).text();
  expect(styles).toContain("/tide/pilferer.webp");
  expect(Bun.file(`${publicDir}/tide/pilferer.webp`).size).toBeGreaterThan(0);
});

it.each(boardTheme.values.filter((theme) => theme !== boardTheme.defaultValue))(
  "resolves the %s art from the board and card stylesheets",
  async (theme) => {
    const folder = `/themes/${theme}/`;
    const css = await Bun.file(`${import.meta.dir}/themes/${theme}.css`).text();
    // URLs stored in custom properties resolve against the consuming
    // stylesheet, which can live in a different directory in each build.
    const art = new Map(
      Array.from(css.matchAll(/--([\w-]+):\s*url\(["']?([^"')]+)["']?\)/g), ([, key, url]) => [
        key,
        url,
      ]),
    );
    for (const key of [
      "scene-day",
      "scene-night",
      "scene-day-portrait",
      "scene-night-portrait",
      "joker-art",
      "back-art",
      "edge-art",
      "pip-art",
    ]) {
      const url = art.get(key);
      expect(url?.startsWith(folder)).toBe(true);
      expect(Bun.file(`${publicDir}${url}`).size).toBeGreaterThan(0);
    }
  },
);
