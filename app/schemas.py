from typing import Literal
from pydantic import BaseModel, Field

class RegisterIn(BaseModel):
    username: str = Field(min_length=3, max_length=50, pattern=r'^[A-Za-z0-9_]+$')
    phone: str = Field(pattern=r'^\+?[0-9 ()-]{7,20}$')
    password: str = Field(min_length=8, max_length=128)
    phone_token: str = Field(min_length=20, max_length=2000)  # from POST /api/auth/phone/check/

class PhoneStartIn(BaseModel):
    phone: str = Field(pattern=r'^\+[0-9 ()-]{7,20}$')  # international format with +
    channel: Literal['sms', 'call', 'whatsapp'] = 'sms'

class PhoneCheckIn(BaseModel):
    phone: str = Field(pattern=r'^\+[0-9 ()-]{7,20}$')
    code: str = Field(pattern=r'^[0-9]{4,10}$')

class LoginIn(BaseModel):
    username: str
    password: str

class ReviewIn(BaseModel):
    status: Literal['VERIFIED','REJECTED']
    reason: str = Field(min_length=10, max_length=2000)

class AlertIn(BaseModel):
    title: str = Field(min_length=5, max_length=200)
    description: str = Field(min_length=10, max_length=5000)
    threat_level: Literal['LOW','MEDIUM','HIGH','CRITICAL']
    report_ids: list[int] = Field(min_length=1, max_length=100)

class AlertStatusIn(BaseModel):
    is_active: bool
    reason: str = Field(min_length=10, max_length=1000)
