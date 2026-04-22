from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class CredentialBase(BaseModel):
    name: str
    domain: str
    username: str


class CredentialCreate(CredentialBase):
    password: str


class CredentialUpdate(BaseModel):
    name: str | None = None
    domain: str | None = None
    username: str | None = None
    password: str | None = None


class CredentialOut(CredentialBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    used_by: list[str] = Field(default_factory=list)


class JobBase(BaseModel):
    name: str
    goal: str
    start_url: str
    schedule: str | None = None
    schedule_label: str | None = None
    enabled: bool = True
    credential_id: int | None = None


class JobCreate(JobBase):
    pass


class JobUpdate(BaseModel):
    name: str | None = None
    goal: str | None = None
    start_url: str | None = None
    schedule: str | None = None
    schedule_label: str | None = None
    enabled: bool | None = None
    credential_id: int | None = None


class LastRunSummary(BaseModel):
    id: int
    status: str
    at: datetime
    steps: int


class JobOut(JobBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: datetime
    last_run: LastRunSummary | None = None
    total_runs: int = 0
    success_rate: int = 0


class RunStepOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    step_no: int
    action: str
    detail: str
    result: str
    screenshot_path: str | None
    ts: datetime


class RunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    job_id: int
    job_name: str | None = None
    status: str
    started_at: datetime
    finished_at: datetime | None
    duration_ms: int | None
    error: str | None
    result: dict[str, Any] | None
    steps: list[RunStepOut] = Field(default_factory=list)


class RunSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    job_id: int
    job_name: str
    status: str
    started_at: datetime
    duration_ms: int | None
    step_count: int


class Settings(BaseModel):
    agent_model: str
    agent_max_steps: int
    viewport: str
    anthropic_api_key_set: bool
    secret_key_set: bool
