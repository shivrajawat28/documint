"""DocuMint backend package."""
from __future__ import annotations

from pathlib import Path

try:
    from dotenv import load_dotenv
except ImportError:  # pragma: no cover - dependency driven
    load_dotenv = None


def _load_environment() -> None:
    if load_dotenv is None:
        return
    package_dir = Path(__file__).resolve().parent
    project_root = package_dir.parent
    for candidate in (project_root / ".env", package_dir / ".env"):
        if candidate.exists():
            load_dotenv(candidate, override=False)


_load_environment()
