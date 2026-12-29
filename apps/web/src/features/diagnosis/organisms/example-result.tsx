import type { DiagnoseResponse } from "@repo/diagnosis-contract";
import { Button } from "@repo/ui/atoms";
import example from "../data/example-diagnosis.json";
import { DiagnosisResult } from "./diagnosis-result";

// A real answer, saved once; example-result.test.tsx checks it against the contract
const EXAMPLE = example as DiagnoseResponse;

export const ExampleResult = ({ onClose }: { onClose: () => void }) => (
  <div className="flex flex-col gap-6">
    <div className="flex flex-col gap-3 rounded-lg bg-muted p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <p>
        <span className="font-medium">This is an example.</span> A real PlantSense answer from 29
        December 2026, for a photo by Scot Nelson (CC0).
      </p>
      <Button className="shrink-0" onClick={onClose}>
        Check your own plant
      </Button>
    </div>
    <DiagnosisResult
      result={EXAMPLE}
      photoUrls={["/example-plant.jpg"]}
      photoAlt="Tomato leaf with brown, curling patches"
    />
  </div>
);
