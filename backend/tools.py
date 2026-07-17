from langchain_core.tools import tool
from image_search import ProductImageSearcher
from product_kb import (
    IN_STOCK_STATUS,
    ProductKB,
    SearchHit,
    format_vnd,
    meaningful_query_tokens,
)
from pathlib import Path
import json
import os
import re


# Lazy-loaded singleton so the tool doesn't pay the pHash cost on every import
_image_searcher: "ProductImageSearcher | None" = None
_product_kb: "ProductKB | None" = None
_SORT_BY_VALUES = {"biggest_discount", "cheapest", "most_expensive"}
_GENERIC_SORT_TOKENS = {
    "san", "pham", "mau", "hang", "loai", "cai", "nao",
    "product", "products", "item", "items", "which", "what",
    "gia", "re", "dat", "mac", "cao", "cap", "xin", "nhat",
    "most", "least", "expensive", "highest", "priced", "price", "premium",
    "priciest", "cheapest", "lowest", "cheap", "affordable",
    "discount", "deal", "sale", "best", "biggest",
    "dung", "home", "household", "appliance", "appliances", "catalog", "all", "store",
    "giam", "sau", "nhieu", "manh", "soc", "khuyen", "mai", "uu", "dai",
}


def _get_product_kb() -> ProductKB:
    global _product_kb
    if _product_kb is None:
        _product_kb = ProductKB(
            store_path=os.getenv("PRODUCT_KB_JSON", "data/products_kb.json"),
            seed_chunks_path=os.getenv("PRODUCT_CHUNKS_JSON", "data/chunks.json"),
            public_base_url=os.getenv("AI_PUBLIC_BASE_URL", "http://127.0.0.1:8000"),
        )
    return _product_kb


def _discount_pct(product) -> int:
    if product.price and product.finalPrice and product.price > 0 and product.finalPrice < product.price:
        return round((product.price - product.finalPrice) / product.price * 100)
    return 0


def _discount_amount(product) -> int:
    if product.price and product.finalPrice and product.price > product.finalPrice:
        return int(product.price - product.finalPrice)
    return 0


def _sort_hits(hits: list[SearchHit], sort_by: str | None) -> list[SearchHit]:
    if sort_by == "biggest_discount":
        return sorted(hits, key=lambda h: (_discount_pct(h.product), _discount_amount(h.product)), reverse=True)
    if sort_by == "cheapest":
        return sorted(hits, key=lambda h: (h.product.finalPrice or h.product.price or 10**18))
    if sort_by == "most_expensive":
        return sorted(hits, key=lambda h: (h.product.finalPrice or h.product.price or 0), reverse=True)
    return hits


def _has_specific_product_query(query: str) -> bool:
    return any(
        not token.isdigit() and token not in _GENERIC_SORT_TOKENS
        for token in meaningful_query_tokens(query)
    )


def _catalog_ranked_hits(
    kb: ProductKB,
    sort_by: str,
    limit: int,
    min_price: int | None = None,
    max_price: int | None = None,
) -> list[SearchHit]:
    hits: list[SearchHit] = []
    for product in kb.products:
        effective_price = product.finalPrice or product.price
        if not effective_price:
            continue
        if max_price is not None and effective_price > max_price:
            continue
        if min_price is not None and effective_price < min_price:
            continue
        score = 8.25 if product.status == IN_STOCK_STATUS else 8.0
        hits.append(SearchHit(product=product, score=score))
    return _sort_hits(hits, sort_by)[:limit]


@tool
def search_products(
    query: str,
    limit: int = 5,
    max_price: int | None = None,
    min_price: int | None = None,
    sort_by: str | None = None,
) -> str:
    """
    Tìm sản phẩm gia dụng trong knowledge base của shop.

    Tham số:
    query: nhu cầu hoặc từ khóa của khách, ví dụ "nồi cơm Toshiba", "máy hút bụi"
    limit: số sản phẩm tối đa cần trả về, mặc định 5
    max_price: giá tối đa (VND) khách chấp nhận. Khi khách nêu ngân sách như
               "dưới 1 triệu" hãy truyền max_price=1000000; "tầm 500k" -> 600000.
    min_price: giá tối thiểu (VND) nếu khách yêu cầu (vd "trên 2 triệu" -> 2000000).
    sort_by: "cheapest", "most_expensive", hoặc "biggest_discount" cho câu hỏi xếp hạng.

    Trả về danh sách sản phẩm có mã, tên, giá sau giảm, giá gốc, trạng thái,
    tồn kho, thương hiệu, mô tả ngắn, URL sản phẩm và URL ảnh nếu có.
    """
    kb = _get_product_kb()
    safe_limit = max(1, min(limit, 8))
    sort_intent = sort_by if sort_by in _SORT_BY_VALUES else None
    hits = kb.search(query, limit=safe_limit, min_price=min_price, max_price=max_price)
    if sort_intent:
        if not _has_specific_product_query(query):
            hits = _catalog_ranked_hits(kb, sort_intent, safe_limit, min_price=min_price, max_price=max_price)
        else:
            ranked_hits = kb.search(
                query,
                limit=max(safe_limit, len(kb.products)),
                min_price=min_price,
                max_price=max_price,
            )
            hits = _sort_hits(ranked_hits or hits, sort_intent)[:safe_limit]
    if not hits:
        return (
            "Không tìm thấy sản phẩm phù hợp trong dữ liệu hiện có. "
            "Hãy trả lời khách là shop chưa đủ thông tin và cần nhân viên kiểm tra thêm."
        )

    lines = []
    for index, hit in enumerate(hits, start=1):
        product = hit.product
        availability = (
            "Còn hàng"
            if product.status == IN_STOCK_STATUS
            else f"{product.status} (không được xác nhận là còn hàng)"
        )
        description = re.sub(r"\s+", " ", product.description).strip()
        if len(description) > 180:
            description = description[:177].rstrip() + "..."

        lines.extend(
            [
                f"{index}. {product.name}",
                f"   Mã: {product.productCode}",
                f"   Thương hiệu: {product.brand or 'Không công bố'}",
                f"   Giá sau giảm: {format_vnd(product.finalPrice or product.price)}",
                f"   Giá gốc: {format_vnd(product.price)}",
                f"   Trạng thái: {availability}; Tồn kho: {product.quantity}",
            ]
        )
        if description:
            lines.append(f"   Mô tả: {description}")
        if product.warranty:
            lines.append(f"   Bảo hành: {product.warranty}")
        if product.productUrl:
            lines.append(f"   URL sản phẩm: {product.productUrl}")
        if product.imageUrl:
            lines.append(f"   URL ảnh: {product.imageUrl}")

    return "\n".join(lines)

def _get_image_searcher() -> "ProductImageSearcher":
    global _image_searcher
    if _image_searcher is None:
        chunks_path = os.getenv(
            "PRODUCT_CHUNKS_JSON",
            str(Path(__file__).parent / "data" / "chunks.json"),
        )
        images_dir = os.getenv(
            "PRODUCT_IMAGES_DIR",
            str(Path(chunks_path).parent / "images"),
        )
        _image_searcher = ProductImageSearcher(
            chunks_json_path=chunks_path,
            images_base_dir=images_dir,
        )
    return _image_searcher


@tool
def identify_product_from_image(image_path: str, method: str = "auto") -> str:
    """
    Nhận diện sản phẩm từ hình ảnh.

    Tham số:
    image_path: đường dẫn tuyệt đối tới file ảnh (jpg/png/webp) đã được lưu trên server
    method: phương pháp nhận diện — "auto" (hybrid local + vision rerank nếu có key),
            "vision" (bắt buộc vision rerank), "local" (hybrid local), hoặc
            "phash" (alias cũ của local)

    Trả về thông tin sản phẩm được nhận diện gồm: Mã sản phẩm, Tên sản phẩm,
    Thương hiệu, Giá, Mô tả, mức độ tin cậy (high/medium/low) và danh sách
    top-3 sản phẩm gần nhất.

    Ví dụ: identify_product_from_image("/tmp/user_photo.jpg")
    """
    try:
        if not image_path or not Path(image_path).exists():
            return f"Lỗi: Không tìm thấy file ảnh tại đường dẫn '{image_path}'."

        searcher = _get_image_searcher()
        if not searcher.products:
            return "Lỗi: Chưa có dữ liệu sản phẩm. Hãy chạy python xlsx_ingest.py trước."

        result = searcher.identify(query_image_path=image_path, method=method, top_n=3)

        if result.match_state == "possible_match" and result.product_id:
            lines = [
                "Ảnh có vẻ gần nhất với một sản phẩm trong catalog, nhưng chưa đủ chắc chắn để xác nhận.",
                f"Mã gợi ý: {result.product_id}",
            ]
            if result.product_name:
                lines.append(f"Tên gợi ý: {result.product_name}")
            if result.brand:
                lines.append(f"Thương hiệu: {result.brand}")
            if result.price:
                lines.append(f"Giá: {result.price}đ")
            if result.description:
                lines.append(f"Lý do: {result.description[:200]}")
            lines.append(f"Trạng thái: {result.match_state}")
            lines.append(f"Độ tin cậy: {result.confidence} (score: {result.score:.0%}, method: {result.method})")
            if result.all_matches:
                lines.append("\nCác sản phẩm gần nhất:")
                for i, m in enumerate(result.all_matches[:3], 1):
                    score = m.get("score")
                    score_text = f"{score:.0%}" if isinstance(score, (int, float)) else "n/a"
                    lines.append(
                        f"  {i}. {m['product_id']} — {m['product_name'][:60]} "
                        f"(score: {score_text})"
                    )
            return "\n".join(lines)

        if not result.product_id:
            lines = [
                "Ảnh này chưa đủ rõ để xác định chính xác sản phẩm.",
                "Nếu là ảnh sản phẩm, mình có thể gửi thêm ảnh cận hơn để em kiểm tra lại.",
            ]
            if result.description:
                lines.append(f"Lý do: {result.description[:200]}")
            lines.append(f"Trạng thái: {result.match_state}")
            lines.append(f"Độ tin cậy: {result.confidence} (score: {result.score:.0%}, method: {result.method})")
            if result.all_matches:
                lines.append("\nCác sản phẩm gần nhất nhưng chưa đủ khớp:")
                for i, m in enumerate(result.all_matches[:3], 1):
                    score = m.get("score")
                    score_text = f"{score:.0%}" if isinstance(score, (int, float)) else "n/a"
                    lines.append(
                        f"  {i}. {m['product_id']} — {m['product_name'][:60]} "
                        f"(score: {score_text})"
                    )
            return "\n".join(lines)

        lines = [
            f"Sản phẩm nhận diện: {result.product_name}",
            f"Mã sản phẩm: {result.product_id}",
        ]
        if result.brand:
            lines.append(f"Thương hiệu: {result.brand}")
        if result.price:
            lines.append(f"Giá: {result.price}đ")
        if result.description:
            lines.append(f"Mô tả: {result.description[:200]}")
        lines.append(f"Trạng thái: {result.match_state}")
        lines.append(f"Độ tin cậy: {result.confidence} (score: {result.score:.0%}, method: {result.method})")

        if result.all_matches and len(result.all_matches) > 1:
            lines.append("\nCác sản phẩm gần giống:")
            for i, m in enumerate(result.all_matches[:3], 1):
                score = m.get("score")
                score_text = f"{score:.0%}" if isinstance(score, (int, float)) else "n/a"
                lines.append(
                    f"  {i}. {m['product_id']} — {m['product_name'][:60]} "
                    f"(score: {score_text})"
                )
        return "\n".join(lines)
    except Exception as e:
        return f"Lỗi khi nhận diện ảnh: {e}"
