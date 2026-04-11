from __future__ import annotations

import importlib
import sys
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient


def _reload_backend_modules() -> None:
    for module_name in list(sys.modules):
        if module_name == "backend" or module_name.startswith("backend."):
            sys.modules.pop(module_name, None)


@pytest.fixture()
def backend_env(tmp_path, monkeypatch) -> SimpleNamespace:
    monkeypatch.setenv("DOCUMINT_DB_PATH", str(tmp_path / "documint.db"))
    monkeypatch.setenv("DOCUMINT_STORAGE_DIR", str(tmp_path / "storage"))
    monkeypatch.setenv("DOCUMINT_TEMPLATE_DIR", str(tmp_path / "templates"))
    monkeypatch.setenv("DOCUMINT_JWT_SECRET", "test-secret")
    monkeypatch.setenv("DOCUMINT_LOG_LEVEL", "ERROR")
    monkeypatch.delenv("OPENAI_API_KEY", raising=False)

    _reload_backend_modules()

    main = importlib.import_module("backend.main")
    database = importlib.import_module("backend.database.db")
    ai_service = importlib.import_module("backend.services.ai_service")
    generator = importlib.import_module("backend.services.generator")
    rag_service = importlib.import_module("backend.services.rag_service")
    template_service = importlib.import_module("backend.services.template_service")

    main.startup_event()

    return SimpleNamespace(
        app=main.app,
        db=database,
        ai_service=ai_service,
        generator=generator,
        rag_service=rag_service,
        template_service=template_service,
        temp_root=tmp_path,
    )


@pytest.fixture()
def client(backend_env) -> TestClient:
    return TestClient(backend_env.app)
