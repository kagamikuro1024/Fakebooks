"""Rebuild the product IMAGE catalog from the shared Postgres database.

Single-DB design: products live in Postgres (written by Express on CRM import).
Product images are served by Express at {EXPRESS_PUBLIC_BASE_URL}/static/products/.
Gemini needs the image FILES locally to embed them, so this script:

  1. Reads every product from Postgres (via DatabaseProductKB).
  2. Ensures a local copy of each product image exists in PRODUCT_IMAGES_DIR
     (downloads from Express if missing; reuses files already present, e.g. the
     bundled GDU0031-0060 set).
  3. Regenerates data/chunks.json from the DB catalog (what image_search reads).
  4. Builds/refreshes data/image_embeddings.json (Gemini embeddings) for ALL of them.

Run after importing products into the CRM and syncing:  python reindex_images.py
(or `pnpm ai:reindex`). Add --force to re-embed everything from scratch.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from urllib.parse import urlparse

import requests
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
load_dotenv(ROOT_DIR / ".env", override=True)

_IMAGE_EXTS = (".jpeg", ".jpg", ".png", ".webp")


def _resolve_dir(env_name: str, default: Path) -> Path:
    raw = os.getenv(env_name)
    path = Path(raw) if raw else default
    if not path.is_absolute():
        path = BASE_DIR / path
    return path


def _existing_local_image(images_dir: Path, code: str) -> Path | None:
    for ext in _IMAGE_EXTS:
        candidate = images_dir / f"{code}{ext}"
        if candidate.exists():
            return candidate
    return None


def _download_image(url: str, images_dir: Path, code: str) -> Path:
    response = requests.get(url, timeout=20)
    response.raise_for_status()
    ext = Path(urlparse(url).path).suffix.lower()
    if ext not in _IMAGE_EXTS:
        ext = ".jpeg"
    dest = images_dir / f"{code}{ext}"
    dest.write_bytes(response.content)
    return dest


def main() -> None:
    database_url = os.getenv("DATABASE_URL")
    if not database_url:
        print("❌ Thiếu DATABASE_URL trong backend/.env — không thể đọc sản phẩm.")
        sys.exit(1)

    images_dir = _resolve_dir("PRODUCT_IMAGES_DIR", BASE_DIR / "data" / "images")
    chunks_path = _resolve_dir("PRODUCT_CHUNKS_JSON", BASE_DIR / "data" / "chunks.json")
    images_dir.mkdir(parents=True, exist_ok=True)

    from db_kb import DatabaseProductKB

    kb = DatabaseProductKB(
        database_url=database_url,
        express_base_url=os.getenv("EXPRESS_PUBLIC_BASE_URL", "http://localhost:4000"),
    )
    products = kb.products
    print(f"📦 Đọc {len(products)} sản phẩm từ Postgres dùng chung.")
    if not products:
        print("⚠️ KB rỗng — hãy import sản phẩm vào CRM rồi bấm 'Đồng bộ sang AI KB' trước.")
        sys.exit(1)

    chunks: list[dict] = []
    downloaded = reused = failed = 0

    for product in products:
        code = product.productCode
        local = _existing_local_image(images_dir, code)
        if local is not None:
            reused += 1
        elif product.imageUrl:
            try:
                local = _download_image(product.imageUrl, images_dir, code)
                downloaded += 1
            except Exception as exc:  # noqa: BLE001
                failed += 1
                print(f"  ⚠️ Tải ảnh {code} lỗi ({product.imageUrl}): {exc}")

        chunks.append(
            {
                "id": code,
                "text": " ".join(filter(None, [product.name, product.brand, product.description])),
                "metadata": {
                    "productCode": code,
                    "name": product.name,
                    "brand": product.brand,
                    "description": product.description,
                    "price": product.price,
                    "finalPrice": product.finalPrice or product.price,
                    "status": product.status,
                    "imageUrl": product.imageUrl,
                },
            }
        )

    chunks_path.parent.mkdir(parents=True, exist_ok=True)
    chunks_path.write_text(json.dumps(chunks, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"📝 Ghi {chunks_path.name}: {len(chunks)} mục | ảnh tải mới {downloaded}, có sẵn {reused}, lỗi {failed}.")

    if failed and downloaded == 0 and reused == 0:
        print("❌ Không có ảnh cục bộ nào — không thể build embeddings. Kiểm tra Express :4000 đang chạy.")
        sys.exit(2)

    try:
        from image_search import ProductImageSearcher

        searcher = ProductImageSearcher(chunks_json_path=str(chunks_path), images_base_dir=str(images_dir))
        result = searcher.build_catalog_embeddings(force="--force" in sys.argv)
        print(
            f"🧠 Embeddings ảnh: {result['embedded']}/{result['products']} sản phẩm "
            f"(model={result['model']}, dim={result['dim']})."
        )
        print("✅ Reindex ảnh hoàn tất — tư vấn bằng hình ảnh đã phủ toàn bộ catalog.")
    except Exception as exc:  # noqa: BLE001
        print(f"❌ Build embeddings lỗi (cần GEMINI_API_KEY hợp lệ): {type(exc).__name__}: {exc}")
        sys.exit(2)


if __name__ == "__main__":
    main()
