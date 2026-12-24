from pydantic import BaseModel, Field


class PlannerInput(BaseModel):
    app_name: str = Field(default="My App", max_length=80)
    users: int = Field(gt=0, le=1_000_000_000, description="Total registered users")
    peak_rps: int = Field(gt=0, le=1_000_000, description="Peak requests per second")
    read_write_ratio: int = Field(ge=0, le=100, description="Percent of requests that are reads")
    storage_gb: float = Field(ge=0, le=10_000_000)
    needs_async_processing: bool = False


class Architecture(BaseModel):
    load_balancers: int
    api_servers: int
    cache: bool
    db_primaries: int
    db_replicas: int
    queue: bool


class LoadEstimate(BaseModel):
    db_read_qps: float
    db_write_qps: float
    cache_hit_rate: float
    server_utilisation: float


class CostItem(BaseModel):
    name: str
    monthly_usd: float


class Cost(BaseModel):
    items: list[CostItem]
    total_monthly_usd: float


class Scores(BaseModel):
    scalability: int
    availability: float


class PlannerOutput(BaseModel):
    architecture: Architecture
    load: LoadEstimate
    cost: Cost
    bottlenecks: list[str]
    scores: Scores
    explanations: list[str]