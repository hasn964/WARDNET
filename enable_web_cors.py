"""Add local-development CORS to your existing WardNet app/main.py.
Run once from the folder containing app/main.py. No database changes.
"""
from pathlib import Path
p = Path('app/main.py')
if not p.exists():
    raise SystemExit('Run from WardNet project root (app/main.py not found).')
s = p.read_text(encoding='utf-8')
marker = '# WardNet local Expo web CORS'
if marker in s:
    print('CORS already installed; nothing changed.')
else:
    before = 'from fastapi import Depends, FastAPI'
    if before not in s:
        raise SystemExit('Could not find expected FastAPI import; edit CORS manually.')
    s = s.replace(before, 'from fastapi.middleware.cors import CORSMiddleware\n'+before, 1)
    app_decl = "app = FastAPI("
    start = s.find(app_decl)
    if start < 0:
        raise SystemExit('FastAPI app constructor not found; edit CORS manually.')
    # Insert middleware immediately before first route, preserving app constructor.
    insertion = """# WardNet local Expo web CORS
# Development only. Narrow allowed origins for production.
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r'^http://(localhost|127\\.0\\.0\\.1|192\\.168\\.\\d{1,3}\\.\\d{1,3}|10\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3})(:\\d+)?$',
    allow_credentials=False,
    allow_methods=['GET', 'POST', 'PATCH', 'OPTIONS'],
    allow_headers=['Authorization', 'Content-Type', 'Accept'],
)

"""
    route = s.find("@app.get('/health')")
    if route < 0:
        raise SystemExit('Health route not found; edit CORS manually.')
    s = s[:route] + insertion + s[route:]
    backup = p.with_suffix('.py.pre-web-backup')
    backup.write_text(p.read_text(encoding='utf-8'), encoding='utf-8')
    p.write_text(s,encoding='utf-8')
    print('CORS added; backed up old main.py to',backup)
