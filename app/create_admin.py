"""Create (or promote) the admin account. Run only from a trusted terminal, NEVER via the API.

Usage:  python -m app.create_admin
Asks for a username, phone number and password; if the username already exists it is promoted to ADMIN.
"""
import getpass
from sqlalchemy import select
from .database import SessionLocal
from .models import User
from .security import passwords

if __name__ == '__main__':
    username = input('Admin username: ').strip()
    with SessionLocal.begin() as db:
        user = db.scalar(select(User).where(User.username == username))
        if user:
            user.role = 'ADMIN'
            print('Existing account promoted to ADMIN. Log in again.')
        else:
            phone = input('Admin phone number (e.g. +10000000000): ').strip()
            password = getpass.getpass('Admin password (12+ characters): ')
            if len(password) < 12:
                raise SystemExit('Password must be at least 12 characters.')
            db.add(User(username=username, phone=phone, role='ADMIN', password_hash=passwords.hash(password)))
            print('Admin account created.')
