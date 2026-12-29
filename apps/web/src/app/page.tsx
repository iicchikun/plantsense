import { LogoMark } from "@/components/atoms/logo-mark";
import { ThemeToggle } from "@/components/molecules/theme-toggle";
import { DiagnoseScreen } from "@/features/diagnosis/organisms/diagnose-screen";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pt-5 pb-12 lg:max-w-5xl lg:px-8 lg:pb-8">
      <header className="flex items-center gap-2.5 border-b pb-4">
        <LogoMark className="size-9" />
        <h1 className="font-serif text-2xl font-medium">PlantSense</h1>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </header>
      <DiagnoseScreen />
    </main>
  );
}
