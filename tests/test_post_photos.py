"""Media and details on member posts: upload, view, limits, privacy and cleanup."""
import io
import json
import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ.setdefault('DATABASE_URL', f'sqlite:///{_tmp}/photos.db')
os.environ.setdefault('JWT_SECRET', 'x' * 40)
os.environ.setdefault('UPLOAD_DIR', f'{_tmp}/uploads')

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.files import folder  # noqa: E402
from app.main import app  # noqa: E402
from app.models import PostExtra, PostImage, PostTag, User  # noqa: E402
from app.security import create_token, passwords  # noqa: E402


@pytest.fixture()
def env():
    assert engine.url.get_backend_name() == 'sqlite'  # never wipe a real database
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        user = User(username='joe', password_hash=passwords.hash('x'), role='USER')
        db.add_all([user, User(username='sara', password_hash=passwords.hash('x'), role='USER')])
        db.commit()
        token = create_token(user)
    return TestClient(app), {'Authorization': f'Bearer {token}'}


def png():
    out = io.BytesIO()
    Image.new('RGB', (8, 8), 'red').save(out, format='PNG')
    return out.getvalue()


def send(c, h, count=1, body='', data=None):
    files = [('images', (f'{i}.png', data or png(), 'image/png')) for i in range(count)]
    return c.post('/api/posts/compose/', data={'body': body}, files=files, headers=h)


def test_photo_post_is_shown_in_feed_and_needs_login(env):
    c, h = env
    r = send(c, h, count=2, body='look at this')
    assert r.status_code == 201, r.text
    images = c.get('/api/posts/', headers=h).json()[0]['images']
    assert len(images) == 2
    assert c.get(images[0]['url'], headers=h).headers['content-type'] == 'image/png'
    assert c.get(images[0]['url']).status_code in (401, 403)


def test_text_is_optional_with_a_photo(env):
    c, h = env
    assert send(c, h).status_code == 201


def test_rejects_too_many_and_non_images(env):
    c, h = env
    assert send(c, h, count=4).status_code == 400
    assert send(c, h, data=b'not an image').status_code == 400
    assert c.get('/api/posts/', headers=h).json() == []


def test_deleting_a_post_removes_its_files(env):
    c, h = env
    post = send(c, h).json()
    with SessionLocal() as db:
        key = db.query(PostImage).one().storage_key
    assert (folder() / key).is_file()
    assert c.delete(f"/api/posts/{post['id']}/", headers=h).status_code == 204
    assert not (folder() / key).exists()


def box(kind, payload):
    return (len(payload) + 8).to_bytes(4, 'big') + kind + payload


def mp4():
    secret = box(b'udta', b'+33.3152+044.3661/')
    return box(b'ftyp', b'isom0000') + box(b'moov', box(b'trak', secret) + secret) + box(b'mdat', b'frames')


def test_video_is_stored_without_location(env):
    c, h = env
    r = send(c, h, data=mp4())
    assert r.status_code == 201, r.text
    item = r.json()['images'][0]
    assert item['type'] == 'video'
    stored = c.get(item['url'], headers=h).content
    assert len(stored) == len(mp4()) and b'+33.3152' not in stored and b'udta' not in stored and b'frames' in stored


def test_only_one_video(env):
    c, h = env
    assert send(c, h, count=2, data=mp4()).status_code == 400


def test_gif_stays_animated(env):
    c, h = env
    out = io.BytesIO()
    frames = [Image.new('RGB', (8, 8), colour) for colour in ('red', 'blue')]
    frames[0].save(out, format='GIF', save_all=True, append_images=frames[1:], duration=100)
    r = send(c, h, data=out.getvalue())
    assert r.status_code == 201, r.text
    with Image.open(io.BytesIO(c.get(r.json()['images'][0]['url'], headers=h).content)) as gif:
        assert gif.format == 'GIF' and gif.n_frames == 2


def test_details_and_tagged_people(env):
    c, h = env
    with SessionLocal() as db:
        sara = db.query(User).filter_by(username='sara').one().id
    meta = {'location': 'Baghdad', 'feeling': 'safe', 'music': 'A song', 'sticker': '\U0001F6E1', 'people': [sara]}
    r = c.post('/api/posts/compose/', data={'body': 'hi', 'meta': json.dumps(meta)}, headers=h)
    assert r.status_code == 201, r.text
    post = c.get('/api/posts/', headers=h).json()[0]
    assert post['location'] == 'Baghdad' and post['feeling'] == 'safe' and post['people'][0]['username'] == 'sara'
    assert c.delete(f"/api/posts/{post['id']}/", headers=h).status_code == 204
    with SessionLocal() as db:
        assert db.query(PostExtra).count() == 0 and db.query(PostTag).count() == 0


def test_rejects_empty_and_unknown_person(env):
    c, h = env
    assert c.post('/api/posts/compose/', data={'body': '  '}, headers=h).status_code == 400
    assert c.post('/api/posts/compose/', data={'body': 'x', 'meta': '{"people": [999]}'}, headers=h).status_code == 400


def as_user(name, role='USER'):
    with SessionLocal() as db:
        user = db.query(User).filter_by(username=name).one()
        user.role = role
        db.commit()
        return {'Authorization': f'Bearer {create_token(user)}'}


def test_menu_actions(env):
    c, joe = env
    sara = as_user('sara')
    pid = c.post('/api/posts/', json={'body': 'first'}, headers=joe).json()['id']
    url = f'/api/posts/{pid}/'
    # edit: owner only
    assert c.patch(url, json={'body': 'second'}, headers=sara).status_code == 403
    assert c.patch(url, json={'body': 'second'}, headers=joe).json()['body'] == 'second'
    # save and the saved list
    assert c.get('/api/posts/?scope=saved', headers=sara).json() == []
    assert c.post(url + 'save/', headers=sara).json() == {'saved': True}
    assert c.post(url + 'save/', headers=sara).status_code == 200
    assert c.get('/api/posts/?scope=saved', headers=sara).json()[0]['saved_by_me'] is True
    # report: others only, visible to admins only
    assert c.post(url + 'report/', json={'reason': 'spam'}, headers=joe).status_code == 400
    assert c.post(url + 'report/', json={'reason': 'spam'}, headers=sara).status_code == 204
    assert c.get('/api/posts/', headers=joe).json()[0]['reports_count'] == 0
    assert c.get('/api/posts/', headers=as_user('joe', 'ADMIN')).json()[0]['reports_count'] == 1
    # hide: gone for that person only
    assert c.post(url + 'hide/', headers=sara).status_code == 204
    assert c.get('/api/posts/', headers=sara).json() == []
    assert len(c.get('/api/posts/', headers=joe).json()) == 1
    assert c.delete(url, headers=joe).status_code == 204
