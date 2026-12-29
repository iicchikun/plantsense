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

const UNREACHABLE = "Couldn't be reached this time.";

// A source that was never asked is left out; the reason only matters to developers
export function EvidenceSources({ sources }: { sources: SpecialistSources }) {
  const { plant_id: plantId, plantnet } = sources;
  const used = [plantId, plantnet].some((s) => s.status !== "skipped");
  return (
    <details className="rounded-md border p-3 text-sm">
      <summary className="min-h-6 cursor-pointer font-medium">What we checked</summary>
      <div className="mt-3 flex flex-col gap-4 text-muted-foreground">
        <p>
          An AI model looked at your photos
          {used
            ? " and compared them with these plant tools:"
            : ". No other plant tools were used."}
        </p>
        {plantId.status !== "skipped" && (
          <section>
            <h3 className="font-medium text-foreground">Plant.id</h3>
            {plantId.status === "ok" ? (
              <div className="flex flex-col gap-2">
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
              <p>{UNREACHABLE}</p>
            )}
          </section>
        )}
        {plantnet.status !== "skipped" && (
          <section>
            <h3 className="font-medium text-foreground">Pl@ntNet</h3>
            {plantnet.status === "ok" ? (
              <SpeciesList species={plantnet.data.species} />
            ) : (
              <p>{UNREACHABLE}</p>
            )}
          </section>
        )}
      </div>
    </details>
  );
}
