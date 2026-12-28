// @vitest-environment jsdom

import "#/test/popovers";
import { applyUtilityStyles } from "#/test/utility-styles";
import "#/test/player-links";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "bun:test";
import { SidebarFriendsList, formatGameDuration } from "#/components/social/friends-list";
import { Sidebar, SidebarProvider } from "#/components/ui/sidebar";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: vi.fn().mockImplementation(() => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })),
});

afterEach(cleanup);

describe("SidebarFriendsList", () => {
  it("formats active game time without leading zeroes", () => {
    expect(
      formatGameDuration("2026-07-22T10:00:00.000Z", Date.parse("2026-07-22T10:04:00.000Z")),
    ).toBe("4m");
    expect(
      formatGameDuration("2026-07-22T10:00:00.000Z", Date.parse("2026-07-22T11:24:00.000Z")),
    ).toBe("1h 24m");
  });

  it("shows skeleton rows while friends are loading", () => {
    const view = render(
      <SidebarProvider>
        <SidebarFriendsList friends={[]} isLoading canInvite={false} />
      </SidebarProvider>,
    );

    expect(view.container.querySelector('[aria-busy="true"]')).toBeTruthy();
    expect(view.container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(3);
    expect(view.queryByText("No friends yet")).toBeNull();
  });

  it("keeps avatar menu triggers available when the sidebar collapses", async () => {
    const view = render(
      <SidebarProvider defaultOpen={false}>
        <Sidebar collapsible="icon">
          <SidebarFriendsList
            friends={[{ id: "friend-1", name: "Devon", online: true }]}
            canInvite={false}
          />
        </Sidebar>
      </SidebarProvider>,
    );

    const friends = view.container.querySelector("[data-friends]")!;
    await applyUtilityStyles(friends);
    const trigger = view.getByRole("button", { name: "Open menu for Devon" });
    expect(trigger.closest('[data-collapsible="icon"]')).not.toBeNull();
    fireEvent.click(trigger);
    expect(await view.findByRole("menuitem", { name: "View profile" })).toBeTruthy();
  });

  it("opens a friend menu with invite, profile, and unfriend actions", async () => {
    const onInvite = vi.fn(async () => undefined);
    const onUnfriend = vi.fn(async () => undefined);
    const view = render(
      <SidebarProvider>
        <SidebarFriendsList
          friends={[
            { id: "friend-1", name: "Devon", online: true },
            { id: "friend-2", name: "Emery", online: false },
          ]}
          canInvite
          onInvite={onInvite}
          onUnfriend={onUnfriend}
        />
      </SidebarProvider>,
    );

    expect(view.getByText("Devon")).toBeTruthy();
    expect(view.getByText("Emery")).toBeTruthy();
    expect(view.getByTitle("Offline")).toBeTruthy();
    fireEvent.click(view.getByRole("button", { name: "Open menu for Devon" }));

    const inviteItem = await view.findByRole("menuitem", { name: "Invite to game" });
    expect(inviteItem.getAttribute("aria-disabled")).not.toBe("true");
    expect(view.getByRole("menuitem", { name: "View profile" })).toBeTruthy();
    fireEvent.click(inviteItem);

    await waitFor(() => expect(onInvite).toHaveBeenCalledWith("friend-1"));

    fireEvent.click(view.getByRole("button", { name: "Open menu for Devon" }));
    fireEvent.click(await view.findByRole("menuitem", { name: "Remove friend" }));
    await waitFor(() => expect(onUnfriend).toHaveBeenCalledWith("friend-1"));
  });

  it("disables game invites for offline friends", async () => {
    const view = render(
      <SidebarProvider>
        <SidebarFriendsList
          friends={[{ id: "friend-1", name: "Emery", online: false }]}
          canInvite
          onInvite={vi.fn(async () => undefined)}
        />
      </SidebarProvider>,
    );

    fireEvent.click(view.getByRole("button", { name: "Open menu for Emery" }));

    expect(
      (await view.findByRole("menuitem", { name: "Invite to game" })).getAttribute("aria-disabled"),
    ).toBe("true");
  });

  it("shows active game duration and lets the viewer spectate", async () => {
    const onSpectate = vi.fn(async () => undefined);
    const view = render(
      <SidebarProvider>
        <SidebarFriendsList
          friends={[
            {
              id: "friend-1",
              name: "Devon",
              online: true,
              activeGame: { startedAt: new Date(Date.now() - 84 * 60_000).toISOString() },
            },
          ]}
          canInvite={false}
          onSpectate={onSpectate}
        />
      </SidebarProvider>,
    );

    expect(view.container.querySelector('[aria-label="In game · 1h 24m"]')).toBeTruthy();
    const friendButton = view.getByRole("button", { name: "Open menu for Devon" });
    fireEvent.click(friendButton);
    fireEvent.click(await view.findByRole("menuitem", { name: "Watch game" }));
    await waitFor(() => expect(onSpectate).toHaveBeenCalledWith("friend-1"));
  });
});
