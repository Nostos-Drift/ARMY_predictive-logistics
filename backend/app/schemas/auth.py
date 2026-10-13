from typing import Optional
from datetime import datetime
from pydantic import BaseModel, ConfigDict
from app.schemas.common import BaseSchema

class LoginRequest(BaseModel):
    username: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    username: str
    name: str
    location_id: Optional[str] = None

class TokenPayload(BaseModel):
    sub: Optional[str] = None
    role: Optional[str] = None
    location_id: Optional[str] = None
    exp: Optional[int] = None

class UserOut(BaseSchema):
    id: str
    name: str
    username: str
    role: str
    location_id: Optional[str] = None
    created_at: Optional[datetime] = None

class UserCreate(BaseModel):
    name: str
    username: str
    password: str
    role: str
    location_id: Optional[str] = None
