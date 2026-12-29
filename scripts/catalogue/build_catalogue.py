#!/usr/bin/env python3
"""Build the South African product catalogue file."""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import os
import time
import urllib.request
from pathlib import Path

from common import clean_barcode, merge_record, record_from_parts, to_db_row

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(exist_ok=True)
CHECKPOINT = ROOT / "checkpoint.json"
OFF_URL = "https://static.openfoodfacts.org/data/en.openfoodfacts.org.products.csv.gz"


def load_checkpoint():
    if CHECKPOINT.exists():
        try:
            return json.loads(CHECKPOINT.read_text())
        except Exception:
            return {}
    return {}


def save_checkpoint(state):
    CHECKPOINT.write_text(json.dumps(state, indent=2, sort_keys=True))


def log(msg):
    print(msg, flush=True)


def run_off():
    state = load_checkpoint()
    off_state = state.setdefault("off", {})
    if off_state.get("done"):
        log("OFF already done: %d rows" % off_state.get("rows", 0))
        return

    out_path = DATA_DIR / "off.jsonl"
    count = 0
    skipped = 0
    seen = 0
    last_code = None
    start = time.time()
    req = urllib.request.Request(OFF_URL, headers={"User-Agent": "The-Merchant catalogue builder (research)"})

    with urllib.request.urlopen(req, timeout=60) as resp:
        with gzip.GzipFile(fileobj=resp) as gz:
            text = io.TextIOWrapper(gz, encoding="utf-8", newline="", errors="replace")
            reader = csv.reader(text, delimiter="\t", quotechar='"')
            header = next(reader)
            index = {name.strip(): i for i, name in enumerate(header)}

            def get(row, name):
                i = index.get(name)
                if i is None or i >= len(row):
                    return ""
                return row[i]

            with out_path.open("w", encoding="utf-8") as out:
                for row in reader:
                    seen += 1
                    code = get(row, "code").strip()
                    last_code = code or last_code
                    countries = get(row, "countries_tags").lower()
                    is_sa_prefix = code.startswith("600") or code.startswith("601")
                    is_sa_country = "south-africa" in countries or "en:south-africa" in countries
                    if not (is_sa_prefix or is_sa_country):
                        continue
                    barcode = clean_barcode(code)
                    if barcode is None:
                        skipped += 1
                        continue
                    name = get(row, "product_name").strip()
                    if not name:
                        skipped += 1
                        continue
                    brands = get(row, "brands").strip()
                    brand = brands.split(",")[0].strip() if brands else None
                    size = get(row, "quantity").strip() or None
                    image = get(row, "image_front_small_url").strip() or get(row, "image_url").strip() or None
                    rec = record_from_parts(barcode, name, brand=brand, size=size, image_url=image, sources=["off"])
                    if rec is None:
                        skipped += 1
                        continue
                    out.write(json.dumps(rec, ensure_ascii=False) + "\n")
                    count += 1

                    if seen % 10000 == 0:
                        off_state.update({"seen": seen, "rows": count, "skipped": skipped, "last_code": last_code})
                        state["off"] = off_state
                        save_checkpoint(state)
                        log("OFF seen=%d kept=%d skipped=%d" % (seen, count, skipped))

    off_state.update({"done": True, "seen": seen, "rows": count, "skipped": skipped, "last_code": last_code, "seconds": round(time.time() - start, 1)})
    state["off"] = off_state
    save_checkpoint(state)
    log("OFF done: seen=%d kept=%d skipped=%d" % (seen, count, skipped))


def run_upcdev():
    state = load_checkpoint()
    up = state.setdefault("upcdev", {})
    if up.get("done"):
        log("upc.dev already done: %d rows" % up.get("rows", 0))
        return
    # The public site is now an API landing page; the old SA list pages are not available.
    up.update({"done": True, "rows": 0, "skipped": 0, "note": "upc.dev SA list pages not available; source skipped"})
    state["upcdev"] = up
    save_checkpoint(state)
    (DATA_DIR / "upcdev.jsonl").write_text("", encoding="utf-8")
    log("upc.dev skipped: SA list pages not available")


def run_gs1():
    state = load_checkpoint()
    gs = state.setdefault("gs1", {})
    if gs.get("done"):
        log("GS1 already done: %d rows" % gs.get("rows", 0))
        return
    gs.update({"done": True, "rows": 0, "skipped": 0, "note": "GS1 lookup skipped: bot protection/CAPTCHA risk; no bypass attempted"})
    state["gs1"] = gs
    save_checkpoint(state)
    (DATA_DIR / "gs1.jsonl").write_text("", encoding="utf-8")
    log("GS1 skipped")


def load_staging(name):
    path = DATA_DIR / name
    if not path.exists():
        return
    with path.open(encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            yield json.loads(line)


def run_merge():
    state = load_checkpoint()
    merged = {}
    source_counts = {"off": 0, "upcdev": 0, "gs1": 0}
    for source_name, file_name in (("off", "off.jsonl"), ("upcdev", "upcdev.jsonl"), ("gs1", "gs1.jsonl")):
        for rec in load_staging(file_name):
            source_counts[source_name] += 1
            existing = merged.get(rec["barcode"])
            merged[rec["barcode"]] = merge_record(existing, rec)

    # upsert
    supabase_url = os.environ.get("SUPABASE_URL", "https://jtrazntehcwbwhlwanki.supabase.co").rstrip("/")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not service_key:
        raise SystemExit("SUPABASE_SERVICE_ROLE_KEY is not set")

    rows = [to_db_row(r) for r in merged.values() if r and r.get("name")]
    # batch upsert
    batch_size = 500
    total = 0
    for i in range(0, len(rows), batch_size):
        batch = rows[i:i + batch_size]
        body = json.dumps(batch).encode("utf-8")
        url = supabase_url + "/rest/v1/catalogue_products?on_conflict=barcode"
        req = urllib.request.Request(url, data=body, method="POST")
        req.add_header("apikey", service_key)
        req.add_header("Authorization", "Bearer " + service_key)
        req.add_header("Content-Type", "application/json")
        req.add_header("Prefer", "resolution=merge-duplicates,return=minimal")
        with urllib.request.urlopen(req, timeout=120) as resp:
            resp.read()
        total += len(batch)
        log("Upserted %d / %d" % (total, len(rows)))

    # write gz JSONL
    gz_path = DATA_DIR / "catalogue-sa.jsonl.gz"
    import gzip as gzmod
    with gzmod.open(gz_path, "wt", encoding="utf-8") as f:
        for rec in merged.values():
            if rec and rec.get("name"):
                f.write(json.dumps(rec, ensure_ascii=False) + "\n")

    # storage upload
    storage_result = upload_to_storage(supabase_url, service_key, gz_path)

    # summary
    def has(field):
        return sum(1 for r in merged.values() if r and r.get(field))

    summary = {
        "total_rows": len(rows),
        "source_rows": source_counts,
        "with_name": has("name"),
        "with_brand": has("brand"),
        "with_size": has("size"),
        "with_image": has("image_url"),
        "skipped": state.get("off", {}).get("skipped", 0),
        "gz_bytes": gz_path.stat().st_size,
        "storage": storage_result,
    }
    (DATA_DIR / "summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    state["merge"] = {"done": True, **summary}
    save_checkpoint(state)
    log(json.dumps(summary, indent=2))


def upload_to_storage(supabase_url, service_key, path):
    # Try creating signed upload via storage API; fall back to keeping file.
    try:
        object_name = "catalogue-sa.jsonl.gz"
        url = supabase_url + "/storage/v1/object/catalogue/" + object_name
        data = path.read_bytes()
        req = urllib.request.Request(url, data=data, method="POST")
        req.add_header("apikey", service_key)
        req.add_header("Authorization", "Bearer " + service_key)
        req.add_header("Content-Type", "application/gzip")
        req.add_header("x-upsert", "true")
        with urllib.request.urlopen(req, timeout=300) as resp:
            resp.read()
        # signed url for 7 days
        sign_url = supabase_url + "/storage/v1/object/sign/catalogue/" + object_name
        body = json.dumps({"expiresIn": 7 * 24 * 3600}).encode()
        req2 = urllib.request.Request(sign_url, data=body, method="POST")
        req2.add_header("apikey", service_key)
        req2.add_header("Authorization", "Bearer " + service_key)
        req2.add_header("Content-Type", "application/json")
        with urllib.request.urlopen(req2, timeout=60) as resp:
            signed = json.loads(resp.read().decode())
        return {"uploaded": True, "signed_url": signed.get("signedURL") or signed.get("signedUrl")}
    except Exception as e:
        return {"uploaded": False, "error": str(e), "local_file": str(path)}


def run_lookup(barcode):
    supabase_url = os.environ.get("SUPABASE_URL", "https://jtrazntehcwbwhlwanki.supabase.co").rstrip("/")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not service_key:
        raise SystemExit("SUPABASE_SERVICE_ROLE_KEY is not set")
    url = supabase_url + "/rest/v1/catalogue_products?barcode=eq." + barcode + "&select=*"
    req = urllib.request.Request(url)
    req.add_header("apikey", service_key)
    req.add_header("Authorization", "Bearer " + service_key)
    with urllib.request.urlopen(req, timeout=60) as resp:
        print(resp.read().decode())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["off", "upcdev", "gs1", "merge", "all", "lookup"])
    parser.add_argument("barcode", nargs="?")
    args = parser.parse_args()

    if args.command == "off":
        run_off()
    elif args.command == "upcdev":
        run_upcdev()
    elif args.command == "gs1":
        run_gs1()
    elif args.command == "merge":
        run_merge()
    elif args.command == "all":
        run_off()
        run_upcdev()
        run_gs1()
        run_merge()
    elif args.command == "lookup":
        if not args.barcode:
            raise SystemExit("barcode required")
        run_lookup(args.barcode)


if __name__ == "__main__":
    main()
