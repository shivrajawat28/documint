from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from backend.utils.domain import get_sector, infer_sector_from_document_type


BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = Path(os.getenv("DOCUMINT_DB_PATH", str(BASE_DIR / "database" / "documint.db")))


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _json_dumps(value: Any, default: Any | None = None) -> str:
    payload = value if value is not None else default
    if payload is None:
        payload = {}
    return json.dumps(payload, ensure_ascii=True)


def _json_loads(value: str | None, default: Any) -> Any:
    if not value:
        return default
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        return default


@contextmanager
def get_connection() -> Iterator[sqlite3.Connection]:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH, check_same_thread=False)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
        connection.commit()
    finally:
        connection.close()


def init_db() -> None:
    with get_connection() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user',
                department TEXT,
                assigned_mentor_id INTEGER,
                signature_path TEXT,
                signature_filename TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS documents (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL,
                tracking_id TEXT UNIQUE,
                sector_key TEXT NOT NULL DEFAULT 'technology',
                sector_label TEXT NOT NULL DEFAULT 'Technology',
                original_filename TEXT NOT NULL,
                stored_filename TEXT NOT NULL,
                file_type TEXT NOT NULL,
                storage_path TEXT NOT NULL,
                raw_text TEXT NOT NULL DEFAULT '',
                rag_context TEXT NOT NULL DEFAULT '[]',
                extracted_json TEXT NOT NULL DEFAULT '{}',
                insights_json TEXT NOT NULL DEFAULT '{}',
                validation_json TEXT NOT NULL DEFAULT '{}',
                field_mapping_json TEXT NOT NULL DEFAULT '{}',
                document_type TEXT,
                template_id INTEGER,
                assigned_mentor_id INTEGER,
                current_reviewer_id INTEGER,
                current_reviewer_role TEXT NOT NULL DEFAULT 'user',
                generated_path TEXT,
                generated_filename TEXT,
                stage TEXT NOT NULL DEFAULT 'draft',
                status TEXT NOT NULL DEFAULT 'pending',
                processing_status TEXT NOT NULL DEFAULT 'queued',
                processing_error TEXT NOT NULL DEFAULT '',
                last_action TEXT NOT NULL DEFAULT 'uploaded',
                version INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
                FOREIGN KEY(assigned_mentor_id) REFERENCES users(id) ON DELETE SET NULL,
                FOREIGN KEY(current_reviewer_id) REFERENCES users(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS templates (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                document_type TEXT NOT NULL,
                sector_key TEXT NOT NULL DEFAULT 'technology',
                original_filename TEXT NOT NULL,
                stored_filename TEXT NOT NULL,
                storage_path TEXT NOT NULL,
                placeholders_json TEXT NOT NULL DEFAULT '[]',
                metadata_json TEXT NOT NULL DEFAULT '{}',
                is_active INTEGER NOT NULL DEFAULT 1,
                deleted_at TEXT,
                deleted_by INTEGER,
                version INTEGER NOT NULL DEFAULT 1,
                created_by INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL,
                FOREIGN KEY(deleted_by) REFERENCES users(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS workflow_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                document_id INTEGER NOT NULL,
                action TEXT NOT NULL DEFAULT 'status_update',
                stage TEXT NOT NULL,
                status TEXT NOT NULL,
                notes TEXT,
                metadata_json TEXT NOT NULL DEFAULT '{}',
                changed_by INTEGER,
                actor_role TEXT NOT NULL DEFAULT 'user',
                from_stage TEXT,
                to_stage TEXT,
                from_status TEXT,
                to_status TEXT,
                changed_at TEXT NOT NULL,
                FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE,
                FOREIGN KEY(changed_by) REFERENCES users(id) ON DELETE SET NULL
            );

            CREATE TABLE IF NOT EXISTS document_versions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                document_id INTEGER NOT NULL,
                version_number INTEGER NOT NULL,
                extracted_json TEXT NOT NULL DEFAULT '{}',
                insights_json TEXT NOT NULL DEFAULT '{}',
                validation_json TEXT NOT NULL DEFAULT '{}',
                field_mapping_json TEXT NOT NULL DEFAULT '{}',
                generated_path TEXT,
                generated_filename TEXT,
                template_id INTEGER,
                changes_summary_json TEXT NOT NULL DEFAULT '[]',
                action TEXT NOT NULL DEFAULT 'created',
                created_at TEXT NOT NULL,
                created_by INTEGER,
                FOREIGN KEY(document_id) REFERENCES documents(id) ON DELETE CASCADE,
                FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
            );
            """
        )

        _ensure_column(conn, "users", "role", "TEXT NOT NULL DEFAULT 'user'")
        _ensure_column(conn, "users", "department", "TEXT")
        _ensure_column(conn, "users", "assigned_mentor_id", "INTEGER")
        _ensure_column(conn, "users", "signature_path", "TEXT")
        _ensure_column(conn, "users", "signature_filename", "TEXT")

        _ensure_column(conn, "documents", "field_mapping_json", "TEXT NOT NULL DEFAULT '{}'")
        _ensure_column(conn, "documents", "insights_json", "TEXT NOT NULL DEFAULT '{}'")
        _ensure_column(conn, "documents", "tracking_id", "TEXT")
        _ensure_column(conn, "documents", "sector_key", "TEXT NOT NULL DEFAULT 'technology'")
        _ensure_column(conn, "documents", "sector_label", "TEXT NOT NULL DEFAULT 'Technology'")
        _ensure_column(conn, "documents", "template_id", "INTEGER")
        _ensure_column(conn, "documents", "assigned_mentor_id", "INTEGER")
        _ensure_column(conn, "documents", "current_reviewer_id", "INTEGER")
        _ensure_column(conn, "documents", "current_reviewer_role", "TEXT NOT NULL DEFAULT 'user'")
        _ensure_column(conn, "documents", "processing_status", "TEXT NOT NULL DEFAULT 'completed'")
        _ensure_column(conn, "documents", "processing_error", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "documents", "last_action", "TEXT NOT NULL DEFAULT 'uploaded'")

        _ensure_column(conn, "templates", "sector_key", "TEXT NOT NULL DEFAULT 'technology'")
        _ensure_column(conn, "templates", "deleted_at", "TEXT")
        _ensure_column(conn, "templates", "deleted_by", "INTEGER")

        _ensure_column(conn, "workflow_history", "action", "TEXT NOT NULL DEFAULT 'status_update'")
        _ensure_column(conn, "workflow_history", "metadata_json", "TEXT NOT NULL DEFAULT '{}'")
        _ensure_column(conn, "workflow_history", "actor_role", "TEXT NOT NULL DEFAULT 'user'")
        _ensure_column(conn, "workflow_history", "from_stage", "TEXT")
        _ensure_column(conn, "workflow_history", "to_stage", "TEXT")
        _ensure_column(conn, "workflow_history", "from_status", "TEXT")
        _ensure_column(conn, "workflow_history", "to_status", "TEXT")

        _ensure_column(conn, "document_versions", "insights_json", "TEXT NOT NULL DEFAULT '{}'")
        _ensure_column(conn, "document_versions", "validation_json", "TEXT NOT NULL DEFAULT '{}'")
        _ensure_column(conn, "document_versions", "field_mapping_json", "TEXT NOT NULL DEFAULT '{}'")
        _ensure_column(conn, "document_versions", "generated_filename", "TEXT")
        _ensure_column(conn, "document_versions", "template_id", "INTEGER")
        _ensure_column(conn, "document_versions", "changes_summary_json", "TEXT NOT NULL DEFAULT '[]'")
        _ensure_column(conn, "document_versions", "action", "TEXT NOT NULL DEFAULT 'created'")

        conn.execute("UPDATE users SET role = 'user' WHERE role IS NULL OR role = ''")
        conn.execute(
            "UPDATE documents SET processing_status = 'completed' WHERE processing_status IS NULL OR processing_status = ''"
        )
        conn.execute("UPDATE documents SET processing_error = '' WHERE processing_error IS NULL")
        conn.execute("UPDATE documents SET last_action = 'uploaded' WHERE last_action IS NULL OR last_action = ''")
        conn.execute("UPDATE documents SET current_reviewer_role = 'user' WHERE current_reviewer_role IS NULL OR current_reviewer_role = ''")
        conn.execute("UPDATE documents SET current_reviewer_id = user_id WHERE current_reviewer_id IS NULL")
        conn.execute("UPDATE documents SET field_mapping_json = '{}' WHERE field_mapping_json IS NULL")
        conn.execute("UPDATE documents SET insights_json = '{}' WHERE insights_json IS NULL")
        conn.execute("UPDATE documents SET sector_key = 'technology' WHERE sector_key IS NULL OR sector_key = ''")
        conn.execute("UPDATE documents SET sector_label = 'Technology' WHERE sector_label IS NULL OR sector_label = ''")
        conn.execute("UPDATE workflow_history SET action = 'status_update' WHERE action IS NULL OR action = ''")
        conn.execute("UPDATE workflow_history SET actor_role = 'user' WHERE actor_role IS NULL OR actor_role = ''")
        conn.execute("UPDATE workflow_history SET metadata_json = '{}' WHERE metadata_json IS NULL")
        conn.execute("UPDATE templates SET deleted_at = NULL WHERE deleted_at = ''")
        conn.execute("UPDATE document_versions SET validation_json = '{}' WHERE validation_json IS NULL")
        conn.execute("UPDATE document_versions SET insights_json = '{}' WHERE insights_json IS NULL")
        conn.execute("UPDATE document_versions SET field_mapping_json = '{}' WHERE field_mapping_json IS NULL")
        conn.execute("UPDATE document_versions SET changes_summary_json = '[]' WHERE changes_summary_json IS NULL")
        conn.execute("UPDATE document_versions SET action = 'created' WHERE action IS NULL OR action = ''")
        conn.execute("UPDATE templates SET sector_key = 'technology' WHERE sector_key IS NULL OR sector_key = ''")
        admin_row = conn.execute("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").fetchone()
        if int((admin_row or {"count": 0})["count"]) == 0:
            oldest_user = conn.execute(
                "SELECT id FROM users ORDER BY created_at ASC, id ASC LIMIT 1"
            ).fetchone()
            if oldest_user:
                conn.execute("UPDATE users SET role = 'admin' WHERE id = ?", (oldest_user["id"],))
        conn.execute("CREATE INDEX IF NOT EXISTS idx_documents_user_id ON documents(user_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_documents_stage_status ON documents(stage, status)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_documents_processing_status ON documents(processing_status)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_documents_sector_key ON documents(sector_key)")
        conn.execute("CREATE UNIQUE INDEX IF NOT EXISTS idx_documents_tracking_id ON documents(tracking_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_workflow_history_document_id ON workflow_history(document_id)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_templates_document_type ON templates(document_type, is_active)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_templates_sector_key ON templates(sector_key)")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_document_versions_document_id ON document_versions(document_id, version_number)")


def _ensure_column(conn: sqlite3.Connection, table_name: str, column_name: str, column_ddl: str) -> None:
    columns = {
        row["name"]
        for row in conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    }
    if column_name not in columns:
        conn.execute(f"ALTER TABLE {table_name} ADD COLUMN {column_name} {column_ddl}")


def _serialize_user(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if not row:
        return None
    user = dict(row)
    user["has_signature"] = bool(user.get("signature_path"))
    return user


def _serialize_template(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if not row:
        return None
    template = dict(row)
    template["placeholders"] = _json_loads(template.pop("placeholders_json", "[]"), [])
    template["metadata"] = _json_loads(template.pop("metadata_json", "{}"), {})
    template["is_active"] = bool(template.get("is_active"))
    return template


def _serialize_document(row: sqlite3.Row | None) -> dict[str, Any] | None:
    if not row:
        return None
    document = dict(row)
    document["rag_context"] = _json_loads(document.pop("rag_context", "[]"), [])
    document["extracted_data"] = _json_loads(document.pop("extracted_json", "{}"), {})
    document["insights"] = _json_loads(document.pop("insights_json", "{}"), {})
    document["validation"] = _json_loads(document.pop("validation_json", "{}"), {})
    document["field_mapping"] = _json_loads(document.pop("field_mapping_json", "{}"), {})
    document["current_holder"] = _resolve_current_holder(document)
    return document


def _resolve_current_holder(document: dict[str, Any]) -> dict[str, str]:
    reviewer_role = str(document.get("current_reviewer_role") or "").strip() or "user"
    reviewer_name = str(document.get("current_reviewer_name") or "").strip()
    if reviewer_role == "mentor":
        return {
            "role": "mentor",
            "label": reviewer_name or "Assigned Mentor",
        }
    if reviewer_role == "admin":
        return {
            "role": "admin",
            "label": reviewer_name or "Administration",
        }
    return {
        "role": "user",
        "label": reviewer_name or document.get("owner_name") or "Founder",
    }


def _build_change_summary(
    previous_data: dict[str, Any] | None,
    next_data: dict[str, Any] | None,
    *,
    action: str,
    template_id: int | None = None,
    version_number: int | None = None,
) -> list[str]:
    previous_payload = previous_data or {}
    next_payload = next_data or {}
    summaries: list[str] = []

    changed_fields: list[str] = []
    for field_name in sorted(set(previous_payload) | set(next_payload)):
        previous_value = str(previous_payload.get(field_name) or "").strip()
        next_value = str(next_payload.get(field_name) or "").strip()
        if previous_value != next_value:
            changed_fields.append(field_name)

    if action == "processed":
        populated_fields = [field_name for field_name, value in next_payload.items() if str(value or "").strip()]
        summaries.append(f"Initial AI extraction captured {len(populated_fields)} populated fields.")
    elif changed_fields:
        summaries.append(
            "Updated fields: " + ", ".join(changed_fields[:6]) + ("." if len(changed_fields) <= 6 else ", and more.")
        )
    else:
        summaries.append("No field-level changes were detected.")

    if action == "generate" and template_id is not None:
        summaries.append(f"Generated a new document version using template {template_id}.")
    if action == "rollback" and version_number is not None:
        summaries.append(f"Rollback restored version {version_number} as the current working state.")

    return summaries


def count_users() -> int:
    with get_connection() as conn:
        row = conn.execute("SELECT COUNT(*) AS count FROM users").fetchone()
    return int((row or {"count": 0})["count"])


def create_user(full_name: str, email: str, password_hash: str, role: str = "user", department: str | None = None) -> dict[str, Any]:
    created_at = utc_now()
    with get_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO users (full_name, email, password_hash, role, department, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (full_name.strip(), email.strip().lower(), password_hash, role, department, created_at),
        )
        row = conn.execute("SELECT * FROM users WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return _serialize_user(row) or {}


def get_user_by_email(email: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM users WHERE email = ?",
            (email.strip().lower(),),
        ).fetchone()
    return _serialize_user(row)


def get_user_by_id(user_id: int) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT users.*, mentors.full_name AS assigned_mentor_name
            FROM users
            LEFT JOIN users AS mentors ON mentors.id = users.assigned_mentor_id
            WHERE users.id = ?
            """,
            (user_id,),
        ).fetchone()
    return _serialize_user(row)


def update_user(user_id: int, role: str | None = None, department: str | None = None) -> dict[str, Any] | None:
    with get_connection() as conn:
        updates = []
        params = []
        if role is not None:
            updates.append("role = ?")
            params.append(role)
        if department is not None:
            updates.append("department = ?")
            params.append(department)
            
        if not updates:
            return get_user_by_id(user_id)
            
        query = f"UPDATE users SET {', '.join(updates)} WHERE id = ?"
        params.append(user_id)
        conn.execute(query, tuple(params))
        row = conn.execute(
            """
            SELECT users.*, mentors.full_name AS assigned_mentor_name
            FROM users
            LEFT JOIN users AS mentors ON mentors.id = users.assigned_mentor_id
            WHERE users.id = ?
            """,
            (user_id,),
        ).fetchone()
    return _serialize_user(row)


def list_users(role: str | None = None) -> list[dict[str, Any]]:
    query = """
        SELECT users.*, mentors.full_name AS assigned_mentor_name
        FROM users
        LEFT JOIN users AS mentors ON mentors.id = users.assigned_mentor_id
    """
    params: list[Any] = []
    if role:
        query += " WHERE users.role = ?"
        params.append(role)
    query += " ORDER BY users.full_name ASC"
    with get_connection() as conn:
        rows = conn.execute(query, tuple(params)).fetchall()
    return [_serialize_user(row) or {} for row in rows]


def assign_mentor_to_founder(founder_id: int, mentor_id: int | None, assigned_by: int) -> dict[str, Any] | None:
    timestamp = utc_now()
    with get_connection() as conn:
        founder = conn.execute("SELECT id, role FROM users WHERE id = ?", (founder_id,)).fetchone()
        if not founder or founder["role"] != "user":
            return None
        if mentor_id is not None:
            mentor = conn.execute("SELECT id, role, full_name FROM users WHERE id = ?", (mentor_id,)).fetchone()
            if not mentor or mentor["role"] != "mentor":
                return None
        conn.execute(
            "UPDATE users SET assigned_mentor_id = ? WHERE id = ?",
            (mentor_id, founder_id),
        )
        conn.execute(
            """
            UPDATE documents
            SET assigned_mentor_id = COALESCE(?, assigned_mentor_id),
                updated_at = ?
            WHERE user_id = ? AND stage IN ('draft', 'mentor_review')
            """,
            (mentor_id, timestamp, founder_id),
        )
        if mentor_id is not None:
            conn.execute(
                """
                UPDATE documents
                SET current_reviewer_id = ?,
                    current_reviewer_role = CASE WHEN stage = 'mentor_review' THEN 'mentor' ELSE current_reviewer_role END,
                    updated_at = ?
                WHERE user_id = ? AND stage = 'mentor_review'
                """,
                (mentor_id, timestamp, founder_id),
            )
        row = conn.execute(
            """
            SELECT users.*, mentors.full_name AS assigned_mentor_name
            FROM users
            LEFT JOIN users AS mentors ON mentors.id = users.assigned_mentor_id
            WHERE users.id = ?
            """,
            (founder_id,),
        ).fetchone()
    return _serialize_user(row)


def update_user_signature(user_id: int, signature_path: str, signature_filename: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE users
            SET signature_path = ?, signature_filename = ?
            WHERE id = ?
            """,
            (signature_path, signature_filename, user_id),
        )
        row = conn.execute(
            """
            SELECT users.*, mentors.full_name AS assigned_mentor_name
            FROM users
            LEFT JOIN users AS mentors ON mentors.id = users.assigned_mentor_id
            WHERE users.id = ?
            """,
            (user_id,),
        ).fetchone()
    return _serialize_user(row)


def create_template(
    name: str,
    document_type: str,
    sector_key: str,
    original_filename: str,
    stored_filename: str,
    storage_path: str,
    placeholders: list[str],
    metadata: dict[str, Any],
    created_by: int | None,
    activate: bool = True,
) -> dict[str, Any]:
    timestamp = utc_now()
    with get_connection() as conn:
        version_row = conn.execute(
            """
            SELECT COALESCE(MAX(version), 0) + 1 AS next_version
            FROM templates
            WHERE document_type = ? AND name = ?
            """,
            (document_type, name),
        ).fetchone()
        next_version = int((version_row or {"next_version": 1})["next_version"])
        cursor = conn.execute(
            """
            INSERT INTO templates (
                name, document_type, sector_key, original_filename, stored_filename, storage_path,
                placeholders_json, metadata_json, is_active, deleted_at, deleted_by, version, created_by, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)
            """,
            (
                name,
                document_type,
                sector_key,
                original_filename,
                stored_filename,
                storage_path,
                _json_dumps(placeholders, []),
                _json_dumps(metadata, {}),
                1 if activate else 0,
                next_version,
                created_by,
                timestamp,
                timestamp,
            ),
        )
        row = conn.execute("SELECT * FROM templates WHERE id = ?", (cursor.lastrowid,)).fetchone()
    return _serialize_template(row) or {}


def list_templates(document_type: str | None = None, active_only: bool = False) -> list[dict[str, Any]]:
    query = """
        SELECT templates.*, users.full_name AS created_by_name
        FROM templates
        LEFT JOIN users ON users.id = templates.created_by
    """
    conditions: list[str] = []
    params: list[Any] = []
    conditions.append("templates.deleted_at IS NULL")
    if document_type:
        conditions.append("templates.document_type = ?")
        params.append(document_type)
    if active_only:
        conditions.append("templates.is_active = 1")
    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY templates.document_type ASC, templates.version DESC, templates.updated_at DESC"
    with get_connection() as conn:
        rows = conn.execute(query, tuple(params)).fetchall()
    return [_serialize_template(row) or {} for row in rows]


def list_templates_filtered(
    document_type: str | None = None,
    sector_key: str | None = None,
    active_only: bool = True,
    include_deleted: bool = False,
) -> list[dict[str, Any]]:
    query = """
        SELECT templates.*, users.full_name AS created_by_name
        FROM templates
        LEFT JOIN users ON users.id = templates.created_by
    """
    conditions: list[str] = []
    params: list[Any] = []
    if not include_deleted:
        conditions.append("templates.deleted_at IS NULL")
    if document_type:
        conditions.append("templates.document_type = ?")
        params.append(document_type)
    if sector_key:
        conditions.append("templates.sector_key = ?")
        params.append(sector_key)
    if active_only:
        conditions.append("templates.is_active = 1")
    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY templates.updated_at DESC"
    with get_connection() as conn:
        rows = conn.execute(query, tuple(params)).fetchall()
    return [_serialize_template(row) or {} for row in rows]


def get_template_by_id(template_id: int, include_deleted: bool = False) -> dict[str, Any] | None:
    where_clause = "WHERE templates.id = ?"
    if not include_deleted:
        where_clause += " AND templates.deleted_at IS NULL"
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT templates.*, users.full_name AS created_by_name
            FROM templates
            LEFT JOIN users ON users.id = templates.created_by
            """ + where_clause,
            (template_id,),
        ).fetchone()
    return _serialize_template(row)


def get_active_template(document_type: str, sector_key: str | None = None) -> dict[str, Any] | None:
    if sector_key:
        sector_template = get_active_template_for_sector(document_type, sector_key)
        if sector_template:
            return sector_template
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT templates.*, users.full_name AS created_by_name
            FROM templates
            LEFT JOIN users ON users.id = templates.created_by
            WHERE templates.document_type = ? AND templates.is_active = 1 AND templates.deleted_at IS NULL
            ORDER BY templates.updated_at DESC
            LIMIT 1
            """,
            (document_type,),
        ).fetchone()
    return _serialize_template(row)


def get_active_template_for_sector(document_type: str, sector_key: str | None = None) -> dict[str, Any] | None:
    query = """
        SELECT templates.*, users.full_name AS created_by_name
        FROM templates
        LEFT JOIN users ON users.id = templates.created_by
        WHERE templates.document_type = ? AND templates.is_active = 1 AND templates.deleted_at IS NULL
    """
    params: list[Any] = [document_type]
    if sector_key:
        query += " AND templates.sector_key = ?"
        params.append(sector_key)
    query += " ORDER BY templates.updated_at DESC LIMIT 1"
    with get_connection() as conn:
        row = conn.execute(query, tuple(params)).fetchone()
    return _serialize_template(row)


def delete_template(template_id: int, deleted_by: int) -> dict[str, Any] | None:
    timestamp = utc_now()
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE templates
            SET is_active = 0, deleted_at = ?, deleted_by = ?, updated_at = ?
            WHERE id = ? AND deleted_at IS NULL
            """,
            (timestamp, deleted_by, timestamp, template_id),
        )
        row = conn.execute("SELECT * FROM templates WHERE id = ?", (template_id,)).fetchone()
    return _serialize_template(row)


def create_document_placeholder(
    user_id: int,
    tracking_id: str | None,
    sector_key: str | None,
    sector_label: str | None,
    original_filename: str,
    stored_filename: str,
    file_type: str,
    storage_path: str,
    document_type: str | None = None,
    template_id: int | None = None,
    actor_role: str = "user",
) -> dict[str, Any]:
    timestamp = utc_now()
    resolved_sector = get_sector(sector_key) if sector_key else infer_sector_from_document_type(document_type)
    with get_connection() as conn:
        owner = conn.execute("SELECT assigned_mentor_id FROM users WHERE id = ?", (user_id,)).fetchone()
        assigned_mentor_id = owner["assigned_mentor_id"] if owner else None
        cursor = conn.execute(
            """
            INSERT INTO documents (
                user_id, tracking_id, sector_key, sector_label, original_filename, stored_filename, file_type, storage_path,
                raw_text, rag_context, extracted_json, insights_json, validation_json, field_mapping_json,
                document_type, template_id, assigned_mentor_id, current_reviewer_id, current_reviewer_role,
                stage, status, processing_status, processing_error,
                last_action, version, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', '[]', '{}', '{}', '{}', '{}', ?, ?, ?, ?, 'user', 'draft', 'pending', 'queued', '', 'uploaded', 1, ?, ?)
            """,
            (
                user_id,
                tracking_id,
                resolved_sector["key"],
                sector_label or resolved_sector["label"],
                original_filename,
                stored_filename,
                file_type,
                storage_path,
                document_type,
                template_id,
                assigned_mentor_id,
                user_id,
                timestamp,
                timestamp,
            ),
        )
        document_id = cursor.lastrowid
        conn.execute(
            """
            INSERT INTO workflow_history (
                document_id, action, stage, status, notes, metadata_json, changed_by, actor_role,
                from_stage, to_stage, from_status, to_status, changed_at
            )
            VALUES (?, 'upload', 'draft', 'pending', ?, ?, ?, ?, NULL, 'draft', NULL, 'pending', ?)
            """,
            (
                document_id,
                "Document uploaded and queued for AI processing.",
                _json_dumps({"processing_status": "queued", "assigned_mentor_id": assigned_mentor_id}, {}),
                user_id,
                actor_role,
                timestamp,
            ),
        )
        conn.execute(
            """
            INSERT INTO document_versions (
                document_id, version_number, extracted_json, insights_json, validation_json, field_mapping_json,
                generated_path, generated_filename, template_id, changes_summary_json, action, created_at, created_by
            )
            VALUES (?, 1, '{}', '{}', '{}', '{}', NULL, NULL, ?, '[]', 'upload', ?, ?)
            """,
            (document_id, template_id, timestamp, user_id),
        )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    return _serialize_document(row) or {}


def set_document_processing_status(
    document_id: int,
    processing_status: str,
    error_message: str = "",
) -> None:
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE documents
            SET processing_status = ?, processing_error = ?, updated_at = ?
            WHERE id = ?
            """,
            (processing_status, error_message, utc_now(), document_id),
        )


def complete_document_processing(
    document_id: int,
    raw_text: str,
    rag_context: list[dict[str, Any]],
    extracted_data: dict[str, Any],
    insights: dict[str, Any],
    validation: dict[str, Any],
    field_mapping: dict[str, Any],
    template_id: int | None = None,
) -> dict[str, Any]:
    timestamp = utc_now()
    changes_summary = _build_change_summary({}, extracted_data, action="processed")
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE documents
            SET raw_text = ?, rag_context = ?, extracted_json = ?, insights_json = ?, validation_json = ?,
                field_mapping_json = ?, template_id = COALESCE(?, template_id),
                processing_status = 'completed', processing_error = '',
                last_action = 'processed', updated_at = ?
            WHERE id = ?
            """,
            (
                raw_text,
                _json_dumps(rag_context, []),
                _json_dumps(extracted_data, {}),
                _json_dumps(insights, {}),
                _json_dumps(validation, {}),
                _json_dumps(field_mapping, {}),
                template_id,
                timestamp,
                document_id,
            ),
        )
        updated = conn.execute(
            """
            UPDATE document_versions
            SET extracted_json = ?, insights_json = ?, validation_json = ?, field_mapping_json = ?,
                template_id = COALESCE(?, template_id), changes_summary_json = ?, action = 'processed', created_at = ?
            WHERE document_id = ? AND version_number = 1
            """,
            (
                _json_dumps(extracted_data, {}),
                _json_dumps(insights, {}),
                _json_dumps(validation, {}),
                _json_dumps(field_mapping, {}),
                template_id,
                _json_dumps(changes_summary, []),
                timestamp,
                document_id,
            ),
        )
        if updated.rowcount == 0:
            conn.execute(
                """
                INSERT INTO document_versions (
                    document_id, version_number, extracted_json, insights_json, validation_json, field_mapping_json,
                    generated_path, generated_filename, template_id, changes_summary_json, action, created_at, created_by
                )
                SELECT id, 1, ?, ?, ?, ?, NULL, NULL, ?, ?, 'processed', ?, user_id
                FROM documents WHERE id = ?
                """,
                (
                    _json_dumps(extracted_data, {}),
                    _json_dumps(insights, {}),
                    _json_dumps(validation, {}),
                    _json_dumps(field_mapping, {}),
                    template_id,
                    _json_dumps(changes_summary, []),
                    timestamp,
                    document_id,
                ),
            )
        current = conn.execute("SELECT user_id, stage, status FROM documents WHERE id = ?", (document_id,)).fetchone()
        if current:
            conn.execute(
                """
                INSERT INTO workflow_history (
                    document_id, action, stage, status, notes, metadata_json, changed_by, actor_role,
                    from_stage, to_stage, from_status, to_status, changed_at
                )
                VALUES (?, 'processed', ?, ?, ?, ?, ?, 'system', ?, ?, ?, ?, ?)
                """,
                (
                    document_id,
                    current["stage"],
                    current["status"],
                    "AI extraction and validation completed.",
                    _json_dumps({"processing_status": "completed", "template_id": template_id}, {}),
                    current["user_id"],
                    current["stage"],
                    current["stage"],
                    current["status"],
                    current["status"],
                    timestamp,
                ),
            )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    return _serialize_document(row) or {}


def fail_document_processing(document_id: int, error_message: str) -> dict[str, Any] | None:
    timestamp = utc_now()
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE documents
            SET processing_status = 'failed', processing_error = ?, last_action = 'processing_failed', updated_at = ?
            WHERE id = ?
            """,
            (error_message, timestamp, document_id),
        )
        current = conn.execute("SELECT user_id, stage, status FROM documents WHERE id = ?", (document_id,)).fetchone()
        if current:
            conn.execute(
                """
                INSERT INTO workflow_history (
                    document_id, action, stage, status, notes, metadata_json, changed_by, actor_role,
                    from_stage, to_stage, from_status, to_status, changed_at
                )
                VALUES (?, 'processing_failed', ?, ?, ?, ?, ?, 'system', ?, ?, ?, ?, ?)
                """,
                (
                    document_id,
                    current["stage"],
                    current["status"],
                    "AI processing failed.",
                    _json_dumps({"processing_status": "failed", "error": error_message}, {}),
                    current["user_id"],
                    current["stage"],
                    current["stage"],
                    current["status"],
                    current["status"],
                    timestamp,
                ),
            )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    return _serialize_document(row)


def apply_document_ai_auto_fix(
    document_id: int,
    extracted_data: dict[str, Any],
    insights: dict[str, Any],
    validation: dict[str, Any],
    field_mapping: dict[str, Any],
    changes: list[str],
    changed_by: int,
    actor_role: str = "user",
) -> dict[str, Any] | None:
    timestamp = utc_now()
    with get_connection() as conn:
        current_document = conn.execute(
            """
            SELECT id, version, stage, status, extracted_json
            FROM documents
            WHERE id = ?
            """,
            (document_id,),
        ).fetchone()
        if not current_document:
            return None

        previous_extracted = _json_loads(current_document["extracted_json"], {})
        existing_version = conn.execute(
            """
            SELECT changes_summary_json
            FROM document_versions
            WHERE document_id = ? AND version_number = ?
            """,
            (document_id, current_document["version"]),
        ).fetchone()
        existing_changes = _json_loads(existing_version["changes_summary_json"], []) if existing_version else []
        change_summary = existing_changes + [
            change
            for change in (changes or _build_change_summary(previous_extracted, extracted_data, action="ai_auto_fix"))
            if change not in existing_changes
        ]

        conn.execute(
            """
            UPDATE documents
            SET extracted_json = ?, insights_json = ?, validation_json = ?, field_mapping_json = ?,
                last_action = 'ai_auto_fix', updated_at = ?
            WHERE id = ?
            """,
            (
                _json_dumps(extracted_data, {}),
                _json_dumps(insights, {}),
                _json_dumps(validation, {}),
                _json_dumps(field_mapping, {}),
                timestamp,
                document_id,
            ),
        )
        conn.execute(
            """
            UPDATE document_versions
            SET extracted_json = ?, insights_json = ?, validation_json = ?, field_mapping_json = ?,
                changes_summary_json = ?, created_at = ?, created_by = ?
            WHERE document_id = ? AND version_number = ?
            """,
            (
                _json_dumps(extracted_data, {}),
                _json_dumps(insights, {}),
                _json_dumps(validation, {}),
                _json_dumps(field_mapping, {}),
                _json_dumps(change_summary, []),
                timestamp,
                changed_by,
                document_id,
                current_document["version"],
            ),
        )
        conn.execute(
            """
            INSERT INTO workflow_history (
                document_id, action, stage, status, notes, metadata_json, changed_by, actor_role,
                from_stage, to_stage, from_status, to_status, changed_at
            )
            VALUES (?, 'ai_auto_fix', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                document_id,
                current_document["stage"],
                current_document["status"],
                "AI assistant applied automatic field corrections.",
                _json_dumps({"changes": changes, "updated_fields": sorted(extracted_data.keys())}, {}),
                changed_by,
                actor_role,
                current_document["stage"],
                current_document["stage"],
                current_document["status"],
                current_document["status"],
                timestamp,
            ),
        )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    return _serialize_document(row)


def get_document_by_id(document_id: int, user_id: int | None = None) -> dict[str, Any] | None:
    query = """
        SELECT
            documents.*,
            users.full_name AS owner_name,
            users.email AS owner_email,
            users.role AS owner_role,
            templates.name AS template_name,
            templates.original_filename AS template_source_filename,
            mentors.full_name AS assigned_mentor_name,
            reviewers.full_name AS current_reviewer_name,
            (
                SELECT workflow_history.notes
                FROM workflow_history
                WHERE workflow_history.document_id = documents.id
                  AND TRIM(COALESCE(workflow_history.notes, '')) != ''
                  AND workflow_history.actor_role != 'system'
                ORDER BY workflow_history.changed_at DESC, workflow_history.id DESC
                LIMIT 1
            ) AS latest_feedback_note,
            (
                SELECT workflow_history.actor_role
                FROM workflow_history
                WHERE workflow_history.document_id = documents.id
                  AND TRIM(COALESCE(workflow_history.notes, '')) != ''
                  AND workflow_history.actor_role != 'system'
                ORDER BY workflow_history.changed_at DESC, workflow_history.id DESC
                LIMIT 1
            ) AS latest_feedback_role,
            (
                SELECT workflow_history.changed_at
                FROM workflow_history
                WHERE workflow_history.document_id = documents.id
                  AND TRIM(COALESCE(workflow_history.notes, '')) != ''
                  AND workflow_history.actor_role != 'system'
                ORDER BY workflow_history.changed_at DESC, workflow_history.id DESC
                LIMIT 1
            ) AS latest_feedback_at
        FROM documents
        LEFT JOIN users ON users.id = documents.user_id
        LEFT JOIN templates ON templates.id = documents.template_id
        LEFT JOIN users AS mentors ON mentors.id = documents.assigned_mentor_id
        LEFT JOIN users AS reviewers ON reviewers.id = documents.current_reviewer_id
        WHERE documents.id = ?
    """
    params: tuple[Any, ...] = (document_id,)
    if user_id is not None:
        query += " AND documents.user_id = ?"
        params = (document_id, user_id)
    with get_connection() as conn:
        row = conn.execute(query, params).fetchone()
    return _serialize_document(row)


def list_documents(
    user: dict[str, Any],
    document_type: str | None = None,
    sector_key: str | None = None,
    status: str | None = None,
    processing_status: str | None = None,
    limit: int = 100,
) -> list[dict[str, Any]]:
    query = """
        SELECT
            documents.*,
            users.full_name AS owner_name,
            users.email AS owner_email,
            users.role AS owner_role,
            templates.name AS template_name,
            templates.original_filename AS template_source_filename,
            mentors.full_name AS assigned_mentor_name,
            reviewers.full_name AS current_reviewer_name,
            (
                SELECT workflow_history.notes
                FROM workflow_history
                WHERE workflow_history.document_id = documents.id
                  AND TRIM(COALESCE(workflow_history.notes, '')) != ''
                  AND workflow_history.actor_role != 'system'
                ORDER BY workflow_history.changed_at DESC, workflow_history.id DESC
                LIMIT 1
            ) AS latest_feedback_note,
            (
                SELECT workflow_history.actor_role
                FROM workflow_history
                WHERE workflow_history.document_id = documents.id
                  AND TRIM(COALESCE(workflow_history.notes, '')) != ''
                  AND workflow_history.actor_role != 'system'
                ORDER BY workflow_history.changed_at DESC, workflow_history.id DESC
                LIMIT 1
            ) AS latest_feedback_role,
            (
                SELECT workflow_history.changed_at
                FROM workflow_history
                WHERE workflow_history.document_id = documents.id
                  AND TRIM(COALESCE(workflow_history.notes, '')) != ''
                  AND workflow_history.actor_role != 'system'
                ORDER BY workflow_history.changed_at DESC, workflow_history.id DESC
                LIMIT 1
            ) AS latest_feedback_at
        FROM documents
        LEFT JOIN users ON users.id = documents.user_id
        LEFT JOIN templates ON templates.id = documents.template_id
        LEFT JOIN users AS mentors ON mentors.id = documents.assigned_mentor_id
        LEFT JOIN users AS reviewers ON reviewers.id = documents.current_reviewer_id
    """
    conditions: list[str] = []
    params: list[Any] = []
    if user.get("role") == "user":
        conditions.append("documents.user_id = ?")
        params.append(user["id"])
    if user.get("role") == "mentor":
        conditions.append("documents.assigned_mentor_id = ?")
        params.append(user["id"])
    if document_type:
        conditions.append("documents.document_type = ?")
        params.append(document_type)
    if sector_key:
        conditions.append("documents.sector_key = ?")
        params.append(sector_key)
    if status:
        conditions.append("documents.status = ?")
        params.append(status)
    if processing_status:
        conditions.append("documents.processing_status = ?")
        params.append(processing_status)
    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY documents.updated_at DESC LIMIT ?"
    params.append(limit)
    with get_connection() as conn:
        rows = conn.execute(query, tuple(params)).fetchall()
    return [_serialize_document(row) or {} for row in rows]


def get_dashboard_summary(user: dict[str, Any]) -> dict[str, Any]:
    documents = list_documents(user=user, limit=500)
    is_admin_role = str(user.get("role") or "").strip().lower() in {"admin", "administrator", "administrative"}
    templates = list_templates(active_only=False) if is_admin_role else list_templates(active_only=True)
    status_counts = {
        "pending": 0,
        "approved": 0,
        "rejected": 0,
    }
    processing_counts = {
        "queued": 0,
        "processing": 0,
        "completed": 0,
        "failed": 0,
    }
    sector_counts: dict[str, int] = {}
    document_type_counts: dict[str, int] = {}
    for document in documents:
        status_counts[document["status"]] = status_counts.get(document["status"], 0) + 1
        processing_counts[document["processing_status"]] = processing_counts.get(document["processing_status"], 0) + 1
        sector_counts[document["sector_key"]] = sector_counts.get(document["sector_key"], 0) + 1
        doc_type_key = document.get("document_type") or "unknown"
        document_type_counts[doc_type_key] = document_type_counts.get(doc_type_key, 0) + 1

    pending_admin_actions = len(
        [
            document for document in documents
            if document["processing_status"] == "completed" and document["stage"] == "admin_review" and document["status"] == "pending"
        ]
    )
    mentor_review_queue = len(
        [
            document for document in documents
            if document["processing_status"] == "completed" and document["stage"] == "mentor_review" and document["status"] == "pending"
        ]
    )
    founder_draft_queue = len(
        [
            document for document in documents
            if document["processing_status"] == "completed" and document["stage"] == "draft"
        ]
    )

    queues = {
        "pending_admin_actions": pending_admin_actions,
        "mentor_review_queue": mentor_review_queue,
        "founder_draft_queue": founder_draft_queue,
        "rejected_documents": len([document for document in documents if document["status"] == "rejected"]),
        "approved_documents": len([document for document in documents if document["status"] == "approved"]),
    }

    role_highlights = {
        "user": {
            "focus": "Track your startup requests, review extraction quality, and download approved outputs.",
            "primary_queue": len(
                [
                    document for document in documents
                    if document["status"] == "pending" and document["stage"] in {"draft", "mentor_review", "admin_review"}
                ]
            ),
        },
        "mentor": {
            "focus": "Review assigned founder documents, approve them for admin review, or send them back with corrections.",
            "primary_queue": mentor_review_queue,
        },
        "admin": {
            "focus": "Assign mentors, govern templates, apply e-signatures, and approve institution-ready outputs.",
            "primary_queue": pending_admin_actions,
        },
        "administrative": {
            "focus": "Review founder submissions, manage templates, and return precise feedback before final release.",
            "primary_queue": pending_admin_actions,
        },
    }

    return {
        "role": user.get("role"),
        "totals": {
            "documents": len(documents),
            "templates": len(templates),
            "pending_admin_actions": pending_admin_actions,
            "mentor_review_queue": mentor_review_queue,
            "founder_draft_queue": founder_draft_queue,
        },
        "queues": queues,
        "role_highlights": role_highlights.get(user.get("role"), role_highlights["user"]),
        "by_status": status_counts,
        "by_processing_status": processing_counts,
        "by_sector": sector_counts,
        "by_document_type": document_type_counts,
        "recent_documents": documents[:8],
        "templates": templates[:12],
    }


def generate_tracking_id(sector_key: str, sector_code: str) -> str:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT COUNT(*) AS count FROM documents WHERE sector_key = ? OR tracking_id LIKE ?",
            (sector_key, f"{sector_code}-%"),
        ).fetchone()
    next_number = int((row or {"count": 0})["count"]) + 1
    return f"{sector_code}-{next_number:04d}"


def list_documents_for_rag(
    limit: int = 40,
    document_type: str | None = None,
    completed_only: bool = True,
) -> list[dict[str, Any]]:
    query = """
        SELECT id, original_filename, document_type, raw_text, extracted_json, validation_json,
               field_mapping_json, template_id, sector_key, stage, status, processing_status, updated_at
        FROM documents
    """
    conditions: list[str] = []
    params: list[Any] = []
    if document_type:
        conditions.append("document_type = ?")
        params.append(document_type)
    if completed_only:
        conditions.append("processing_status = 'completed'")
    if conditions:
        query += " WHERE " + " AND ".join(conditions)
    query += " ORDER BY updated_at DESC LIMIT ?"
    params.append(limit)
    with get_connection() as conn:
        rows = conn.execute(query, tuple(params)).fetchall()
    items: list[dict[str, Any]] = []
    for row in rows:
        item = dict(row)
        item["extracted_data"] = _json_loads(item.pop("extracted_json", "{}"), {})
        item["validation"] = _json_loads(item.pop("validation_json", "{}"), {})
        item["field_mapping"] = _json_loads(item.pop("field_mapping_json", "{}"), {})
        items.append(item)
    return items


def update_document_generation(
    document_id: int,
    document_type: str,
    template_id: int | None,
    sector_key: str | None,
    sector_label: str | None,
    tracking_id: str | None,
    assigned_mentor_id: int | None,
    extracted_data: dict[str, Any],
    insights: dict[str, Any],
    validation: dict[str, Any],
    field_mapping: dict[str, Any],
    generated_path: str,
    generated_filename: str,
    version_number: int,
    created_by: int,
    actor_role: str = "user",
) -> dict[str, Any]:
    timestamp = utc_now()
    with get_connection() as conn:
        current_row = conn.execute(
            "SELECT stage, status, sector_key, tracking_id, extracted_json, assigned_mentor_id FROM documents WHERE id = ?",
            (document_id,),
        ).fetchone()
        from_stage = current_row["stage"] if current_row else "draft"
        from_status = current_row["status"] if current_row else "pending"
        previous_extracted = _json_loads(current_row["extracted_json"], {}) if current_row else {}
        resolved_mentor_id = assigned_mentor_id if assigned_mentor_id is not None else (
            current_row["assigned_mentor_id"] if current_row else None
        )
        next_stage = "mentor_review" if resolved_mentor_id else "admin_review"
        next_reviewer_id = resolved_mentor_id if resolved_mentor_id else None
        next_reviewer_role = "mentor" if resolved_mentor_id else "admin"
        workflow_note = (
            "Generated document moved to mentor review."
            if resolved_mentor_id
            else "Generated document moved to administration for final review."
        )
        changes_summary = _build_change_summary(
            previous_extracted,
            extracted_data,
            action="generate",
            template_id=template_id,
        )
        conn.execute(
            """
            UPDATE documents
            SET document_type = ?, template_id = COALESCE(?, template_id),
                tracking_id = COALESCE(?, tracking_id),
                sector_key = COALESCE(?, sector_key),
                sector_label = COALESCE(?, sector_label),
                assigned_mentor_id = COALESCE(?, assigned_mentor_id),
                current_reviewer_id = ?,
                current_reviewer_role = ?,
                extracted_json = ?, insights_json = ?, validation_json = ?, field_mapping_json = ?,
                generated_path = ?, generated_filename = ?, version = ?,
                stage = ?, status = 'pending',
                processing_status = 'completed', processing_error = '',
                last_action = 'generated', updated_at = ?
            WHERE id = ?
            """,
            (
                document_type,
                template_id,
                tracking_id,
                sector_key,
                sector_label,
                resolved_mentor_id,
                next_reviewer_id,
                next_reviewer_role,
                _json_dumps(extracted_data, {}),
                _json_dumps(insights, {}),
                _json_dumps(validation, {}),
                _json_dumps(field_mapping, {}),
                generated_path,
                generated_filename,
                version_number,
                next_stage,
                timestamp,
                document_id,
            ),
        )
        conn.execute(
            """
            INSERT INTO workflow_history (
                document_id, action, stage, status, notes, metadata_json, changed_by, actor_role,
                from_stage, to_stage, from_status, to_status, changed_at
            )
            VALUES (?, 'generate', ?, 'pending', ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
            """,
            (
                document_id,
                next_stage,
                workflow_note,
                _json_dumps(
                    {
                        "generated_filename": generated_filename,
                        "template_id": template_id,
                        "tracking_id": tracking_id or (current_row["tracking_id"] if current_row else None),
                        "sector_key": sector_key or (current_row["sector_key"] if current_row else None),
                        "assigned_mentor_id": resolved_mentor_id,
                        "current_reviewer_role": next_reviewer_role,
                    },
                    {},
                ),
                created_by,
                actor_role,
                from_stage,
                next_stage,
                from_status,
                timestamp,
            ),
        )
        conn.execute(
            """
            INSERT INTO document_versions (
                document_id, version_number, extracted_json, insights_json, validation_json, field_mapping_json,
                generated_path, generated_filename, template_id, changes_summary_json, action, created_at, created_by
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'generate', ?, ?)
            """,
            (
                document_id,
                version_number,
                _json_dumps(extracted_data, {}),
                _json_dumps(insights, {}),
                _json_dumps(validation, {}),
                _json_dumps(field_mapping, {}),
                generated_path,
                generated_filename,
                template_id,
                _json_dumps(changes_summary, []),
                timestamp,
                created_by,
            ),
        )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    return _serialize_document(row) or {}


def update_workflow(
    document_id: int,
    stage: str,
    status: str,
    notes: str | None,
    changed_by: int,
    actor_role: str,
    action: str = "status_update",
    metadata: dict[str, Any] | None = None,
    current_reviewer_id: int | None = None,
    current_reviewer_role: str | None = None,
    preserve_current_reviewer: bool = True,
) -> dict[str, Any]:
    timestamp = utc_now()
    with get_connection() as conn:
        current_row = conn.execute(
            "SELECT stage, status, current_reviewer_id, current_reviewer_role FROM documents WHERE id = ?",
            (document_id,),
        ).fetchone()
        from_stage = current_row["stage"] if current_row else None
        from_status = current_row["status"] if current_row else None
        if preserve_current_reviewer:
            next_reviewer_id = current_reviewer_id if current_reviewer_id is not None else (
                current_row["current_reviewer_id"] if current_row else None
            )
            next_reviewer_role = current_reviewer_role or (
                current_row["current_reviewer_role"] if current_row else "user"
            )
        else:
            next_reviewer_id = current_reviewer_id
            next_reviewer_role = current_reviewer_role or "user"
        conn.execute(
            """
            UPDATE documents
            SET stage = ?, status = ?, current_reviewer_id = ?, current_reviewer_role = ?, last_action = ?, updated_at = ?
            WHERE id = ?
            """,
            (stage, status, next_reviewer_id, next_reviewer_role, action, timestamp, document_id),
        )
        conn.execute(
            """
            INSERT INTO workflow_history (
                document_id, action, stage, status, notes, metadata_json, changed_by, actor_role,
                from_stage, to_stage, from_status, to_status, changed_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                document_id,
                action,
                stage,
                status,
                notes or "",
                _json_dumps(metadata, {}),
                changed_by,
                actor_role,
                from_stage,
                stage,
                from_status,
                status,
                timestamp,
            ),
        )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    return _serialize_document(row) or {}


def get_workflow_history(document_id: int) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT
                workflow_history.id,
                workflow_history.document_id,
                workflow_history.action,
                workflow_history.stage,
                workflow_history.status,
                workflow_history.notes,
                workflow_history.metadata_json,
                workflow_history.changed_at,
                workflow_history.changed_by,
                workflow_history.actor_role,
                workflow_history.from_stage,
                workflow_history.to_stage,
                workflow_history.from_status,
                workflow_history.to_status,
                users.full_name AS changed_by_name
            FROM workflow_history
            LEFT JOIN users ON users.id = workflow_history.changed_by
            WHERE document_id = ?
            ORDER BY changed_at ASC
            """,
            (document_id,),
        ).fetchall()
    items: list[dict[str, Any]] = []
    for row in rows:
        item = dict(row)
        item["metadata"] = _json_loads(item.pop("metadata_json", "{}"), {})
        items.append(item)
    return items


def get_version_history(document_id: int) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT
                document_versions.id,
                document_versions.document_id,
                document_versions.version_number,
                document_versions.extracted_json,
                document_versions.insights_json,
                document_versions.validation_json,
                document_versions.field_mapping_json,
                document_versions.generated_path,
                document_versions.generated_filename,
                document_versions.template_id,
                document_versions.changes_summary_json,
                document_versions.action,
                document_versions.created_at,
                document_versions.created_by,
                users.full_name AS created_by_name
            FROM document_versions
            LEFT JOIN users ON users.id = document_versions.created_by
            WHERE document_id = ?
            ORDER BY version_number ASC
            """,
            (document_id,),
        ).fetchall()
    items: list[dict[str, Any]] = []
    for row in rows:
        item = dict(row)
        item["extracted_data"] = _json_loads(item.pop("extracted_json", "{}"), {})
        item["insights"] = _json_loads(item.pop("insights_json", "{}"), {})
        item["validation"] = _json_loads(item.pop("validation_json", "{}"), {})
        item["field_mapping"] = _json_loads(item.pop("field_mapping_json", "{}"), {})
        item["changes_summary"] = _json_loads(item.pop("changes_summary_json", "[]"), [])
        item["edited_by"] = item.get("created_by")
        item["edited_by_name"] = item.get("created_by_name")
        items.append(item)
    return items


def get_document_version(document_id: int, version_number: int) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT
                document_versions.*,
                users.full_name AS created_by_name
            FROM document_versions
            LEFT JOIN users ON users.id = document_versions.created_by
            WHERE document_versions.document_id = ? AND document_versions.version_number = ?
            """,
            (document_id, version_number),
        ).fetchone()
    if not row:
        return None
    item = dict(row)
    item["extracted_data"] = _json_loads(item.pop("extracted_json", "{}"), {})
    item["insights"] = _json_loads(item.pop("insights_json", "{}"), {})
    item["validation"] = _json_loads(item.pop("validation_json", "{}"), {})
    item["field_mapping"] = _json_loads(item.pop("field_mapping_json", "{}"), {})
    item["changes_summary"] = _json_loads(item.pop("changes_summary_json", "[]"), [])
    item["edited_by_name"] = item.get("created_by_name")
    return item


def finalize_document_approval(
    document_id: int,
    generated_path: str,
    generated_filename: str,
    changed_by: int,
    actor_role: str,
    notes: str | None = None,
    signature_metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    timestamp = utc_now()
    with get_connection() as conn:
        current_document = conn.execute(
            "SELECT * FROM documents WHERE id = ?",
            (document_id,),
        ).fetchone()
        if not current_document:
            return {}
        next_version = int(current_document["version"]) + 1
        changes_summary = [
            "Administrative approval completed.",
            "E-signature applied to the final approved document.",
        ]
        conn.execute(
            """
            UPDATE documents
            SET generated_path = ?, generated_filename = ?, version = ?,
                current_reviewer_id = user_id, current_reviewer_role = 'user',
                stage = 'approved', status = 'approved', last_action = 'approve',
                updated_at = ?
            WHERE id = ?
            """,
            (
                generated_path,
                generated_filename,
                next_version,
                timestamp,
                document_id,
            ),
        )
        conn.execute(
            """
            INSERT INTO workflow_history (
                document_id, action, stage, status, notes, metadata_json, changed_by, actor_role,
                from_stage, to_stage, from_status, to_status, changed_at
            )
            VALUES (?, 'approve', 'approved', 'approved', ?, ?, ?, ?, ?, 'approved', ?, 'approved', ?)
            """,
            (
                document_id,
                notes or "Document approved and e-signed by administration.",
                _json_dumps(signature_metadata, {}),
                changed_by,
                actor_role,
                current_document["stage"],
                current_document["status"],
                timestamp,
            ),
        )
        conn.execute(
            """
            INSERT INTO document_versions (
                document_id, version_number, extracted_json, insights_json, validation_json, field_mapping_json,
                generated_path, generated_filename, template_id, changes_summary_json, action, created_at, created_by
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approve', ?, ?)
            """,
            (
                document_id,
                next_version,
                current_document["extracted_json"],
                current_document["insights_json"],
                current_document["validation_json"],
                current_document["field_mapping_json"],
                generated_path,
                generated_filename,
                current_document["template_id"],
                _json_dumps(changes_summary, []),
                timestamp,
                changed_by,
            ),
        )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    return _serialize_document(row) or {}


def rollback_document_to_version(
    document_id: int,
    version_number: int,
    changed_by: int,
    actor_role: str,
    notes: str | None = None,
) -> dict[str, Any]:
    timestamp = utc_now()
    with get_connection() as conn:
        current_document = conn.execute(
            "SELECT * FROM documents WHERE id = ?",
            (document_id,),
        ).fetchone()
        target_version = conn.execute(
            """
            SELECT * FROM document_versions
            WHERE document_id = ? AND version_number = ?
            """,
            (document_id, version_number),
        ).fetchone()
        if not current_document or not target_version:
            return {}
        next_version = int(current_document["version"]) + 1
        conn.execute(
            """
            UPDATE documents
            SET extracted_json = ?, insights_json = ?, validation_json = ?, field_mapping_json = ?,
                generated_path = ?, generated_filename = ?, template_id = ?, version = ?,
                current_reviewer_id = user_id, current_reviewer_role = 'user',
                stage = 'draft', status = 'pending', last_action = 'rollback',
                updated_at = ?
            WHERE id = ?
            """,
            (
                target_version["extracted_json"],
                target_version["insights_json"],
                target_version["validation_json"],
                target_version["field_mapping_json"],
                target_version["generated_path"],
                target_version["generated_filename"],
                target_version["template_id"],
                next_version,
                timestamp,
                document_id,
            ),
        )
        conn.execute(
            """
            INSERT INTO workflow_history (
                document_id, action, stage, status, notes, metadata_json, changed_by, actor_role,
                from_stage, to_stage, from_status, to_status, changed_at
            )
            VALUES (?, 'rollback', 'draft', 'pending', ?, ?, ?, ?, ?, 'draft', ?, 'pending', ?)
            """,
            (
                document_id,
                notes or f"Rolled back to version {version_number}.",
                _json_dumps({"rolled_back_to_version": version_number}, {}),
                changed_by,
                actor_role,
                current_document["stage"],
                current_document["status"],
                timestamp,
            ),
        )
        conn.execute(
            """
            INSERT INTO document_versions (
                document_id, version_number, extracted_json, insights_json, validation_json, field_mapping_json,
                generated_path, generated_filename, template_id, changes_summary_json, action, created_at, created_by
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'rollback', ?, ?)
            """,
            (
                document_id,
                next_version,
                target_version["extracted_json"],
                target_version["insights_json"],
                target_version["validation_json"],
                target_version["field_mapping_json"],
                target_version["generated_path"],
                target_version["generated_filename"],
                target_version["template_id"],
                _json_dumps(
                    _build_change_summary(
                        _json_loads(current_document["extracted_json"], {}),
                        _json_loads(target_version["extracted_json"], {}),
                        action="rollback",
                        version_number=version_number,
                    ),
                    [],
                ),
                timestamp,
                changed_by,
            ),
        )
        row = conn.execute("SELECT * FROM documents WHERE id = ?", (document_id,)).fetchone()
    return _serialize_document(row) or {}
