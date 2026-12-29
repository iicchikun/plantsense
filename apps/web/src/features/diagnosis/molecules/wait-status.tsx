import { Button } from "@repo/ui/atoms";
import { useEffect, useState } from "react";
import { PlantDrawing } from "../atoms/plant-drawing";

// Honest about time only: the api sends one answer, so there are no real stages to show
const MESSAGES = [
  { after: 0, text: "Photos sent. Looking closely at your plant." },
  { after: 10, text: "Still checking. Most answers arrive within 30 seconds." },
  { after: 30, text: "This is taking longer than usual, but it's still working." },
] as const;

export function WaitStatus({ onCancel }: { onCancel: () => void }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timers = MESSAGES.map(({ after }, i) => setTimeout(() => setStep(i), after * 1000));
    return () => timers.forEach(clearTimeout);
  }, []);

  return (
    <div className="flex flex-col items-center gap-3">
      <PlantDrawing growing className="h-44 lg:hidden" />
      <p role="status" className="text-center font-serif text-lg">
        {MESSAGES[step]?.text}
      </p>
      <Button variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}
