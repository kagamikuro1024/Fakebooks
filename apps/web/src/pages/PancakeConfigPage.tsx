import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { ApiResponseEnvelope, ProductDTO } from '@fakebook/shared';
import { api } from '../lib/api';
import { Spinner } from '../components/common/Spinner';

type ProductMode = 'catalog' | 'inline';

interface PosWarehouseDTO {
  id: string;
  name: string;
  address?: string | null;
}

interface PancakePageConfigDTO {
  id: string;
  pageId: string;
  pageName: string | null;
  enabled: boolean;
  channelName: string;
  productCode: string | null;
  product: Record<string, any> | null;
  warehouseId: string | null;
  productInfo: {
    id: string;
    productCode: string;
    name: string;
    finalPrice: number | null;
    status: string | null;
  } | null;
  needAssistanceTagId: string | null;
  needAssistanceTagName: string | null;
  accessTokenSet: boolean;
  pageAccessTokenSet: boolean;
  updatedAt: string;
}

interface PageFormState {
  enabled: boolean;
  pageId: string;
  pageName: string;
  channelName: string;
  accessToken: string;
  pageAccessToken: string;
  productMode: ProductMode;
  productCode: string;
  warehouseId: string;
  inlineProductCode: string;
  inlineProductName: string;
  inlinePrice: string;
  inlineFinalPrice: string;
  inlineStatus: string;
  inlineImageUrl: string;
  inlineDescription: string;
  needAssistanceTagId: string;
  needAssistanceTagName: string;
}

const emptyForm: PageFormState = {
  enabled: true,
  pageId: '',
  pageName: '',
  channelName: 'pancake',
  accessToken: '',
  pageAccessToken: '',
  productMode: 'catalog',
  productCode: '',
  warehouseId: '',
  inlineProductCode: '',
  inlineProductName: '',
  inlinePrice: '',
  inlineFinalPrice: '',
  inlineStatus: 'Còn hàng',
  inlineImageUrl: '',
  inlineDescription: '',
  needAssistanceTagId: '',
  needAssistanceTagName: 'Need assistance',
};

function numberOrNull(value: string): number | null {
  const normalized = value.replace(/[^\d.]/g, '');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatMoney(value: number | null | undefined): string {
  if (value == null) return '';
  return new Intl.NumberFormat('vi-VN').format(value) + 'đ';
}

function formFromPage(page: PancakePageConfigDTO): PageFormState {
  const inline = page.product && typeof page.product === 'object' ? page.product : null;
  return {
    ...emptyForm,
    enabled: page.enabled,
    pageId: page.pageId,
    pageName: page.pageName || '',
    channelName: page.channelName || 'pancake',
    productMode: inline ? 'inline' : 'catalog',
    productCode: page.productCode || '',
    warehouseId: page.warehouseId || '',
    inlineProductCode: String(inline?.productCode || inline?.product_code || ''),
    inlineProductName: String(inline?.name || inline?.product_name || ''),
    inlinePrice: inline?.price == null ? '' : String(inline.price),
    inlineFinalPrice: inline?.finalPrice == null && inline?.final_price == null ? '' : String(inline.finalPrice ?? inline.final_price),
    inlineStatus: String(inline?.status || 'Còn hàng'),
    inlineImageUrl: String(inline?.imageUrl || inline?.image_url || ''),
    inlineDescription: String(inline?.description || ''),
    needAssistanceTagId: page.needAssistanceTagId || '',
    needAssistanceTagName: page.needAssistanceTagName || 'Need assistance',
  };
}

export const PancakeConfigPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<PageFormState>(emptyForm);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const showToast = (message: string, type: 'success' | 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  const pagesQuery = useQuery({
    queryKey: ['pancake-pages'],
    queryFn: async () => {
      const response = await api.get('/pancake/pages');
      return response.data as ApiResponseEnvelope<{ pages: PancakePageConfigDTO[] }>;
    },
  });

  const productsQuery = useQuery({
    queryKey: ['products-for-pancake-config'],
    queryFn: async () => {
      const response = await api.get('/products', { params: { page: 1, limit: 500 } });
      return response.data as ApiResponseEnvelope<{ products: ProductDTO[] }>;
    },
  });

  const warehousesQuery = useQuery({
    queryKey: ['pancake-pos-warehouses'],
    queryFn: async () => {
      const response = await api.get('/pancake-pos/warehouses');
      const result = response.data as ApiResponseEnvelope<{ data?: PosWarehouseDTO[] }>;
      return result.success ? result.data?.data || [] : [];
    },
  });

  const pages = pagesQuery.data?.success ? pagesQuery.data.data?.pages || [] : [];
  const products = productsQuery.data?.success ? productsQuery.data.data?.products || [] : [];
  const warehouses = warehousesQuery.data || [];
  const selectedProduct = useMemo(
    () => products.find((product) => product.productCode === form.productCode),
    [form.productCode, products]
  );

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload: Record<string, any> = {
        enabled: form.enabled,
        pageId: form.pageId.trim(),
        pageName: form.pageName.trim() || null,
        channelName: form.channelName.trim() || 'pancake',
        productCode: form.productMode === 'catalog' ? form.productCode.trim() || null : null,
        product: null,
        warehouseId: form.warehouseId.trim() || null,
        needAssistanceTagId: form.needAssistanceTagId.trim() || null,
        needAssistanceTagName: form.needAssistanceTagName.trim() || 'Need assistance',
      };

      if (form.accessToken.trim()) payload.accessToken = form.accessToken.trim();
      if (form.pageAccessToken.trim()) payload.pageAccessToken = form.pageAccessToken.trim();

      if (form.productMode === 'inline') {
        payload.product = {
          id: form.inlineProductCode.trim() || form.pageId.trim(),
          productCode: form.inlineProductCode.trim() || form.pageId.trim(),
          name: form.inlineProductName.trim(),
          imageUrl: form.inlineImageUrl.trim() || null,
          imageSource: form.inlineImageUrl.trim() ? 'URL' : 'NONE',
          quantity: 1,
          status: form.inlineStatus.trim() || 'Còn hàng',
          description: form.inlineDescription.trim() || null,
          price: numberOrNull(form.inlinePrice),
          finalPrice: numberOrNull(form.inlineFinalPrice) ?? numberOrNull(form.inlinePrice),
          source: 'pancake-page',
        };
      }

      if (editingId) {
        const response = await api.put(`/pancake/pages/${editingId}`, payload);
        return response.data as ApiResponseEnvelope<{ pages: PancakePageConfigDTO[] }>;
      }

      const response = await api.post('/pancake/pages', payload);
      return response.data as ApiResponseEnvelope<{ pages: PancakePageConfigDTO[] }>;
    },
    onSuccess: (res) => {
      if (!res.success) {
        showToast(res.error?.message || 'Không lưu được cấu hình.', 'error');
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['pancake-pages'] });
      setEditingId(null);
      setForm(emptyForm);
      showToast('Đã lưu cấu hình page.', 'success');
    },
    onError: (err: any) => {
      showToast(err.error?.message || 'Không lưu được cấu hình.', 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await api.delete(`/pancake/pages/${id}`);
      return response.data as ApiResponseEnvelope<{ pages: PancakePageConfigDTO[] }>;
    },
    onSuccess: (res) => {
      if (!res.success) {
        showToast(res.error?.message || 'Không xoá được cấu hình.', 'error');
        return;
      }
      queryClient.invalidateQueries({ queryKey: ['pancake-pages'] });
      if (editingId) {
        setEditingId(null);
        setForm(emptyForm);
      }
      showToast('Đã xoá cấu hình page.', 'success');
    },
    onError: (err: any) => {
      showToast(err.error?.message || 'Không xoá được cấu hình.', 'error');
    },
  });

  const updateField = <K extends keyof PageFormState>(key: K, value: PageFormState[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const selectPage = (page: PancakePageConfigDTO) => {
    setEditingId(page.id);
    setForm(formFromPage(page));
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
  };

  const canSave =
    form.pageId.trim() &&
    (form.pageAccessToken.trim() || form.accessToken.trim() || Boolean(editingId)) &&
    (form.productMode === 'catalog' ? form.productCode.trim() : form.inlineProductName.trim());

  return (
    <div className="h-full overflow-auto p-6">
      {toast && (
        <div
          className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-white font-medium ${
            toast.type === 'success' ? 'bg-[#31A24C]' : 'bg-[#FA383E]'
          }`}
        >
          {toast.type === 'success' ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
          <span>{toast.message}</span>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-fb-text">Pancake Pages</h1>
          <p className="text-sm text-fb-text-muted">
            Gắn mỗi Pancake page với đúng một sản phẩm để AI trả lời theo page đó.
          </p>
        </div>
        <button
          onClick={() => pagesQuery.refetch()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-fb-border bg-white text-sm font-semibold hover:bg-fb-hover"
        >
          <RefreshCw size={16} className={pagesQuery.isFetching ? 'animate-spin' : ''} />
          Làm mới
        </button>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[420px_1fr] gap-6">
        <section className="bg-white border border-fb-border rounded-lg shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold">{editingId ? 'Sửa page' : 'Thêm page'}</h2>
            <button onClick={resetForm} className="inline-flex items-center gap-1 text-sm font-semibold text-fb-blue hover:underline">
              <Plus size={16} />
              Tạo mới
            </button>
          </div>

          <div className="space-y-4">
            <label className="flex items-center gap-2 text-sm font-semibold">
              <input
                type="checkbox"
                checked={form.enabled}
                onChange={(event) => updateField('enabled', event.target.checked)}
                className="w-4 h-4"
              />
              Bật polling và tự động trả lời page này
            </label>

            <div>
              <label className="block text-sm font-semibold mb-1">Pancake Page ID</label>
              <input
                value={form.pageId}
                onChange={(event) => updateField('pageId', event.target.value)}
                className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                placeholder="VD: 103105008990308"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1">Tên page</label>
              <input
                value={form.pageName}
                onChange={(event) => updateField('pageName', event.target.value)}
                className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                placeholder="VD: Daily Outfit"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold mb-1">Page access token</label>
                <input
                  value={form.pageAccessToken}
                  onChange={(event) => updateField('pageAccessToken', event.target.value)}
                  className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                  placeholder={editingId ? 'Để trống để giữ token cũ' : 'Token page'}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">User access token</label>
                <input
                  value={form.accessToken}
                  onChange={(event) => updateField('accessToken', event.target.value)}
                  className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                  placeholder={editingId ? 'Để trống để giữ token cũ' : 'Dùng nếu chưa có page token'}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1">Kho Pancake POS của page</label>
              <select
                value={form.warehouseId}
                onChange={(event) => updateField('warehouseId', event.target.value)}
                className="w-full px-3 py-2 border border-fb-border rounded-md text-sm bg-white focus:outline-none focus:ring-2 focus:ring-fb-blue"
              >
                <option value="">Dùng kho của sản phẩm</option>
                {warehouses.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}{warehouse.address ? ` — ${warehouse.address}` : ''}
                  </option>
                ))}
              </select>
              {warehousesQuery.isError && (
                <div className="mt-1 text-xs text-red-600">Không tải được danh sách kho POS.</div>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold mb-2">Sản phẩm của page</label>
              <div className="grid grid-cols-2 gap-2 mb-3">
                <button
                  type="button"
                  onClick={() => updateField('productMode', 'catalog')}
                  className={`px-3 py-2 rounded-md text-sm font-semibold border ${
                    form.productMode === 'catalog' ? 'bg-[#E7F3FF] border-fb-blue text-fb-blue' : 'bg-white border-fb-border'
                  }`}
                >
                  Chọn từ CRM
                </button>
                <button
                  type="button"
                  onClick={() => updateField('productMode', 'inline')}
                  className={`px-3 py-2 rounded-md text-sm font-semibold border ${
                    form.productMode === 'inline' ? 'bg-[#E7F3FF] border-fb-blue text-fb-blue' : 'bg-white border-fb-border'
                  }`}
                >
                  Nhập nhanh
                </button>
              </div>

              {form.productMode === 'catalog' ? (
                <>
                  <input
                    value={form.productCode}
                    onChange={(event) => updateField('productCode', event.target.value)}
                    list="pancake-product-codes"
                    className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                    placeholder="Nhập hoặc chọn mã sản phẩm"
                  />
                  <datalist id="pancake-product-codes">
                    {products.map((product) => (
                      <option key={product.id} value={product.productCode}>
                        {product.name}
                      </option>
                    ))}
                  </datalist>
                  {selectedProduct && (
                    <div className="mt-2 text-xs text-fb-text-muted">
                      {selectedProduct.name} {formatMoney(selectedProduct.finalPrice || selectedProduct.price)}
                    </div>
                  )}
                </>
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      value={form.inlineProductCode}
                      onChange={(event) => updateField('inlineProductCode', event.target.value)}
                      className="px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                      placeholder="Mã sản phẩm"
                    />
                    <input
                      value={form.inlineStatus}
                      onChange={(event) => updateField('inlineStatus', event.target.value)}
                      className="px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                      placeholder="Trạng thái"
                    />
                  </div>
                  <input
                    value={form.inlineProductName}
                    onChange={(event) => updateField('inlineProductName', event.target.value)}
                    className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                    placeholder="Tên sản phẩm"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      value={form.inlinePrice}
                      onChange={(event) => updateField('inlinePrice', event.target.value)}
                      className="px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                      placeholder="Giá gốc"
                    />
                    <input
                      value={form.inlineFinalPrice}
                      onChange={(event) => updateField('inlineFinalPrice', event.target.value)}
                      className="px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                      placeholder="Giá bán"
                    />
                  </div>
                  <input
                    value={form.inlineImageUrl}
                    onChange={(event) => updateField('inlineImageUrl', event.target.value)}
                    className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                    placeholder="Link ảnh sản phẩm"
                  />
                  <textarea
                    value={form.inlineDescription}
                    onChange={(event) => updateField('inlineDescription', event.target.value)}
                    className="w-full min-h-20 px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                    placeholder="Mô tả ngắn cho AI"
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold mb-1">Channel</label>
                <input
                  value={form.channelName}
                  onChange={(event) => updateField('channelName', event.target.value)}
                  className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-1">Tag cần hỗ trợ</label>
                <input
                  value={form.needAssistanceTagName}
                  onChange={(event) => updateField('needAssistanceTagName', event.target.value)}
                  className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold mb-1">Tag ID cần hỗ trợ</label>
              <input
                value={form.needAssistanceTagId}
                onChange={(event) => updateField('needAssistanceTagId', event.target.value)}
                className="w-full px-3 py-2 border border-fb-border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-fb-blue"
                placeholder="Có thể để trống để tìm theo tên tag"
              />
            </div>

            <button
              onClick={() => saveMutation.mutate()}
              disabled={!canSave || saveMutation.isPending}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-fb-blue text-white text-sm font-semibold hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saveMutation.isPending ? <Spinner size={16} className="border-t-white" /> : <Save size={16} />}
              Lưu cấu hình
            </button>
          </div>
        </section>

        <section className="bg-white border border-fb-border rounded-lg shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-fb-border flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Pages đang cấu hình</h2>
              <p className="text-sm text-fb-text-muted">{pages.length} page</p>
            </div>
            {(pagesQuery.isLoading || pagesQuery.isFetching) && <Spinner size={18} />}
          </div>

          {pagesQuery.error ? (
            <div className="p-5 text-sm text-red-600">Không tải được cấu hình Pancake.</div>
          ) : pages.length === 0 ? (
            <div className="p-8 text-center text-sm text-fb-text-muted">
              Chưa có page nào. Thêm Page ID, token và sản phẩm ở form bên trái.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-fb-bg text-left text-fb-text-muted">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Page</th>
                    <th className="px-4 py-3 font-semibold">Sản phẩm</th>
                    <th className="px-4 py-3 font-semibold">Token</th>
                    <th className="px-4 py-3 font-semibold">Trạng thái</th>
                    <th className="px-4 py-3 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {pages.map((page) => {
                    const productName = page.productInfo?.name || page.product?.name || page.product?.product_name || page.productCode || 'Chưa chọn';
                    const warehouseName = warehouses.find((warehouse) => warehouse.id === page.warehouseId)?.name;
                    return (
                      <tr key={page.id} className="border-t border-fb-border hover:bg-fb-hover">
                        <td className="px-4 py-3">
                          <div className="font-semibold">{page.pageName || page.pageId}</div>
                          <div className="text-xs text-fb-text-muted">{page.pageId}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{productName}</div>
                          <div className="text-xs text-fb-text-muted">{page.product ? 'Nhập nhanh' : page.productCode || 'CRM'}</div>
                          <div className="text-xs text-fb-text-muted">Kho: {warehouseName || (page.warehouseId ? page.warehouseId : 'Theo sản phẩm')}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            <span className={`px-2 py-1 rounded-full text-xs ${page.pageAccessTokenSet ? 'bg-green-100 text-green-700' : 'bg-red-50 text-red-600'}`}>
                              Page token
                            </span>
                            <span className={`px-2 py-1 rounded-full text-xs ${page.accessTokenSet ? 'bg-green-100 text-green-700' : 'bg-fb-bg text-fb-text-muted'}`}>
                              User token
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-semibold ${page.enabled ? 'bg-green-100 text-green-700' : 'bg-fb-bg text-fb-text-muted'}`}>
                            {page.enabled ? 'Đang bật' : 'Đang tắt'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => selectPage(page)}
                              className="px-3 py-1.5 rounded-md border border-fb-border bg-white font-semibold hover:bg-fb-hover"
                            >
                              Sửa
                            </button>
                            <button
                              onClick={() => {
                                if (window.confirm('Xoá cấu hình page này?')) deleteMutation.mutate(page.id);
                              }}
                              className="p-2 rounded-md border border-red-200 text-red-600 hover:bg-red-50"
                              aria-label="Xoá cấu hình"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default PancakeConfigPage;
