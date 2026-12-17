import re
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from .models import Report


def normalize_target(value: str) -> str:
    """Conservative grouping: trim case/spacing; avoid aggressive false merges."""
    return re.sub(r'\s+', '', value.strip()).casefold()


def group_counts(db: Session):
    """Independently reporting accounts (not number of uploaded reports)."""
    rows = db.execute(select(
        Report.platform, Report.target_normalized,
        func.count(func.distinct(Report.user_id))
    ).group_by(Report.platform, Report.target_normalized)).all()
    return {(platform, target): count for platform, target, count in rows}


def priority_for(report: Report, counts: dict) -> dict:
    n = counts.get((report.platform, report.target_normalized), 1)
    # Severity is NOT guessed from a user's accusation. It is chosen by a reviewer.
    score = min(n, 5) * 10
    label = 'HIGH' if score >= 30 else ('MEDIUM' if score >= 20 else 'NORMAL')
    return {'score': score, 'label': label, 'independent_reporters': n}
