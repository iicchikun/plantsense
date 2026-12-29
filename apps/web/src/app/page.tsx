import { PageFrame } from "@/components/organisms/page-frame";
import { DiagnoseScreen } from "@/features/diagnosis/organisms/diagnose-screen";

export default function Home() {
  return (
    <PageFrame isHome>
      <DiagnoseScreen />
    </PageFrame>
  );
}
