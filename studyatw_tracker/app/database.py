"""Database engine and session for StudyATW Tracker."""
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from sqlalchemy.engine import make_url
import os

DB_PATH = os.environ.get(
    "STUDYATW_DB",
    os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "studyatw_tracker.db"),
)

# Chunk 36c -- Render wipes SQLite files on every redeploy, so a real deployment needs
# Postgres. DATABASE_URL, when set, takes over entirely; local dev keeps working with
# zero config by falling back to the existing SQLite path. check_same_thread is a
# SQLite-only connect arg -- applying it to Postgres would be silently meaningless at
# best, so it's only added when actually running SQLite.
_database_url = os.environ.get("DATABASE_URL")
# Render (and Heroku before it) hand out "postgres://", but SQLAlchemy 2.x only
# recognizes the "postgresql://" driver scheme and raises NoSuchModuleError otherwise.
if _database_url and _database_url.startswith("postgres://"):
    _database_url = _database_url.replace("postgres://", "postgresql://", 1)
_using_sqlite = not _database_url

DATABASE_URL = _database_url or f"sqlite:///{DB_PATH}"

engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False} if _using_sqlite else {},
    echo=False,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    from app import models  # noqa: F401
    if _using_sqlite:
        os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    Base.metadata.create_all(bind=engine)
    return database_label()


def database_label() -> str:
    """A safe-to-expose description of the active database for /health -- never the
    raw DATABASE_URL, which can carry a password."""
    if _using_sqlite:
        return DB_PATH
    url = make_url(DATABASE_URL)
    return f"{url.drivername}://{url.host}/{url.database}"
