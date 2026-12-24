"""One-time prototype schema initializer. For schema changes, use Alembic migrations."""
from .database import Base, engine
from . import models  # noqa: F401
from .severity import SEVERITY_SQL_LIST

if __name__ == '__main__':
    Base.metadata.create_all(bind=engine)
    from sqlalchemy import text
    with engine.begin() as conn:  # add columns introduced after the first release
        conn.execute(text('ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30)'))
        conn.execute(text('ALTER TABLE reports ADD COLUMN IF NOT EXISTS heat INTEGER'))
        # severity levels replace the old 1-10 heat value (heat is kept, severity is mapped from it)
        conn.execute(text('ALTER TABLE reports ADD COLUMN IF NOT EXISTS severity VARCHAR(15)'))
        conn.execute(text("""UPDATE reports SET severity = CASE WHEN heat >= 9 THEN 'CRITICAL' WHEN heat >= 7 THEN 'HIGH'
                            WHEN heat >= 4 THEN 'MEDIUM' ELSE 'LOW' END WHERE heat IS NOT NULL AND severity IS NULL"""))
        # official alerts already use LOW..CRITICAL; allow INFORMATIONAL too
        conn.execute(text('ALTER TABLE official_alerts ALTER COLUMN threat_level TYPE VARCHAR(15)'))
        conn.execute(text('ALTER TABLE official_alerts DROP CONSTRAINT IF EXISTS alert_level_allowed'))
        conn.execute(text(f'ALTER TABLE official_alerts ADD CONSTRAINT alert_level_allowed CHECK (threat_level IN ({SEVERITY_SQL_LIST}))'))
        # email is no longer required or unique (people can own many emails); phone numbers are unique
        conn.execute(text('ALTER TABLE users ALTER COLUMN email DROP NOT NULL'))
        conn.execute(text('ALTER TABLE users DROP CONSTRAINT IF EXISTS users_email_key'))
        conn.execute(text('DROP INDEX IF EXISTS ix_users_email'))
    try:
        with engine.begin() as conn:
            conn.execute(text('CREATE UNIQUE INDEX IF NOT EXISTS ix_users_phone_unique ON users (phone)'))
    except Exception as exc:  # existing duplicate phone numbers must be fixed first
        print('Could not make phone unique (duplicates exist?):', exc)
    # every existing official alert also gets an OFFICIAL feed post
    from sqlalchemy import select
    from .database import SessionLocal
    from .models import OfficialAlert, Post
    with SessionLocal.begin() as db:
        have = set(db.scalars(select(Post.alert_id).where(Post.alert_id.is_not(None))))
        for a in db.scalars(select(OfficialAlert)):
            if a.id not in have:
                db.add(Post(user_id=a.created_by, kind='OFFICIAL', alert_id=a.id, body=a.description, created_at=a.created_at))
    from .guides import seed_guides
    with SessionLocal() as db:
        seed_guides(db)  # one example guide (Telegram) on first run
    print('WardNet PostgreSQL tables are ready.')
