# LoveBoard

Real-time shared drawing board for couples. Draw, erase, and clear together — changes sync instantly over WebSockets and persist in MySQL.

## Stack

- **Frontend:** HTML, CSS, Vanilla JS, Canvas
- **Backend:** Python 3.12, FastAPI, WebSockets
- **Database:** MySQL 8
- **Host:** Docker on AWS EC2 (or any VPS)

## Quick start (Docker)

```bash
cp .env.example .env
# edit SECRET_KEY and MySQL passwords in .env

docker compose up --build
```

Open [http://localhost:8000](http://localhost:8000).

1. Sign up as Partner A → **Create board** → copy code (`LOVE-xxxxx`)
2. Sign up as Partner B (incognito / other device) → **Join** with that code
3. Draw on either side — strokes sync live and survive refresh

## Local dev (without Docker app)

```bash
# start MySQL only
docker compose up -d db

python3 -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt

export DATABASE_URL="mysql+pymysql://loveboard:loveboard@127.0.0.1:3306/loveboard"
export SECRET_KEY="dev-secret"

cd backend
uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

## API

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/register` | Create account |
| POST | `/api/login` | Login (JWT) |
| POST | `/api/logout` | Logout (client clears token) |
| GET | `/api/me` | Current user |
| POST | `/api/board/create` | Create / reopen board |
| POST | `/api/board/join` | Join with `LOVE-xxxxx` |
| GET | `/api/board/{code}` | Board metadata |
| GET | `/api/board/{code}/history` | Stroke history |
| POST | `/api/board/clear` | Clear strokes |
| WS | `/ws/{code}?token=…` | Real-time sync |

### WebSocket messages

```json
{"type":"draw","stroke":{"tool":"pencil","color":"#1a1a1a","size":5,"points":[{"x":10,"y":20}]}}
{"type":"erase","stroke":{"tool":"erase","size":20,"points":[{"x":10,"y":20}]}}
{"type":"clear"}
{"type":"drawing","active":true}
```

## Deploy on AWS EC2

See [docs/aws-deploy.md](docs/aws-deploy.md).

## Project layout

```
backend/     FastAPI app, auth, WebSocket, models
frontend/    Canvas UI
uploads/     Reserved for future media
docs/        Deployment notes
```

## MVP checklist

- [x] Two users on one board
- [x] Real-time draw / erase / clear
- [x] Auto-save strokes to MySQL
- [x] Reload after refresh
- [x] Colors + brush sizes
- [x] Desktop + mobile browser
- [x] Dockerized for AWS
