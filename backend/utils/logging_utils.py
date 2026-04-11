from __future__ import annotations

import json
import logging
import os
from typing import Any


LOG_LEVEL = os.getenv("DOCUMINT_LOG_LEVEL", "INFO").upper()


def configure_logging() -> None:
    root_logger = logging.getLogger()
    if not root_logger.handlers:
        logging.basicConfig(level=LOG_LEVEL, format="%(message)s")
    root_logger.setLevel(LOG_LEVEL)


def get_logger(name: str) -> logging.Logger:
    configure_logging()
    return logging.getLogger(name)


def log_event(logger: logging.Logger, event: str, **payload: Any) -> None:
    record = {"event": event, **payload}
    logger.info(json.dumps(record, ensure_ascii=True, default=str))
