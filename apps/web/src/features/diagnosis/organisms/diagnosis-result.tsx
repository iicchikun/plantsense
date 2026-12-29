import type { CareAction, DiagnoseResponse } from "@repo/diagnosis-contract";
import { Badge, Button } from "@repo/ui/atoms";
import { ExternalLinkIcon, PawPrintIcon } from "@repo/ui/icons";
import { cn } from "@repo/ui/lib/utils";
import { useEffect, useRef } from "react";
import {
  HEALTH,
  LIKELIHOOD,
  URGENCY,
  URGENCY_ORDER,
  careNote,
  petAdvice,
  safeHttpsUrl,
} from "../lib/labels";
import { IssueItem } from "../molecules/issue-item";
import { CareGuide } from "./care-guide";
import { EvidenceSources } from "./evidence-sources";

type DiagnosisResultProps = {
  result: DiagnoseResponse;
  photoUrls?: readonly string[];
  photoAlt?: string;
  onRetake?: () => void;
};

const Steps = ({ actions }: { actions: readonly CareAction[] }) => (
  <section aria-labelledby="actions-heading" className="flex flex-col gap-2">
    <h3 id="actions-heading" className="font-serif text-xl font-medium">
      Next steps
    </h3>
    <ol className="flex flex-col gap-2">
      {actions.map((action) => (
        <li key={action.step} className="flex gap-3">
          <span className="w-20 shrink-0 text-sm font-medium text-muted-foreground">
            {URGENCY[action.urgency]}
          </span>
          <span>{action.step}</span>
        </li>
      ))}
    </ol>
  </section>
);

export function DiagnosisResult({
  result,
  photoUrls = [],
  photoAlt = "Your plant",
  onRetake,
}: DiagnosisResultProps) {
  const { diagnosis, sources } = result;
  const { plant, is_plant: isPlant } = diagnosis;
  const heading = useRef<HTMLHeadingElement>(null);
  const health = HEALTH[diagnosis.health];
  const unsure = !isPlant || diagnosis.health === "uncertain";
  const pets = petAdvice(diagnosis);
  const wikiUrl = safeHttpsUrl(
    sources.plant_id.status === "ok" ? sources.plant_id.data.care?.wiki_url : null,
  );
  const [first, ...rest] = URGENCY_ORDER.flatMap((u) =>
    diagnosis.actions.filter((a) => a.urgency === u),
  );

  // Moves screen readers and the page to the answer once it arrives
  useEffect(() => heading.current?.focus(), []);

  const retake = (diagnosis.retake_advice || unsure) && (
    <div className="flex flex-col items-start gap-3 rounded-lg bg-muted p-4 text-sm">
      {diagnosis.retake_advice && (
        <p>
          <span className="font-medium">For a better answer: </span>
          {diagnosis.retake_advice}
        </p>
      )}
      {onRetake && (
        <Button variant={unsure ? "primary" : "outline"} onClick={onRetake}>
          Add a better photo
        </Button>
      )}
    </div>
  );

  return (
    <article
      aria-labelledby="result-heading"
      className="flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-start lg:gap-10"
    >
      {/* The unsure column is taller, so pinning it could hide its button */}
      <div className={cn("flex flex-col gap-5", !unsure && "lg:sticky lg:top-23")}>
        <header className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 rounded-lg border bg-background p-2 pb-4">
            {photoUrls[0] && (
              // Usually a local object URL, which next/image cannot optimise
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={photoUrls[0]}
                alt={photoAlt}
                className="aspect-16/9 w-full rounded-md object-cover"
              />
            )}
            <div className="flex flex-col items-center gap-1 px-2 text-center">
              <h2
                id="result-heading"
                ref={heading}
                tabIndex={-1}
                className="font-serif text-3xl font-medium text-balance outline-none"
              >
                {isPlant ? plant.common_name : "We couldn't see a plant"}
              </h2>
              {isPlant && (
                <p className="text-sm text-muted-foreground">
                  <i className="font-serif text-base">{plant.scientific_name}</i> ·{" "}
                  {LIKELIHOOD[plant.confidence]} match
                </p>
              )}
              <Badge variant={isPlant ? health.tone : "warning"} className="mt-1 px-3 py-1 text-sm">
                {isPlant ? health.label : "No plant found"}
              </Badge>
            </div>
          </div>
          <p>{diagnosis.summary}</p>
        </header>

        {unsure && retake}
      </div>

      <div className="flex flex-col gap-5">
        {first && (
          <section
            aria-labelledby="first-heading"
            className="flex flex-col gap-1 rounded-lg bg-feature p-4 text-feature-foreground"
          >
            <h3 id="first-heading" className="text-sm font-medium">
              Do this first
            </h3>
            <p className="font-serif text-xl leading-snug">{first.step}</p>
          </section>
        )}

        {isPlant && (
          <p
            className={cn(
              "flex items-center gap-3 rounded-lg border-2 bg-background p-3 text-sm font-medium",
              pets.tone === "destructive" && "border-destructive text-destructive",
              pets.tone === "warning" && "border-warning",
            )}
          >
            <PawPrintIcon className="size-5 shrink-0" aria-hidden />
            {pets.text}
          </p>
        )}

        {diagnosis.issues.length > 0 && (
          <section aria-labelledby="issues-heading" className="flex flex-col gap-2">
            <h3 id="issues-heading" className="font-serif text-xl font-medium">
              What might be wrong
            </h3>
            <ul className="flex flex-col gap-2">
              {diagnosis.issues.map((issue) => (
                <IssueItem key={issue.name} issue={issue} />
              ))}
            </ul>
          </section>
        )}

        {rest.length > 0 && <Steps actions={rest} />}

        {!unsure && retake}

        {isPlant && diagnosis.care && <CareGuide care={diagnosis.care} note={careNote(plant)} />}

        {isPlant && (plant.about || wikiUrl) && (
          <section aria-labelledby="about-heading" className="flex flex-col gap-1 text-sm">
            <h3 id="about-heading" className="font-serif text-xl font-medium">
              About this plant
            </h3>
            {plant.about && <p>{plant.about}</p>}
            {wikiUrl && (
              <a
                href={wikiUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-6 w-fit items-center gap-1 text-accent underline underline-offset-4"
              >
                More about this plant
                <ExternalLinkIcon className="size-3.5" aria-hidden />
              </a>
            )}
          </section>
        )}

        <EvidenceSources sources={sources} />

        <p className="text-xs text-muted-foreground">
          This is an AI estimate from photos and can be wrong. Don&apos;t use it to decide if a
          plant is safe to eat. If a pet or person has eaten a plant, call a vet, doctor or poison
          line now.
        </p>
      </div>
    </article>
  );
}
