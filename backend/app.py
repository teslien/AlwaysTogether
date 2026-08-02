import json
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from auth import decode_token
from config import get_settings
from database import SessionLocal, init_db
from models import Board, BoardMood, Stroke, User
from routes import router
from websocket import manager

settings = get_settings()
FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
UPLOADS_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOADS_DIR.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router, prefix="/api")


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.websocket("/ws/{board_code}")
async def websocket_endpoint(websocket: WebSocket, board_code: str) -> None:
    token = websocket.query_params.get("token")
    user_name = "Partner"
    user_id: int | None = None

    db = SessionLocal()
    try:
        board = db.query(Board).filter(Board.board_code == board_code.upper()).first()
        if not board:
            await websocket.close(code=4004)
            return

        if token:
            try:
                payload = decode_token(token)
                user_id = int(payload["sub"])
                user = db.get(User, user_id)
                if user:
                    user_name = user.name
                if user_id not in (board.user1_id, board.user2_id):
                    await websocket.close(code=4003)
                    return
            except Exception:
                await websocket.close(code=4001)
                return
        else:
            await websocket.close(code=4001)
            return

        await manager.connect(board.board_code, websocket, user_name)

        # Send current online count to the newly connected client
        await websocket.send_text(
            json.dumps(
                {
                    "type": "presence",
                    "online": manager.online_count(board.board_code),
                    "event": "self",
                    "user_name": user_name,
                }
            )
        )

        # Send current moods
        moods = db.query(BoardMood).filter(BoardMood.board_id == board.id).all()
        mood_users = {
            u.id: u.name
            for u in db.query(User).filter(User.id.in_([m.user_id for m in moods] or [0])).all()
        }
        await websocket.send_text(
            json.dumps(
                {
                    "type": "moods",
                    "moods": [
                        {
                            "user_id": m.user_id,
                            "emoji": m.emoji,
                            "text": m.text,
                            "user_name": mood_users.get(m.user_id),
                        }
                        for m in moods
                    ],
                }
            )
        )

        while True:
            raw = await websocket.receive_text()
            try:
                message: dict[str, Any] = json.loads(raw)
            except json.JSONDecodeError:
                continue

            msg_type = message.get("type")

            if msg_type == "draw":
                stroke = message.get("stroke")
                if not isinstance(stroke, dict):
                    continue
                # Normalize erase strokes as draw with tool=erase
                row = Stroke(board_id=board.id, stroke_json=stroke)
                db.add(row)
                db.commit()
                await manager.broadcast(
                    board.board_code,
                    {"type": "draw", "stroke": stroke, "from": user_name},
                    exclude=websocket,
                )

            elif msg_type == "erase":
                # Live erase preview / stroke with tool erase
                stroke = message.get("stroke")
                if isinstance(stroke, dict):
                    stroke = {**stroke, "tool": "erase"}
                    row = Stroke(board_id=board.id, stroke_json=stroke)
                    db.add(row)
                    db.commit()
                    await manager.broadcast(
                        board.board_code,
                        {"type": "draw", "stroke": stroke, "from": user_name},
                        exclude=websocket,
                    )

            elif msg_type == "clear":
                db.query(Stroke).filter(Stroke.board_id == board.id).delete()
                db.commit()
                await manager.broadcast(
                    board.board_code,
                    {"type": "clear", "from": user_name},
                    exclude=None,
                )

            elif msg_type == "drawing":
                await manager.broadcast(
                    board.board_code,
                    {"type": "drawing", "user_name": user_name, "active": bool(message.get("active", True))},
                    exclude=websocket,
                )

            elif msg_type == "mood":
                emoji = str(message.get("emoji") or "").strip()[:16]
                text = str(message.get("text") or "").strip()[:120]
                if not emoji or not text or user_id is None:
                    continue
                mood = (
                    db.query(BoardMood)
                    .filter(BoardMood.board_id == board.id, BoardMood.user_id == user_id)
                    .first()
                )
                if not mood:
                    mood = BoardMood(board_id=board.id, user_id=user_id)
                    db.add(mood)
                mood.emoji = emoji
                mood.text = text
                db.commit()
                await manager.broadcast(
                    board.board_code,
                    {
                        "type": "mood",
                        "user_id": user_id,
                        "user_name": user_name,
                        "emoji": emoji,
                        "text": text,
                    },
                    exclude=None,
                )

    except WebSocketDisconnect:
        await manager.notify_leave(websocket)
        manager.disconnect(websocket)
    except Exception:
        await manager.notify_leave(websocket)
        manager.disconnect(websocket)
    finally:
        db.close()


if FRONTEND_DIR.exists():

    @app.get("/")
    def index() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "index.html")

    @app.get("/style.css")
    def style_css() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "style.css")

    @app.get("/app.js")
    def app_js() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "app.js")

    app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")

app.mount("/uploads", StaticFiles(directory=UPLOADS_DIR), name="uploads")
