"""Compatibility ASGI entrypoint for `uvicorn app:main --reload`."""

from backend.main import app as main

# Also expose the conventional `app` name for tools that expect `app:app`.
app = main
