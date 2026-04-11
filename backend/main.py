from __future__ import annotations

from contextlib import asynccontextmanager
import os
from time import perf_counter
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from backend.database.db import init_db
from backend.routes.admin import router as admin_router
from backend.routes.auth import router as auth_router
from backend.routes.download import router as download_router
from backend.routes.generate import router as generate_router
from backend.routes.portal import router as portal_router
from backend.routes.upload import router as upload_router
from backend.routes.workflow import router as workflow_router
from backend.services.ai_service import get_ai_mode
from backend.services.rag_service import sync_vector_store
from backend.services.template_service import ensure_default_templates
from backend.utils.file_handler import ensure_runtime_directories
from backend.utils.logging_utils import configure_logging, get_logger, log_event
from backend.utils.response import error_response, success_response


@asynccontextmanager
async def lifespan(_: FastAPI):
    startup_event()
    yield


app = FastAPI(
    title="DocuMint Backend",
    version="3.0.0",
    description="AI-powered document automation backend for DocuMint.",
    lifespan=lifespan,
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv(
        "DOCUMINT_ALLOWED_ORIGINS",
        "http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:8000",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
logger = get_logger(__name__)


def startup_event() -> None:
    configure_logging()
    ensure_runtime_directories()
    init_db()
    ensure_default_templates()
    sync_vector_store()
    log_event(logger, "startup_complete", ai_mode=get_ai_mode())


@app.middleware("http")
async def request_logging_middleware(request: Request, call_next):
    request_id = uuid4().hex
    request.state.request_id = request_id
    started_at = perf_counter()
    try:
        response = await call_next(request)
    except Exception as exc:  # noqa: BLE001
        duration_ms = round((perf_counter() - started_at) * 1000, 2)
        log_event(
            logger,
            "request_failed",
            request_id=request_id,
            method=request.method,
            path=request.url.path,
            duration_ms=duration_ms,
            error=str(exc),
        )
        raise
    duration_ms = round((perf_counter() - started_at) * 1000, 2)
    response.headers["X-Request-ID"] = request_id
    log_event(
        logger,
        "request_complete",
        request_id=request_id,
        method=request.method,
        path=request.url.path,
        status_code=response.status_code,
        duration_ms=duration_ms,
    )
    return response


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed."
    errors = [detail] if isinstance(detail, str) else ["Request failed."]
    log_event(
        logger,
        "http_exception",
        request_id=getattr(request.state, "request_id", ""),
        path=request.url.path,
        status_code=exc.status_code,
        detail=detail,
    )
    return JSONResponse(
        status_code=exc.status_code,
        content=error_response(message=detail, errors=errors),
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    errors = [f"{'.'.join(map(str, error['loc']))}: {error['msg']}" for error in exc.errors()]
    log_event(
        logger,
        "request_validation_error",
        request_id=getattr(request.state, "request_id", ""),
        path=request.url.path,
        errors=errors,
    )
    return JSONResponse(
        status_code=422,
        content=error_response(message="Validation failed for the request.", errors=errors),
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    log_event(
        logger,
        "unhandled_exception",
        request_id=getattr(request.state, "request_id", ""),
        path=request.url.path,
        error=str(exc),
    )
    return JSONResponse(
        status_code=500,
        content=error_response(
            message="An unexpected server error occurred.",
            errors=[str(exc)],
        ),
    )


@app.get("/")
def root() -> dict:
    return success_response(
        data={
            "service": "DocuMint Backend",
            "version": app.version,
            "docs_url": "/docs",
            "health_url": "/health",
        },
        message="DocuMint backend is running.",
    )


@app.get("/health")
def health_check() -> dict:
    return success_response(
        data={
            "status": "ok",
            "ai_mode": get_ai_mode(),
        },
        message="Service health check completed.",
    )


from backend.routes.ai import router as ai_router

# ... inside router declarations ...
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(portal_router)
app.include_router(upload_router)
app.include_router(generate_router)
app.include_router(workflow_router)
app.include_router(download_router)
app.include_router(ai_router)
