import React from 'react';
import { X, ExternalLink } from 'lucide-react';
import { ProductDTO } from '@fakebook/shared';
import { StatusBadge } from '../common/StatusBadge';

interface ProductDrawerProps {
  product: ProductDTO | null;
  onClose: () => void;
  apiUrl: string;
}

export const ProductDrawer: React.FC<ProductDrawerProps> = ({ product, onClose, apiUrl }) => {
  if (!product) return null;

  const formatPrice = (val: number | null) => {
    if (val === null || val === undefined) return '-';
    return val.toLocaleString('vi-VN') + 'đ';
  };

  const getImageUrl = (url: string | null) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    const base = apiUrl.replace('/api', '');
    return `${base}${url}`;
  };

  const generateAiDoc = () => {
    return [
      `Mã sản phẩm: ${product.productCode || 'Không có'}`,
      `Tên sản phẩm: ${product.name || 'Không có'}`,
      `Thương hiệu: ${product.brand || 'Không công bố'}`,
      `Giá gốc: ${formatPrice(product.price)}`,
      `Giảm giá: ${product.discountPercent ? `${product.discountPercent}%` : '0%'}`,
      `Giá sau giảm: ${formatPrice(product.finalPrice)}`,
      `Tình trạng: ${product.status || 'Hết hàng'}`,
      `Số lượng: ${product.quantity ?? 0}`,
      `Mô tả: ${product.description || 'Không có mô tả'}`,
      `Bảo hành: ${product.warranty || 'Không có thông tin'}`,
      `Kích thước: ${product.dimensions || 'Không công bố'}`,
      `Màu sắc: ${product.color || 'Không công bố'}`,
      `Nguồn: ${product.source || 'Không rõ'}`,
      `URL: ${product.productUrl || 'Không có'}`
    ].join('\n');
  };

  return (
    <>
      <div className="fixed inset-0 bg-black/40 z-40 transition-opacity" onClick={onClose} />

      <div className="fixed inset-y-0 right-0 w-full max-w-lg bg-white shadow-xl z-50 flex flex-col h-full border-l border-fb-border animate-slide-in">
        <div className="flex items-center justify-between p-4 border-b border-fb-border">
          <h2 className="font-bold text-lg text-fb-text">Chi tiết sản phẩm</h2>
          <button
            onClick={onClose}
            className="text-fb-text-muted hover:bg-fb-hover p-1.5 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {product.imageUrl && (
            <div className="border border-fb-border rounded-lg overflow-hidden bg-fb-bg flex items-center justify-center h-48 relative">
              <img
                src={getImageUrl(product.imageUrl)}
                alt={product.name}
                className="max-h-full max-w-full object-contain"
              />
            </div>
          )}

          <div>
            <h3 className="font-bold text-lg leading-snug mb-1">{product.name}</h3>
            <div className="flex items-center gap-2">
              <span className="font-bold text-fb-blue text-sm uppercase">{product.productCode}</span>
              <StatusBadge status={product.status} />
              {product.brand && (
                <span className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-medium border">
                  {product.brand}
                </span>
              )}
            </div>
          </div>

          <div className="bg-fb-bg p-4 rounded-lg grid grid-cols-3 gap-2 border border-fb-border">
            <div>
              <span className="text-xs text-fb-text-muted block">Giá gốc</span>
              <span className="font-medium text-sm line-through">{formatPrice(product.price)}</span>
            </div>
            <div>
              <span className="text-xs text-fb-text-muted block">Giảm giá</span>
              <span className="font-bold text-red-600 text-sm">
                {product.discountPercent ? `-${product.discountPercent}%` : '0%'}
              </span>
            </div>
            <div>
              <span className="text-xs text-fb-text-muted block">Giá sau giảm</span>
              <span className="font-extrabold text-base text-fb-text">{formatPrice(product.finalPrice)}</span>
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="grid grid-cols-3 border-b border-gray-100 pb-2">
              <span className="text-fb-text-muted">Số lượng tồn</span>
              <span className="col-span-2 font-medium">{product.quantity} sản phẩm</span>
            </div>
            <div className="grid grid-cols-3 border-b border-gray-100 pb-2">
              <span className="text-fb-text-muted">Bảo hành</span>
              <span className="col-span-2 font-medium">{product.warranty || 'Không có'}</span>
            </div>
            <div className="grid grid-cols-3 border-b border-gray-100 pb-2">
              <span className="text-fb-text-muted">Kích thước</span>
              <span className="col-span-2 font-medium">{product.dimensions || 'Không công bố'}</span>
            </div>
            <div className="grid grid-cols-3 border-b border-gray-100 pb-2">
              <span className="text-fb-text-muted">Màu sắc</span>
              <span className="col-span-2 font-medium">{product.color || 'Không công bố'}</span>
            </div>
            <div className="grid grid-cols-3 border-b border-gray-100 pb-2">
              <span className="text-fb-text-muted">Nguồn dữ liệu</span>
              <span className="col-span-2 font-medium">{product.source || 'Không rõ'}</span>
            </div>
            {product.productUrl && (
              <div className="grid grid-cols-3 border-b border-gray-100 pb-2">
                <span className="text-fb-text-muted">Link gốc</span>
                <span className="col-span-2 font-medium">
                  <a
                    href={product.productUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-fb-blue hover:underline inline-flex items-center gap-1"
                  >
                    Xem sản phẩm <ExternalLink size={14} />
                  </a>
                </span>
              </div>
            )}
          </div>

          {product.description && (
            <div className="space-y-1.5">
              <span className="text-sm font-bold text-fb-text block">Mô tả sản phẩm</span>
              <p className="text-sm text-fb-text-muted leading-relaxed whitespace-pre-line bg-fb-bg/40 p-3 rounded-lg border border-gray-100">
                {product.description}
              </p>
            </div>
          )}

          <div className="space-y-1.5 pt-2">
            <span className="text-sm font-bold text-fb-blue block">Nội dung sẽ đưa vào AI KB (Preview)</span>
            <pre className="text-xs text-gray-700 bg-gray-50 p-3 rounded-lg border border-fb-border font-mono overflow-x-auto leading-normal whitespace-pre-wrap">
              {generateAiDoc()}
            </pre>
          </div>
        </div>
      </div>
    </>
  );
};
export default ProductDrawer;
