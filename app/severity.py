"""Cybersecurity severity levels used by verified reports and official alerts."""
from typing import Literal

SEVERITIES = ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFORMATIONAL')
Severity = Literal['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFORMATIONAL']
# SQL for the CHECK constraint on official_alerts.threat_level
SEVERITY_SQL_LIST = ', '.join(f"'{s}'" for s in SEVERITIES)


def severity_from_heat(heat: int | None) -> str | None:
    """Maps the old 1-10 heat value onto a level (same bands the old heat bar used)."""
    if not heat:
        return None
    return 'CRITICAL' if heat >= 9 else 'HIGH' if heat >= 7 else 'MEDIUM' if heat >= 4 else 'LOW'


def severity_of(report) -> str | None:
    """A report's level; falls back to the legacy heat value if a row was never migrated."""
    return report.severity or severity_from_heat(report.heat)
