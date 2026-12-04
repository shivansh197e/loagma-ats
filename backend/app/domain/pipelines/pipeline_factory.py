from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass

from app.domain.entities.job import slugify
from app.domain.entities.stage import PipelineStage, StageType
from app.domain.ids import new_uuid7
from app.domain.strategies.transition_policy import (
    FlexibleJumpPolicy,
    StageTransitionPolicy,
    StrictSequentialPolicy,
)


@dataclass(frozen=True)
class StageBlueprint:
    name: str
    stage_type: StageType
    is_terminal: bool = False
    auto_email_template: str | None = None


class RolePipelineFactory(ABC):
    """Abstract Factory creating coherent job stages and paired transition policies."""

    @abstractmethod
    def stage_blueprints(self) -> list[StageBlueprint]:
        ...

    @abstractmethod
    def create_transition_policy(self) -> StageTransitionPolicy:
        ...

    def create_stages(self, job_id: str) -> list[PipelineStage]:
        return [
            PipelineStage(
                id=new_uuid7(),
                job_id=job_id,
                name=bp.name,
                slug=slugify(bp.name),
                position=idx,
                stage_type=bp.stage_type,
                is_terminal=bp.is_terminal,
                is_archived=False,
                auto_email_template=bp.auto_email_template,
            )
            for idx, bp in enumerate(self.stage_blueprints())
        ]


class EngineeringPipelineFactory(RolePipelineFactory):
    def stage_blueprints(self) -> list[StageBlueprint]:
        return [
            StageBlueprint("Applied", StageType.APPLIED, False, "applied_ack"),
            StageBlueprint("Resume Screen", StageType.ACTIVE, False, None),
            StageBlueprint("Take-Home", StageType.ACTIVE, False, "take_home_invite"),
            StageBlueprint("Technical Call", StageType.ACTIVE, False, None),
            StageBlueprint("Offer", StageType.ACTIVE, False, "offer_extended"),
            StageBlueprint("Hired", StageType.HIRED, True, None),
            StageBlueprint("Rejected", StageType.REJECTED, True, "rejection_notice"),
        ]

    def create_transition_policy(self) -> StageTransitionPolicy:
        return FlexibleJumpPolicy()


class SalesPipelineFactory(RolePipelineFactory):
    def stage_blueprints(self) -> list[StageBlueprint]:
        return [
            StageBlueprint("Applied", StageType.APPLIED, False, "applied_ack"),
            StageBlueprint("Phone Screen", StageType.ACTIVE, False, None),
            StageBlueprint("Field Pitch", StageType.ACTIVE, False, None),
            StageBlueprint("Offer", StageType.ACTIVE, False, "offer_extended"),
            StageBlueprint("Hired", StageType.HIRED, True, None),
            StageBlueprint("Rejected", StageType.REJECTED, True, "rejection_notice"),
        ]

    def create_transition_policy(self) -> StageTransitionPolicy:
        return FlexibleJumpPolicy()


class OpsPipelineFactory(RolePipelineFactory):
    def stage_blueprints(self) -> list[StageBlueprint]:
        return [
            StageBlueprint("Applied", StageType.APPLIED, False, "applied_ack"),
            StageBlueprint("Screening", StageType.ACTIVE, False, None),
            StageBlueprint("Ops Interview", StageType.ACTIVE, False, None),
            StageBlueprint("Offer", StageType.ACTIVE, False, "offer_extended"),
            StageBlueprint("Hired", StageType.HIRED, True, None),
            StageBlueprint("Rejected", StageType.REJECTED, True, "rejection_notice"),
        ]

    def create_transition_policy(self) -> StageTransitionPolicy:
        return FlexibleJumpPolicy()


class StrictSalesPipelineFactory(SalesPipelineFactory):
    def create_transition_policy(self) -> StageTransitionPolicy:
        return StrictSequentialPolicy()


def get_pipeline_factory(department: str) -> RolePipelineFactory:
    dept = department.strip().lower()
    if "eng" in dept or "tech" in dept:
        return EngineeringPipelineFactory()
    if "sales" in dept or "growth" in dept:
        return SalesPipelineFactory()
    if "ops" in dept or "operat" in dept or "warehouse" in dept or "supply" in dept:
        return OpsPipelineFactory()
    return EngineeringPipelineFactory()
