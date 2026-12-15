from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core import database as database_module
from app.core.config import settings
from app.core.database import get_db
from app.main import app
from app.media import services as media_services
from app.media.storage import LocalStorageBackend


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    """Isolated SQLite DB and isolated media storage per test module so dev DB is never polluted."""
    tmp_dir: Path = tmp_path_factory.mktemp("isolated_app")
    db_file = tmp_dir / "test_app.db"
    public_dir = tmp_dir / "uploads"
    private_dir = tmp_dir / "uploads_private"

    test_engine = create_engine(
        f"sqlite:///{db_file}",
        connect_args={"check_same_thread": False},
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)

    isolated_backend = LocalStorageBackend(
        public_root=public_dir,
        private_root=private_dir,
        public_url_prefix=f"/{settings.upload_dir}",
        private_url_prefix=f"{settings.api_v1_prefix}/media/private",
    )

    monkeypatch = pytest.MonkeyPatch()
    monkeypatch.setattr(settings, "database_url", f"sqlite:///{db_file}")
    monkeypatch.setattr(database_module, "engine", test_engine)
    monkeypatch.setattr(database_module, "SessionLocal", TestingSessionLocal)
    monkeypatch.setattr(media_services, "storage_backend", isolated_backend)
    monkeypatch.setattr(media_services, "STORAGE_ROOT", str(public_dir))
    monkeypatch.setattr(media_services, "PRIVATE_STORAGE_ROOT", str(private_dir))

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        with TestClient(app) as test_client:
            yield test_client
    finally:
        app.dependency_overrides.pop(get_db, None)
        monkeypatch.undo()
        test_engine.dispose()
