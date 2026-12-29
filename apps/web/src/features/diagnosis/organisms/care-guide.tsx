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

type CareIconProps = { icon: LucideIcon; tone: string; motion: string };

// Always moving, except for people whose device asks for less motion
const CareIcon = ({ icon: Icon, tone, motion }: CareIconProps) => (
  <span className={cn("grid size-10 shrink-0 place-items-center rounded-full", tone)}>
    <Icon className={cn("size-5", motion)} aria-hidden />
  </span>
);

type CareGuideProps = { care: CareGuideData; note?: string };

export function CareGuide({ care, note }: CareGuideProps) {
  const pets = TOXICITY[care.toxicity.pets];
  const people = TOXICITY[care.toxicity.people];
  const rows = [
    {
      title: "Light",
      text: care.light,
      icon: SunIcon,
      motion: "motion-safe:animate-sun",
      tone: "bg-northbound-gold text-deep-water-prayer",
    },
    {
      title: "Water",
      text: care.water,
      icon: DropletsIcon,
      motion: "motion-safe:animate-drip",
      tone: "bg-saltwater-resolve text-white",
    },
    {
      title: "Soil",
      text: care.soil,
      icon: ShovelIcon,
      motion: "motion-safe:animate-dig",
      tone: "bg-many-tongues text-white",
    },
    {
      title: "Temperature and humidity",
      text: care.climate,
      icon: ThermometerSunIcon,
      motion: "motion-safe:animate-warm",
      tone: "bg-second-sunrise text-deep-water-prayer",
    },
  ];
  return (
    <section aria-labelledby="care-heading" className="flex flex-col gap-3">
      <h3 id="care-heading" className="font-serif text-xl font-medium">
        How to care for it
      </h3>
      {note && <p className="text-sm text-muted-foreground">{note}</p>}
      <div className="rounded-lg border bg-background">
        {rows.map(({ title, text, ...icon }) => (
          <Disclosure key={title} title={title} icon={<CareIcon {...icon} />}>
            {text}
          </Disclosure>
        ))}
        <Disclosure
          title="Toxicity"
          icon={
            <CareIcon
              icon={PawPrintIcon}
              motion="motion-safe:animate-paw"
              tone="bg-quiet-guilt text-tender-boundaries"
            />
          }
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
            icon={
              <CareIcon
                icon={LightbulbIcon}
                motion="motion-safe:animate-glow"
                tone="bg-code-canvas text-white"
              />
            }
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
