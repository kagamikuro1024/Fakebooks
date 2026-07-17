import React from 'react';
import { Search } from 'lucide-react';

interface FilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  brand: string;
  onBrandChange: (val: string) => void;
  status: string;
  onStatusChange: (val: string) => void;
  source: string;
  onSourceChange: (val: string) => void;
  sort: string;
  onSortChange: (val: string) => void;
  brands: string[];
  sources: string[];
}

export const FilterBar: React.FC<FilterBarProps> = ({
  search,
  onSearchChange,
  brand,
  onBrandChange,
  status,
  onStatusChange,
  source,
  onSourceChange,
  sort,
  onSortChange,
  brands,
  sources,
}) => {
  return (
    <div className="flex flex-col md:flex-row md:items-center gap-3 bg-white p-4 rounded-lg border border-fb-border shadow-sm mb-4">
      {/* Search Input */}
      <div className="relative flex-1">
        <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-fb-text-muted">
          <Search size={18} />
        </span>
        <input
          type="text"
          placeholder="Tìm kiếm sản phẩm theo tên hoặc mã..."
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="w-full pl-10 pr-4 py-2 border border-fb-border rounded-md text-sm outline-none focus:border-fb-blue transition-colors bg-fb-bg"
        />
      </div>

      {/* Dropdown Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {/* Brand */}
        <select
          value={brand}
          onChange={(e) => onBrandChange(e.target.value)}
          className="px-3 py-2 border border-fb-border rounded-md text-sm bg-white outline-none focus:border-fb-blue cursor-pointer"
        >
          <option value="">Thương hiệu (Tất cả)</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        {/* Status */}
        <select
          value={status}
          onChange={(e) => onStatusChange(e.target.value)}
          className="px-3 py-2 border border-fb-border rounded-md text-sm bg-white outline-none focus:border-fb-blue cursor-pointer"
        >
          <option value="">Trạng thái (Tất cả)</option>
          <option value="Còn hàng">Còn hàng</option>
          <option value="Hết hàng">Hết hàng</option>
        </select>

        {/* Source */}
        <select
          value={source}
          onChange={(e) => onSourceChange(e.target.value)}
          className="px-3 py-2 border border-fb-border rounded-md text-sm bg-white outline-none focus:border-fb-blue cursor-pointer"
        >
          <option value="">Nguồn (Tất cả)</option>
          {sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>

        {/* Sort */}
        <select
          value={sort}
          onChange={(e) => onSortChange(e.target.value)}
          className="px-3 py-2 border border-fb-border rounded-md text-sm bg-white outline-none focus:border-fb-blue cursor-pointer font-medium text-fb-blue"
        >
          <option value="">Sắp xếp: Mới nhất</option>
          <option value="price_asc">Giá: Thấp đến Cao</option>
          <option value="price_desc">Giá: Cao đến Thấp</option>
          <option value="qty_asc">Tồn kho: Thấp đến Cao</option>
          <option value="qty_desc">Tồn kho: Cao đến Thấp</option>
        </select>
      </div>
    </div>
  );
};
export default FilterBar;
