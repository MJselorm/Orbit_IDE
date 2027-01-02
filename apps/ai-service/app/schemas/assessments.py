from __future__ import annotations
from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

class ProfileUpdate(BaseModel): full_name: str | None = Field(default=None, max_length=200); avatar_url: str | None = Field(default=None, max_length=2048)
class UserView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str; email: str; full_name: str | None; avatar_url: str | None; is_active: bool; created_at: datetime
class AssessmentCreate(BaseModel): title: str = Field(min_length=1, max_length=200); description: str | None = None; room_code: str = Field(min_length=4, max_length=64)
class AssessmentView(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str; title: str; description: str | None; host_id: str; room_code: str; status: str; created_at: datetime
class JoinAssessment(BaseModel): room_code: str = Field(min_length=4, max_length=64)
