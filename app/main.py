
"""WardNet API: reporting and moderation backend."""

from datetime import timedelta
from typing import Annotated

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Query,
    UploadFile,
)

from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from .database import get_db
from .social import router as social_router, create_official_post
from .report_social import router as report_social_router, engagement
from .guides import router as guides_router
from .severity import severity_of
from .twilio_verify import start_verification, check_verification
from .files import folder, save_evidence, delete_evidence

from .models import (
    User,
    Report,
    Evidence,
    OfficialAlert,
    AlertReport,
    AuditEvent,
    utcnow,
)

from .priority import (
    normalize_target,
    priority_for,
    group_counts,
)

from .schemas import (
    RegisterIn,
    LoginIn,
    PhoneStartIn,
    PhoneCheckIn,
    ReviewIn,
    AlertIn,
    AlertStatusIn,
)

from .security import (
    passwords,
    create_token,
    create_phone_token,
    check_phone_token,
    current_user,
    admin_user,
)


# ==========================================
# FASTAPI APPLICATION
# ==========================================

app = FastAPI(
    title="WardNet API",
    version="1.0.0",
    description=(
        "Private reports, administrative "
        "verification and official alerts"
    ),
)


# ==========================================
# CORS - WEBSITE AND MOBILE
# ==========================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8081",
        "http://127.0.0.1:8081",
        "http://192.168.0.100:8081",
    ],
    # Development: any port on localhost, a private home/office network or Tailscale (100.64.0.0/10)
    allow_origin_regex=(
        r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+"
        r"|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+)(:\d+)?$"
    ),
    allow_credentials=False,
    allow_methods=[
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS",
    ],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "Accept",
    ],
)


app.include_router(social_router)
app.include_router(report_social_router)
app.include_router(guides_router)


# ==========================================
# HEALTH CHECK
# ==========================================

@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "WardNet",
    }


# ==========================================
# AUTHENTICATION HELPERS
# ==========================================

def normalize_phone(value: str) -> str:
    """Keep digits and a leading +, so the same number cannot be registered in different formats."""
    value = value.strip()
    digits = "".join(ch for ch in value if ch.isdigit())
    return ("+" if value.startswith("+") else "") + digits


def public_user(user: User):
    return {
        "id": user.id,
        "username": user.username,
        "phone": user.phone,
        "role": user.role,
    }


def auth_result(user: User):
    return {
        "access_token": create_token(user),
        "token_type": "bearer",
        "user": public_user(user),
    }


# ==========================================
# PHONE VERIFICATION (Twilio Verify)
# ==========================================

@app.post("/api/auth/phone/start/")
def phone_start(data: PhoneStartIn):
    """Send a one-time code by SMS, voice call or WhatsApp."""
    return start_verification(normalize_phone(data.phone), data.channel)


@app.post("/api/auth/phone/check/")
def phone_check(data: PhoneCheckIn):
    """Check the code; on success return a short-lived token that register accepts for this phone."""
    phone = normalize_phone(data.phone)
    if not check_verification(phone, data.code):
        raise HTTPException(
            status_code=400,
            detail="Incorrect code",
        )
    return {"verified": True, "phone_token": create_phone_token(phone)}


# ==========================================
# REGISTER
# ==========================================

@app.post(
    "/api/auth/register/",
    status_code=201,
)
def register(
    data: RegisterIn,
    db: Session = Depends(get_db),
):
    username = data.username.strip()
    phone = normalize_phone(data.phone)

    if not check_phone_token(data.phone_token, phone):
        raise HTTPException(
            status_code=403,
            detail="Phone number not verified",
        )

    user = User(
        username=username,
        phone=phone,
        password_hash=passwords.hash(
            data.password
        ),
    )

    db.add(user)

    try:
        db.commit()

    except IntegrityError:
        db.rollback()

        raise HTTPException(
            status_code=409,
            detail=(
                "Username or phone number already registered"
            ),
        )

    db.refresh(user)

    return auth_result(user)


# ==========================================
# LOGIN
# ==========================================

DUMMY_HASH = passwords.hash(
    "not-a-real-user-wardnet-dummy"
)


@app.post("/api/auth/login/")
def login(
    data: LoginIn,
    db: Session = Depends(get_db),
):
    identifier = data.username.strip()

    user = db.scalar(
        select(User).where(
            or_(
                User.username == identifier,
                User.phone == normalize_phone(identifier),
            )
        )
    )

    if user is None:
        passwords.verify(
            data.password,
            DUMMY_HASH,
        )

    if (
        user is None
        or not user.is_active
        or not passwords.verify(
            data.password,
            user.password_hash,
        )
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid credentials",
        )

    return auth_result(user)


# ==========================================
# USER PROFILE
# ==========================================

@app.get("/api/profile/")
def profile(
    user: User = Depends(current_user),
):
    return public_user(user)


# ==========================================
# REPORT SERIALIZATION
# ==========================================

def evidence_exists(evidence) -> bool:
    """True when the stored image file is still on disk (rows can outlive deleted files)."""
    return (folder() / evidence.storage_key).is_file()


def report_dict(
    report: Report,
    counts=None,
    include_private=False,
):
    result = {
        "id": report.id,
        "platform": report.platform,
        "target": report.target,
        "scam_type": report.scam_type,
        "description": report.description,
        "status": report.status,
        "severity": severity_of(report),
        "created_at": (
            report.created_at.isoformat()
        ),
        "screenshots": [
            {
                "id": evidence.id,
                "url": (
                    f"/api/reports/{report.id}"
                    f"/evidence/{evidence.id}/"
                ),
            }
            for evidence in report.evidence
            if evidence_exists(evidence)
        ],
    }

    if counts is not None:
        result["priority"] = priority_for(
            report,
            counts,
        )

    if include_private:
        result.update(
            {
                "admin_note": report.admin_note,
                "reviewed_at": (
                    report.reviewed_at.isoformat()
                    if report.reviewed_at
                    else None
                ),
            }
        )

    return result


# ==========================================
# SUBMIT REPORT
# ==========================================

@app.post(
    "/api/reports/",
    status_code=201,
)
async def submit_report(
    platform: Annotated[
        str,
        Form(min_length=2, max_length=70),
    ],
    target: Annotated[
        str,
        Form(min_length=3, max_length=500),
    ],
    scam_type: Annotated[
        str,
        Form(min_length=3, max_length=100),
    ],
    description: Annotated[
        str,
        Form(min_length=20, max_length=5000),
    ],
    screenshots: Annotated[
        list[UploadFile] | None,
        File(),
    ] = None,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    platform = platform.strip().casefold()
    target = target.strip()

    normalized_target = normalize_target(
        target
    )

    if not all(
        (
            platform,
            normalized_target,
            scam_type.strip(),
            description.strip(),
        )
    ):
        raise HTTPException(
            status_code=422,
            detail="Report fields cannot be blank",
        )

    # Maximum 10 reports per rolling 24 hours.

    since = utcnow() - timedelta(days=1)

    report_count = db.scalar(
        select(func.count())
        .select_from(Report)
        .where(
            Report.user_id == user.id,
            Report.created_at >= since,
        )
    )

    if report_count >= 10:
        raise HTTPException(
            status_code=429,
            detail=(
                "Maximum 10 reports in a "
                "rolling 24 hours"
            ),
        )

    # Prevent duplicate reports.

    existing_report = db.scalar(
        select(Report.id).where(
            Report.user_id == user.id,
            Report.platform == platform,
            Report.target_normalized
            == normalized_target,
        )
    )

    if existing_report:
        raise HTTPException(
            status_code=409,
            detail=(
                "You have already reported this "
                "target on this platform"
            ),
        )

    # Save screenshots.

    saved = await save_evidence(
        screenshots or []
    )

    try:
        report = Report(
            user_id=user.id,
            platform=platform,
            target=target,
            target_normalized=normalized_target,
            scam_type=scam_type.strip(),
            description=description.strip(),
        )

        db.add(report)
        db.flush()

        for key, mime, size in saved:
            evidence = Evidence(
                report_id=report.id,
                storage_key=key,
                mime_type=mime,
                size_bytes=size,
            )

            db.add(evidence)

        db.commit()
        db.refresh(report)

        report = db.scalar(
            select(Report)
            .options(
                selectinload(Report.evidence)
            )
            .where(
                Report.id == report.id
            )
        )

        return report_dict(report)

    except IntegrityError:
        db.rollback()

        delete_evidence(
            [key for key, _, _ in saved]
        )

        raise HTTPException(
            status_code=409,
            detail="Duplicate report detected",
        )

    except Exception:
        db.rollback()

        delete_evidence(
            [key for key, _, _ in saved]
        )

        raise


# ==========================================
# MY REPORTS
# ==========================================

@app.get("/api/reports/me/")
def my_reports(
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    reports = db.scalars(
        select(Report)
        .options(
            selectinload(Report.evidence)
        )
        .where(
            Report.user_id == user.id
        )
        .order_by(
            Report.created_at.desc()
        )
        .limit(100)
    ).all()

    return [
        report_dict(report)
        for report in reports
    ]


# ==========================================
# PRIVATE EVIDENCE
# ==========================================

@app.get(
    "/api/reports/{report_id}/evidence/{evidence_id}/"
)
def get_evidence(
    report_id: int,
    evidence_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    report = db.get(
        Report,
        report_id,
    )

    if (
        not report
        or (
            report.user_id != user.id
            and user.role != "ADMIN"
        )
    ):
        raise HTTPException(
            status_code=404,
            detail="Evidence not found",
        )

    evidence = db.get(
        Evidence,
        evidence_id,
    )

    if (
        not evidence
        or evidence.report_id != report.id
    ):
        raise HTTPException(
            status_code=404,
            detail="Evidence not found",
        )

    path = folder() / evidence.storage_key

    if not path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Evidence file missing",
        )

    return FileResponse(
        path,
        media_type=evidence.mime_type,
        headers={
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


# ==========================================
# ADMIN - REPORT QUEUE
# ==========================================

@app.get("/api/admin/reports/")
def admin_queue(
    status: str = Query(
        "PENDING",
        pattern="^(PENDING|VERIFIED|REJECTED|ALL)$",
    ),
    skip: int = Query(
        0,
        ge=0,
    ),
    limit: int = Query(
        50,
        ge=1,
        le=100,
    ),
    admin: User = Depends(admin_user),
    db: Session = Depends(get_db),
):
    counts = group_counts(db)

    statement = select(Report).options(
        selectinload(Report.evidence)
    )

    if status != "ALL":
        statement = statement.where(
            Report.status == status
        )

    reports = db.scalars(
        statement.order_by(
            Report.created_at.desc()
        )
    ).all()

    ranked = sorted(
        reports,
        key=lambda report: (
            -priority_for(
                report,
                counts,
            )["score"],
            report.created_at,
            report.id,
        ),
    )

    return {
        "total": len(ranked),
        "items": [
            report_dict(
                report,
                counts,
                include_private=True,
            )
            for report in ranked[
                skip:skip + limit
            ]
        ],
    }


# ==========================================
# ADMIN - SINGLE REPORT
# ==========================================

@app.get(
    "/api/admin/reports/{report_id}/"
)
def admin_report(
    report_id: int,
    admin: User = Depends(admin_user),
    db: Session = Depends(get_db),
):
    report = db.scalar(
        select(Report)
        .options(
            selectinload(Report.evidence)
        )
        .where(
            Report.id == report_id
        )
    )

    if not report:
        raise HTTPException(
            status_code=404,
            detail="Report not found",
        )

    return report_dict(
        report,
        group_counts(db),
        include_private=True,
    )


# ==========================================
# ADMIN - VERIFY OR REJECT
# ==========================================

@app.patch(
    "/api/admin/reports/{report_id}/"
)
def review_report(
    report_id: int,
    data: ReviewIn,
    admin: User = Depends(admin_user),
    db: Session = Depends(get_db),
):
    report = db.scalar(
        select(Report)
        .where(
            Report.id == report_id
        )
        .with_for_update()
    )

    if not report:
        raise HTTPException(
            status_code=404,
            detail="Report not found",
        )

    if report.status != "PENDING":
        raise HTTPException(
            status_code=409,
            detail=(
                "Already reviewed. Review decisions "
                "are immutable in this demo"
            ),
        )

    report.status = data.status
    report.severity = data.severity if data.status == "VERIFIED" else None
    report.heat = None  # legacy column: the severity level replaces it
    report.admin_note = data.reason.strip()
    report.reviewed_by = admin.id
    report.reviewed_at = utcnow()

    db.add(
        AuditEvent(
            actor_id=admin.id,
            action="REVIEW_" + data.status,
            entity_type="report",
            entity_id=report.id,
            details=report.admin_note,
        )
    )

    db.commit()

    report = db.scalar(
        select(Report)
        .options(
            selectinload(Report.evidence)
        )
        .where(
            Report.id == report_id
        )
    )

    return report_dict(
        report,
        include_private=True,
    )


# ==========================================
# OFFICIAL ALERT SERIALIZATION
# ==========================================

def alert_dict(
    alert: OfficialAlert,
    db: Session,
):
    report_ids = list(
        db.scalars(
            select(
                AlertReport.report_id
            ).where(
                AlertReport.alert_id == alert.id
            )
        )
    )

    return {
        "id": alert.id,
        "title": alert.title,
        "description": alert.description,
        "platform": alert.platform,
        "target": alert.target,
        "threat_level": alert.threat_level,
        "is_active": alert.is_active,
        "reports_count": len(report_ids),
        "report_ids": report_ids,
        "created_at": (
            alert.created_at.isoformat()
        ),
    }


# ==========================================
# ADMIN - CREATE OFFICIAL ALERT
# ==========================================

@app.post(
    "/api/admin/alerts/",
    status_code=201,
)
def create_alert(
    data: AlertIn,
    admin: User = Depends(admin_user),
    db: Session = Depends(get_db),
):
    ids = list(
        dict.fromkeys(data.report_ids)
    )

    reports = list(
        db.scalars(
            select(Report)
            .where(
                Report.id.in_(ids)
            )
            .with_for_update()
        )
    )

    if (
        len(reports) != len(ids)
        or any(
            report.status != "VERIFIED"
            for report in reports
        )
    ):
        raise HTTPException(
            status_code=400,
            detail=(
                "Every linked report must exist "
                "and be VERIFIED"
            ),
        )

    grouping = {
        (
            report.platform,
            report.target_normalized,
        )
        for report in reports
    }

    if len(grouping) != 1:
        raise HTTPException(
            status_code=400,
            detail=(
                "An alert may only group reports "
                "about the same platform and target"
            ),
        )

    first = reports[0]

    alert = OfficialAlert(
        title=data.title.strip(),
        description=data.description.strip(),
        platform=first.platform,
        target=first.target,
        target_normalized=(
            first.target_normalized
        ),
        threat_level=data.threat_level,
        created_by=admin.id,
    )

    db.add(alert)
    db.flush()

    create_official_post(db, admin, alert)

    db.add_all(
        [
            AlertReport(
                alert_id=alert.id,
                report_id=report_id,
            )
            for report_id in ids
        ]
    )

    db.add(
        AuditEvent(
            actor_id=admin.id,
            action="CREATE_ALERT",
            entity_type="alert",
            entity_id=alert.id,
            details=(
                f"Linked verified reports: {ids}; "
                f"level: {data.threat_level}"
            ),
        )
    )

    db.commit()

    return alert_dict(
        alert,
        db,
    )


# ==========================================
# ADMIN - ACTIVATE / DEACTIVATE ALERT
# ==========================================

@app.patch(
    "/api/admin/alerts/{alert_id}/"
)
def set_alert_status(
    alert_id: int,
    data: AlertStatusIn,
    admin: User = Depends(admin_user),
    db: Session = Depends(get_db),
):
    alert = db.get(
        OfficialAlert,
        alert_id,
    )

    if not alert:
        raise HTTPException(
            status_code=404,
            detail="Alert not found",
        )

    alert.is_active = data.is_active

    db.add(
        AuditEvent(
            actor_id=admin.id,
            action="SET_ALERT_ACTIVE",
            entity_type="alert",
            entity_id=alert.id,
            details=(
                f"{data.is_active}: "
                f"{data.reason.strip()}"
            ),
        )
    )

    db.commit()

    return alert_dict(
        alert,
        db,
    )


# ==========================================
# PUBLIC - OFFICIAL ALERTS
# ==========================================

@app.get("/api/alerts/")
def list_alerts(
    db: Session = Depends(get_db),
    limit: int = Query(
        50,
        ge=1,
        le=100,
    ),
):
    alerts = db.scalars(
        select(OfficialAlert)
        .where(
            OfficialAlert.is_active.is_(True)
        )
        .order_by(
            OfficialAlert.created_at.desc()
        )
        .limit(limit)
    ).all()

    return [
        alert_dict(alert, db)
        for alert in alerts
    ]


# ==========================================
# PUBLIC - SEARCH ALERTS
# ==========================================

@app.get("/api/alerts/search/")
def search_alerts(
    q: str = Query(
        min_length=3,
        max_length=500,
    ),
    db: Session = Depends(get_db),
):
    normalized = normalize_target(q)

    alerts = db.scalars(
        select(OfficialAlert)
        .where(
            OfficialAlert.is_active.is_(True),
            OfficialAlert.target_normalized
            == normalized,
        )
        .limit(50)
    ).all()

    return [
        alert_dict(alert, db)
        for alert in alerts
    ]


# ==========================================
# ADMIN - AUDIT LOGS
# ==========================================

@app.get("/api/admin/audit/")
def audit_events(
    admin: User = Depends(admin_user),
    db: Session = Depends(get_db),
):
    events = db.scalars(
        select(AuditEvent)
        .order_by(
            AuditEvent.id.desc()
        )
        .limit(100)
    ).all()

    return [
        {
            "id": event.id,
            "actor_id": event.actor_id,
            "action": event.action,
            "entity_type": event.entity_type,
            "entity_id": event.entity_id,
            "details": event.details,
            "created_at": (
                event.created_at.isoformat()
            ),
        }
        for event in events
    ]








# ==========================================
# PUBLIC FEED - VERIFIED REPORTS
# ==========================================

@app.get("/api/feed/")
def public_feed(
    limit: int = Query(50, ge=1, le=100),
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    # Only administrator-verified reports
    reports = db.scalars(
        select(Report)
        .options(selectinload(Report.evidence))
        .where(Report.status == "VERIFIED")
        .order_by(Report.created_at.desc())
        .limit(limit)
    ).all()

    stats = engagement(db, user, [r.id for r in reports])

    # Do not expose reporter identities or private notes.
    # Screenshots of VERIFIED reports are shown to signed-in users only,
    # through the login-protected endpoint below.
    return [
        {
            "id": report.id,
            "type": "verified_report",
            "platform": report.platform,
            "target": report.target,
            "scam_type": report.scam_type,
            "description": report.description,
            "status": "VERIFIED",
            "severity": severity_of(report),
            **stats[report.id],
            "created_at": report.created_at.isoformat(),
            "screenshots": [
                {
                    "id": evidence.id,
                    "url": f"/api/feed/{report.id}/evidence/{evidence.id}/",
                }
                for evidence in report.evidence
                if evidence_exists(evidence)
            ],
        }
        for report in reports
    ]


@app.get("/api/feed/{report_id}/evidence/{evidence_id}/")
def feed_evidence(
    report_id: int,
    evidence_id: int,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
):
    report = db.get(Report, report_id)
    evidence = db.get(Evidence, evidence_id)

    if (
        not report
        or report.status != "VERIFIED"
        or not evidence
        or evidence.report_id != report.id
    ):
        raise HTTPException(status_code=404, detail="Evidence not found")

    path = folder() / evidence.storage_key

    if not path.is_file():
        raise HTTPException(status_code=404, detail="Evidence file missing")

    return FileResponse(
        path,
        media_type=evidence.mime_type,
        headers={
            "Cache-Control": "private, max-age=300",
            "X-Content-Type-Options": "nosniff",
        },
    )
