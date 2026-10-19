import type { CareGuide as CareGuideData } from "@repo/diagnosis-contract";
import { Badge } from "@repo/ui/atoms";
import {
  DropletsIcon,
  LightbulbIcon,
  PawPrintIcon,
  ShovelIcon,
  SunIcon,
  ThermometerSunIcon,
} from "@repo/ui/icons";
import { TOXICITY } from "../lib/labels";
import { CareRow } from "../molecules/care-row";

export function CareGuide({ care }: { care: CareGuideData }) {
  const pets = TOXICITY[care.toxicity.pets];
  const people = TOXICITY[care.toxicity.people];
  return (
    <section aria-labelledby="care-heading" className="flex flex-col gap-3">
      <h3 id="care-heading" className="font-medium">
        How to care for it
      </h3>
      <dl className="flex flex-col gap-3 rounded-md border p-3">
        <CareRow icon={<SunIcon />} label="Light">
          {care.light}
        </CareRow>
        <CareRow icon={<DropletsIcon />} label="Water">
          {care.water}
        </CareRow>
        <CareRow icon={<ShovelIcon />} label="Soil">
          {care.soil}
        </CareRow>
        <CareRow icon={<ThermometerSunIcon />} label="Temperature and humidity">
          {care.climate}
        </CareRow>
        <CareRow icon={<PawPrintIcon />} label="Toxicity">
          <span className="mb-1 flex flex-wrap gap-2">
            <Badge variant={pets.tone}>Pets: {pets.label}</Badge>
            <Badge variant={people.tone}>People: {people.label}</Badge>
          </span>
          {care.toxicity.note}
        </CareRow>
      </dl>
      {care.tips.length > 0 && (
        <div className="flex gap-3 rounded-md bg-muted p-3">
          <LightbulbIcon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
          <ul className="flex list-disc flex-col gap-1 pl-4 text-sm">
            {care.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
