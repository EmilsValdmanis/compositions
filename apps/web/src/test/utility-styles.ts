import { afterEach } from "bun:test";
import { compile } from "tailwindcss";

// jsdom runs without Vite. Resolve only the utilities used by the elements under test.
const theme = await Bun.file(new URL(import.meta.resolve("tailwindcss/theme.css"))).text();
const tokens = await Bun.file(new URL("../styles/tokens.css", import.meta.url)).text();
const sheet = document.createElement("style");
afterEach(() => sheet.remove());

export async function applyUtilityStyles(...elements: Element[]) {
  const utilities = await compile([theme, tokens, "@tailwind utilities;"].join("\n"));
  sheet.textContent = utilities.build(elements.flatMap((element) => [...element.classList]));
  document.head.append(sheet);
}
