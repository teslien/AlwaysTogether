import json
from collections import defaultdict

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)
        self._meta: dict[WebSocket, dict] = {}

    async def connect(self, board_code: str, websocket: WebSocket, user_name: str | None = None) -> None:
        await websocket.accept()
        self._rooms[board_code].add(websocket)
        self._meta[websocket] = {"board_code": board_code, "user_name": user_name or "Partner"}
        await self.broadcast(
            board_code,
            {
                "type": "presence",
                "online": len(self._rooms[board_code]),
                "event": "join",
                "user_name": user_name or "Partner",
            },
            exclude=None,
        )

    def disconnect(self, websocket: WebSocket) -> None:
        meta = self._meta.pop(websocket, None)
        if not meta:
            return
        board_code = meta["board_code"]
        self._rooms[board_code].discard(websocket)
        if not self._rooms[board_code]:
            del self._rooms[board_code]

    async def notify_leave(self, websocket: WebSocket) -> None:
        meta = self._meta.get(websocket)
        if not meta:
            return
        board_code = meta["board_code"]
        user_name = meta.get("user_name", "Partner")
        # Count after disconnect is called separately; compute remaining excluding this socket
        remaining = len(self._rooms.get(board_code, set()) - {websocket})
        await self.broadcast(
            board_code,
            {
                "type": "presence",
                "online": remaining,
                "event": "leave",
                "user_name": user_name,
            },
            exclude=websocket,
        )

    async def broadcast(self, board_code: str, message: dict, exclude: WebSocket | None = None) -> None:
        dead: list[WebSocket] = []
        payload = json.dumps(message)
        for ws in list(self._rooms.get(board_code, set())):
            if exclude is not None and ws is exclude:
                continue
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

    def online_count(self, board_code: str) -> int:
        return len(self._rooms.get(board_code, set()))


manager = ConnectionManager()
