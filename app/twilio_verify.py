"""Thin client for the Twilio Verify v2 REST API (no SDK needed).

Start:  POST /v2/Services/{VA...}/Verifications       To, Channel(sms|call|whatsapp)   -> status "pending"
Check:  POST /v2/Services/{VA...}/VerificationCheck   To, Code                         -> status "approved"
Twilio generates, delivers, expires (10 min) and rate-limits the codes; we never see or store them.
"""
import base64
import json
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from fastapi import HTTPException 

from .config import settings

CHANNELS = ('sms', 'call', 'whatsapp')
BASE = 'https://verify.twilio.com/v2/Services/'

# Our own throttle in front of Twilio (per phone): 30 s between sends, 5 sends per hour.
_sends: dict[str, list[float]] = {}
_lock = threading.Lock()


def _throttle(phone: str):
    now = time.time()
    with _lock:
        recent = [t for t in _sends.get(phone, []) if now - t < 3600]
        if recent and now - recent[-1] < 30:
            raise HTTPException(429, f'Please wait {int(30 - (now - recent[-1])) + 1} seconds before requesting another code')
        if len(recent) >= 5:
            raise HTTPException(429, 'Too many codes requested for this number. Try again in an hour.')
        recent.append(now)
        _sends[phone] = recent


def _post(path: str, form: dict) -> dict:
    auth = base64.b64encode(f'{settings.TWILIO_ACCOUNT_SID}:{settings.TWILIO_AUTH_TOKEN}'.encode()).decode()
    req = urllib.request.Request(
        BASE + settings.TWILIO_VERIFY_SERVICE_SID + path,
        data=urllib.parse.urlencode(form).encode(),
        headers={'Authorization': f'Basic {auth}', 'Content-Type': 'application/x-www-form-urlencoded'},
        method='POST',
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            return json.loads(res.read())
    except urllib.error.HTTPError as e:
        try:
            body = json.loads(e.read())
        except Exception:
            body = {}
        code = body.get('code')
        if code == 60203 or e.code == 429:
            raise HTTPException(429, 'Too many attempts. Please try again later.')
        if code == 60200:
            raise HTTPException(400, 'Invalid phone number')
        if code == 60205:
            raise HTTPException(400, 'This number cannot receive SMS. Try a call instead.')
        if e.code == 404:  # code expired, already used, or too many wrong attempts
            raise HTTPException(400, 'Code expired. Request a new one.')
        raise HTTPException(502, 'Verification service error')
    except (urllib.error.URLError, TimeoutError):
        raise HTTPException(502, 'Verification service unreachable')


def _require_enabled():
    if not (settings.OTP_DEV_MODE or settings.twilio_ready):
        raise HTTPException(503, 'Phone verification is not configured on this server')


def start_verification(phone: str, channel: str) -> dict:
    """phone must be E.164 (+9647701234567)."""
    _require_enabled()
    if channel not in CHANNELS:
        raise HTTPException(400, 'Unknown channel')
    _throttle(phone)
    if settings.OTP_DEV_MODE:
        return {'status': 'pending', 'channel': channel, 'dev': True}
    res = _post('/Verifications', {'To': phone, 'Channel': channel})
    return {'status': res.get('status', 'pending'), 'channel': channel, 'dev': False}


def check_verification(phone: str, code: str) -> bool:
    _require_enabled()
    if settings.OTP_DEV_MODE:
        return code == settings.DEV_OTP_CODE
    res = _post('/VerificationCheck', {'To': phone, 'Code': code})
    return res.get('status') == 'approved'
