"""Severity levels (Critical / High / Medium / Low / Informational) for reports and official alerts."""
import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ['DATABASE_URL'] = f'sqlite:///{_tmp}/sev.db'
os.environ['JWT_SECRET'] = 'x' * 40
os.environ['UPLOAD_DIR'] = f'{_tmp}/uploads'

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Report, User  # noqa: E402
from app.security import create_token, passwords  # noqa: E402
from app.severity import SEVERITIES, severity_from_heat  # noqa: E402

LEVELS = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFORMATIONAL']


@pytest.fixture()
def env():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        admin = User(username='boss', password_hash=passwords.hash('x'), role='ADMIN')
        user = User(username='joe', password_hash=passwords.hash('x'), role='USER')
        db.add_all([admin, user])
        db.commit()
        for i in range(8):
            db.add(Report(user_id=user.id, platform='Telegram', target=f'@scam{i}', target_normalized=f'@scam{i}',
                          scam_type='Phishing', description='x' * 30))
        db.commit()
        tokens = {'admin': create_token(admin), 'user': create_token(user)}
    return TestClient(app), (lambda who: {'Authorization': f'Bearer {tokens[who]}'})


def review(c, h, rid, **body):
    return c.patch(f'/api/admin/reports/{rid}/', json={'status': 'VERIFIED', 'reason': 'Checked the screenshots.', **body}, headers=h('admin'))


def test_levels_and_order():
    assert list(SEVERITIES) == LEVELS


@pytest.mark.parametrize('heat,level', [(None, None), (0, None), (1, 'LOW'), (3, 'LOW'), (4, 'MEDIUM'), (6, 'MEDIUM'),
                                        (7, 'HIGH'), (8, 'HIGH'), (9, 'CRITICAL'), (10, 'CRITICAL')])
def test_legacy_heat_maps_to_levels(heat, level):
    assert severity_from_heat(heat) == level


@pytest.mark.parametrize('level', LEVELS)
def test_verify_saves_each_level_and_shows_it_everywhere(env, level):
    c, h = env
    r = review(c, h, 1, severity=level)
    assert r.status_code == 200 and r.json()['severity'] == level
    assert 'heat' not in r.json()
    feed = c.get('/api/feed/', headers=h('user')).json()
    assert [i['severity'] for i in feed] == [level] and 'heat' not in feed[0]
    mine = c.get('/api/reports/me/', headers=h('user')).json()
    assert [i['severity'] for i in mine if i['status'] == 'VERIFIED'] == [level]
    assert [i['severity'] for i in mine if i['status'] == 'PENDING'] == [None] * 7


def test_verify_requires_a_valid_severity(env):
    c, h = env
    assert review(c, h, 1).status_code == 422                      # missing
    assert review(c, h, 1, severity='EXTREME').status_code == 422  # unknown level
    assert review(c, h, 1, severity='high').status_code == 422     # exact value only
    assert review(c, h, 1, heat=9).status_code == 422              # the old field no longer counts
    assert c.patch('/api/admin/reports/1/', json={'status': 'REJECTED', 'reason': 'Not enough evidence here.'},
                   headers=h('admin')).json()['severity'] is None  # rejecting needs no level


def test_old_rows_with_only_heat_still_show_a_level(env):
    c, h = env
    with SessionLocal() as db:
        r = db.get(Report, 1)
        r.status, r.heat, r.severity = 'VERIFIED', 8, None
        db.commit()
    assert c.get('/api/feed/', headers=h('user')).json()[0]['severity'] == 'HIGH'


@pytest.mark.parametrize('level', LEVELS)
def test_alert_accepts_every_level(env, level):
    c, h = env
    assert review(c, h, 1, severity='HIGH').status_code == 200
    r = c.post('/api/admin/alerts/', headers=h('admin'), json={
        'title': 'Fake support accounts', 'description': 'Several verified reports match.', 'threat_level': level, 'report_ids': [1]})
    assert r.status_code in (200, 201), r.text
    assert r.json()['threat_level'] == level
    assert [a['threat_level'] for a in c.get('/api/alerts/').json()] == [level]


def test_alert_rejects_unknown_level(env):
    c, h = env
    review(c, h, 1, severity='LOW')
    r = c.post('/api/admin/alerts/', headers=h('admin'), json={
        'title': 'Fake support accounts', 'description': 'Several verified reports match.', 'threat_level': 'SEVERE', 'report_ids': [1]})
    assert r.status_code == 422
