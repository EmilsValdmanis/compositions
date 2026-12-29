const { act, fireEvent, render } = await import("@testing-library/react");
const { expect } = await import("bun:test");

export const pointer = {
  isPrimary: true,
  pointerType: "mouse",
  pointerId: 1,
  buttons: 1,
  button: 0,
  clientX: 0,
  clientY: 0,
};

export function historyShortcut(action: "undo" | "redo") {
  const keys = { key: "z", ctrlKey: true, shiftKey: action === "redo" };
  fireEvent.keyDown(document.body, keys);
  fireEvent.keyUp(document.body, keys);
}

export function handOrder() {
  return Array.from(
    document.querySelectorAll<HTMLElement>("[data-hand-key]"),
    (el) => el.dataset.handKey,
  );
}

// jsdom has no layout. Give the requested target and its ancestor zone
// a shared rectangle, and let the board handle the pointer stream.
export function aimAt(overId: string) {
  const target = document.querySelector<HTMLElement>('[data-drop-id="' + overId + '"]');
  expect(target).toBeTruthy();
  const targets = Array.from(document.querySelectorAll<HTMLElement>("[data-drop-id]"));
  // Different drop targets have different pointer coordinates. Releasing
  // at the last move's coordinates keeps the last preview, even after reflow.
  const clientX = 55 + targets.indexOf(target!);
  for (const el of targets) {
    el.getBoundingClientRect = () =>
      el.contains(target) ? new DOMRect(clientX - 10, 45, 20, 20) : new DOMRect(240, 240, 20, 20);
  }
  return { ...pointer, clientX, clientY: 55 };
}

export function dragStart(handKey: string) {
  const card = document.querySelector<HTMLElement>('[data-drag-id="' + handKey + '"]')!;
  fireEvent.pointerDown(card, pointer);
  fireEvent.pointerMove(document, { ...pointer, clientX: 7 });
}

export function dragEnd(overId: string) {
  fireEvent.pointerUp(document, { ...aimAt(overId), buttons: 0 });
  // jsdom omits the post-drag click that the board consumes before the next tap.
  fireEvent.click(document.body);
}

export async function dragOver(overId: string) {
  fireEvent.pointerMove(document, aimAt(overId));
  await new Promise((resolve) => window.requestAnimationFrame(resolve));
}

export async function chooseHandAction(view: ReturnType<typeof render>, name: string) {
  fireEvent.click(view.getByRole("button", { name: "Open Avery’s menu" }));
  const action = await view.findByRole("menuitem", { name });
  await act(async () => fireEvent.click(action));
}
