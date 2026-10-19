import type { DiagnoseResponse } from "@repo/diagnosis-contract";
import { Badge } from "@repo/ui/atoms";
import { ExternalLinkIcon } from "@repo/ui/icons";
import { HEALTH, LIKELIHOOD, URGENCY, URGENCY_ORDER, safeHttpsUrl } from "../lib/labels";
import { IssueItem } from "../molecules/issue-item";
import { CareGuide } from "./care-guide";
import { SpecialistEvidence } from "./specialist-evidence";

export function DiagnosisResult({ result }: { result: DiagnoseResponse }) {
  const { diagnosis, sources } = result;
  const health = HEALTH[diagnosis.health];
  const wikiUrl = safeHttpsUrl(
    sources.plant_id.status === "ok" ? sources.plant_id.data.care?.wiki_url : null,
  );
  const actions = URGENCY_ORDER.flatMap((u) => diagnosis.actions.filter((a) => a.urgency === u));

  return (
    <article aria-labelledby="result-heading" className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <Badge variant={health.tone} className="h-7 px-3 text-sm">
          {diagnosis.is_plant ? health.label : "No plant found"}
        </Badge>
        <h2 id="result-heading" className="text-xl font-semibold">
          {diagnosis.is_plant ? diagnosis.plant.common_name : "We couldn't see a plant"}
        </h2>
        {diagnosis.is_plant && (
          <p className="text-sm text-muted-foreground">
            <i>{diagnosis.plant.scientific_name}</i> · {LIKELIHOOD[diagnosis.plant.confidence]}{" "}
            match
          </p>
        )}
        {diagnosis.plant.about && <p className="text-sm">{diagnosis.plant.about}</p>}
        {wikiUrl && (
          <a
            href={wikiUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex w-fit items-center gap-1 text-sm text-primary underline underline-offset-4"
          >
            More about this plant
            <ExternalLinkIcon className="size-3.5" aria-hidden />
          </a>
        )}
        <p>{diagnosis.summary}</p>
      </header>

      {diagnosis.issues.length > 0 && (
        <section aria-labelledby="issues-heading" className="flex flex-col gap-2">
          <h3 id="issues-heading" className="font-medium">
            What might be wrong
          </h3>
          <ul className="flex flex-col gap-2">
            {diagnosis.issues.map((issue) => (
              <IssueItem key={issue.name} issue={issue} />
            ))}
          </ul>
        </section>
      )}

      {actions.length > 0 && (
        <section aria-labelledby="actions-heading" className="flex flex-col gap-2">
          <h3 id="actions-heading" className="font-medium">
            What to do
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
      )}

      {diagnosis.is_plant && diagnosis.care && <CareGuide care={diagnosis.care} />}

      {diagnosis.retake_advice && (
        <p className="rounded-md bg-muted p-3 text-sm">
          <span className="font-medium">For a better answer: </span>
          {diagnosis.retake_advice}
        </p>
      )}

      <SpecialistEvidence sources={sources} />

      <p className="text-xs text-muted-foreground">
        An AI estimate from photos, not a lab diagnosis. For anything serious, ask a local nursery.
      </p>
    </article>
  );
}
