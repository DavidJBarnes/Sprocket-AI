from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=str(_ENV_FILE), extra="ignore")

    database_url: str = "sqlite+aiosqlite:///./sprocket.db"
    anthropic_api_key: str = ""
    sprocket_secret_key: str = ""
    sprocket_agent_model: str = "claude-sonnet-4-6"
    sprocket_storage_dir: str = "./storage"
    agent_max_steps: int = 30
    agent_viewport_width: int = 1280
    agent_viewport_height: int = 720


settings = Settings()
