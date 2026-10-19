from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from ai_engine.core.tokens import token_matches
from ai_engine.settings import Settings, get_settings

_bearer = HTTPBearer(auto_error=False)


def require_service_token(
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> None:
    expected = settings.service_token.get_secret_value()
    if creds is None or not token_matches(creds.credentials, expected):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid service token")


ServiceAuth = Depends(require_service_token)
