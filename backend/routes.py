import random
import string
import uuid
from pathlib import Path
from typing import Annotated, Any

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from auth import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from config import ROOT_DIR
from database import get_db
from models import Board, BoardMood, Stroke, User

router = APIRouter()

UPLOAD_DIR = ROOT_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

ALLOWED_MEDIA_TYPES = {
    "image/png": ".png",
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/gif": ".gif",
    "image/webp": ".webp",
}
MAX_UPLOAD_BYTES = 8 * 1024 * 1024


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict[str, Any]


class BoardResponse(BaseModel):
    id: int
    board_code: str
    user1_id: int | None
    user2_id: int | None
    stroke_count: int = 0


class JoinBoardRequest(BaseModel):
    board_code: str = Field(min_length=4, max_length=32)


class ClearBoardRequest(BaseModel):
    board_code: str


class MoodRequest(BaseModel):
    emoji: str = Field(min_length=1, max_length=16)
    text: str = Field(min_length=1, max_length=120)


def _mood_payload(mood: BoardMood, user_name: str | None = None) -> dict[str, Any]:
    return {
        "user_id": mood.user_id,
        "emoji": mood.emoji,
        "text": mood.text,
        "user_name": user_name,
    }


def _generate_board_code() -> str:
    suffix = "".join(random.choices(string.ascii_uppercase + string.digits, k=5))
    return f"LOVE-{suffix}"


def _board_payload(board: Board, stroke_count: int | None = None) -> dict[str, Any]:
    return {
        "id": board.id,
        "board_code": board.board_code,
        "user1_id": board.user1_id,
        "user2_id": board.user2_id,
        "stroke_count": stroke_count if stroke_count is not None else len(board.strokes),
    }


@router.post("/register", response_model=AuthResponse)
def register(body: RegisterRequest, db: Annotated[Session, Depends(get_db)]) -> dict[str, Any]:
    existing = db.query(User).filter(User.email == body.email.lower()).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email already registered")

    user = User(
        name=body.name.strip(),
        email=body.email.lower(),
        password_hash=hash_password(body.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "name": user.name, "email": user.email},
    }


@router.post("/login", response_model=AuthResponse)
def login(body: LoginRequest, db: Annotated[Session, Depends(get_db)]) -> dict[str, Any]:
    user = db.query(User).filter(User.email == body.email.lower()).first()
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    token = create_access_token(user.id, user.email)
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "name": user.name, "email": user.email},
    }


@router.post("/logout")
def logout() -> dict[str, str]:
    # JWT is client-held; client clears token. Endpoint kept for API completeness.
    return {"message": "Logged out"}


@router.get("/me")
def me(user: Annotated[User, Depends(get_current_user)]) -> dict[str, Any]:
    return {"id": user.id, "name": user.name, "email": user.email}


@router.post("/board/create")
def create_board(
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    # Reuse an existing board owned by this user if present
    existing = (
        db.query(Board)
        .filter((Board.user1_id == user.id) | (Board.user2_id == user.id))
        .order_by(Board.id.desc())
        .first()
    )
    if existing:
        return _board_payload(existing, db.query(Stroke).filter(Stroke.board_id == existing.id).count())

    for _ in range(10):
        code = _generate_board_code()
        if not db.query(Board).filter(Board.board_code == code).first():
            board = Board(board_code=code, user1_id=user.id)
            db.add(board)
            db.commit()
            db.refresh(board)
            return _board_payload(board, 0)

    raise HTTPException(status_code=500, detail="Could not generate unique board code")


@router.post("/board/join")
def join_board(
    body: JoinBoardRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    code = body.board_code.strip().upper()
    board = db.query(Board).filter(Board.board_code == code).first()
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")

    if user.id in (board.user1_id, board.user2_id):
        return _board_payload(board, db.query(Stroke).filter(Stroke.board_id == board.id).count())

    if board.user1_id is None:
        board.user1_id = user.id
    elif board.user2_id is None:
        board.user2_id = user.id
    else:
        raise HTTPException(status_code=400, detail="Board already has two partners")

    db.commit()
    db.refresh(board)
    return _board_payload(board, db.query(Stroke).filter(Stroke.board_id == board.id).count())


@router.get("/board/{board_code}")
def get_board(
    board_code: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    board = db.query(Board).filter(Board.board_code == board_code.upper()).first()
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    if user.id not in (board.user1_id, board.user2_id):
        raise HTTPException(status_code=403, detail="Not a member of this board")
    return _board_payload(board, db.query(Stroke).filter(Stroke.board_id == board.id).count())


@router.get("/board/{board_code}/history")
def board_history(
    board_code: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    board = db.query(Board).filter(Board.board_code == board_code.upper()).first()
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    if user.id not in (board.user1_id, board.user2_id):
        raise HTTPException(status_code=403, detail="Not a member of this board")

    strokes = (
        db.query(Stroke)
        .filter(Stroke.board_id == board.id)
        .order_by(Stroke.id.asc())
        .all()
    )
    return {
        "board_code": board.board_code,
        "strokes": [s.stroke_json for s in strokes],
    }


@router.post("/board/clear")
def clear_board(
    body: ClearBoardRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, str]:
    board = db.query(Board).filter(Board.board_code == body.board_code.upper()).first()
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    if user.id not in (board.user1_id, board.user2_id):
        raise HTTPException(status_code=403, detail="Not a member of this board")

    db.query(Stroke).filter(Stroke.board_id == board.id).delete()
    db.commit()
    return {"message": "Board cleared"}


@router.get("/board/{board_code}/moods")
def get_moods(
    board_code: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    board = db.query(Board).filter(Board.board_code == board_code.upper()).first()
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    if user.id not in (board.user1_id, board.user2_id):
        raise HTTPException(status_code=403, detail="Not a member of this board")

    moods = db.query(BoardMood).filter(BoardMood.board_id == board.id).all()
    users = {
        u.id: u.name
        for u in db.query(User).filter(User.id.in_([m.user_id for m in moods] or [0])).all()
    }
    return {
        "moods": [_mood_payload(m, users.get(m.user_id)) for m in moods],
    }


@router.post("/board/{board_code}/mood")
def set_mood(
    board_code: str,
    body: MoodRequest,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
) -> dict[str, Any]:
    board = db.query(Board).filter(Board.board_code == board_code.upper()).first()
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    if user.id not in (board.user1_id, board.user2_id):
        raise HTTPException(status_code=403, detail="Not a member of this board")

    mood = (
        db.query(BoardMood)
        .filter(BoardMood.board_id == board.id, BoardMood.user_id == user.id)
        .first()
    )
    if not mood:
        mood = BoardMood(board_id=board.id, user_id=user.id)
        db.add(mood)

    mood.emoji = body.emoji.strip()[:16]
    mood.text = body.text.strip()[:120]
    db.commit()
    db.refresh(mood)
    return _mood_payload(mood, user.name)


@router.post("/board/{board_code}/upload")
async def upload_media(
    board_code: str,
    user: Annotated[User, Depends(get_current_user)],
    db: Annotated[Session, Depends(get_db)],
    file: UploadFile = File(...),
) -> dict[str, Any]:
    board = db.query(Board).filter(Board.board_code == board_code.upper()).first()
    if not board:
        raise HTTPException(status_code=404, detail="Board not found")
    if user.id not in (board.user1_id, board.user2_id):
        raise HTTPException(status_code=403, detail="Not a member of this board")

    content_type = (file.content_type or "").lower()
    ext = ALLOWED_MEDIA_TYPES.get(content_type)
    if not ext:
        raise HTTPException(
            status_code=400,
            detail="Only PNG, JPG, GIF, or WEBP images are allowed",
        )

    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=400, detail="Image must be under 8MB")

    filename = f"{board.board_code.lower()}_{uuid.uuid4().hex}{ext}"
    path = UPLOAD_DIR / filename
    path.write_bytes(data)

    return {
        "url": f"/uploads/{filename}",
        "content_type": content_type,
        "size": len(data),
    }
