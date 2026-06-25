import React, { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Upload, RefreshCw, ChevronLeft, ChevronRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { ProductDTO, ApiResponseEnvelope } from '@fakebook/shared';
import { api } from '../lib/api';
import { FilterBar } from '../components/crm/FilterBar';
import { ProductTable } from '../components/crm/ProductTable';
import { ProductDrawer } from '../components/crm/ProductDrawer';
import { Spinner } from '../components/common/Spinner';

export const ProductsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const API_URL = (api.defaults.baseURL || 'http://localhost:4000/api') as string;

  // States
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [brand, setBrand] = useState('');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [sort, setSort] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [selectedProduct, setSelectedProduct] = useState<ProductDTO | null>(null);
  
  // Notification states
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [showErrorPanel, setShowErrorPanel] = useState(false);

  // Debounce search input
  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1); // Reset page on search
    }, 400);

    return () => clearTimeout(handler);
  }, [search]);

  // Show toast utility
  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // Fetch products query
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['products', debouncedSearch, brand, status, source, sort, page, limit],
    queryFn: async () => {
      const response = await api.get('/products', {
        params: {
          page,
          limit,
          search: debouncedSearch || undefined,
          brand: brand || undefined,
          status: status || undefined,
          source: source || undefined,
          sort: sort || undefined,
        },
      });
      return response.data as ApiResponseEnvelope<{
        products: ProductDTO[];
        pagination: { page: number; limit: number; total: number };
        brands: string[];
        sources: string[];
      }>;
    },
  });

  // Extract products and pagination info
  const responseData = data?.success ? data.data : null;
  const products = responseData?.products || [];
  const pagination = responseData?.pagination || { page: 1, limit: 10, total: 0 };
  const brands = responseData?.brands || [];
  const sources = responseData?.sources || [];
  const totalPages = Math.ceil(pagination.total / pagination.limit) || 1;

  // File Upload Mutation
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append('file', file);
      
      const response = await api.post('/products/import', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data as ApiResponseEnvelope<{
        totalRows: number;
        imported: number;
        updated: number;
        failed: number;
        imagesExtracted: number;
        errors: string[];
      }>;
    },
    onSuccess: (res) => {
      if (res.success && res.data) {
        const { imported, updated, failed, imagesExtracted, errors } = res.data;
        showToast(
          `Import thành công! Thêm mới: ${imported}, Cập nhật: ${updated}, Bóc ${imagesExtracted} ảnh.`,
          'success'
        );
        if (failed > 0 || errors.length > 0) {
          setImportErrors(errors);
          setShowErrorPanel(true);
        } else {
          setImportErrors([]);
          setShowErrorPanel(false);
        }
        queryClient.invalidateQueries({ queryKey: ['products'] });
      } else {
        showToast(res.error?.message || 'Import thất bại.', 'error');
      }
    },
    onError: (err: any) => {
      showToast(err.error?.message || 'Có lỗi xảy ra khi tải file lên.', 'error');
    },
  });

  // Sync KB Mutation
  const syncMutation = useMutation({
    mutationFn: async () => {
      const response = await api.post('/products/sync-to-ai');
      return response.data as ApiResponseEnvelope<{
        received: number;
        indexed: number;
        failed: number;
      }>;
    },
    onSuccess: (res) => {
      if (res.success && res.data) {
        const { indexed } = res.data;
        showToast(`Đồng bộ thành công ${indexed} sản phẩm sang AI Knowledge Base!`, 'success');
      } else {
        showToast(res.error?.message || 'Đồng bộ thất bại.', 'error');
      }
    },
    onError: (err: any) => {
      showToast(err.error?.message || 'Có lỗi xảy ra khi đồng bộ.', 'error');
    },
  });

  // Delete Product Mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete(`/products/${id}`);
      return response.data as ApiResponseEnvelope<{ message: string }>;
    },
    onSuccess: (res) => {
      if (res.success) {
        showToast('Đã xoá sản phẩm thành công.', 'success');
        queryClient.invalidateQueries({ queryKey: ['products'] });
        if (selectedProduct && selectedProduct.id) {
          setSelectedProduct(null);
        }
      } else {
        showToast(res.error?.message || 'Xoá sản phẩm thất bại.', 'error');
      }
    },
    onError: (err: any) => {
      showToast(err.error?.message || 'Có lỗi xảy ra khi xoá sản phẩm.', 'error');
    },
  });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadMutation.mutate(file);
      // Reset input value so same file can be uploaded again
      e.target.value = '';
    }
  };

  const handleDeleteProduct = (id: string, e: React.MouseEvent) => {
    e.stopPropagation(); // Avoid opening the drawer
    if (window.confirm('Bạn có chắc chắn muốn xoá sản phẩm này?')) {
      deleteMutation.mutate(id);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden p-6">
      {/* Top Banner/Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-white font-medium transition-all transform translate-y-0 ${
            toast.type === 'success' ? 'bg-[#31A24C]' : 'bg-[#FA383E]'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Header section */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 shrink-0">
        <div>
          <h1 className="text-2xl font-bold text-fb-text">Product CRM</h1>
          <p className="text-fb-text-muted text-sm">
            Quản lý danh sách sản phẩm và đồng bộ dữ liệu vào cơ sở kiến thức AI.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Upload Button */}
          <label className="flex items-center gap-2 px-4 py-2 bg-fb-blue text-white rounded-md text-sm font-semibold hover:bg-blue-600 transition-colors cursor-pointer shadow-sm">
            {uploadMutation.isPending ? (
              <Spinner size={16} className="border-t-white" />
            ) : (
              <Upload size={16} />
            )}
            <span>Upload Excel</span>
            <input
              type="file"
              accept=".xlsx"
              onChange={handleFileChange}
              disabled={uploadMutation.isPending}
              className="hidden"
            />
          </label>

          {/* Sync Button */}
          <button
            onClick={() => syncMutation.mutate()}
            disabled={syncMutation.isPending || products.length === 0}
            className="flex items-center gap-2 px-4 py-2 border border-fb-blue text-fb-blue bg-white rounded-md text-sm font-semibold hover:bg-[#E7F3FF] transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {syncMutation.isPending ? (
              <RefreshCw size={16} className="animate-spin" />
            ) : (
              <RefreshCw size={16} />
            )}
            <span>Đồng bộ sang AI KB</span>
          </button>
        </div>
      </div>

      {/* Import Error Panel */}
      {showErrorPanel && importErrors.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-4 text-sm shrink-0">
          <div className="flex items-center justify-between mb-2">
            <span className="font-bold text-red-800 flex items-center gap-1">
              <AlertTriangle size={16} /> Phát hiện lỗi khi nhập dữ liệu ({importErrors.length} lỗi):
            </span>
            <button
              onClick={() => setShowErrorPanel(false)}
              className="text-red-600 hover:underline font-semibold"
            >
              Ẩn bảng lỗi
            </button>
          </div>
          <ul className="list-disc pl-5 text-red-700 max-h-24 overflow-y-auto space-y-1">
            {importErrors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Filter Bar */}
      <FilterBar
        search={search}
        onSearchChange={setSearch}
        brand={brand}
        onBrandChange={setBrand}
        status={status}
        onStatusChange={setStatus}
        source={source}
        onSourceChange={setSource}
        sort={sort}
        onSortChange={setSort}
        brands={brands}
        sources={sources}
      />

      {/* Main Table Area */}
      <div className="flex-1 overflow-hidden min-h-0 flex flex-col">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center bg-white rounded-lg border border-fb-border shadow-sm">
            <Spinner size={32} />
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-lg border border-fb-border p-6 text-center shadow-sm">
            <AlertTriangle className="text-red-500 mb-2" size={32} />
            <p className="font-semibold text-red-600">Đã xảy ra lỗi khi lấy dữ liệu sản phẩm</p>
            <p className="text-xs text-fb-text-muted mt-1">{(error as any).message || 'Lỗi mạng'}</p>
            <button
              onClick={() => refetch()}
              className="mt-4 px-4 py-2 bg-fb-blue text-white rounded text-sm font-semibold hover:bg-blue-600 transition-colors"
            >
              Thử lại
            </button>
          </div>
        ) : pagination.total === 0 && !search && !brand && !status && !source ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-white rounded-lg border border-fb-border p-8 text-center shadow-sm">
            <div className="w-16 h-16 bg-[#E7F3FF] text-fb-blue rounded-full flex items-center justify-center mb-4">
              <Upload size={32} />
            </div>
            <h3 className="text-lg font-bold text-fb-text mb-1">Chưa có sản phẩm nào</h3>
            <p className="text-fb-text-muted text-sm max-w-sm mb-6">
              Hệ thống cơ sở dữ liệu sản phẩm đang trống. Vui lòng tải lên file Excel (.xlsx) để trích xuất danh mục sản phẩm và hình ảnh mẫu.
            </p>
            <label className="flex items-center gap-2 px-5 py-2.5 bg-fb-blue text-white rounded-md text-sm font-semibold hover:bg-blue-600 transition-colors cursor-pointer shadow-sm">
              <Upload size={16} />
              <span>Chọn file Excel nhập hàng</span>
              <input
                type="file"
                accept=".xlsx"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto min-h-0">
              <ProductTable
                products={products}
                onRowClick={setSelectedProduct}
                onDeleteClick={handleDeleteProduct}
                apiUrl={API_URL}
              />
            </div>

            {/* Pagination Controls */}
            {products.length > 0 && (
              <div className="flex items-center justify-between bg-white border border-fb-border rounded-lg px-4 py-3 mt-4 shrink-0 shadow-sm text-sm">
                <span className="text-fb-text-muted">
                  Hiển thị dòng <b>{pagination.page * pagination.limit - pagination.limit + 1}</b> đến{' '}
                  <b>{Math.min(pagination.page * pagination.limit, pagination.total)}</b> của{' '}
                  <b>{pagination.total}</b> sản phẩm
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-1.5 border border-fb-border rounded hover:bg-fb-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed text-fb-text-muted"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="px-3 font-semibold text-fb-text">
                    Trang {page} / {totalPages}
                  </span>
                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="p-1.5 border border-fb-border rounded hover:bg-fb-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed text-fb-text-muted"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Drawer */}
      <ProductDrawer
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        apiUrl={API_URL}
      />
    </div>
  );
};
export default ProductsPage;
