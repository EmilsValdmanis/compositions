import {
  DISCARD_DROP_ID,
  HAND_DROP_ID,
  NEW_COMPOSITION_DROP_ID,
  compositionIdFromDropId,
  tableDropPriority,
} from "./drop-targets";

type Bounds = Pick<DOMRect, "left" | "top" | "right" | "bottom">;
type Target = { id: string; rect: Bounds; inHand: boolean; draft?: Element | null };
const cx = (r: Bounds) => (r.left + r.right) / 2;
const cy = (r: Bounds) => (r.top + r.bottom) / 2;
function inside(r: Bounds, x: number, y: number) {
  return r.left <= x && x <= r.right && r.top <= y && y <= r.bottom;
}

// A keyboard move can cross zones, so it needs every visible drop target.
export function measureKeyboardTargets(board: HTMLElement) {
  return Array.from(board.querySelectorAll<HTMLElement>("[data-drop-id]"), (el) => ({
    id: el.dataset.dropId!,
    rect: el.getBoundingClientRect(),
    inHand: !!el.closest(".hand-cell"),
    draft: el.hasAttribute("data-draft-slot") ? el.parentElement : null,
    el,
  }));
}

// A scrolled row can have cards behind the hand or piles. Test the drop
// zones in front-to-back order and only measure children in the active one.
const zones = [DISCARD_DROP_ID, HAND_DROP_ID, NEW_COMPOSITION_DROP_ID] as const;

export function boardTarget(board: HTMLElement, x: number, y: number) {
  for (const zone of zones) {
    const area = board.querySelector<HTMLElement>(`[data-drop-id="${zone}"]`);
    if (!area || !inside(area.getBoundingClientRect(), x, y)) continue;
    if (zone === DISCARD_DROP_ID) return zone;
    return closestTarget(area, zone, x, y);
  }
  return null;
}

function closestTarget(area: HTMLElement, zone: string, x: number, y: number) {
  // The hand snaps across gaps. In a draft, the later card covers its
  // neighbour, so the exposed rank belongs to the last matching slot.
  const hand = zone === HAND_DROP_ID;
  let best = zone;
  let priority = -1;
  let distance = Infinity;
  let draft: HTMLElement | undefined;
  for (const el of area.querySelectorAll<HTMLElement>("[data-drop-id]")) {
    const slot = el.hasAttribute("data-draft-slot");
    if (slot && !draft?.contains(el)) continue;
    const rect = el.getBoundingClientRect();
    // Keep the same column over the caption or padding. Only the space
    // beyond the last card means append.
    const hit = slot
      ? x <= rect.right && (x >= rect.left || !el.previousElementSibling)
      : inside(rect, x, y);
    if (!hand && !hit) continue;
    const id = el.dataset.dropId!;
    if (!hand && compositionIdFromDropId(id)) draft = el;
    const rank = hand ? Number(hit) : tableDropPriority(id);
    if (rank < priority) continue;
    const d = (cx(rect) - x) ** 2 + (cy(rect) - y) ** 2;
    if (rank === priority && !slot && d >= distance) continue;
    best = id;
    priority = rank;
    distance = d;
  }
  return best;
}

export function keyboardTarget<T extends Target>(targets: T[], current: T, key: string) {
  const horizontal = key === "ArrowLeft" || key === "ArrowRight";
  const sign = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
  if (horizontal && (current.inHand || current.draft)) {
    const row = targets.filter((t) => (current.inHand ? t.inHand : t.draft === current.draft));
    const next = row[row.indexOf(current) + sign];
    if (next || current.inHand) return next;
  }
  const along = horizontal ? cx : cy;
  const across = horizontal ? cy : cx;
  let best: T | undefined;
  let cost = Infinity;
  for (const target of targets) {
    if (
      target.id === HAND_DROP_ID ||
      target.id === current.id ||
      tableDropPriority(target.id) === 0
    )
      continue;
    const distance = (along(target.rect) - along(current.rect)) * sign;
    if (distance < 1) continue;
    const score = distance ** 2 + 2 * (across(target.rect) - across(current.rect)) ** 2;
    if (score < cost) {
      best = target;
      cost = score;
    }
  }
  return best;
}

export function overlayPosition(x: number, y: number, width: number, height: number) {
  const left = Math.max(8, Math.min(x, window.innerWidth - width - 8));
  const top = Math.max(8, Math.min(y, window.innerHeight - height - 8));
  return `translate3d(${left}px, ${top}px, 0)`;
}
