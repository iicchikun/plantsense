import type { CareGuide as CareGuideData } from "@repo/diagnosis-contract";
import { Badge } from "@repo/ui/atoms";
import {
  DropletsIcon,
  LightbulbIcon,
  PawPrintIcon,
  ShovelIcon,
  SunIcon,
  ThermometerSunIcon,
  type LucideIcon,
} from "@repo/ui/icons";
import { cn } from "@repo/ui/lib/utils";
import { TOXICITY } from "../lib/labels";
import { Disclosure } from "../molecules/disclosure";

const CareIcon = ({ icon: Icon, tone }: { icon: LucideIcon; tone: string }) => (
  <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", tone)}>
    <Icon className="size-5" aria-hidden />
  </span>
);

export function CareGuide({ care }: { care: CareGuideData }) {
  const pets = TOXICITY[care.toxicity.pets];
  const people = TOXICITY[care.toxicity.people];
  const rows = [
    {
      title: "Light",
      text: care.light,
      icon: SunIcon,
      tone: "bg-northbound-gold text-deep-water-prayer",
    },
    {
      title: "Water",
      text: care.water,
      icon: DropletsIcon,
      tone: "bg-saltwater-resolve text-white",
    },
    { title: "Soil", text: care.soil, icon: ShovelIcon, tone: "bg-many-tongues text-white" },
    {
      title: "Temperature and humidity",
      text: care.climate,
      icon: ThermometerSunIcon,
      tone: "bg-second-sunrise text-deep-water-prayer",
    },
  ];
  return (
    <section aria-labelledby="care-heading" className="flex flex-col gap-3">
      <h3 id="care-heading" className="font-serif text-xl font-medium">
        How to care for it
      </h3>
      <div className="rounded-lg border bg-background">
        {rows.map(({ title, text, icon, tone }) => (
          <Disclosure key={title} title={title} icon={<CareIcon icon={icon} tone={tone} />}>
            {text}
          </Disclosure>
        ))}
        <Disclosure
          title="Toxicity"
          icon={<CareIcon icon={PawPrintIcon} tone="bg-quiet-guilt text-tender-boundaries" />}
        >
          <span className="mb-2 flex flex-wrap gap-2">
            <Badge variant={pets.tone}>Pets: {pets.label}</Badge>
            <Badge variant={people.tone}>People: {people.label}</Badge>
          </span>
          {care.toxicity.note}
        </Disclosure>
        {care.tips.length > 0 && (
          <Disclosure
            title="Tips for your plant"
            icon={<CareIcon icon={LightbulbIcon} tone="bg-code-canvas text-white" />}
          >
            <ul className="flex list-disc flex-col gap-1 pl-4">
              {care.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </Disclosure>
        )}
      </div>
    </section>
  );
}
