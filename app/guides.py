"""Secure Your Apps: step-by-step security guides for popular apps. Admins manage them, users read them."""
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from .database import get_db
from .files import delete_logo, logo_folder, save_logo
from .models import AppGuide, AppGuideStep, AuditEvent, User, utcnow
from .security import admin_user, current_user

router = APIRouter()


# ---------- schemas ----------
class StepIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=1000)

    @field_validator('title')
    @classmethod
    def _title(cls, v):
        v = v.strip()
        if not v:
            raise ValueError('Step title cannot be empty')
        return v

    @field_validator('description')
    @classmethod
    def _desc(cls, v):
        return (v or '').strip() or None


class GuideIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    logo_url: str | None = Field(default=None, max_length=500)
    is_active: bool = True
    sort_order: int = Field(default=0, ge=-1000, le=1000)
    steps: list[StepIn] = Field(min_length=1, max_length=30)

    @field_validator('name')
    @classmethod
    def _name(cls, v):
        v = v.strip()
        if not v:
            raise ValueError('Name cannot be empty')
        return v

    @field_validator('logo_url')
    @classmethod
    def _logo(cls, v):
        v = (v or '').strip()
        if not v:
            return None
        if not v.lower().startswith(('http://', 'https://')):
            raise ValueError('Logo link must start with http:// or https://')
        return v


# ---------- helpers ----------
def _logo(g: AppGuide) -> str | None:
    if g.logo_key:  # ?v= changes whenever the guide changes, so clients never show a stale logo
        return f'/api/guides/{g.id}/logo/?v={int(g.updated_at.timestamp())}'
    return g.logo_url


def _card(g: AppGuide) -> dict:
    return {'id': g.id, 'name': g.name, 'logo': _logo(g), 'is_active': g.is_active,
            'sort_order': g.sort_order, 'step_count': len(g.steps)}


def _full(g: AppGuide) -> dict:
    return {**_card(g), 'logo_url': g.logo_url, 'has_upload': bool(g.logo_key),
            'updated_at': g.updated_at.isoformat(),
            'steps': [{'position': s.position, 'title': s.title, 'description': s.description} for s in g.steps]}


def _get(db: Session, guide_id: int) -> AppGuide:
    guide = db.scalar(select(AppGuide).options(selectinload(AppGuide.steps)).where(AppGuide.id == guide_id))
    if not guide:
        raise HTTPException(404, 'Guide not found')
    return guide


def _name_free(db: Session, name: str, exclude_id: int | None = None):
    q = select(AppGuide.id).where(func.lower(AppGuide.name) == name.lower())
    if exclude_id:
        q = q.where(AppGuide.id != exclude_id)
    if db.scalar(q):
        raise HTTPException(409, 'A guide with this name already exists')


def _set_steps(guide: AppGuide, steps: list[StepIn]):
    guide.steps = [AppGuideStep(position=i + 1, title=s.title, description=s.description) for i, s in enumerate(steps)]


def _audit(db: Session, admin: User, action: str, guide: AppGuide):
    db.add(AuditEvent(actor_id=admin.id, action=action, entity_type='app_guide', entity_id=guide.id, details=guide.name))


# ---------- users ----------
@router.get('/api/guides/')
def list_guides(user: User = Depends(current_user), db: Session = Depends(get_db)):
    guides = db.scalars(select(AppGuide).options(selectinload(AppGuide.steps))
                        .where(AppGuide.is_active.is_(True)).order_by(AppGuide.sort_order, AppGuide.name)).all()
    return {'items': [_card(g) for g in guides]}


@router.get('/api/guides/{guide_id}/')
def get_guide(guide_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    guide = _get(db, guide_id)
    if not guide.is_active:
        raise HTTPException(404, 'Guide not found')
    return _full(guide)


@router.get('/api/guides/{guide_id}/logo/')
def guide_logo(guide_id: int, db: Session = Depends(get_db)):
    # Public on purpose: logos are not sensitive and image views cannot send a login token.
    guide = db.get(AppGuide, guide_id)
    path = logo_folder() / guide.logo_key if guide and guide.logo_key else None
    if not path or not path.is_file():
        raise HTTPException(404, 'No logo')
    return FileResponse(path, media_type='image/png',
                        headers={'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff'})


# ---------- admins ----------
@router.get('/api/admin/guides/')
def admin_list(admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    guides = db.scalars(select(AppGuide).options(selectinload(AppGuide.steps))
                        .order_by(AppGuide.sort_order, AppGuide.name)).all()
    return {'items': [_card(g) for g in guides]}


@router.get('/api/admin/guides/{guide_id}/')
def admin_get(guide_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    return _full(_get(db, guide_id))


@router.post('/api/admin/guides/', status_code=201)
def admin_create(data: GuideIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    _name_free(db, data.name)
    guide = AppGuide(name=data.name, logo_url=data.logo_url, is_active=data.is_active, sort_order=data.sort_order)
    _set_steps(guide, data.steps)
    db.add(guide)
    db.flush()
    _audit(db, admin, 'CREATE_GUIDE', guide)
    db.commit()
    return _full(_get(db, guide.id))


@router.put('/api/admin/guides/{guide_id}/')
def admin_update(guide_id: int, data: GuideIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    guide = _get(db, guide_id)
    _name_free(db, data.name, guide.id)
    guide.name, guide.is_active, guide.sort_order = data.name, data.is_active, data.sort_order
    if data.logo_url:  # a pasted link replaces any uploaded file
        guide.logo_url = data.logo_url
        old, guide.logo_key = guide.logo_key, None
        delete_logo(old)
    elif not guide.logo_key:
        guide.logo_url = None
    _set_steps(guide, data.steps)
    _audit(db, admin, 'UPDATE_GUIDE', guide)
    db.commit()
    return _full(_get(db, guide.id))


@router.delete('/api/admin/guides/{guide_id}/', status_code=204)
def admin_delete(guide_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    guide = _get(db, guide_id)
    _audit(db, admin, 'DELETE_GUIDE', guide)
    key = guide.logo_key
    db.delete(guide)
    db.commit()
    delete_logo(key)
    return Response(status_code=204)


@router.post('/api/admin/guides/{guide_id}/logo/')
async def admin_upload_logo(guide_id: int, logo: UploadFile = File(...),
                            admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    guide = _get(db, guide_id)
    new_key = await save_logo(logo)
    old, guide.logo_key, guide.logo_url = guide.logo_key, new_key, None
    guide.updated_at = utcnow()
    _audit(db, admin, 'SET_GUIDE_LOGO', guide)
    db.commit()
    delete_logo(old)
    return _full(_get(db, guide.id))


@router.delete('/api/admin/guides/{guide_id}/logo/')
def admin_remove_logo(guide_id: int, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    guide = _get(db, guide_id)
    old, guide.logo_key, guide.logo_url = guide.logo_key, None, None
    guide.updated_at = utcnow()
    _audit(db, admin, 'REMOVE_GUIDE_LOGO', guide)
    db.commit()
    delete_logo(old)
    return _full(_get(db, guide.id))


# ---------- seed ----------
def seed_guides(db: Session):
    """First-run example so the screen is not empty. Admins can edit or delete it."""
    if db.scalar(select(func.count(AppGuide.id))):
        return
    guide = AppGuide(name='Telegram', sort_order=0)
    _set_steps(guide, [
        StepIn(title='Enable two-step verification (2FA)',
               description='Settings > Privacy and Security > Two-Step Verification. Set a password only you know.'),
        StepIn(title='Check your active sessions for suspicious devices',
               description='Settings > Devices. End any session you do not recognise.'),
    ])
    db.add(guide)
    db.commit()
