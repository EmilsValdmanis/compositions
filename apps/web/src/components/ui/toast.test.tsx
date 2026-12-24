// @vitest-environment jsdom
import "#/test/popovers";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "bun:test";
import { Dialog, DialogContent, DialogTitle } from "#/components/ui/dialog";
import { Toaster, toast } from "#/components/ui/toast";

afterEach(() => {
  cleanup();
  toast.dismiss();
  vi.unstubAllGlobals();
});

it("keeps a validation error accessible and dismissible while a dialog stays open", async () => {
  render(
    <>
      <Dialog open>
        <DialogContent>
          <DialogTitle>Report</DialogTitle>
          <button onClick={() => toast.error("Describe the problem")}>Send</button>
        </DialogContent>
      </Dialog>
      <Toaster />
    </>,
  );

  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  const region = await screen.findByRole("region", { name: "Notifications" });
  expect(region.dataset.side).toBe("top");
  expect(region.dataset.align).toBe("center");
  expect(within(region).getByText("Describe the problem")).toBeTruthy();
  expect(toast.toasts()[0]?.duration).toBe(4_000);

  await act(async () => fireEvent.click(within(region).getByRole("button", { name: "Close" })));
  expect(screen.queryByText("Describe the problem")).toBeNull();
  expect(screen.getByRole("dialog")).toBeTruthy();
});

it("keeps turn notices at the top center across viewport changes and updates the same ID in place", async () => {
  const mobile = Object.assign(new window.EventTarget(), { matches: true });
  vi.stubGlobal("matchMedia", (query: string) =>
    query === "(width < 48rem)"
      ? mobile
      : Object.assign(new window.EventTarget(), { matches: false }),
  );
  render(<Toaster />);
  act(() => {
    toast.info("Your turn", { id: "turn:1", duration: 1_600 });
    toast.info("Your turn", { id: "turn:1", duration: 1_600 });
  });

  const region = await screen.findByRole("region", { name: "Notifications" });
  expect(region.dataset.side).toBe("top");
  expect(region.dataset.align).toBe("center");
  expect(within(region).getAllByText("Your turn")).toHaveLength(1);
  expect(toast.toasts()[0]?.duration).toBe(1_600);

  act(() => {
    mobile.matches = false;
    mobile.dispatchEvent(new window.Event("change"));
  });
  expect(region.dataset.side).toBe("top");
  expect(region.dataset.align).toBe("center");
  expect(within(region).getByText("Your turn")).toBeTruthy();
});
