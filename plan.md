# ❤️ LoveBoard - Project Plan (POC)

## Overview

LoveBoard is a real-time shared drawing board for couples.

The goal is to allow two people to draw, write, erase, and communicate visually on a shared canvas. Changes should appear instantly on both devices.

Eventually, Android and iOS widgets will display the latest board, allowing users to quickly view (and where platform capabilities permit, interact with) the shared board.

---

# Goals

## MVP

- Two users connected to one board
- Real-time drawing
- Real-time erasing
- Clear board
- Auto-save
- Works on desktop and mobile browser

## POC Success Criteria

- Draw on Device A
- Drawing appears on Device B within 200ms
- Board remains after refresh
- Multiple colors
- Multiple brush sizes

---

# Tech Stack

## Frontend

- HTML
- CSS
- Vanilla JavaScript
- HTML5 Canvas

(No React for the initial POC.)

---

## Backend

- Python 3.12+
- FastAPI
- WebSockets
- SQLAlchemy
- Uvicorn

---

## Database

MySQL 8

---

## Deployment

Frontend

- Served directly from FastAPI

Backend

- FastAPI

Database

- MySQL

Hosting

- Railway
- Render
- VPS
- AWS EC2

---

# Project Structure

```
love-board/

    backend/
        app.py
        database.py
        websocket.py
        routes.py
        models.py
        auth.py
        config.py
        requirements.txt

    frontend/
        index.html
        style.css
        app.js

    uploads/

    docs/

    README.md
```

---

# Database Design

## users

| Field | Type |
|--------|------|
| id | INT |
| name | VARCHAR |
| email | VARCHAR |
| password_hash | VARCHAR |

---

## boards

| Field | Type |
|--------|------|
| id | INT |
| board_code | VARCHAR |
| user1_id | INT |
| user2_id | INT |
| created_at | TIMESTAMP |

---

## strokes

Instead of saving every mouse movement, store one complete stroke.

| Field | Type |
|--------|------|
| id | BIGINT |
| board_id | INT |
| stroke_json | JSON |
| created_at | TIMESTAMP |

Example JSON

```json
{
    "color":"#000000",
    "size":5,
    "points":[
        {"x":120,"y":240},
        {"x":123,"y":242},
        {"x":126,"y":246}
    ]
}
```

---

# APIs

## Authentication

POST /login

POST /register

POST /logout

---

## Board

GET /board/{boardId}

POST /board/create

POST /board/clear

GET /board/history

---

## WebSocket

```
ws://server/ws/{boardId}
```

Message

```json
{
    "type":"draw",
    "stroke":{}
}
```

Erase

```json
{
    "type":"erase"
}
```

Clear

```json
{
    "type":"clear"
}
```

---

# Application Flow

User A opens board

↓

WebSocket connects

↓

User B joins

↓

Both connected

↓

User A draws

↓

Frontend sends stroke

↓

FastAPI receives stroke

↓

Save stroke in MySQL

↓

Broadcast stroke

↓

User B redraws stroke

↓

Canvas synchronized

---

# Features

## Phase 1

### Drawing

- Pencil
- Eraser
- Brush Size
- Colors

---

### Board

- Infinite canvas (optional)
- Fixed canvas (800x600 for POC)
- Clear board

---

### Sync

- WebSockets
- Instant updates

---

### Persistence

- Save every completed stroke
- Reload board on refresh

---

# Phase 2

Authentication

- Register
- Login
- Forgot Password

---

Pairing

Generate

```
LOVE-AB123
```

Partner enters code.

Now both share one board.

---

# Phase 3

History

Undo

Redo

Replay drawing animation

---

Notifications

"Your partner updated the board"

---

Online status

🟢 Online

⚪ Offline

---

Typing indicator

"Drawing..."

---

# Phase 4

Android App

Android Widget

Lock Screen Widget

---

# Phase 5

iOS App

iOS Widget

Live Activities (future)

---

# Folder Responsibilities

## backend/

Business logic

---

## frontend/

Canvas

Toolbar

WebSocket connection

UI

---

## websocket.py

Connection Manager

Broadcast

Disconnect

Reconnect

---

## database.py

Database connection

Session

Queries

---

## models.py

SQLAlchemy models

---

## routes.py

REST APIs

---

## auth.py

Authentication

JWT

Password hashing

---

# Security

Password hashing

bcrypt

JWT authentication

HTTPS

Input validation

Rate limiting

---

# Future Features

❤️ Heart reactions

❤️ Sticky notes

❤️ Voice notes

❤️ GIF support

❤️ Photo upload

❤️ Daily memories

❤️ AI doodle suggestions

❤️ Calendar reminders

❤️ Anniversary countdown

❤️ Mood board

❤️ Lock Screen support

❤️ Dark mode

❤️ Multi-board support

❤️ Shared to-do list

---

# Milestones

## Milestone 1

Project setup

Database

Canvas

Estimated Time

1 Day

---

## Milestone 2

Realtime drawing

Estimated Time

1 Day

---

## Milestone 3

Persistence

Estimated Time

1 Day

---

## Milestone 4

Authentication

Estimated Time

1 Day

---

## Milestone 5

Pairing

Estimated Time

1 Day

---

## Milestone 6

Android Widget

Estimated Time

2 Days

---

## Milestone 7

iOS Widget

Estimated Time

2 Days

---

# Nice to Have

- Emoji reactions
- Animated brush
- Pressure-sensitive drawing
- AI color suggestions
- Canvas backgrounds
- Shared journal
- Stickers
- Drawing replay
- Daily snapshots
- Export as PNG
- Export as PDF
- End-to-end encryption
- Offline sync
- Push notifications

---

# MVP Definition

The POC is considered complete when:

- Two users can connect to the same board.
- Both users can draw in real time.
- The drawing is synchronized in under 200ms on a typical network.
- The board persists after page refresh.
- Users can erase and clear the board.
- The application is deployed and accessible over HTTPS.