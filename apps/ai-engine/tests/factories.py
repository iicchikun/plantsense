from diagnosis_contract import (
    Diagnosis,
    HealthVerdict,
    Likelihood,
    NotRunStatus,
    PhotoQuality,
    PlantIdentity,
    PlantIdEvidence,
    PlantNetEvidence,
    SpecialistNotRun,
    SpecialistSources,
    SpeciesCandidate,
)


def diagnosis(**overrides: object) -> Diagnosis:
    base = Diagnosis(
        photo_quality=PhotoQuality.good,
        is_plant=True,
        plant=PlantIdentity(
            common_name="Monstera",
            scientific_name="Monstera deliciosa",
            confidence=Likelihood.high,
        ),
        health=HealthVerdict.healthy,
        summary="Looks healthy.",
        issues=[],
        actions=[],
        retake_advice=None,
    )
    return base.model_copy(update=overrides)


def species(name: str = "Monstera deliciosa", probability: float = 0.9) -> SpeciesCandidate:
    return SpeciesCandidate(scientific_name=name, common_names=[], probability=probability)


def plant_id_evidence() -> PlantIdEvidence:
    return PlantIdEvidence(
        is_plant_probability=0.99, is_healthy_probability=0.8, species=[species()], diseases=[]
    )


def plantnet_evidence() -> PlantNetEvidence:
    return PlantNetEvidence(species=[species()])


def sources() -> SpecialistSources:
    skipped = SpecialistNotRun(status=NotRunStatus.skipped, reason="No API key configured")
    return SpecialistSources(plant_id=skipped, plantnet=skipped)
