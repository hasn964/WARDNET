"""Configure the existing Windows PostgreSQL service. Does not modify your database."""
from pathlib import Path
from urllib.parse import quote
import getpass
import secrets

path = Path(__file__).resolve().parent / '.env'
print('WardNet PostgreSQL setup (Windows PostgreSQL)')
if path.exists():
    overwrite = input('.env already exists. Replace it? [y/N]: ').strip().lower()
    if overwrite != 'y':
        print('Existing .env kept. No changes made.')
        raise SystemExit(0)
host = input('PostgreSQL host [localhost]: ').strip() or 'localhost'
port_text = input('PostgreSQL port [5432]: ').strip() or '5432'
if not port_text.isdigit() or not (1 <= int(port_text) <= 65535):
    raise SystemExit('Invalid port')
user = input('PostgreSQL username [postgres]: ').strip() or 'postgres'
database = input('Database name [postgres]: ').strip() or 'postgres'
password = getpass.getpass('PostgreSQL password (hidden): ')
if not password:
    raise SystemExit('Password cannot be empty')
url = 'postgresql+psycopg://' + quote(user, safe='') + ':' + quote(password, safe='') + '@' + host + ':' + port_text + '/' + quote(database, safe='')
secret = secrets.token_urlsafe(48)
path.write_text('DATABASE_URL=' + url + '\nJWT_SECRET=' + secret + '\nTOKEN_MINUTES=60\nUPLOAD_DIR=./private_uploads\n', encoding='utf-8')
print('Created .env with a random JWT secret. Keep this file private.')
print('Next: python -m app.check_db')
