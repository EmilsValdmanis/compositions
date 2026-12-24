// @vitest-environment jsdom
import "#/test/popovers";
import { afterEach, expect, it, spyOn } from "bun:test";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { authClient } from "#/lib/auth-client";
import SignInButton from "./sign-in-button";

afterEach(cleanup);

it("keeps the invite through guest login and corrects invalid names in place", async () => {
  using login = spyOn(authClient, "signInAsGuest")
    .mockResolvedValueOnce("limited")
    .mockResolvedValueOnce("success");
  const view = render(<SignInButton returnTo="/?room=ABCDEF" />);
  fireEvent.click(view.getByRole("button", { name: "Play as guest" }));
  const name = await view.findByRole("textbox", { name: "Name at the table" });
  const submit = view.getByRole("button", { name: "Continue" });
  fireEvent.change(name, { target: { value: "🕹️" } });
  fireEvent.click(submit);
  expect(login).not.toHaveBeenCalled();
  expect((await view.findByRole("alert")).textContent).toContain("1–20");
  fireEvent.change(name, { target: { value: "  Jānis  " } });
  await act(async () => fireEvent.click(submit));
  expect(login).toHaveBeenCalledTimes(1);
  const [submitted, url] = login.mock.calls[0]!;
  expect(submitted).toBe("Jānis");
  expect(url).toBe("/en?room=ABCDEF");
  expect(view.getByRole("alert").textContent).not.toContain("1–20");
  await act(async () => fireEvent.click(submit));
  expect(login).toHaveBeenCalledTimes(2);
  expect(view.queryByRole("alert")).toBeNull();
});

it("retains the original Google flow", async () => {
  using google = spyOn(authClient, "signInWithGoogle").mockResolvedValue(undefined);
  const view = render(<SignInButton returnTo="/?room=ABCDEF" />);
  await act(async () => fireEvent.click(view.getByRole("button", { name: "Sign in with Google" })));
  expect(google).toHaveBeenCalledWith("/?room=ABCDEF");
});
