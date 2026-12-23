from fastapi import APIRouter

from app.api.v1.accounts import router as accounts_router
from app.api.v1.analytics import router as analytics_router
from app.api.v1.auth import router as auth_router
from app.api.v1.capital_events import router as capital_events_router
from app.api.v1.health import router as health_router
from app.api.v1.imports import router as imports_router
from app.api.v1.tags import router as tags_router
from app.api.v1.trades import router as trades_router

api_v1_router = APIRouter()

api_v1_router.include_router(health_router)
api_v1_router.include_router(auth_router)
api_v1_router.include_router(accounts_router)
api_v1_router.include_router(capital_events_router)
api_v1_router.include_router(imports_router)
api_v1_router.include_router(trades_router)
api_v1_router.include_router(analytics_router)
api_v1_router.include_router(tags_router)

