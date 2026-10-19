from fastapi import APIRouter

from ai_engine.contracts.errors import ErrorResponse
from ai_engine.entrypoints.http.auth import ServiceAuth
from ai_engine.entrypoints.http.deps import DiagnosersDep
from ai_engine.jobs.diagnose import diagnose
from diagnosis_contract import DiagnoseRequest, DiagnoseResponse

router = APIRouter(prefix="/v1", tags=["diagnoses"], dependencies=[ServiceAuth])


@router.post(
    "/diagnoses",
    response_model=DiagnoseResponse,
    responses={code: {"model": ErrorResponse} for code in (422, 502, 503, 504)},
)
async def create_diagnosis(body: DiagnoseRequest, diagnosers: DiagnosersDep) -> DiagnoseResponse:
    return await diagnose(
        body.images,
        plant_id=diagnosers.plant_id,
        plantnet=diagnosers.plantnet,
        reconcile=diagnosers.reconcile,
        care_lookup=diagnosers.care_lookup,
    )
