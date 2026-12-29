"""Shared cleaning and merge helpers for the SA catalogue build."""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional


def clean_text(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    return text if text else None


def clean_barcode(value: Any) -> Optional[str]:
    if value is None:
        return None
    text = str(value).strip()
    if not text.isdigit():
        return None
    if not 8 <= len(text) <= 14:
        return None
    return text


def clean_size(value: Any) -> Optional[str]:
    text = clean_text(value)
    if text is None:
        return None
    text = re.sub(r"\s+", " ", text)
    return text


def clean_image_url(value: Any) -> Optional[str]:
    text = clean_text(value)
    if text is None:
        return None
    if text.lower().startswith("http://") or text.lower().startswith("https://"):
        return text
    return None


def empty_record(barcode: str) -> Dict[str, Any]:
    return {
        "barcode": barcode,
        "name": None,
        "brand": None,
        "size": None,
        "image_url": None,
        "sources": [],
    }


def merge_record(existing: Optional[Dict[str, Any]], incoming: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    barcode = clean_barcode(incoming.get("barcode") or (existing or {}).get("barcode"))
    if barcode is None:
        return existing

    if existing is None:
        existing = empty_record(barcode)
    else:
        existing = dict(existing)
        existing.setdefault("sources", [])

    for field in ("name", "brand", "size", "image_url"):
        if not existing.get(field) and incoming.get(field):
            existing[field] = incoming[field]

    for source in incoming.get("sources", []) or []:
        if source and source not in existing["sources"]:
            existing["sources"].append(source)

    if not existing.get("name"):
        return None if not (existing.get("brand") or existing.get("size")) else existing
    return existing


def record_from_parts(barcode: Any, name: Any, brand: Any = None, size: Any = None,
                      image_url: Any = None, sources: Optional[List[str]] = None) -> Optional[Dict[str, Any]]:
    bc = clean_barcode(barcode)
    if bc is None:
        return None
    incoming = {
        "barcode": bc,
        "name": clean_text(name),
        "brand": clean_text(brand),
        "size": clean_size(size),
        "image_url": clean_image_url(image_url),
        "sources": list(sources or []),
    }
    if incoming["name"] is None and not incoming["brand"] and not incoming["size"] and not incoming["image_url"]:
        return None
    return incoming


def to_db_row(record: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "barcode": record["barcode"],
        "name": record["name"],
        "brand": record.get("brand"),
        "size": record.get("size"),
        "image_url": record.get("image_url"),
        "sources": ",".join(record.get("sources") or []),
    }
