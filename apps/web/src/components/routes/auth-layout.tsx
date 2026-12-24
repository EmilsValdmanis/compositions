import { Outlet } from "@tanstack/react-router";
import { TitleScreen } from "#/components/game/title-screen";
import { LanguageSwitcher } from "#/components/language-switcher";
import { ThemeSwitcher } from "#/components/theme-switcher";
import { m } from "#/paraglide/messages.js";

export function AuthLayout({ children = <Outlet /> }: { children?: React.ReactNode }) {
  return (
    <>
      <header className="app-header">
        <ThemeSwitcher align="start" />
        <LanguageSwitcher />
      </header>
      <main className="app-content">
        <TitleScreen description={m.social_description()}>{children}</TitleScreen>
      </main>
    </>
  );
}
