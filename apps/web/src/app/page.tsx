import { DiagnoseScreen } from "@/features/diagnosis/organisms/diagnose-screen";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col gap-6 px-4 pt-8 pb-12">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">PlantSense</h1>
        <p className="text-muted-foreground">
          Is your plant sick? Add up to three photos and find out what to do.
        </p>
      </header>
      <DiagnoseScreen />
    </main>
  );
}
