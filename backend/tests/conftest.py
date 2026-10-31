"""
Accesorios de las pruebas de la API contra PostgreSQL real (con el seed).

Cada prueba corre dentro de una transacción que se revierte al final: la API
confirma "savepoints" y la base queda igual que antes. Los archivos se
guardan en una carpeta temporal. Si la base no está disponible, las pruebas
de integración se omiten (las de formato de errores corren igual).

    docker compose up -d db                                         # base migrada
    docker compose run --rm db-migrate python -m app.db.seed --reset  # datos recién sembrados
    python -m pytest                                                # desde backend/

Las pruebas de flujos parten de los datos del seed (igual que la E2E): si
antes se corrió la E2E o se usó la app, hay que volver a sembrar.
"""
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import sessionmaker

from app.core.config import get_settings
from app.core.deps import get_db
from app.db.session import engine
from app.main import app

#: Cuentas de prueba del seed (las mismas del panel del login).
ACCOUNTS = {
    "ana": ("219345678", "Alumno2024"),
    "diego": ("220456789", "Alumno2024"),
    "valeria": ("226000123", "Alumno2024"),  # primer semestre, sin promedio (rifa)
    "vazquez": ("208765432", "Profesor2024"),
    "navarro": ("205123456", "Mixto2024"),
    "laura": ("201987654", "Admin2024"),
}


def _database_ready() -> bool:
    """¿Hay base con datos sembrados?"""
    try:
        with engine.connect() as connection:
            return connection.execute(text("SELECT count(*) FROM core.users")).scalar() > 0
    except Exception:
        return False


DB_READY = _database_ready()
needs_db = pytest.mark.skipif(not DB_READY, reason="PostgreSQL con el seed no está disponible")


@pytest.fixture
def api(tmp_path, monkeypatch):
    """Cliente HTTP de la API con la base en una transacción que se revierte."""
    monkeypatch.setattr(get_settings(), "files_dir", tmp_path)
    connection = engine.connect()
    outer = connection.begin()
    factory = sessionmaker(bind=connection, join_transaction_mode="create_savepoint", autoflush=False, expire_on_commit=False)

    def override():
        with factory.begin() as session:
            yield session

    app.dependency_overrides[get_db] = override
    try:
        yield Api(TestClient(app, raise_server_exceptions=True))
    finally:
        app.dependency_overrides.clear()
        outer.rollback()
        connection.close()


class Api:
    """Atajos: iniciar sesión como una cuenta y hacer peticiones con su token."""

    def __init__(self, client: TestClient) -> None:
        self.client = client
        self.tokens: dict[str, str] = {}

    def login(self, who: str) -> dict:
        code, password = ACCOUNTS[who]
        response = self.client.post("/api/v1/auth/login", json={"code": code, "password": password})
        assert response.status_code == 200, response.text
        self.tokens[who] = response.json()["accessToken"]
        return response.json()

    def as_(self, who: str):
        """Cliente "como" una cuenta: `api.as_("ana").get("/me/classes")`."""
        if who not in self.tokens:
            self.login(who)
        headers = {"Authorization": f"Bearer {self.tokens[who]}"}
        client = self.client

        class _As:
            def __getattr__(self, method):
                def call(path, **kwargs):
                    return getattr(client, method)(f"/api/v1{path}", headers=headers, **kwargs)
                return call

        return _As()
