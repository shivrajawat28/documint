from fastapi import APIRouter, Depends, HTTPException, status

from backend.database.db import count_users, create_user, get_user_by_email
from backend.models.user import UserLoginRequest, UserSignupRequest
from backend.utils.auth_utils import create_access_token, get_current_user, hash_password, verify_password
from backend.utils.response import success_response


router = APIRouter(tags=["Authentication"])
ALLOWED_SIGNUP_ROLES = {"user", "mentor", "admin"}


@router.post("/signup")
def signup(payload: UserSignupRequest) -> dict:
    email = payload.email.strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=400, detail="A valid email address is required.")
    if get_user_by_email(email):
        raise HTTPException(status_code=409, detail="A user with this email already exists.")
    requested_role = payload.role.strip().lower()
    if requested_role == "administrator":
        requested_role = "admin"
    if requested_role not in ALLOWED_SIGNUP_ROLES:
        raise HTTPException(status_code=400, detail="Please choose a valid platform role.")
    is_first_user = count_users() == 0
    if requested_role == "admin" and not is_first_user:
        raise HTTPException(status_code=403, detail="Administrator accounts can only be provisioned by the platform owner.")
    role = "admin" if is_first_user else requested_role
    user = create_user(
        full_name=payload.full_name,
        email=email,
        password_hash=hash_password(payload.password),
        role=role,
        department=payload.department,
    )
    access_token = create_access_token(str(user["id"]))
    return success_response(
        data={
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "id": user["id"],
                "full_name": user["full_name"],
                "email": user["email"],
                "role": user["role"],
                "department": user.get("department"),
                "assigned_mentor_id": user.get("assigned_mentor_id"),
                "assigned_mentor_name": user.get("assigned_mentor_name"),
                "has_signature": user.get("has_signature", False),
                "created_at": user["created_at"],
            },
        },
        message="Signup completed successfully.",
    )


@router.post("/login")
def login(payload: UserLoginRequest) -> dict:
    user = get_user_by_email(payload.email)
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    access_token = create_access_token(str(user["id"]))
    return success_response(
        data={
            "access_token": access_token,
            "token_type": "bearer",
            "user": {
                "id": user["id"],
                "full_name": user["full_name"],
                "email": user["email"],
                "role": user["role"],
                "department": user.get("department"),
                "assigned_mentor_id": user.get("assigned_mentor_id"),
                "assigned_mentor_name": user.get("assigned_mentor_name"),
                "has_signature": user.get("has_signature", False),
                "created_at": user["created_at"],
            },
        },
        message="Login successful.",
    )


@router.get("/me")
def get_me(current_user: dict = Depends(get_current_user)) -> dict:
    return success_response(
        data={
            "user": {
                "id": current_user["id"],
                "full_name": current_user["full_name"],
                "email": current_user["email"],
                "role": current_user["role"],
                "department": current_user.get("department"),
                "assigned_mentor_id": current_user.get("assigned_mentor_id"),
                "assigned_mentor_name": current_user.get("assigned_mentor_name"),
                "has_signature": current_user.get("has_signature", False),
                "created_at": current_user["created_at"],
            }
        },
        message="Authenticated user retrieved successfully.",
    )
