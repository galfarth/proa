from typing import Literal

from pydantic import BaseModel


class HealthResponse(BaseModel):
    status: Literal["ok"] = "ok"
    service: Literal["proa-api"] = "proa-api"


class ReadinessResponse(BaseModel):
    status: Literal["ready"] = "ready"
    service: Literal["proa-api"] = "proa-api"
