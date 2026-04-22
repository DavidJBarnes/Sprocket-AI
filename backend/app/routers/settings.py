from fastapi import APIRouter

from app import schemas
from app.config import settings as app_settings

router = APIRouter(prefix="/settings", tags=["settings"])


@router.get("", response_model=schemas.Settings)
async def get_settings():
    return schemas.Settings(
        agent_model=app_settings.sprocket_agent_model,
        agent_max_steps=app_settings.agent_max_steps,
        viewport=f"{app_settings.agent_viewport_width} × {app_settings.agent_viewport_height}",
        anthropic_api_key_set=bool(app_settings.anthropic_api_key),
        secret_key_set=bool(app_settings.sprocket_secret_key),
    )
