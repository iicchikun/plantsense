import { LogoMark } from "@/components/atoms/logo-mark";
import { ThemeToggle } from "@/components/molecules/theme-toggle";
import { DiagnoseScreen } from "@/features/diagnosis/organisms/diagnose-screen";

export default function Home() {
  return (
    <>
      <header className="sticky top-0 z-10 bg-page px-4 lg:px-8">
        <div className="mx-auto flex h-17 w-full max-w-lg items-center gap-2.5 border-b lg:max-w-5xl">
          <LogoMark className="size-9" />
          <h1 className="font-serif text-2xl font-medium">PlantSense</h1>
          <div className="ml-auto">
            <ThemeToggle />
          </div>
        </div>
      </header>
      {/* Same padding and width as the header, so their edges line up at every size */}
      <main className="flex flex-1 flex-col px-4 pt-6 pb-12 lg:px-8 lg:pb-8">
        <div className="mx-auto flex w-full max-w-lg flex-1 flex-col lg:max-w-5xl">
          <DiagnoseScreen />
        </div>
      </main>
    </>
  );
}
