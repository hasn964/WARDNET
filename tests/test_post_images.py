"""Pictures on member posts: upload, listing, serving (signed-in only) and cleanup on delete."""
import io
import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ['DATABASE_URL'] = f'sqlite:///{_tmp}/pimg.db'
os.environ['JWT_SECRET'] = 'x' * 40
os.environ['UPLOAD_DIR'] = f'{_tmp}/uploads'

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.files import folder  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402
from app.security import create_token, passwords  # noqa: E402


def png(color=(200, 30, 30), size=(40, 30)) -> bytes:
    out = io.BytesIO()
    Image.new('RGB', size, color).save(out, format='PNG')
    return out.getvalue()


@pytest.fixture()
def env():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        a = User(username='ann', password_hash=passwords.hash('x'), role='USER')
        b = User(username='bob', password_hash=passwords.hash('x'), role='USER')
        db.add_all([a, b])
        db.commit()
        tokens = {'ann': create_token(a), 'bob': create_token(b)}
    return TestClient(app), (lambda who: {'Authorization': f'Bearer {tokens[who]}'})


def post_media(c, h, who='ann', body='hello', n=1, **kw):
    files = [('images', (f'p{i}.png', png(), 'image/png')) for i in range(n)]
    return c.post('/api/posts/media/', data={'body': body}, files=files or None, headers=h(who), **kw)


def test_post_with_images_roundtrip(env):
    c, h = env
    r = post_media(c, h, n=2)
    assert r.status_code == 201, r.text
    post = r.json()
    assert post['body'] == 'hello' and len(post['images']) == 2
    img = c.get(post['images'][0]['url'], headers=h('bob'))   # another signed-in member can see it
    assert img.status_code == 200 and img.headers['content-type'] == 'image/png'
    feed = c.get('/api/posts/', headers=h('bob')).json()
    assert [len(p['images']) for p in feed] == [2]


def test_images_need_login(env):
    c, h = env
    url = post_media(c, h).json()['images'][0]['url']
    assert c.get(url).status_code in (401, 403)


def test_image_only_post_and_text_only_post(env):
    c, h = env
    assert post_media(c, h, body='', n=1).status_code == 201          # picture without text is fine
    assert post_media(c, h, body='', n=0).status_code in (400, 422)   # nothing at all is not
    plain = c.post('/api/posts/', json={'body': 'just text'}, headers=h('ann')).json()
    assert plain['images'] == []                                       # old JSON endpoint still works


def test_limit_and_bad_files(env):
    c, h = env
    assert post_media(c, h, n=5).status_code == 400
    bad = c.post('/api/posts/media/', data={'body': 'x'}, files=[('images', ('a.png', b'not an image', 'image/png'))], headers=h('ann'))
    assert bad.status_code == 400
    assert c.get('/api/posts/', headers=h('ann')).json() == []        # failed uploads leave no post behind


def test_wrong_post_id_and_delete_removes_files(env):
    c, h = env
    before = len(list(folder().glob('*.png')))
    post = post_media(c, h).json()
    im = post['images'][0]
    assert c.get(f"/api/posts/{post['id'] + 99}/images/{im['id']}/", headers=h('bob')).status_code == 404
    assert len(list(folder().glob('*.png'))) == before + 1
    assert c.delete(f"/api/posts/{post['id']}/", headers=h('bob')).status_code == 403
    assert c.delete(f"/api/posts/{post['id']}/", headers=h('ann')).status_code == 204
    assert len(list(folder().glob('*.png'))) == before   # the file is removed with the post


def test_large_photo_accepted_for_posts(env):
    c, h = env
    big = io.BytesIO()
    Image.effect_noise((1800, 1800), 90).convert('RGB').save(big, format='PNG')   # incompressible noise, > 5 MB
    assert len(big.getvalue()) > 5 * 1024 * 1024
    r = c.post('/api/posts/media/', data={'body': 'big'}, files=[('images', ('big.png', big.getvalue(), 'image/png'))], headers=h('ann'))
    assert r.status_code == 201, r.text
