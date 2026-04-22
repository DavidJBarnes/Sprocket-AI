from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://sprocket:sprocket@db:5432/sprocket"
    anthropic_api_key: str = ""
    sprocket_secret_key: str = ""
    sprocket_agent_model: str = "claude-sonnet-4-6"
    sprocket_storage_dir: str = "/app/storage"
    agent_max_steps: int = 30
    agent_viewport_width: int = 1280
    agent_viewport_height: int = 720


settings = Settings()
