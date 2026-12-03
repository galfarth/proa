from datetime import date
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .validity import CalculationPurpose


class FloorRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    table: Literal["A", "B", "C", "D"]
    cargo_type: str = Field(min_length=1, max_length=100)
    axle_count: int = Field(ge=2, le=20)
    origin: str = Field(min_length=2, max_length=250)
    destination: str = Field(min_length=2, max_length=250)
    distance_km: Decimal = Field(gt=0, le=100000, max_digits=10, decimal_places=3)
    distance_reference: str = Field(min_length=5, max_length=500)
    operation_date: date
    purpose: CalculationPurpose = "CONFIRMED_DATE"
    distance_source: Literal["CONFIRMED_ROUTE", "MANUAL_CONFIRMED"]
    vehicle_type: str = Field(default="", max_length=160)
    contracted_vehicle_unit: Literal["COMPOSITION", "TRACTOR"]
    operation_mode: Literal["CONVENTIONAL", "HIGH_PERFORMANCE"]
    classification_confirmed: Literal[True]
    applicability_confirmed: Literal[True]
    high_performance_confirmed: bool = False
    empty_return_required: bool
    return_distance_km: Decimal | None = Field(
        gt=0, le=100000, max_digits=10, decimal_places=3
    )
    return_reason: Literal["NONE", "CONTAINER", "DEDICATED_CERTIFIED"]
    # Must be supplied explicitly: zero is meaningful only when the user has
    # confirmed that no toll applies to the selected operation.
    toll_value: Decimal = Field(ge=0, max_digits=14, decimal_places=2)

    @model_validator(mode="after")
    def operation(self):
        expected_table = {
            ("COMPOSITION", "CONVENTIONAL"): "A",
            ("TRACTOR", "CONVENTIONAL"): "B",
            ("COMPOSITION", "HIGH_PERFORMANCE"): "C",
            ("TRACTOR", "HIGH_PERFORMANCE"): "D",
        }[(self.contracted_vehicle_unit, self.operation_mode)]
        if self.table != expected_table:
            raise ValueError(
                "Tabela ANTT divergente das características da contratação."
            )
        if (
            self.operation_mode == "HIGH_PERFORMANCE"
            and not self.high_performance_confirmed
        ):
            raise ValueError("Confirme os requisitos contratuais de alto desempenho.")
        if self.empty_return_required and (
            self.return_distance_km is None or self.return_reason == "NONE"
        ):
            raise ValueError("Informe motivo e distância contratual do retorno vazio.")
        if not self.empty_return_required and (
            self.return_distance_km is not None or self.return_reason != "NONE"
        ):
            raise ValueError("Retorno informado sem enquadramento obrigatório.")
        if "conteiner" in self.cargo_type.lower() and not self.empty_return_required:
            raise ValueError("Carga conteinerizada exige retorno vazio obrigatório.")
        return self


class FloorInput(FloorRequest):
    company_id: UUID
    branch_id: UUID
    route_id: UUID | None = None


class CommercialInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    company_id: UUID
    branch_id: UUID
    calculation_id: UUID
    radius_km: Decimal = Field(ge=0, le=100000, max_digits=10, decimal_places=3)
    weight_t: Decimal = Field(gt=0, le=100000, max_digits=10, decimal_places=3)
    icms_percent: Decimal = Field(ge=0, lt=100, max_digits=7, decimal_places=4)
    margin_percent: Decimal = Field(ge=0, lt=100, max_digits=7, decimal_places=4)

    @model_validator(mode="after")
    def validate_percentages(self):
        if self.icms_percent + self.margin_percent >= 100:
            raise ValueError("A soma de ICMS e margem deve ser inferior a 100%.")
        return self


class FloorDistanceCurve(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    operation_date: date
    purpose: CalculationPurpose = "CONFIRMED_DATE"
    table: Literal["A", "B", "C", "D"]
    cargo_type: str = Field(min_length=1, max_length=100)
    axle_count: int = Field(ge=2, le=20)
    distances_km: list[Decimal] = Field(min_length=2, max_length=10)
    high_performance_confirmed: bool = False

    @model_validator(mode="after")
    def validate_distances(self):
        if self.table in {"C", "D"} and not self.high_performance_confirmed:
            raise ValueError("Confirme o enquadramento de alto desempenho.")
        if any(distance <= 0 or distance > 100000 for distance in self.distances_km):
            raise ValueError("Distâncias devem estar entre 0 e 100.000 km.")
        if len(set(self.distances_km)) != len(self.distances_km):
            raise ValueError("Informe distâncias diferentes para comparar.")
        return self


class FloorCategoryCurve(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    operation_date: date
    purpose: CalculationPurpose = "CONFIRMED_DATE"
    cargo_type: str = Field(min_length=1, max_length=100)
    axle_count: int = Field(ge=2, le=20)
    distances_km: list[Decimal] = Field(min_length=2, max_length=10)
    high_performance_confirmed: bool = False

    @model_validator(mode="after")
    def validate_distances(self):
        if any(distance <= 0 or distance > 100000 for distance in self.distances_km):
            raise ValueError("Distâncias devem estar entre 0 e 100.000 km.")
        if len(set(self.distances_km)) != len(self.distances_km):
            raise ValueError("Informe distâncias diferentes para comparar.")
        return self


class FloorResult(BaseModel):
    parameters: FloorRequest
    CCD: Decimal
    CC: Decimal
    displacement_cost: Decimal
    floor_total: Decimal
    minimum_freight: Decimal
    effective_axle_count: int
    empty_return_cost: Decimal
    return_CCD: Decimal | None
    total_with_additions: Decimal
    version: str
    coefficients_sha256: str
    calculation_id: UUID | None = None
    regulation: str
    effective_from: date
    effective_until: date | None
    confirmed_through: date
    reference_date: date | None = None
    requires_revalidation: bool = False
    validity_note: str = ""
    source: str
    diesel_reference_price: Decimal
    exclusions: str


class DemandFloorReference(BaseModel):
    """Inputs of the ANTT floor shown as a reference while creating a demand."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    operation_date: date
    cargo_type: str = Field(min_length=1, max_length=100)
    vehicle_type_id: UUID
    distance_km: Decimal = Field(gt=0, le=100000, max_digits=10, decimal_places=3)
    volume_t: Decimal | None = Field(
        default=None, gt=0, max_digits=14, decimal_places=3
    )
    minimum_capacity_t: Decimal | None = Field(
        default=None, gt=0, max_digits=12, decimal_places=3
    )
