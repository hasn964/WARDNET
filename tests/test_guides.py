"""Secure Your Apps API tests. Runs on a throwaway SQLite database and upload folder; PostgreSQL is not touched."""
import io
import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ['DATABASE_URL'] = f'sqlite:///{_tmp}/test.db'
os.environ['JWT_SECRET'] = 'x' * 40
os.environ['UPLOAD_DIR'] = f'{_tmp}/uploads'

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from PIL import Image  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.guides import seed_guides  # noqa: E402
from app.main import app  # noqa: E402
from app.models import AuditEvent, User  # noqa: E402
from app.security import create_token, passwords  # noqa: E402


@pytest.fixture()
def env():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        admin = User(username='boss', password_hash=passwords.hash('x'), role='ADMIN')
        user = User(username='joe', password_hash=passwords.hash('x'), role='USER')
        db.add_all([admin, user])
        db.commit()
        seed_guides(db)
        tokens = {'admin': create_token(admin), 'user': create_token(user)}
    c = TestClient(app)
    h = lambda who: {'Authorization': f'Bearer {tokens[who]}'}  # noqa: E731
    return c, h


def body(**over):
    d = {'name': 'WhatsApp', 'logo_url': None, 'is_active': True, 'sort_order': 1,
         'steps': [{'title': 'Turn on two-step verification', 'description': 'Settings > Account'},
                   {'title': 'Review linked devices'}]}
    d.update(over)
    return d


def png(size=(40, 40)):
    out = io.BytesIO()
    Image.new('RGBA', size, (0, 200, 90, 128)).save(out, 'PNG')
    return out.getvalue()


def test_seed_has_telegram_with_ordered_steps(env):
    c, h = env
    items = c.get('/api/guides/', headers=h('user')).json()['items']
    assert [i['name'] for i in items] == ['Telegram'] and items[0]['logo'] is None
    g = c.get(f"/api/guides/{items[0]['id']}/", headers=h('user')).json()
    assert [s['position'] for s in g['steps']] == [1, 2]
    assert 'two-step' in g['steps'][0]['title'].lower()


def test_login_required_for_users_and_admin_for_admin(env):
    c, h = env
    assert c.get('/api/guides/').status_code == 401
    assert c.post('/api/admin/guides/', json=body(), headers=h('user')).status_code == 403
    assert c.get('/api/admin/guides/', headers=h('user')).status_code == 403


def test_admin_create_edit_reorder_delete_and_audit(env):
    c, h = env
    r = c.post('/api/admin/guides/', json=body(), headers=h('admin'))
    assert r.status_code == 201
    gid = r.json()['id']
    assert [s['title'] for s in r.json()['steps']][0].startswith('Turn on')

    steps = list(reversed(r.json()['steps']))  # reorder + add one + drop description
    new = body(name='WhatsApp Business', steps=[{'title': s['title']} for s in steps] + [{'title': 'Third'}])
    r = c.put(f'/api/admin/guides/{gid}/', json=new, headers=h('admin'))
    assert r.status_code == 200
    assert [s['title'] for s in r.json()['steps']] == ['Review linked devices', 'Turn on two-step verification', 'Third']
    assert [s['position'] for s in r.json()['steps']] == [1, 2, 3]

    assert c.delete(f'/api/admin/guides/{gid}/', headers=h('admin')).status_code == 204
    assert c.get(f'/api/admin/guides/{gid}/', headers=h('admin')).status_code == 404
    with SessionLocal() as db:
        actions = [e.action for e in db.query(AuditEvent).order_by(AuditEvent.id)]
    assert actions == ['CREATE_GUIDE', 'UPDATE_GUIDE', 'DELETE_GUIDE']


def test_inactive_hidden_from_users_but_not_admin(env):
    c, h = env
    gid = c.post('/api/admin/guides/', json=body(is_active=False), headers=h('admin')).json()['id']
    assert 'WhatsApp' not in [i['name'] for i in c.get('/api/guides/', headers=h('user')).json()['items']]
    assert c.get(f'/api/guides/{gid}/', headers=h('user')).status_code == 404
    assert 'WhatsApp' in [i['name'] for i in c.get('/api/admin/guides/', headers=h('admin')).json()['items']]


@pytest.mark.parametrize('bad', [
    {'name': '   '}, {'steps': []}, {'steps': [{'title': '  '}]},
    {'logo_url': 'javascript:alert(1)'}, {'logo_url': 'ftp://x/y.png'}, {'steps': [{'title': 'a'}] * 31},
])
def test_validation_rejects_bad_input(env, bad):
    c, h = env
    assert c.post('/api/admin/guides/', json=body(**bad), headers=h('admin')).status_code == 422


def test_duplicate_name_is_rejected_case_insensitively(env):
    c, h = env
    assert c.post('/api/admin/guides/', json=body(name='telegram'), headers=h('admin')).status_code == 409


def test_logo_upload_serve_replace_by_url_and_remove(env):
    c, h = env
    gid = c.post('/api/admin/guides/', json=body(), headers=h('admin')).json()['id']
    r = c.post(f'/api/admin/guides/{gid}/logo/', files={'logo': ('l.png', png(), 'image/png')}, headers=h('admin'))
    assert r.status_code == 200 and r.json()['has_upload'] and r.json()['logo'].startswith(f'/api/guides/{gid}/logo/?v=')
    img = c.get(f'/api/guides/{gid}/logo/')  # public: no token
    assert img.status_code == 200 and img.headers['content-type'] == 'image/png'
    assert Image.open(io.BytesIO(img.content)).mode == 'RGBA'  # transparency kept

    r = c.put(f'/api/admin/guides/{gid}/', json=body(logo_url='https://example.com/a.png'), headers=h('admin'))
    assert r.json()['logo'] == 'https://example.com/a.png' and not r.json()['has_upload']
    assert c.get(f'/api/guides/{gid}/logo/').status_code == 404

    c.post(f'/api/admin/guides/{gid}/logo/', files={'logo': ('l.png', png(), 'image/png')}, headers=h('admin'))
    r = c.delete(f'/api/admin/guides/{gid}/logo/', headers=h('admin'))
    assert r.json()['logo'] is None and c.get(f'/api/guides/{gid}/logo/').status_code == 404


def test_logo_upload_rejects_non_images_and_oversize(env):
    c, h = env
    gid = c.post('/api/admin/guides/', json=body(), headers=h('admin')).json()['id']
    u = f'/api/admin/guides/{gid}/logo/'
    assert c.post(u, files={'logo': ('x.svg', b'<svg onload=alert(1)/>', 'image/svg+xml')}, headers=h('admin')).status_code == 400
    assert c.post(u, files={'logo': ('x.png', b'\x89PNG not really', 'image/png')}, headers=h('admin')).status_code == 400
    assert c.post(u, files={'logo': ('x.png', b'0' * (5 * 1024 * 1024 + 5), 'image/png')}, headers=h('admin')).status_code == 400
    assert c.post(u, files={'logo': ('x.png', png(), 'image/png')}, headers=h('user')).status_code == 403
