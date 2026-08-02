from datetime import datetime

from sqlalchemy import JSON, BigInteger, DateTime, ForeignKey, Integer, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class Board(Base):
    __tablename__ = "boards"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    board_code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    user1_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    user2_id: Mapped[int | None] = mapped_column(Integer, ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    strokes: Mapped[list["Stroke"]] = relationship(
        "Stroke",
        back_populates="board",
        cascade="all, delete-orphan",
        order_by="Stroke.id",
    )
    moods: Mapped[list["BoardMood"]] = relationship(
        "BoardMood",
        back_populates="board",
        cascade="all, delete-orphan",
    )


class Stroke(Base):
    __tablename__ = "strokes"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    board_id: Mapped[int] = mapped_column(Integer, ForeignKey("boards.id"), nullable=False, index=True)
    stroke_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    board: Mapped["Board"] = relationship("Board", back_populates="strokes")


class BoardMood(Base):
    __tablename__ = "board_moods"
    __table_args__ = (UniqueConstraint("board_id", "user_id", name="uq_board_user_mood"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    board_id: Mapped[int] = mapped_column(Integer, ForeignKey("boards.id"), nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    emoji: Mapped[str] = mapped_column(String(16), nullable=False, default="💛")
    text: Mapped[str] = mapped_column(String(120), nullable=False, default="")
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )

    board: Mapped["Board"] = relationship("Board", back_populates="moods")
