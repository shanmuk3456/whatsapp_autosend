from sqlalchemy import create_engine, inspect, text
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker
from app.config import settings

# For SQLite, check_same_thread: False is needed for multi-threaded requests
engine = create_engine(
    settings.DATABASE_URL, connect_args={"check_same_thread": False}
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def ensure_schema_columns():
    """Add new nullable columns to existing SQLite tables without dropping data."""
    inspector = inspect(engine)
    migrations = [
        ("queue", "secretary_name", "VARCHAR"),
        ("queue", "completion_status", "VARCHAR"),
        ("campaign_recipients", "secretary_name", "VARCHAR"),
        ("campaign_recipients", "completion_status", "VARCHAR"),
    ]
    with engine.begin() as conn:
        for table, col, col_type in migrations:
            if inspector.has_table(table):
                existing = {c["name"] for c in inspector.get_columns(table)}
                if col not in existing:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_type}"))


# DB Dependency generator
def get_db():
    db = SessionLocal()
    try:
      yield db
    finally:
      db.close()
