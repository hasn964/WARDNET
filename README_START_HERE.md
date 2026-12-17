# WardNet — Windows Local Setup

FastAPI backend + PostgreSQL on Windows + React Native/Expo Android app.
The backend runs directly in your Python virtual environment. PostgreSQL runs as a Windows service.

## 1. Open the folder in VS Code

Use this folder as your new WardNet workspace. The API Python code and Android app are included.

## 2. Ensure PostgreSQL is installed and running on Windows

Open Windows Services (`services.msc`), find `postgresql-x64-17` (the service name may vary), and start it if necessary. You will need a PostgreSQL role, database, and password. The usual default role/database names are both `postgres`. If they do not exist, create them using your local PostgreSQL administration tool.

## 3. Configure the backend

In PowerShell, from this project's root:

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe setup_database.py
```

When prompted, enter `localhost` (default host), `5432` (default port), the PostgreSQL **username**, **database**, and your password. The helper generates `.env` including a random JWT secret. It does not create PostgreSQL roles/databases; it sets connection details.

```powershell
.\.venv\Scripts\python.exe -m app.check_db
.\.venv\Scripts\python.exe -m app.init_db
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

Swagger API: http://127.0.0.1:8000/docs

## 4. Start Android

Install Node.js LTS on Windows and Expo Go on Android. Connect PC and phone to same Wi-Fi. In a **second** terminal:

```powershell
cd mobile
npm install
npx expo start --lan
```

Scan Expo QR code. Find your PC Wi-Fi IPv4 address with `ipconfig`, then set the mobile app Server URL to `http://YOUR_PC_IPV4:8000`. The phone cannot use `localhost` to reach the computer. Permit inbound port 8000 only on your trusted Windows private LAN if needed.

## 5. Test the workflow

Use Swagger or the mobile app to register and log in, create a report, and view it. To promote an **existing test account** named `moderator`:

```powershell
.\.venv\Scripts\python.exe -m app.promote_admin moderator
```

Log back in as the admin to review reports, mark VERIFIED or REJECTED, and create official alerts from verified reports.

## Security reminders

Do not upload `.env`, do not reuse passwords/secrets disclosed in chats, and do not expose a local development server to the public internet. Use a restricted PostgreSQL account, HTTPS, and further hardening for production.
