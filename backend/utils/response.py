from typing import Any


def build_response(
    success: bool,
    data: Any | None = None,
    errors: list[str] | None = None,
    message: str = "",
) -> dict[str, Any]:
    return {
        "success": success,
        "data": data if data is not None else {},
        "errors": errors or [],
        "message": message,
    }


def success_response(data: Any | None = None, message: str = "") -> dict[str, Any]:
    return build_response(success=True, data=data, errors=[], message=message)


def error_response(
    message: str,
    errors: list[str] | None = None,
    data: Any | None = None,
) -> dict[str, Any]:
    return build_response(success=False, data=data, errors=errors or [], message=message)
