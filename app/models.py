from datetime import datetime, timezone
from sqlalchemy import (
    Boolean, CheckConstraint, DateTime, ForeignKey, Index,
    Integer, String, Text, UniqueConstraint
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base
from .severity import SEVERITY_SQL_LIST


def utcnow():
    return datetime.now(timezone.utc)

class User(Base):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    email: Mapped[str | None] = mapped_column(String(254), nullable=True)  # no longer used
    password_hash: Mapped[str] = mapped_column(String(300))
    phone: Mapped[str | None] = mapped_column(String(30), unique=True, index=True, nullable=True)
    role: Mapped[str] = mapped_column(String(10), default='USER', server_default='USER')
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default='true')
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    __table_args__ = (CheckConstraint("role IN ('USER','ADMIN')", name='user_role_allowed'),)

class Report(Base):
    __tablename__ = 'reports'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='RESTRICT'), index=True)
    platform: Mapped[str] = mapped_column(String(70))
    target: Mapped[str] = mapped_column(String(500))
    target_normalized: Mapped[str] = mapped_column(String(500))
    scam_type: Mapped[str] = mapped_column(String(100))
    description: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(20), default='PENDING', server_default='PENDING', index=True)
    admin_note: Mapped[str | None] = mapped_column(Text, nullable=True)
    heat: Mapped[int | None] = mapped_column(Integer, nullable=True)  # legacy 1-10 value, kept for old data; no longer written
    severity: Mapped[str | None] = mapped_column(String(15), nullable=True)  # CRITICAL..INFORMATIONAL, set by the admin on verify
    reviewed_by: Mapped[int | None] = mapped_column(ForeignKey('users.id'), nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    evidence: Mapped[list['Evidence']] = relationship(back_populates='report', cascade='all, delete-orphan')
    __table_args__ = (
        CheckConstraint("status IN ('PENDING','VERIFIED','REJECTED')", name='report_status_allowed'),
        UniqueConstraint('user_id', 'platform', 'target_normalized', name='one_report_per_user_target'),
        Index('ix_report_target_group', 'platform', 'target_normalized'),
    )

class Evidence(Base):
    __tablename__ = 'evidence'
    id: Mapped[int] = mapped_column(primary_key=True)
    report_id: Mapped[int] = mapped_column(ForeignKey('reports.id', ondelete='CASCADE'))
    storage_key: Mapped[str] = mapped_column(String(100), unique=True)
    mime_type: Mapped[str] = mapped_column(String(40))
    size_bytes: Mapped[int] = mapped_column(Integer)
    report: Mapped[Report] = relationship(back_populates='evidence')

class OfficialAlert(Base):
    __tablename__ = 'official_alerts'
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text)
    platform: Mapped[str] = mapped_column(String(70))
    target: Mapped[str] = mapped_column(String(500))
    target_normalized: Mapped[str] = mapped_column(String(500))
    threat_level: Mapped[str] = mapped_column(String(15))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default='true')
    created_by: Mapped[int] = mapped_column(ForeignKey('users.id'))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    __table_args__ = (CheckConstraint(f"threat_level IN ({SEVERITY_SQL_LIST})", name='alert_level_allowed'),)

class AlertReport(Base):
    __tablename__ = 'alert_reports'
    alert_id: Mapped[int] = mapped_column(ForeignKey('official_alerts.id', ondelete='CASCADE'), primary_key=True)
    report_id: Mapped[int] = mapped_column(ForeignKey('reports.id', ondelete='RESTRICT'), primary_key=True)

class AuditEvent(Base):
    __tablename__ = 'audit_events'
    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int] = mapped_column(ForeignKey('users.id'))
    action: Mapped[str] = mapped_column(String(60))
    entity_type: Mapped[str] = mapped_column(String(40))
    entity_id: Mapped[int] = mapped_column(Integer)
    details: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# ---------- Social layer ----------
class Post(Base):
    """A feed post. kind USER = written freely by a member; OFFICIAL = created by the server when an admin
    publishes an OfficialAlert (alert_id set). Members can never create OFFICIAL posts."""
    __tablename__ = 'posts'
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='RESTRICT'), index=True)
    kind: Mapped[str] = mapped_column(String(10), default='USER', server_default='USER')
    body: Mapped[str] = mapped_column(Text)
    alert_id: Mapped[int | None] = mapped_column(ForeignKey('official_alerts.id', ondelete='CASCADE'), unique=True, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    __table_args__ = (CheckConstraint("kind IN ('USER','OFFICIAL')", name='post_kind_allowed'),)

class Comment(Base):
    __tablename__ = 'comments'
    id: Mapped[int] = mapped_column(primary_key=True)
    post_id: Mapped[int] = mapped_column(ForeignKey('posts.id', ondelete='CASCADE'), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='RESTRICT'), index=True)
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

class PostImage(Base):
    """A photo attached to a member post. The file is re-encoded on upload (no EXIF) and kept in UPLOAD_DIR."""
    __tablename__ = 'post_images'
    id: Mapped[int] = mapped_column(primary_key=True)
    post_id: Mapped[int] = mapped_column(ForeignKey('posts.id', ondelete='CASCADE'), index=True)
    storage_key: Mapped[str] = mapped_column(String(80), unique=True)
    mime_type: Mapped[str] = mapped_column(String(30))

class PostExtra(Base):
    """Optional details of a member post. Text only: nothing here is looked up with an outside service."""
    __tablename__ = 'post_extras'
    post_id: Mapped[int] = mapped_column(ForeignKey('posts.id', ondelete='CASCADE'), primary_key=True)
    location: Mapped[str | None] = mapped_column(String(100), nullable=True)
    feeling: Mapped[str | None] = mapped_column(String(20), nullable=True)
    music: Mapped[str | None] = mapped_column(String(100), nullable=True)
    sticker: Mapped[str | None] = mapped_column(String(16), nullable=True)

class PostTag(Base):
    __tablename__ = 'post_tags'
    post_id: Mapped[int] = mapped_column(ForeignKey('posts.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)

class PostSave(Base):
    __tablename__ = 'post_saves'
    post_id: Mapped[int] = mapped_column(ForeignKey('posts.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)

class PostHide(Base):
    __tablename__ = 'post_hides'
    post_id: Mapped[int] = mapped_column(ForeignKey('posts.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)

class PostFlag(Base):
    """A member reporting a post to the admins (one per member and post)."""
    __tablename__ = 'post_flags'
    post_id: Mapped[int] = mapped_column(ForeignKey('posts.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    reason: Mapped[str] = mapped_column(String(10))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

class PostLike(Base):
    __tablename__ = 'post_likes'
    post_id: Mapped[int] = mapped_column(ForeignKey('posts.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

class Follow(Base):
    __tablename__ = 'follows'
    follower_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    following_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    __table_args__ = (CheckConstraint('follower_id <> following_id', name='no_self_follow'),)


# ---------- Likes and comments on VERIFIED reports ----------
class ReportLike(Base):
    __tablename__ = 'report_likes'
    report_id: Mapped[int] = mapped_column(ForeignKey('reports.id', ondelete='CASCADE'), primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

class ReportComment(Base):
    __tablename__ = 'report_comments'
    id: Mapped[int] = mapped_column(primary_key=True)
    report_id: Mapped[int] = mapped_column(ForeignKey('reports.id', ondelete='CASCADE'), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='RESTRICT'), index=True)
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AppGuide(Base):
    """A "Secure Your Apps" guide (e.g. Telegram). Managed by admins, shown in the Stay Safe screen."""
    __tablename__ = 'app_guides'
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(60), unique=True, index=True)
    logo_url: Mapped[str | None] = mapped_column(String(500), nullable=True)   # pasted link
    logo_key: Mapped[str | None] = mapped_column(String(80), nullable=True)    # uploaded file (guide_logos/)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default='true')
    sort_order: Mapped[int] = mapped_column(Integer, default=0, server_default='0')
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    steps: Mapped[list['AppGuideStep']] = relationship(
        back_populates='guide', cascade='all, delete-orphan', order_by='AppGuideStep.position')


class AppGuideStep(Base):
    __tablename__ = 'app_guide_steps'
    id: Mapped[int] = mapped_column(primary_key=True)
    guide_id: Mapped[int] = mapped_column(ForeignKey('app_guides.id', ondelete='CASCADE'), index=True)
    position: Mapped[int] = mapped_column(Integer)  # 1-based order inside the guide
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    guide: Mapped['AppGuide'] = relationship(back_populates='steps')
