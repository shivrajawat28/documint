"""Root ASGI entrypoint so `uvicorn main:app --reload` works from the repo root."""

from backend.main import app
