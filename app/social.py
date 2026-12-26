"""Social layer: posts, comments, likes, follows and user pages.

Members post freely (no moderation queue). OFFICIAL posts are created only by the server when an admin
publishes an alert, and are shown with an OFFICIAL tag under the "wardnet.security" identity (the
publishing admin's account is never exposed). Admins can remove any post/comment; removals are audited.
"""
import json
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .database import get_db
from .files import delete_evidence, folder, save_post_media
from .models import AuditEvent, Comment, Follow, OfficialAlert, Post, PostExtra, PostFlag, PostHide, PostImage, PostLike, PostSave, PostTag, User, utcnow
from .security import current_user

router = APIRouter()

MAX_POSTS_PER_DAY = 30
MAX_COMMENTS_PER_DAY = 200
OFFICIAL_NAME = 'wardnet.security'


class PostIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)

class PostMeta(BaseModel):
    location: str | None = Field(default=None, max_length=100)
    feeling: Literal['happy', 'safe', 'grateful', 'worried', 'angry', 'sad', 'warning', 'checking'] | None = None
    music: str | None = Field(default=None, max_length=100)
    sticker: str | None = Field(default=None, max_length=16)
    people: list[int] = Field(default_factory=list, max_length=10)

class FlagIn(BaseModel):
    reason: Literal['spam', 'scam', 'abuse', 'false', 'other']

class CommentIn(BaseModel):
    body: str = Field(min_length=1, max_length=500)


# ---------- serializers ----------
def _author(post: Post, users: dict[int, User]):
    if post.kind == 'OFFICIAL':
        return {'id': None, 'username': OFFICIAL_NAME}
    u = users[post.user_id]
    return {'id': u.id, 'username': u.username}


def post_dicts(db: Session, me: User, posts: list[Post]):
    if not posts:
        return []
    ids = [p.id for p in posts]
    likes = dict(db.execute(select(PostLike.post_id, func.count()).where(PostLike.post_id.in_(ids)).group_by(PostLike.post_id)).all())
    comments = dict(db.execute(select(Comment.post_id, func.count()).where(Comment.post_id.in_(ids)).group_by(Comment.post_id)).all())
    mine = set(db.scalars(select(PostLike.post_id).where(PostLike.user_id == me.id, PostLike.post_id.in_(ids))))
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({p.user_id for p in posts})))}
    saves = set(db.scalars(select(PostSave.post_id).where(PostSave.user_id == me.id, PostSave.post_id.in_(ids))))
    flags = dict(db.execute(select(PostFlag.post_id, func.count()).where(PostFlag.post_id.in_(ids)).group_by(PostFlag.post_id)).all()) if me.role == 'ADMIN' else {}
    images = {}
    for img in db.scalars(select(PostImage).where(PostImage.post_id.in_(ids)).order_by(PostImage.id)):
        images.setdefault(img.post_id, []).append({'id': img.id, 'url': f'/api/posts/{img.post_id}/images/{img.id}/',
                                                    'type': 'video' if img.mime_type.startswith('video/') else 'image'})
    extras = {x.post_id: x for x in db.scalars(select(PostExtra).where(PostExtra.post_id.in_(ids)))}
    tagged = {}
    for post_id, uid, name in db.execute(select(PostTag.post_id, User.id, User.username).join(User, User.id == PostTag.user_id)
                                         .where(PostTag.post_id.in_(ids)).order_by(User.username)):
        tagged.setdefault(post_id, []).append({'id': uid, 'username': name})
    alert_ids = [p.alert_id for p in posts if p.alert_id]
    alerts = {a.id: a for a in db.scalars(select(OfficialAlert).where(OfficialAlert.id.in_(alert_ids)))} if alert_ids else {}
    out = []
    for p in posts:
        item = {
            'id': p.id,
            'kind': p.kind,
            'body': p.body,
            'images': images.get(p.id, []),
            'people': tagged.get(p.id, []),
            **{k: getattr(extras.get(p.id), k, None) for k in ('location', 'feeling', 'music', 'sticker')},
            'author': _author(p, users),
            'created_at': p.created_at.isoformat(),
            'likes_count': likes.get(p.id, 0),
            'comments_count': comments.get(p.id, 0),
            'liked_by_me': p.id in mine,
            'saved_by_me': p.id in saves,
            'is_mine': p.kind == 'USER' and p.user_id == me.id,
            'reports_count': flags.get(p.id, 0),  # only filled in for admins
            'can_delete': p.user_id == me.id and p.kind == 'USER' or me.role == 'ADMIN',
        }
        a = alerts.get(p.alert_id)
        if a:
            item['alert'] = {'id': a.id, 'title': a.title, 'platform': a.platform, 'target': a.target, 'threat_level': a.threat_level}
        out.append(item)
    return out


def _visible_posts():
    """Posts that may be shown: member posts, and official posts whose alert is still active."""
    return select(Post).outerjoin(OfficialAlert, Post.alert_id == OfficialAlert.id).where(
        or_(Post.alert_id.is_(None), OfficialAlert.is_active.is_(True)))


def _page(db: Session, me: User, stmt, before: int | None, limit: int):
    if before:
        stmt = stmt.where(Post.id < before)
    posts = list(db.scalars(stmt.order_by(Post.id.desc()).limit(limit)))
    return post_dicts(db, me, posts)


def _get_post(db: Session, post_id: int) -> Post:
    post = db.get(Post, post_id)
    if post is None:
        raise HTTPException(404, 'Post not found')
    return post


def _audit(db: Session, admin: User, action: str, etype: str, eid: int, details: str):
    db.add(AuditEvent(actor_id=admin.id, action=action, entity_type=etype, entity_id=eid, details=details))


def create_official_post(db: Session, admin: User, alert: OfficialAlert):
    """Called by the admin alert flow so every official alert also appears in the feed."""
    db.add(Post(user_id=admin.id, kind='OFFICIAL', alert_id=alert.id, body=alert.description))


# ---------- posts ----------
@router.get('/api/posts/')
def feed(scope: Literal['all', 'following', 'saved'] = 'all', before: int | None = None, limit: int = Query(20, ge=1, le=50),
         me: User = Depends(current_user), db: Session = Depends(get_db)):
    stmt = _visible_posts().where(Post.id.not_in(select(PostHide.post_id).where(PostHide.user_id == me.id)))
    if scope == 'saved':
        stmt = stmt.where(Post.id.in_(select(PostSave.post_id).where(PostSave.user_id == me.id)))
    if scope == 'following':
        followed = select(Follow.following_id).where(Follow.follower_id == me.id)
        stmt = stmt.where(or_(Post.user_id.in_(followed), Post.kind == 'OFFICIAL'))
    return _page(db, me, stmt, before, limit)


@router.post('/api/posts/', status_code=201)
def create_post(data: PostIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    body = data.body.strip()
    if not body:
        raise HTTPException(400, 'Post cannot be empty')
    _check_daily_limit(db, me)
    post = Post(user_id=me.id, kind='USER', body=body)
    db.add(post)
    db.commit()
    return post_dicts(db, me, [post])[0]


def _check_daily_limit(db: Session, me: User):
    since = utcnow() - timedelta(days=1)
    if db.scalar(select(func.count()).select_from(Post).where(Post.user_id == me.id, Post.kind == 'USER', Post.created_at > since)) >= MAX_POSTS_PER_DAY:
        raise HTTPException(429, 'Daily post limit reached')


@router.post('/api/posts/compose/', status_code=201)
async def compose_post(body: str = Form('', max_length=2000), meta: str = Form('{}', max_length=2000),
                       images: list[UploadFile] | None = File(None),
                       me: User = Depends(current_user), db: Session = Depends(get_db)):
    """A post with media and/or details. `images` holds photos, GIFs or one video; `meta` is PostMeta as JSON."""
    try:
        info = PostMeta.model_validate(json.loads(meta))
    except (ValueError, ValidationError):
        raise HTTPException(400, 'Invalid post details')
    details = {k: (getattr(info, k) or '').strip() or None for k in ('location', 'feeling', 'music', 'sticker')}
    uploads = images or []
    if not body.strip() and not uploads and not any(details.values()):
        raise HTTPException(400, 'Post cannot be empty')
    people = set(info.people) - {me.id}
    if people and len(set(db.scalars(select(User.id).where(User.id.in_(people))))) != len(people):
        raise HTTPException(400, 'A tagged person no longer exists')
    _check_daily_limit(db, me)
    saved = await save_post_media(uploads)  # validates type and size, strips private metadata
    try:
        post = Post(user_id=me.id, kind='USER', body=body.strip())
        db.add(post)
        db.flush()
        db.add_all([PostImage(post_id=post.id, storage_key=key, mime_type=mime) for key, mime, _ in saved])
        db.add_all([PostTag(post_id=post.id, user_id=uid) for uid in people])
        if any(details.values()):
            db.add(PostExtra(post_id=post.id, **details))
        db.commit()
    except Exception:
        db.rollback()
        delete_evidence([key for key, _, _ in saved])
        raise
    return post_dicts(db, me, [post])[0]


@router.get('/api/posts/{post_id}/images/{image_id}/')
def post_image(post_id: int, image_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    img = db.get(PostImage, image_id)
    if img is None or img.post_id != post_id or not (folder() / img.storage_key).is_file():
        raise HTTPException(404, 'File not found')
    return FileResponse(folder() / img.storage_key, media_type=img.mime_type,
                        headers={'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff'})


@router.delete('/api/posts/{post_id}/', status_code=204)
def delete_post(post_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    post = _get_post(db, post_id)
    own = post.user_id == me.id and post.kind == 'USER'
    if not own and me.role != 'ADMIN':
        raise HTTPException(403, 'You can only delete your own posts')
    if not own:
        _audit(db, me, 'DELETE_POST', 'post', post.id, f'Removed post by user {post.user_id} (kind {post.kind})')
    keys = list(db.scalars(select(PostImage.storage_key).where(PostImage.post_id == post.id)))
    for table in (PostImage, PostExtra, PostTag, PostSave, PostHide, PostFlag):
        db.execute(delete(table).where(table.post_id == post.id))
    db.delete(post)
    db.commit()
    delete_evidence(keys)


@router.patch('/api/posts/{post_id}/')
def edit_post(post_id: int, data: PostIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    post = _get_post(db, post_id)
    if post.kind != 'USER' or post.user_id != me.id:
        raise HTTPException(403, 'You can only edit your own posts')
    body = data.body.strip()
    if not body:
        raise HTTPException(400, 'Post cannot be empty')
    post.body = body
    db.commit()
    return post_dicts(db, me, [post])[0]


def _mark(db: Session, row):
    try:
        db.add(row)
        db.commit()
    except IntegrityError:  # already there: idempotent
        db.rollback()


@router.post('/api/posts/{post_id}/save/')
def save_post(post_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _get_post(db, post_id)
    _mark(db, PostSave(post_id=post_id, user_id=me.id))
    return {'saved': True}


@router.delete('/api/posts/{post_id}/save/')
def unsave_post(post_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(PostSave).where(PostSave.post_id == post_id, PostSave.user_id == me.id))
    db.commit()
    return {'saved': False}


@router.post('/api/posts/{post_id}/hide/', status_code=204)
def hide_post(post_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _get_post(db, post_id)
    _mark(db, PostHide(post_id=post_id, user_id=me.id))


@router.post('/api/posts/{post_id}/report/', status_code=204)
def report_post(post_id: int, data: FlagIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    post = _get_post(db, post_id)
    if post.kind != 'USER' or post.user_id == me.id:
        raise HTTPException(400, 'This post cannot be reported')
    _mark(db, PostFlag(post_id=post_id, user_id=me.id, reason=data.reason))


@router.post('/api/posts/{post_id}/like/')
def like(post_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _get_post(db, post_id)
    try:
        db.add(PostLike(post_id=post_id, user_id=me.id))
        db.commit()
    except IntegrityError:  # already liked: idempotent
        db.rollback()
    return {'liked': True, 'likes_count': db.scalar(select(func.count()).select_from(PostLike).where(PostLike.post_id == post_id))}


@router.delete('/api/posts/{post_id}/like/')
def unlike(post_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(PostLike).where(PostLike.post_id == post_id, PostLike.user_id == me.id))
    db.commit()
    return {'liked': False, 'likes_count': db.scalar(select(func.count()).select_from(PostLike).where(PostLike.post_id == post_id))}


# ---------- comments ----------
def _comment_dicts(db: Session, me: User, comments: list[Comment]):
    users = {u.id: u for u in db.scalars(select(User).where(User.id.in_({c.user_id for c in comments})))} if comments else {}
    return [{
        'id': c.id, 'post_id': c.post_id, 'body': c.body, 'created_at': c.created_at.isoformat(),
        'author': {'id': c.user_id, 'username': users[c.user_id].username},
        'can_delete': c.user_id == me.id or me.role == 'ADMIN',
    } for c in comments]


@router.get('/api/posts/{post_id}/comments/')
def list_comments(post_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _get_post(db, post_id)
    rows = list(db.scalars(select(Comment).where(Comment.post_id == post_id).order_by(Comment.id.asc()).limit(300)))
    return _comment_dicts(db, me, rows)


@router.post('/api/posts/{post_id}/comments/', status_code=201)
def add_comment(post_id: int, data: CommentIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    _get_post(db, post_id)
    body = data.body.strip()
    if not body:
        raise HTTPException(400, 'Comment cannot be empty')
    since = utcnow() - timedelta(days=1)
    if db.scalar(select(func.count()).select_from(Comment).where(Comment.user_id == me.id, Comment.created_at > since)) >= MAX_COMMENTS_PER_DAY:
        raise HTTPException(429, 'Daily comment limit reached')
    comment = Comment(post_id=post_id, user_id=me.id, body=body)
    db.add(comment)
    db.commit()
    return _comment_dicts(db, me, [comment])[0]


@router.delete('/api/comments/{comment_id}/', status_code=204)
def delete_comment(comment_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    comment = db.get(Comment, comment_id)
    if comment is None:
        raise HTTPException(404, 'Comment not found')
    if comment.user_id != me.id:
        if me.role != 'ADMIN':
            raise HTTPException(403, 'You can only delete your own comments')
        _audit(db, me, 'DELETE_COMMENT', 'comment', comment.id, f'Removed comment by user {comment.user_id}')
    db.delete(comment)
    db.commit()


# ---------- users, pages, follows ----------
def _user_card(db: Session, me: User, u: User):
    count = lambda stmt: db.scalar(stmt) or 0  # noqa: E731
    return {
        'id': u.id, 'username': u.username, 'joined': u.created_at.isoformat(), 'is_me': u.id == me.id,
        'posts_count': count(select(func.count()).select_from(Post).where(Post.user_id == u.id, Post.kind == 'USER')),
        'followers_count': count(select(func.count()).select_from(Follow).where(Follow.following_id == u.id)),
        'following_count': count(select(func.count()).select_from(Follow).where(Follow.follower_id == u.id)),
        'is_following': bool(count(select(func.count()).select_from(Follow).where(Follow.follower_id == me.id, Follow.following_id == u.id))),
    }


def _get_user(db: Session, user_id: int) -> User:
    u = db.get(User, user_id)
    if u is None or not u.is_active:
        raise HTTPException(404, 'User not found')
    return u


@router.get('/api/users/search/')
def search_users(q: str = Query('', max_length=50), me: User = Depends(current_user), db: Session = Depends(get_db)):
    needle = q.strip().replace('\\', '\\\\').replace('%', '\\%').replace('_', '\\_')
    stmt = select(User).where(User.is_active.is_(True))
    if needle:
        stmt = stmt.where(User.username.ilike(f'{needle}%', escape='\\'))
    users = list(db.scalars(stmt.order_by(User.username).limit(20)))
    following = set(db.scalars(select(Follow.following_id).where(Follow.follower_id == me.id)))
    return [{'id': u.id, 'username': u.username, 'is_me': u.id == me.id, 'is_following': u.id in following} for u in users]


@router.get('/api/users/{user_id}/')
def user_page(user_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    return _user_card(db, me, _get_user(db, user_id))


@router.get('/api/users/{user_id}/posts/')
def user_posts(user_id: int, before: int | None = None, limit: int = Query(20, ge=1, le=50),
               me: User = Depends(current_user), db: Session = Depends(get_db)):
    _get_user(db, user_id)
    return _page(db, me, select(Post).where(Post.user_id == user_id, Post.kind == 'USER'), before, limit)


@router.get('/api/users/{user_id}/connections/')
def connections(user_id: int, kind: Literal['followers', 'following'] = 'followers',
                me: User = Depends(current_user), db: Session = Depends(get_db)):
    _get_user(db, user_id)
    if kind == 'followers':
        ids = select(Follow.follower_id).where(Follow.following_id == user_id)
    else:
        ids = select(Follow.following_id).where(Follow.follower_id == user_id)
    users = list(db.scalars(select(User).where(User.id.in_(ids), User.is_active.is_(True)).order_by(User.username).limit(200)))
    following = set(db.scalars(select(Follow.following_id).where(Follow.follower_id == me.id)))
    return [{'id': u.id, 'username': u.username, 'is_me': u.id == me.id, 'is_following': u.id in following} for u in users]


@router.post('/api/users/{user_id}/follow/')
def follow(user_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    if user_id == me.id:
        raise HTTPException(400, 'You cannot follow yourself')
    _get_user(db, user_id)
    try:
        db.add(Follow(follower_id=me.id, following_id=user_id))
        db.commit()
    except IntegrityError:
        db.rollback()
    return _user_card(db, me, _get_user(db, user_id))


@router.delete('/api/users/{user_id}/follow/')
def unfollow(user_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(delete(Follow).where(Follow.follower_id == me.id, Follow.following_id == user_id))
    db.commit()
    return _user_card(db, me, _get_user(db, user_id))
