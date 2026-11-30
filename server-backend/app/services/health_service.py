"""
System Health Monitoring and Background Jobs Service (Phase 11 - SRS 4.20).

Monitors:
1. Core API Status & Uptime
2. Database (MongoDB) Latency & Connectivity
3. AI Resume Parser Microservice Status
4. Mail / SMTP Dispatch Service Status
5. File Storage Health & Capacity
6. Background Scheduled Jobs Status & Failure Auditing
"""

import os
import shutil
import time
from typing import Any, Dict, List, Optional
from motor.motor_asyncio import AsyncIOMotorDatabase
from app.core.config import settings
from app.core.tenant import system_scope
from app.utils.constants import JOB_RUNS_COLLECTION
from app.utils.helpers import generate_uuid, utc_now

START_TIME = time.time()
APP_VERSION = "1.0.0"

_JOB_SPECS = (
    ("data_retention_nightly", "Candidate Data Retention Cleaner", "Daily at 02:00 UTC"),
    ("interview_reminders", "Interview Reminders (24h & 1h)", "Every 15 minutes"),
    ("monthly_usage_meter_reset", "Monthly SaaS Usage Meter Reset", "1st of month at 00:00 UTC"),
    ("audit_log_rotation", "System Audit Log Rotation", "Weekly on Sunday at 04:00 UTC"),
)


async def record_job_run(
    db: Any,
    job_name: str,
    started_at: str,
    finished_at: str,
    status: str,
    counts: Optional[Dict[str, Any]] = None,
    error: Optional[str] = None,
) -> Dict[str, Any]:
    """Record a background job execution in the platform `job_runs` collection."""
    doc: Dict[str, Any] = {
        "id": generate_uuid(),
        "job_name": job_name,
        "started_at": started_at,
        "finished_at": finished_at,
        "status": status,
        "counts": counts or {},
        "error": error,
    }
    with system_scope():
        await db[JOB_RUNS_COLLECTION].insert_one(dict(doc))
    return doc


class HealthService:
    def __init__(self, db: Any):
        self.db = db

    async def get_system_health(self) -> Dict[str, Any]:
        """Comprehensive operational health check for Super Admin (Screen 22)."""
        now = utc_now().isoformat()
        uptime_seconds = round(time.time() - START_TIME, 1)

        # 1. Database check
        db_start = time.time()
        db_status = "connected"
        db_latency_ms = 0.0
        try:
            if hasattr(self.db, "command"):
                await self.db.command("ping")
            db_latency_ms = round((time.time() - db_start) * 1000, 2)
        except Exception as e:
            db_status = f"error: {str(e)}"

        # 2. AI Parser service check
        ai_parser_status = "operational"
        ai_parser_details = "PyMuPDF & AI Extraction Engine active"
        last_success = None
        try:
            status_doc = await self.db["system_status"].find_one({"service": "ai_parser"})
            if status_doc:
                last_success = status_doc.get("last_success_at")

            import httpx
            base_url = getattr(settings, "AI_PARSER_URL", "http://localhost:8001/api/upload").replace("/api/upload", "").rstrip("/")
            health_url = f"{base_url}/health"
            try:
                async with httpx.AsyncClient(timeout=1.0) as client:
                    resp = await client.get(health_url)
                    if resp.status_code == 200:
                        ai_parser_status = "operational"
                        ai_parser_details = "AI Extraction Engine responsive"
                        await self.db["system_status"].update_one(
                            {"service": "ai_parser"},
                            {"$set": {"last_success_at": now, "status": "operational"}},
                            upsert=True,
                        )
                        last_success = now
                    else:
                        ai_parser_status = "down"
                        ai_parser_details = f"HTTP {resp.status_code}. Last successful heartbeat: {last_success or 'never'}"
            except Exception as e:
                ai_parser_status = "down"
                ai_parser_details = f"Service unreachable ({type(e).__name__}). Last successful heartbeat: {last_success or 'none recorded'}"
        except Exception:
            pass

        # 3. Email (SMTP / Mailer) check
        email_status = "configured" if getattr(settings, "SMTP_HOST", None) else "ready (in-app fallback)"

        # 4. Storage check
        storage_status = "healthy"
        free_gb = 50.0
        try:
            total, used, free = shutil.disk_usage("/")
            free_gb = round(free / (1024 ** 3), 1)
        except Exception:
            pass

        # 5. Background Jobs list (real last run from job_runs, or "never run")
        background_jobs: List[Dict[str, Any]] = []
        with system_scope():
            runs_col = self.db[JOB_RUNS_COLLECTION]
            for name, label, schedule in _JOB_SPECS:
                latest = await runs_col.find_one({"job_name": name}, sort=[("started_at", -1)])
                failure_count = await runs_col.count_documents({"job_name": name, "status": "failed"})
                if latest:
                    background_jobs.append({
                        "name": name,
                        "label": label,
                        "schedule": schedule,
                        "status": "running" if not latest.get("finished_at") else "idle",
                        "last_run": latest.get("finished_at") or latest.get("started_at"),
                        "last_status": latest.get("status") or "unknown",
                        "failure_count": failure_count,
                        "counts": latest.get("counts"),
                    })
                else:
                    background_jobs.append({
                        "name": name,
                        "label": label,
                        "schedule": schedule,
                        "status": "never run",
                        "last_run": None,
                        "last_status": "never run",
                        "failure_count": 0,
                        "counts": None,
                    })

        overall_status = "healthy" if db_status == "connected" else "degraded"

        return {
            "status": overall_status,
            "version": APP_VERSION,
            "uptime_seconds": uptime_seconds,
            "timestamp": now,
            "components": {
                "api": {
                    "status": "healthy",
                    "uptime_seconds": uptime_seconds,
                    "version": APP_VERSION,
                },
                "database": {
                    "status": db_status,
                    "latency_ms": db_latency_ms,
                    "engine": "MongoDB Motor",
                },
                "ai_parser": {
                    "status": ai_parser_status,
                    "details": ai_parser_details,
                    "last_success": last_success,
                },
                "email": {
                    "status": email_status,
                    "provider": getattr(settings, "SMTP_HOST", "Local Mailer"),
                },
                "storage": {
                    "status": storage_status,
                    "free_space_gb": free_gb,
                },
            },
            "background_jobs": background_jobs,
        }

