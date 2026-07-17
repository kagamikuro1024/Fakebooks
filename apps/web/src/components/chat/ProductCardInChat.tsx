import React from 'react';
import { ProductDTO } from '@fakebook/shared';
import { StatusBadge } from '../common/StatusBadge';

interface ProductCardInChatProps {
  product: ProductDTO;
  onDetailClick: (product: ProductDTO) => void;
  apiUrl: string;
}

export const ProductCardInChat: React.FC<ProductCardInChatProps> = ({
  product,
  onDetailClick,
  apiUrl,
}) => {
  const formatPrice = (val: number | null) => {
    if (val === null || val === undefined) return '-';
    return val.toLocaleString('vi-VN') + 'đ';
  };

  const getImageUrl = (url: string | null) => {
    if (!url) return 'https://placehold.co/150x150?text=Product';
    if (url.startsWith('http')) return url;
    const base = apiUrl.replace('/api', '');
    return `${base}${url}`;
  };

  // Suy ra giảm giá từ price vs finalPrice để hoạt động cả ở AI_MODE=live
  // (Contract trả product rút gọn, không có discountPercent).
  const hasDiscount =
    product.price != null && product.finalPrice != null && product.finalPrice < product.price;

  return (
    <div className="bg-white border border-fb-border rounded-lg shadow-sm overflow-hidden flex flex-col w-[200px] shrink-0 hover:shadow-md transition-shadow">
      <div className="h-32 bg-fb-bg flex items-center justify-center border-b border-fb-border p-2">
        <img
          src={getImageUrl(product.imageUrl)}
          alt={product.name}
          onError={(e) => {
            (e.target as HTMLImageElement).src = 'https://placehold.co/150x150?text=Product';
          }}
          className="max-h-full max-w-full object-contain"
        />
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between space-y-2">
        <div>
          <h4 className="text-xs font-semibold text-fb-text line-clamp-2 h-8 leading-snug">
            {product.name}
          </h4>
          <span className="text-[10px] text-fb-text-muted font-bold block">{product.productCode}</span>
        </div>

        <div>
          <div className="flex flex-col">
            {hasDiscount && (
              <span className="text-[10px] text-fb-text-muted line-through">
                {formatPrice(product.price)}
              </span>
            )}
            <span className="text-xs font-extrabold text-fb-text">
              {formatPrice(product.finalPrice)}
            </span>
          </div>

          <div className="mt-1">
            <StatusBadge status={product.status} />
          </div>
        </div>

        <button
          onClick={() => onDetailClick(product)}
          className="w-full text-center py-1.5 bg-[#E7F3FF] hover:bg-fb-hover text-fb-blue text-xs font-bold rounded transition-colors"
        >
          Xem chi tiết
        </button>
      </div>
    </div>
  );
};
export default ProductCardInChat;
