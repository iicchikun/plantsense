import type { PerenualCare, SpecialistSources, SpeciesCandidate } from "@repo/diagnosis-contract";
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

const yesNo = (value: boolean | null) => (value === null ? "unknown" : value ? "yes" : "no");

const PerenualFacts = ({ care }: { care: PerenualCare }) => (
  <ul className="list-disc pl-5">
    <li>
      {care.common_name} (<i>{care.scientific_name}</i>)
    </li>
    {care.watering && (
      <li>
        Watering: {care.watering}
        {care.watering_interval && `, every ${care.watering_interval}`}
      </li>
    )}
    {care.sunlight.length > 0 && <li>Sunlight: {care.sunlight.join(", ")}</li>}
    {care.care_level && <li>Care level: {care.care_level}</li>}
    <li>
      Poisonous to pets: {yesNo(care.poisonous_to_pets)} · to people:{" "}
      {yesNo(care.poisonous_to_humans)}
    </li>
  </ul>
);

export function SpecialistEvidence({ sources }: { sources: SpecialistSources }) {
  const { plant_id: plantId, plantnet, perenual } = sources;
  return (
    <details className="rounded-md border p-3 text-sm">
      <summary className="cursor-pointer font-medium">What the specialists saw</summary>
      <div className="mt-3 flex flex-col gap-4">
        <section>
          <h3 className="font-medium">Plant.id</h3>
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
          <h3 className="font-medium">Pl@ntNet</h3>
          <div className="text-muted-foreground">
            {plantnet.status === "ok" ? (
              <SpeciesList species={plantnet.data.species} />
            ) : (
              <p>Not used: {plantnet.reason}</p>
            )}
          </div>
        </section>
        {perenual && (
          <section>
            <h3 className="font-medium">Perenual care database</h3>
            <div className="text-muted-foreground">
              {perenual.status === "ok" ? (
                <PerenualFacts care={perenual.data} />
              ) : (
                <p>Not used: {perenual.reason}</p>
              )}
            </div>
          </section>
        )}
      </div>
    </details>
  );
}
