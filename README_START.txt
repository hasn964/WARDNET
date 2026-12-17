WardNet Instagram-style Expo app — ANDROID + WEB
================================================
This package contains a new mobile/App.js, mobile/src/api.js, mobile/src/styles.js,
mobile/app.json, and a reference package.example.json. It uses your EXISTING FastAPI + PostgreSQL.
It does NOT include your backend, database or real community-post features.

1. BACK UP your existing wardnet/mobile directory before replacing files.
2. Copy App.js, app.json, src/api.js and src/styles.js into wardnet/mobile/.
   KEEP your existing package.json and package-lock.json. The provided package.example.json
   is reference-only and should not replace your existing package.json.
3. In PowerShell, cd wardnet/mobile and run:
      npx expo install react react-native react-dom react-native-web @expo/metro-runtime expo-file-system expo-image-picker expo-secure-store react-native-safe-area-context
      npx expo install --fix
      npx expo-doctor@latest
   NOTE: Expo SDK 58 was used in this project conversation; versions must match YOUR installed Expo Go.
4. To allow API requests from a browser, copy enable_web_cors.py to wardnet/ and run:
      cd wardnet
      python enable_web_cors.py
   Restart the API:
      python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
5. In a second terminal:
      cd wardnet/mobile
      npx expo start --clear --lan
   Press w to open browser, or scan QR with Android Expo Go.
   Alternatively: npx expo start --web
6. Browser API address on backend computer: http://127.0.0.1:8000
   Android LAN API address: http://192.168.0.100:8000
   You can change it in the sign-in screen or Profile.
7. Sign in with your existing WardNet account. Admin role shows Admin navigation.

Features: Instagram-inspired feed layout, verified alert cards, private report cards,
photo evidence upload (Expo SDK 58 file API), search, account and admin queue/decisions,
alert publication. Private evidence images load with bearer authentication on both web
and Android. No third-party hosted images. Admin security is enforced by FastAPI.

For production, serve browser frontend over HTTPS with fixed allowed CORS origins,
limit public exposure of FastAPI, and configure HTTPS API URLs.
