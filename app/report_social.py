"""Likes and comments on VERIFIED reports (Instagram style).

Only administrator-verified reports can be liked or commented on. Members can delete their own
comments; admins can delete any comment and the removal is audited.
"""
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .database import get_db
from .models import AuditEvent, Report, ReportComment, ReportLike, User, utcnow
from .security import current_user

router = APIRouter()

MAX_COMMENTS_PER_DAY = 200


class ReportCommentIn(BaseModel):
    body: str = Field(min_length=1, max_length=500)


def engagement(db: Session, me: User, report_ids: list[int]) -> dict[int, dict]:
    """like_count, comment_count and liked_by_me for many reports with three queries."""
    if not report_ids:
        return {}
    likes = dict(db.execute(
        select(ReportLike.report_id, func.count()).where(ReportLike.report_id.in_(report_ids)).group_by(ReportLike.report_id)
    ).all())
    comments = dict(db.execute(
        select(ReportComment.report_id, func.count()).where(ReportComment.report_id.in_(report_ids)).group_by(ReportComment.report_id)
    ).all())
    mine = set(db.scalars(select(ReportLike.report_id).where(ReportLike.user_id == me.id, ReportLike.report_id.in_(report_ids))))
    return {
        rid: {'likes_count': likes.get(rid, 0), 'comments_count': comments.get(rid, 0), 'liked_by_me': rid in mine}
        for rid in report_ids
    }


def _verified_report(db: Session, report_id: int) -> Report:
    report = db.get(Report, report_id)
    if report is None or report.status != 'VERIFIED':
        raise HTTPException(404, 'Report not found')
    return report


def _like_count(db: Session, report_id: int) -> int:
    return db.scalar(select(func.count()).select_from(ReportLike).where(ReportLike.report_id == report_id)) or 0


@router.post('/api/feed/{report_id}/like/')
def like_report(report_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _verified_report(db, report_id)
    try:
        db.add(ReportLike(report_id=report_id, user_id=me.id))
        db.commit()
    except IntegrityError:  # already liked: idempotent
        db.rollback()
    return {'liked': True, 'likes_count': _like_count(db, report_id)}


@router.delete('/api/feed/{report_id}/like/')
def unlike_report(report_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _verified_report(db, report_id)
    db.execute(delete(ReportLike).where(ReportLike.report_id == report_id, ReportLike.user_id == me.id))
    db.commit()
    return {'liked': False, 'likes_count': _like_count(db, report_id)}


def _comment_dicts(db: Session, me: User, comments: list[ReportComment]):
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({c.user_id for c in comments})))} if comments else {}
    return [{
        'id': c.id, 'report_id': c.report_id, 'body': c.body, 'created_at': c.created_at.isoformat(),
        'author': {'id': c.user_id, 'username': users[c.user_id].username},
        'can_delete': c.user_id == me.id or me.role == 'ADMIN',
    } for c in comments]


@router.get('/api/feed/{report_id}/comments/')
def list_report_comments(report_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _verified_report(db, report_id)
    rows = list(db.scalars(
        select(ReportComment).where(ReportComment.report_id == report_id).order_by(ReportComment.id.asc()).limit(300)
    ))
    return _comment_dicts(db, me, rows)


@router.post('/api/feed/{report_id}/comments/', status_code=201)
def add_report_comment(report_id: int, data: ReportCommentIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _verified_report(db, report_id)
    body = data.body.strip()
    if not body:
        raise HTTPException(400, 'Comment cannot be empty')
    since = utcnow() - timedelta(days=1)
    recent = db.scalar(select(func.count()).select_from(ReportComment).where(ReportComment.user_id == me.id, ReportComment.created_at > since))
    if (recent or 0) >= MAX_COMMENTS_PER_DAY:
        raise HTTPException(429, 'Daily comment limit reached')
    comment = ReportComment(report_id=report_id, user_id=me.id, body=body)
    db.add(comment)
    db.commit()
    return _comment_dicts(db, me, [comment])[0]


@router.delete('/api/feed/comments/{comment_id}/', status_code=204)
def delete_report_comment(comment_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    comment = db.get(ReportComment, comment_id)
    if comment is None:
        raise HTTPException(404, 'Comment not found')
    if comment.user_id != me.id:
        if me.role != 'ADMIN':
            raise HTTPException(403, 'You can only delete your own comments')
        db.add(AuditEvent(actor_id=me.id, action='DELETE_REPORT_COMMENT', entity_type='report_comment',
                          entity_id=comment.id, details=f'Removed comment by user {comment.user_id}'))
    db.delete(comment)
    db.commit()
