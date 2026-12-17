"""Run only from trusted terminal, NEVER exposed through the API."""
import sys
from sqlalchemy import select
from .database import SessionLocal
from .models import User

if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python -m app.promote_admin USERNAME')
    with SessionLocal.begin() as db:
        user = db.scalar(select(User).where(User.username == sys.argv[1]))
        if user is None:
            raise SystemExit('Username not found. Register first.')
        user.role = 'ADMIN'
    print('Admin role applied. Log in again.')
