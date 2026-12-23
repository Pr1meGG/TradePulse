from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

TagKind = Literal["LABEL", "HABIT"]


class TagCreate(BaseModel):
    account_id: str | None = None
    name: str = Field(..., min_length=1, max_length=50)
    color: str = Field(default="#3B82F6", min_length=1, max_length=20)
    kind: TagKind = "LABEL"
    words: str | None = Field(default=None, max_length=200)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Tag name cannot be empty or whitespace only")
        return stripped

    @field_validator("color")
    @classmethod
    def validate_color(cls, v: str) -> str:
        stripped = v.strip()
        if not stripped:
            raise ValueError("Tag color cannot be empty or whitespace only")
        return stripped


class TagUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=50)
    color: str | None = Field(default=None, min_length=1, max_length=20)
    kind: TagKind | None = None
    words: str | None = Field(default=None, max_length=200)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is not None:
            stripped = v.strip()
            if not stripped:
                raise ValueError("Tag name cannot be empty or whitespace only")
            return stripped
        return v

    @field_validator("color")
    @classmethod
    def validate_color(cls, v: str | None) -> str | None:
        if v is not None:
            stripped = v.strip()
            if not stripped:
                raise ValueError("Tag color cannot be empty or whitespace only")
            return stripped
        return v


class TagResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    account_id: str
    name: str
    color: str
    kind: TagKind = "LABEL"
    words: str | None = None


class TagTrades(BaseModel):
    trade_ids: list[str] = Field(..., min_length=1, max_length=5000)
