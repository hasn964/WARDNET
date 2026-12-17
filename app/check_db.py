"""Quick database connection test without printing DB credentials."""
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from .database import engine

if __name__ == '__main__':
    try:
        with engine.connect() as conn:
            result = conn.execute(text('SELECT current_database(), current_user, version()'))
            db_name, db_user, version = result.one()
            print(f'Connected to PostgreSQL database: {db_name}')
            print(f'Authenticated DB user: {db_user}')
            print(f'Database engine: {version.split(",")[0]}')
    except SQLAlchemyError as exc:
        raise SystemExit(f'Connection failed: {exc.__class__.__name__}. Check PostgreSQL service, DATABASE_URL, and credentials.')
