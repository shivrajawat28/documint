from pydantic import BaseModel, Field


class UserSignupRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)
    role: str = Field(default="user")
    department: str | None = Field(default=None)


class UserLoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=8, max_length=128)


class UserUpdateRequest(BaseModel):
    role: str | None = Field(default=None)
    department: str | None = Field(default=None)


class UserPublic(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    department: str | None = None
    assigned_mentor_id: int | None = None
    assigned_mentor_name: str | None = None
    has_signature: bool = False
    created_at: str


class AuthResponsePayload(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic
