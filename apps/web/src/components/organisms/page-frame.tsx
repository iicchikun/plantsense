import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark } from "../atoms/logo-mark";
import { ThemeToggle } from "../molecules/theme-toggle";

const brand = "flex items-center gap-2.5 font-serif text-2xl font-medium";

// Sticky header and page body with the same padding and width, so their edges line up
export function PageFrame({ isHome = false, children }: { isHome?: boolean; children: ReactNode }) {
  const name = (
    <>
      <LogoMark className="size-9" />
      PlantSense
    </>
  );
  return (
    <>
      <header className="sticky top-0 z-10 bg-page px-4 lg:px-8">
        <div className="mx-auto flex h-17 w-full max-w-lg items-center border-b lg:max-w-5xl">
          {isHome ? (
            <h1 className={brand}>{name}</h1>
          ) : (
            <Link href="/" className={brand}>
              {name}
            </Link>
          )}
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="flex flex-1 flex-col px-4 pt-6 pb-12 lg:px-8 lg:pb-8">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col lg:max-w-5xl">{children}</div>
      </main>
    </>
  );
}
