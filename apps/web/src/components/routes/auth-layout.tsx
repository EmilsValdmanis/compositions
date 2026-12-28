import { ShellContent, ShellHeader } from "./shell";
import { Outlet } from "@tanstack/react-router";
import { TitleScreen } from "#/game/lobby/title-screen";
import { LanguageSwitcher } from "#/components/language-switcher";
import { ThemeSwitcher } from "#/components/theme-switcher";
import { m } from "#/paraglide/messages.js";

export function AuthLayout({ children = <Outlet /> }: { children?: React.ReactNode }) {
  return (
    <>
      <ShellHeader>
        <ThemeSwitcher align="start" />
        <LanguageSwitcher />
      </ShellHeader>
      <ShellContent as="main">
        <TitleScreen description={m.social_description()}>{children}</TitleScreen>
      </ShellContent>
    </>
  );
}
