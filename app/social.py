"""Social layer: posts, comments, likes, follows and user pages.

Members post freely (no moderation queue). OFFICIAL posts are created only by the server when an admin
publishes an alert, and are shown with an OFFICIAL tag under the "wardnet.security" identity (the
publishing admin's account is never exposed). Admins can remove any post/comment; removals are audited.
"""
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .database import get_db
from .files import delete_evidence, folder, save_evidence
from .models import AuditEvent, Comment, Follow, OfficialAlert, Post, PostImage, PostLike, User, utcnow
from .security import current_user

router = APIRouter()

MAX_POSTS_PER_DAY = 30
MAX_COMMENTS_PER_DAY = 200
MAX_POST_IMAGES = 4
MAX_POST_IMAGE_BYTES = 12 * 1024 * 1024   # phone photos; the server re-encodes them anyway
OFFICIAL_NAME = 'wardnet.security'


class PostIn(BaseModel):
    body: str = Field(min_length=1, max_length=2000)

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
    images: dict[int, list] = {}
    for im in db.scalars(select(PostImage).where(PostImage.post_id.in_(ids)).order_by(PostImage.id)):
        if (folder() / im.storage_key).is_file():  # rows can outlive deleted files
            images.setdefault(im.post_id, []).append({'id': im.id, 'url': f'/api/posts/{im.post_id}/images/{im.id}/'})
    alert_ids = [p.alert_id for p in posts if p.alert_id]
    alerts = {a.id: a for a in db.scalars(select(OfficialAlert).where(OfficialAlert.id.in_(alert_ids)))} if alert_ids else {}
    out = []
    for p in posts:
        item = {
            'id': p.id,
            'kind': p.kind,
            'body': p.body,
            'author': _author(p, users),
            'created_at': p.created_at.isoformat(),
            'likes_count': likes.get(p.id, 0),
            'comments_count': comments.get(p.id, 0),
            'liked_by_me': p.id in mine,
            'images': images.get(p.id, []),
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
def feed(scope: Literal['all', 'following'] = 'all', before: int | None = None, limit: int = Query(20, ge=1, le=50),
         me: User = Depends(current_user), db: Session = Depends(get_db)):
    stmt = _visible_posts()
    if scope == 'following':
        followed = select(Follow.following_id).where(Follow.follower_id == me.id)
        stmt = stmt.where(or_(Post.user_id.in_(followed), Post.kind == 'OFFICIAL'))
    return _page(db, me, stmt, before, limit)


def _check_can_post(db: Session, me: User):
    since = utcnow() - timedelta(days=1)
    if db.scalar(select(func.count()).select_from(Post).where(Post.user_id == me.id, Post.kind == 'USER', Post.created_at > since)) >= MAX_POSTS_PER_DAY:
        raise HTTPException(429, 'Daily post limit reached')


@router.post('/api/posts/', status_code=201)
def create_post(data: PostIn, me: User = Depends(current_user), db: Session = Depends(get_db)):
    body = data.body.strip()
    if not body:
        raise HTTPException(400, 'Post cannot be empty')
    _check_can_post(db, me)
    post = Post(user_id=me.id, kind='USER', body=body)
    db.add(post)
    db.commit()
    return post_dicts(db, me, [post])[0]


@router.post('/api/posts/media/', status_code=201)
async def create_post_with_images(body: str = Form('', max_length=2000), images: list[UploadFile] = File(default=[]),
                                  me: User = Depends(current_user), db: Session = Depends(get_db)):
    """Create a member post with up to 4 pictures (text may be empty when there is at least one picture)."""
    body = body.strip()
    if not body and not images:
        raise HTTPException(400, 'Post cannot be empty')
    _check_can_post(db, me)
    saved = await save_evidence(images, MAX_POST_IMAGES, f'Maximum {MAX_POST_IMAGES} images per post', MAX_POST_IMAGE_BYTES)
    try:
        post = Post(user_id=me.id, kind='USER', body=body)
        db.add(post)
        db.flush()
        for key, mime, size in saved:
            db.add(PostImage(post_id=post.id, storage_key=key, mime_type=mime, size_bytes=size))
        db.commit()
    except Exception:
        db.rollback()
        delete_evidence([k for k, _, _ in saved])
        raise
    return post_dicts(db, me, [post])[0]


@router.get('/api/posts/{post_id}/images/{image_id}/')
def post_image(post_id: int, image_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    im = db.get(PostImage, image_id)
    if im is None or im.post_id != post_id:
        raise HTTPException(404, 'Image not found')
    path = folder() / im.storage_key
    if not path.is_file():
        raise HTTPException(404, 'Image file missing')
    return FileResponse(path, media_type=im.mime_type, headers={'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff'})


@router.delete('/api/posts/{post_id}/', status_code=204)
def delete_post(post_id: int, me: User = Depends(current_user), db: Session = Depends(get_db)):
    post = _get_post(db, post_id)
    own = post.user_id == me.id and post.kind == 'USER'
    if not own and me.role != 'ADMIN':
        raise HTTPException(403, 'You can only delete your own posts')
    if not own:
        _audit(db, me, 'DELETE_POST', 'post', post.id, f'Removed post by user {post.user_id} (kind {post.kind})')
    keys = list(db.scalars(select(PostImage.storage_key).where(PostImage.post_id == post.id)))
    db.delete(post)
    db.commit()
    delete_evidence(keys)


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
