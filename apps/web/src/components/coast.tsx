import { boardTheme } from "#/lib/preferences";
import { shouldReduceMotion } from "#/lib/reduced-motion";

type Theme = (typeof boardTheme.values)[number];
const pending = new WeakMap<HTMLElement, { cover: HTMLElement; image: HTMLImageElement }>();

export function selectBoardTheme(theme: Theme) {
  if (theme === boardTheme.get().value) return;

  // Let CSS choose the correct orientation and resolution on both sides of the change.
  const surfaces = document.querySelectorAll<HTMLElement>(".coast, .coast-night");
  const paintings = Array.from(surfaces, (layer) => ({
    layer,
    previous: getComputedStyle(layer).backgroundImage,
  }));
  boardTheme.set(theme);
  for (const { layer, previous } of paintings) void revealPainting(layer, previous);
}

async function revealPainting(layer: HTMLElement, previous: string) {
  let cover = pending.get(layer)?.cover;
  const source = getComputedStyle(layer).backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
  if (!source || previous === "none" || shouldReduceMotion()) {
    pending.delete(layer);
    cover?.remove();
    return;
  }

  // Keep the last visible painting if the player changes their mind mid-download.
  if (!cover) {
    cover = document.createElement("div");
    cover.className = "absolute inset-0 bg-top bg-no-repeat [background-size:inherit]";
    cover.style.backgroundImage = previous;
    layer.prepend(cover);
  }

  const image = new Image();
  pending.set(layer, { cover, image });
  image.src = source;
  await image.decode().catch(() => undefined);
  if (pending.get(layer)?.image !== image) return;
  pending.delete(layer);
  if (!image.naturalWidth || !layer.isConnected || shouldReduceMotion()) {
    cover.remove();
    return;
  }
  const fade = cover.animate({ opacity: [1, 0] }, { duration: 600, easing: "ease-in-out" });
  fade.onfinish = fade.oncancel = () => cover.remove();
}

// Layered on the shell and full-screen game overlays. Each layer uses the same
// horizon and image resources, including while switching orientation.
export function Coast() {
  return (
    <div className="coast" aria-hidden="true">
      <div className="coast-dusk" />
      <div className="coast-night" />
    </div>
  );
}
