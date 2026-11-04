"""
Noticias públicas del inicio de sesión: las administra el personal
administrativo y las lee cualquiera, con o sin sesión (solo las publicadas).
"""
from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import ApiError
from app.models import News


def _json(item: News) -> dict:
    """`NewsItem`; el id va como texto, como los demás identificadores del contrato."""
    return {
        "id": str(item.id), "section": item.section, "title": item.title, "summary": item.summary,
        "href": item.href, "isPublished": item.is_published,
    }


def published(db: Session) -> list[dict]:
    """Noticias visibles en el carrusel, en el orden en que se publicaron."""
    return [_json(n) for n in db.scalars(select(News).where(News.is_published).order_by(News.id))]


def all_news(db: Session) -> list[dict]:
    """Todas, incluidas las ocultas: lo más reciente primero."""
    return [_json(n) for n in db.scalars(select(News).order_by(News.id.desc()))]


def create(db: Session, body: dict) -> dict:
    """Publica una noticia."""
    item = News(**body)
    db.add(item)
    db.flush()
    return _json(item)


def _get(db: Session, news_id: int) -> News:
    """Noticia o 404."""
    item = db.get(News, news_id)
    if item is None:
        raise ApiError(404, "La noticia no existe.")
    return item


def set_published(db: Session, news_id: int, published_: bool) -> dict:
    """Oculta una noticia o la vuelve a publicar."""
    item = _get(db, news_id)
    item.is_published = published_
    db.flush()
    return _json(item)


def delete(db: Session, news_id: int) -> None:
    """Borra una noticia."""
    db.delete(_get(db, news_id))
    db.flush()
