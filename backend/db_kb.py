"""Postgres-backed ProductKB.

Both the Express API (apps/api) and this AI core read the SAME Postgres database
(table ``products``). Postgres is the single source of truth for product data, so
the AI core no longer keeps a separate ``products_kb.json``. Text search + retrieval
reuse the exact scoring from :class:`product_kb.ProductKB`.

Product images are served by Express at ``{EXPRESS_PUBLIC_BASE_URL}/static/products/``
(Express extracts the embedded images on import). The ``products.image_url`` column is
stored relative (e.g. ``/static/products/GDU0001.jpeg``), so we absolutise it against
the Express base — NOT this AI server.
"""

from __future__ import annotations

import os
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

import psycopg

from product_kb import ProductKB, ProductRecord

# Columns selected from the Prisma-managed ``products`` table (snake_case).
_SELECT_SQL = """
    SELECT product_code, name, image_url, quantity, status, description,
           price, discount_percent, final_price, brand, warranty,
           dimensions, color, source, product_url
    FROM products
"""


def _prepare_conninfo(database_url: str) -> tuple[str, dict]:
    """Strip Prisma-only ``?schema=`` (libpq rejects it) and map it to search_path."""
    parts = urlsplit(database_url)
    query = dict(parse_qsl(parts.query))
    schema = query.pop("schema", None)
    clean = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))
    kwargs: dict = {}
    if schema:
        kwargs["options"] = f"-c search_path={schema}"
    return clean, kwargs


def _absolute_image_url(image_url: str | None, express_base: str) -> str | None:
    if not image_url:
        return None
    if image_url.startswith("http://") or image_url.startswith("https://"):
        return image_url
    return f"{express_base.rstrip('/')}/{image_url.lstrip('/')}"


class DatabaseProductKB(ProductKB):
    """ProductKB that loads records from the shared Postgres database."""

    def __init__(
        self,
        database_url: str,
        express_base_url: str = "http://localhost:4000",
        public_base_url: str = "http://127.0.0.1:8000",
    ) -> None:
        self.database_url = database_url
        self.express_base_url = express_base_url
        self.public_base_url = public_base_url
        self.store_path = None  # type: ignore[assignment]
        self.seed_chunks_path = None  # type: ignore[assignment]
        self.products: list[ProductRecord] = []
        self._conninfo, self._connect_kwargs = _prepare_conninfo(database_url)
        self._load()

    def _load(self) -> None:
        self.products = self._read_from_db()

    def _read_from_db(self) -> list[ProductRecord]:
        records: list[ProductRecord] = []
        with psycopg.connect(self._conninfo, **self._connect_kwargs) as conn:
            with conn.cursor() as cur:
                cur.execute(_SELECT_SQL)
                columns = [desc.name for desc in cur.description]
                for row in cur.fetchall():
                    data = dict(zip(columns, row))
                    payload = {
                        "productCode": data.get("product_code"),
                        "name": data.get("name"),
                        # Pre-absolutised against Express; pass public_base_url=""
                        # below so ProductRecord keeps it verbatim.
                        "imageUrl": _absolute_image_url(data.get("image_url"), self.express_base_url),
                        "quantity": data.get("quantity"),
                        "status": data.get("status"),
                        "description": data.get("description"),
                        "price": data.get("price"),
                        "discountPercent": data.get("discount_percent"),
                        "finalPrice": data.get("final_price"),
                        "brand": data.get("brand"),
                        "warranty": data.get("warranty"),
                        "dimensions": data.get("dimensions"),
                        "color": data.get("color"),
                        "source": data.get("source"),
                        "productUrl": data.get("product_url"),
                    }
                    record = ProductRecord.from_payload(payload, public_base_url="")
                    if record.productCode and record.name:
                        records.append(record)
        return records

    def refresh(self) -> int:
        """Re-read the catalog from Postgres. Returns the number of products."""
        self._load()
        return len(self.products)

    def sync_full(self, products: list[dict], source: str = "product_crm") -> dict:
        """Single-DB mode: Express already persisted products to Postgres.

        This just refreshes our in-memory view so /v1/chat reflects the latest
        catalog immediately. The ``products`` payload from the contract is only
        used for the ``received`` count.
        """
        indexed = self.refresh()
        return {
            "received": len(products),
            "indexed": indexed,
            "failed": 0,
            "indexName": "products",
            "embeddingModel": "shared-postgres",
        }
