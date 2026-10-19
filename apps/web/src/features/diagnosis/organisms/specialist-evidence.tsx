import type { SpecialistSources, SpeciesCandidate } from "@repo/diagnosis-contract";
import { percent } from "../lib/labels";

const SpeciesList = ({ species }: { species: readonly SpeciesCandidate[] }) =>
  species.length === 0 ? (
    <p>No species match.</p>
  ) : (
    <ul className="list-disc pl-5">
      {species.map((s) => (
        <li key={s.scientific_name}>
          <i>{s.scientific_name}</i>
          {s.common_names[0] && ` (${s.common_names[0]})`} · {percent(s.probability)}
        </li>
      ))}
    </ul>
  );

export function SpecialistEvidence({ sources }: { sources: SpecialistSources }) {
  const { plant_id: plantId, plantnet } = sources;
  return (
    <details className="rounded-md border p-3 text-sm">
      <summary className="cursor-pointer font-medium">What the specialists saw</summary>
      <div className="mt-3 flex flex-col gap-4">
        <section>
          <h4 className="font-medium">Plant.id</h4>
          {plantId.status === "ok" ? (
            <div className="flex flex-col gap-2 text-muted-foreground">
              <p>Healthy: {percent(plantId.data.is_healthy_probability)}</p>
              <SpeciesList species={plantId.data.species} />
              {plantId.data.diseases.length > 0 && (
                <ul className="list-disc pl-5">
                  {plantId.data.diseases.map((d) => (
                    <li key={d.name}>
                      {d.name} · {percent(d.probability)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="text-muted-foreground">Not used: {plantId.reason}</p>
          )}
        </section>
        <section>
          <h4 className="font-medium">Pl@ntNet</h4>
          <div className="text-muted-foreground">
            {plantnet.status === "ok" ? (
              <SpeciesList species={plantnet.data.species} />
            ) : (
              <p>Not used: {plantnet.reason}</p>
            )}
          </div>
        </section>
      </div>
    </details>
  );
}
