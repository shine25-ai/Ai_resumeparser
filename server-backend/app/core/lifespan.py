"""
FastAPI application lifespan context manager managing startup and shutdown tasks.
"""

from contextlib import asynccontextmanager
from fastapi import FastAPI
from loguru import logger
from app.core.bootstrap import bootstrap_default_admin, bootstrap_default_skills
from app.repositories.tenant_migration import migrate_to_companies
from app.core.database import db_manager
from app.core.logging import setup_logging
from app.repositories.company_repository import bootstrap_companies
from app.repositories.integration_repository import IntegrationRepository
from datetime import timedelta
from app.core.config import settings
from app.utils.constants import RESUMES_COLLECTION
from app.utils.enums import ResumeStatus
from app.utils.helpers import utc_now


async def fail_interrupted_parses(db) -> int:
    """Parsing runs as an in-process background task, so a restart drops it and the resume would stay
    PENDING forever (gap G05). Mark PENDING resumes older than the parse timeout as FAILED."""
    max_age = settings.AI_PARSER_QUEUE_TIMEOUT_SECONDS + settings.AI_PARSER_POLL_TIMEOUT_SECONDS + 120
    cutoff = (utc_now() - timedelta(seconds=max_age)).isoformat()
    result = await db[RESUMES_COLLECTION].update_many(
        {"status": ResumeStatus.PENDING.value, "upload_date": {"$lt": cutoff}},
        {"$set": {"status": ResumeStatus.FAILED.value,
                  "parse_error": "Parsing was interrupted (server restart or timeout). Please upload the resume again."}},
    )
    if result.modified_count:
        logger.warning(f"Marked {result.modified_count} interrupted resume parse(s) as FAILED")
    return result.modified_count


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Application lifespan context manager:
    - Sets up Loguru logging
    - Connects to MongoDB via Motor
    - Executes idempotent admin bootstrap
    - Yields application runtime execution
    - Gracefully closes database connection on shutdown
    """
    setup_logging()
    logger.info("Initializing FastAPI Application Startup Lifespan...")
    from app.core.bootstrap import check_secret_key
    check_secret_key()

    await db_manager.connect_to_database()
    # Startup jobs see every company's data (app.core.tenant); requests never inherit this.
    db = db_manager.get_raw_db()

    await bootstrap_default_admin(db)

    try:
        from app.core.indexes import ensure_indexes
        logger.info(f"Ensured {await ensure_indexes(db)} database indexes.")
    except Exception as e:
        logger.warning(f"Could not create database indexes: {e}")

    try:
        await IntegrationRepository(db).ensure_indexes()
    except Exception as e:
        logger.warning(f"Could not create integration API indexes: {e}")

    try:
        await bootstrap_companies(db)
    except Exception as e:
        logger.warning(f"Could not set up companies: {e}")

    try:
        await migrate_to_companies(db)
        await bootstrap_default_skills(db)
    except Exception as e:
        logger.error(f"Could not move older data into company workspaces: {e}")

    try:
        from app.services.master_service import bootstrap_masters
        added = await bootstrap_masters(db)
        if added:
            logger.info(f"Master data: added {added} default platform entries")
    except Exception as e:
        logger.warning(f"Could not set up master data: {e}")

    try:
        from app.services.audit_service import ensure_audit_indexes
        await ensure_audit_indexes(db)
    except Exception as e:
        logger.warning(f"Could not create audit log indexes: {e}")

    try:
        await fail_interrupted_parses(db)
    except Exception as e:
        logger.warning(f"Could not check for interrupted resume parses: {e}")

    # Warm up dashboard cache in the background so initial user requests are instant (< 5ms)
    try:
        import asyncio
        from app.services.dashboard_service import DashboardService
        # Warm the platform company's dashboard only: every cache entry belongs to one company.
        from app.core.tenant import company_scope
        from app.models.company import DEFAULT_COMPANY_ID

        async def _warm() -> None:
            with company_scope(DEFAULT_COMPANY_ID):
                await DashboardService().get_dashboard_metrics()

        asyncio.create_task(_warm())
    except Exception as e:
        logger.warning(f"Could not warm dashboard cache: {e}")

    # Interview reminders (24h and 1h before). Each pass checks every company's upcoming interviews.
    reminder_task = None
    if settings.INTERVIEW_REMINDERS_ENABLED:
        try:
            from app.services.interview_reminders import start_reminder_loop
            reminder_task = start_reminder_loop(db)
        except Exception as e:
            logger.warning(f"Could not start interview reminders: {e}")
    else:
        logger.info("Interview reminders are disabled (INTERVIEW_REMINDERS_ENABLED=false).")

    # Daily candidate data retention purge across companies.
    retention_task = None
    if settings.RETENTION_PURGE_ENABLED:
        try:
            from app.services.retention_service import start_retention_purge_loop
            retention_task = start_retention_purge_loop(db)
        except Exception as e:
            logger.warning(f"Could not start retention purge loop: {e}")
    else:
        logger.info("Retention purge is disabled (RETENTION_PURGE_ENABLED=false).")

    logger.info("Application startup completed successfully.")

    yield

    logger.info("Initiating FastAPI Application Shutdown Lifespan...")
    if reminder_task is not None:
        reminder_task.cancel()
    if retention_task is not None:
        retention_task.cancel()
    await db_manager.close_database_connection()
    logger.info("Application shutdown complete.")
