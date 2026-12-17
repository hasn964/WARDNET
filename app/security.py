from datetime import datetime, timedelta, timezone
import jwt
from jwt import InvalidTokenError
from pwdlib import PasswordHash
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from .config import settings
from .database import get_db
from .models import User

passwords = PasswordHash.recommended()
bearer = HTTPBearer(auto_error=False)
 
def create_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {'sub': str(user.id), 'iat': now, 'exp': now + timedelta(minutes=settings.TOKEN_MINUTES)},
        settings.JWT_SECRET, algorithm='HS256'
    )

def current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)) -> User:
    if credentials is None:
        raise HTTPException(401, 'Login required', headers={'WWW-Authenticate': 'Bearer'})
    try:
        claims = jwt.decode(credentials.credentials, settings.JWT_SECRET, algorithms=['HS256'], options={'require': ['sub','exp','iat']})
        user = db.get(User, int(claims['sub']))
    except (InvalidTokenError, ValueError, TypeError):
        raise HTTPException(401, 'Invalid or expired token')
    if user is None or not user.is_active:
        raise HTTPException(401, 'Account unavailable')
    return user

def admin_user(user: User = Depends(current_user)) -> User:
    if user.role != 'ADMIN':
        raise HTTPException(403, 'Admin access only')
    return user


def create_phone_token(phone: str) -> str:
    """Short-lived proof that `phone` passed Twilio Verify. Not usable as a login token (no 'sub')."""
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {'phone': phone, 'purpose': 'phone_verified', 'iat': now, 'exp': now + timedelta(minutes=settings.PHONE_TOKEN_MINUTES)},
        settings.JWT_SECRET, algorithm='HS256'
    )

def check_phone_token(token: str, phone: str) -> bool:
    try:
        claims = jwt.decode(token, settings.JWT_SECRET, algorithms=['HS256'], options={'require': ['phone', 'exp', 'iat']})
    except InvalidTokenError:
        return False
    return claims.get('purpose') == 'phone_verified' and claims.get('phone') == phone
