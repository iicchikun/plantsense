"use client";

import { Button } from "@repo/ui/atoms";
import { MoonIcon, SunIcon } from "@repo/ui/icons";
import { useEffect, useSyncExternalStore } from "react";
import { chooseTheme, currentTheme, paintBrowserBar, subscribeToTheme } from "@/lib/theme";

export function ThemeToggle() {
  // The server can't know the theme, so the icon appears once the browser does
  const theme = useSyncExternalStore(subscribeToTheme, currentTheme, () => null);
  const next = theme === "dark" ? "light" : "dark";

  useEffect(() => {
    if (theme) paintBrowserBar(theme);
  }, [theme]);

  return (
    <Button
      variant="outline"
      size="icon"
      aria-label={theme ? `Switch to ${next} mode` : "Switch theme"}
      onClick={() => chooseTheme(next)}
    >
      {theme === "dark" && <SunIcon className="size-5" aria-hidden />}
      {theme === "light" && <MoonIcon className="size-5" aria-hidden />}
    </Button>
  );
}
