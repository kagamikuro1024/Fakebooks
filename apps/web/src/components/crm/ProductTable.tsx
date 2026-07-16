import React from 'react';
import { Trash2 } from 'lucide-react';
import { ProductDTO } from '@fakebook/shared';
import { StatusBadge } from '../common/StatusBadge';

interface ProductTableProps {
  products: ProductDTO[];
  onRowClick: (product: ProductDTO) => void;
  onDeleteClick: (id: string, e: React.MouseEvent) => void;
  apiUrl: string;
}

export const ProductTable: React.FC<ProductTableProps> = ({
  products,
  onRowClick,
  onDeleteClick,
  apiUrl,
}) => {
  const formatPrice = (val: number | null) => {
    if (val === null || val === undefined) return '-';
    return val.toLocaleString('vi-VN') + 'đ';
  };

  const getImageUrl = (url: string | null) => {
    if (!url) return '/static/placeholder.png'; // placeholder fallback
    if (url.startsWith('http')) return url;
    // Serve static files from backend
    const base = apiUrl.replace('/api', '');
    return `${base}${url}`;
  };

  if (products.length === 0) {
    return (
      <div className="bg-white rounded-lg border border-fb-border p-8 text-center text-fb-text-muted shadow-sm">
        Không tìm thấy sản phẩm nào khớp với bộ lọc hiện tại.
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg border border-fb-border shadow-sm overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-fb-bg text-fb-text-muted text-xs font-semibold uppercase border-b border-fb-border">
              <th className="px-4 py-3 w-16">Ảnh</th>
              <th className="px-4 py-3 w-28">Mã SP</th>
              <th className="px-4 py-3">Tên sản phẩm</th>
              <th className="px-4 py-3 text-right">Giá gốc</th>
              <th className="px-4 py-3 text-center">Giảm (%)</th>
              <th className="px-4 py-3 text-right">Giá sau giảm</th>
              <th className="px-4 py-3 text-center">SL</th>
              <th className="px-4 py-3">Thương hiệu</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3 w-12 text-center">Xoá</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-fb-border text-sm">
            {products.map((p) => {
              const hasDiscount = p.discountPercent !== null && p.discountPercent > 0;
              return (
                <tr
                  key={p.id}
                  onClick={() => onRowClick(p)}
                  className="hover:bg-fb-hover cursor-pointer transition-colors"
                >
                  <td className="px-4 py-2.5">
                    <img
                      src={getImageUrl(p.imageUrl)}
                      alt={p.name}
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://placehold.co/100x100?text=Product';
                      }}
                      className="w-10 h-10 object-cover rounded border border-fb-border bg-fb-bg"
                    />
                  </td>
                  <td className="px-4 py-2.5 font-semibold text-fb-text-muted">
                    {p.productCode}
                  </td>
                  <td className="px-4 py-2.5 font-medium text-fb-text truncate max-w-xs md:max-w-md">
                    {p.name}
                  </td>
                  <td className="px-4 py-2.5 text-right text-fb-text-muted">
                    {hasDiscount ? (
                      <span className="line-through">{formatPrice(p.price)}</span>
                    ) : (
                      formatPrice(p.price)
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    {hasDiscount ? (
                      <span className="bg-red-100 text-red-700 text-xs px-1.5 py-0.5 rounded font-bold">
                        -{p.discountPercent}%
                      </span>
                    ) : (
                      '-'
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-right font-bold text-fb-text">
                    {formatPrice(p.finalPrice)}
                  </td>
                  <td className="px-4 py-2.5 text-center font-medium">
                    {p.quantity}
                  </td>
                  <td className="px-4 py-2.5 text-fb-text-muted">
                    {p.brand || '-'}
                  </td>
                  <td className="px-4 py-2.5">
                    <StatusBadge status={p.status} />
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <button
                      onClick={(e) => onDeleteClick(p.id, e)}
                      className="text-gray-400 hover:text-red-600 p-1.5 rounded-full hover:bg-red-50 transition-colors"
                      title="Xoá sản phẩm"
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
export default ProductTable;
