# Remote development for WardNet

How two people in different houses run and test the same app. Versions this was set up with: Expo SDK 58, npm, Node 24, FastAPI backend.

## Quick start

On the computer that hosts the session (`mobile` folder):

| You want | Run |
| --- | --- |
| Phones on the same Wi-Fi (app + backend) | `npm run dev:lan` |
| Private network over the internet (app + backend) | `npm run dev:tailscale` |
| Public internet tunnel (app only, see [section 11](#11-connect-to-the-backend-remotely)) | `npm run start:tunnel` |

## 1. How Expo networking works

Your computer runs two servers:

- **Metro** (port 8081) turns the JavaScript into an app bundle. Expo Go downloads it from your computer and keeps a connection open for live updates.
- **The WardNet API** (FastAPI, port 8000) handles login, the feed, reports and uploads.

The QR code is only an address, such as `exp://192.168.1.20:8081`. A phone can use it only if it can reach that address. **Metro and the API are separate:** making one reachable does not make the other reachable.

## 2. LAN, Tunnel and Tailscale

| | LAN | Tunnel (ngrok) | Tailscale |
| --- | --- | --- | --- |
| Where the phone can be | Same Wi-Fi | Anywhere | Anywhere, with Tailscale on |
| Who can reach your server | People on your Wi-Fi | Anyone who has the link | Only devices you allow |
| Speed | Fastest | Slowest | Usually close to direct |
| Carries the backend too | Yes | **No** | Yes |

**Recommended daily setup: Tailscale.**

## 3. Required software

- Node.js 20.19 or newer, and npm
- Python 3.11 or newer and PostgreSQL (only on the computer that runs the backend)
- Git
- Expo Go on each phone, plus a free Expo account
- [Tailscale](https://tailscale.com/download) on every computer and phone (Tailscale mode)
- `cloudflared` (only for a public backend tunnel)

`@expo/ngrok` is already a project dev dependency; `npm install` installs it.

## 4. First-time installation

```powershell
git clone https://github.com/hasn964/WARDNET.git
```

```powershell
cd WARDNET/mobile
```

```powershell
npm install
```

```powershell
npx expo login
```

Only on the backend computer, from the project's top folder (see `README_START_HERE.md` for the database):

```powershell
py -m venv .venv
```

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

```powershell
.\.venv\Scripts\python.exe setup_database.py
```

```powershell
.\.venv\Scripts\python.exe -m app.init_db
```

On macOS or Linux use `python3 -m venv .venv` and `.venv/bin/python`.

## 5. Windows PowerShell commands

Run these inside `mobile`:

| Command | What it does |
| --- | --- |
| `npm run start` | Normal Expo start |
| `npm run start:lan` | Local network |
| `npm run start:tunnel` | Internet, through ngrok |
| `npm run start:tailscale` | Through Tailscale |
| `npm run start:clear` | Normal start with an empty Metro cache |
| `npm run dev:lan` | Backend and app together, LAN |
| `npm run dev:tailscale` | Backend and app together, Tailscale |
| `npm run backend` | Backend only (LAN) |
| `npm run backend:tunnel` | Public HTTPS address for the backend |
| `npm run test:scripts` | Tests for the start scripts |

Add Expo options after `--`, for example `npm run start:tailscale -- --clear`. Add `--dry-run` to see the detected addresses without starting anything.

## 6. Your computer (the host)

1. Start PostgreSQL.
2. `cd mobile`, then `npm run dev:tailscale`.
3. Check the banner: mode, dev server address, backend address. A "Backend check: OK" line follows a few seconds later.
4. Scan the QR code with your phone.

If a dev server or backend is already running in another window, stop it first with Ctrl+C.

## 7. Your friend's computer

Your friend has two choices.

**A. Only test.** No computer needed: you send them the link (section 10).

**B. Write code and run their own copy.**

1. Do the first-time installation (skip the backend steps).
2. Create `mobile/.env.local` with the address of **your** backend:

   ```
   EXPO_PUBLIC_API_URL=http://YOUR_TAILSCALE_IP:8000
   ```

3. You run `npm run dev:tailscale` (or `npm run backend`). They run `npm run start:tailscale` and scan **their own** QR code.

Both of you then use the same database, and each sees their own code changes.

## 8. Android phones

1. Install **Expo Go** from Google Play. It must support SDK 58.
2. Sign in with your own Expo account.
3. For Tailscale mode: install Tailscale, sign in, switch it on.
4. In Expo Go tap "Scan QR code", or "Enter URL manually" and paste the `exp://` address.

The **Permission Checker** screen uses custom native Android code, which Expo Go does not contain. To test it, use a development build (below).

## 9. iPhones

Read this before choosing how your friend connects:

- **Expo Go on an iPhone opens a project only if Expo Go and the computer running Metro are signed in to the same Expo account** ([Expo's explanation](https://docs.expo.dev/troubleshooting/expo-go-sign-in-required/)). **Do not share your password.** So a friend with an iPhone should either run their own copy (section 7, choice B) with their own account, or use a development build.
- Expo announced that the SDK 58 Expo Go would reach the stores after the SDK release. If the App Store version says your project is incompatible, see [the SDK 58 notes](https://expo.dev/changelog/sdk-58).
- Turn on Tailscale for Tailscale mode, and allow Expo Go to use the "Local Network" when iOS asks.
- The Permission Checker is Android only.

### Development build (optional)

A development build is your own version of Expo Go. It needs no account sharing.

```powershell
npx expo install expo-dev-client
```

```powershell
npx eas-cli@latest build --profile development --platform android
```

Install the APK from the link EAS gives, then start with `npm run start:tailscale -- --dev-client`. After installing `expo-dev-client`, use `-- --go` when you want Expo Go again. Building for a real iPhone needs a paid Apple Developer account.

## 10. Share and scan the QR code

- Send your friend a screenshot of the QR code, or better, the `exp://...` address from the banner. In tunnel mode, copy the address Expo shows under the QR code.
- The link works only while your server is running. Tailscale and LAN addresses can change if the network changes.
- In tunnel mode anyone with the link can download the app code, so send it privately.
- Several phones can connect to the same server at once.

## 11. Connect to the backend remotely

The start scripts choose the backend address like this:

1. `EXPO_PUBLIC_API_URL` from your terminal or `mobile/.env.local`, if set (always wins).
2. Otherwise your LAN or Tailscale IP with port 8000.
3. In tunnel mode there is no automatic address.

**Remove the line from `.env.local` when you switch back to automatic detection.**

**Tailscale (recommended):** `npm run dev:tailscale`. The API then listens only on your Tailscale address. Nothing is public.

**Public backend tunnel** (only if you cannot use Tailscale):

1. In the top-level `.env` set `OTP_DEV_MODE=false`. With it on, anyone could register using the code `123456`, so the script refuses to run. New sign-ups then need Twilio to be configured; existing accounts still log in.
2. Install once: `winget install --id Cloudflare.cloudflared`
3. Terminal 1: `npm run backend`
4. Terminal 2: `npm run backend:tunnel`, and copy the line it prints into `mobile/.env.local`.
5. Terminal 3: `npm run start:tunnel`
6. Press Ctrl+C in terminal 2 when you finish.

While it runs, anyone with the address can reach the API, including its `/docs` page. Login is still required for private data, but there is no login rate limit. The address changes every time.

**Production builds** must use a real HTTPS address. Set `EXPO_PUBLIC_API_URL` in the build's environment (for example EAS environment variables). There is no longer a hardcoded LAN address in the app, so an APK built without this setting will not find your server by itself. Do not ship a development address.

The database stays on `localhost`. Never expose port 5432.

## 12. How Fast Refresh works

Metro watches the files **on the computer that is running it**. When you save, it pushes the changed code to every connected phone.

So a friend editing on their own laptop does **not** change what your server sends. Choose one:

- **VS Code Live Share:** you host, your friend edits your files remotely, and everyone on your server sees changes at once. Best for working together live.
- **Git:** each runs their own server and pulls the other's commits.

Changes to native code, `app.json` plugins or native packages need a new build, not Fast Refresh. After changing `.env.local`, restart with `-- --clear`.

## 13. Switch between modes

Press Ctrl+C, then run another command. On the phone, open the new link or scan the new QR code.

## 14. Stop remote connections

- Ctrl+C stops Metro, the ngrok tunnel and a backend started by `dev:*`.
- Ctrl+C in the `backend:tunnel` window closes the public backend address.
- Switch Tailscale off in its app when you do not need it, and remove your friend in the Tailscale admin console when the project ends.

## Setting up Tailscale

1. **You:** install Tailscale on your computer and phone and sign in with your own account.
2. **Invite your friend:** in the [admin console](https://login.tailscale.com/admin/users), use "Invite external users". They sign in with **their own** account. No passwords are shared. The free personal plan is for non-commercial use and covers several users; check [current limits](https://tailscale.com/pricing).
3. **Friend:** accept the invite, then install and connect Tailscale on their computer and phone, choosing your network.
4. **Restrict access** (admin console, "Access controls"). The default policy lets every member reach everything. This replaces it so that each person reaches their own devices, and your friend additionally reaches only ports 8081 and 8000 on your computer. Change the address and email:

   ```json
   {
     "grants": [
       { "src": ["autogroup:member"], "dst": ["autogroup:self"], "ip": ["*"] },
       { "src": ["friend@example.com"], "dst": ["100.101.102.103"], "ip": ["tcp:8081", "tcp:8000"] }
     ]
   }
   ```

   Keep a copy of the old policy first. If you use other Tailscale machines (subnet routers, servers with tags), add rules for them too.
5. **Windows Firewall:** if phones cannot connect, allow only Tailscale addresses to the two ports. Run PowerShell as administrator. Do not turn the firewall off.

   ```powershell
   New-NetFirewallRule -DisplayName "WardNet dev (Tailscale)" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 8081,8000 -RemoteAddress 100.64.0.0/10
   ```

Sharing just your one machine ([node sharing](https://tailscale.com/docs/features/sharing)) is an alternative to inviting; with it your friend may need your machine's full `name.tailnet.ts.net` name instead of the IP.

## 15. Common errors

| Problem | Fix |
| --- | --- |
| `Tailscale is not connected` / `not installed` | Open the Tailscale app, sign in, connect. |
| Phone: "Could not connect" or endless loading | Same Wi-Fi (LAN) or Tailscale on (Tailscale). Check the firewall rule. In the phone's browser open `http://ADDRESS:8081/status`; it should say `packager-status:running`. |
| App opens but cannot log in | The backend is separate. In the phone's browser open `http://ADDRESS:8000/health`. |
| Wrong backend address | Check `mobile/.env.local`, then restart with `-- --clear`. |
| LAN shows a strange IP | A VPN (for example Cloudflare WARP) or virtual adapter is in the way. Turn it off, or use Tailscale mode. |
| `port 8081` already in use | Stop the other dev server with Ctrl+C. |
| Tunnel fails or times out | ngrok may be busy: retry, or check [status.ngrok.com](https://status.ngrok.com). |
| `--tunnel` alone does not open on the phone | SDK 58's plain `--tunnel` uses Expo's new tunnel, which answered with a redirect when tested here. Use `npm run start:tunnel` (ngrok). |
| iPhone: "need to be signed in" | See section 9. |
| "Project is incompatible with this version of Expo Go" | Expo Go and the SDK differ. See section 9. |

## 16. Security

- Never commit `.env` or `.env.local`. Both are ignored by Git.
- Never put secrets in `EXPO_PUBLIC_` variables; they are readable inside the app.
- Keep `OTP_DEV_MODE=true` only for LAN or Tailscale with people you trust.
- LAN and Tailscale modes use plain `http`. Tailscale encrypts the traffic between devices; public Wi-Fi in LAN mode does not.
- Metro has no password. In LAN and Tailscale modes it listens on all adapters, so avoid untrusted Wi-Fi.
- No router port forwarding is needed.

## 17. Network diagram

```mermaid
flowchart LR
  subgraph You["Your computer"]
    M["Metro :8081"]
    A["FastAPI :8000"]
    D[("PostgreSQL :5432<br/>localhost only")]
    A --> D
  end
  P1["Your phone"]
  P2["Friend's phone"]
  F["Friend's computer<br/>own Metro :8081"]
  P1 -- "Wi-Fi or Tailscale" --> M
  P1 --> A
  P2 -- "Tailscale" --> M
  P2 -- "Tailscale" --> A
  P2 -. "or their own code" .-> F
  P2 -. "tunnel mode" .-> N["ngrok"] -.-> M
```

## 18. Working on the same Git repository

1. Commit and push before the other person starts: they only receive what is pushed.
2. One branch per task: `git switch -c feature/my-task`.
3. Start of the day: `git pull`, then `npm install` if `package.json` changed.
4. Open a pull request and let the other person look before merging into `main`.
5. Never commit `.env` files, `private_uploads` or APK files.
