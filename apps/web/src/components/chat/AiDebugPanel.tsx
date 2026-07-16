import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { Spinner } from '../common/Spinner';
import { AlertCircle, Terminal } from 'lucide-react';

interface AiDebugPanelProps {
  conversationId: string;
}

export const AiDebugPanel: React.FC<AiDebugPanelProps> = ({ conversationId }) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['last-log', conversationId],
    queryFn: async () => {
      const res = await api.get(`/conversations/${conversationId}/last-log`);
      return res.data.data;
    },
    refetchInterval: 3000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <Spinner size={20} />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-4 bg-gray-50 rounded-lg text-xs text-fb-text-muted text-center border border-fb-border/40">
        Chưa có dữ liệu hội thoại với Trợ lý AI. Gửi tin nhắn để bắt đầu ghi nhật ký debug.
      </div>
    );
  }

  const confidence = data.confidence ? Number(data.confidence) : null;
  const isHandoff = data.handoff;
  const retrievedProducts = data.retrievedProducts as any[] || [];

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 gap-2">
        <div className="bg-fb-bg/40 p-2.5 rounded border border-fb-border/40">
          <span className="text-[10px] text-fb-text-muted block font-medium uppercase tracking-wider">Độ tự tin</span>
          <span
            className={`text-sm font-bold block mt-0.5 ${
              confidence !== null && confidence < 0.65 ? 'text-red-600' : 'text-green-600'
            }`}
          >
            {confidence !== null ? `${Math.round(confidence * 100)}%` : 'N/A'}
          </span>
        </div>
        <div className="bg-fb-bg/40 p-2.5 rounded border border-fb-border/40">
          <span className="text-[10px] text-fb-text-muted block font-medium uppercase tracking-wider">Độ trễ (Latency)</span>
          <span className="text-sm font-bold text-fb-text block mt-0.5">
            {data.latencyMs ? `${data.latencyMs}ms` : 'N/A'}
          </span>
        </div>
      </div>

      <div className="space-y-2 border-t border-fb-border/30 pt-3">
        <div className="flex justify-between">
          <span className="text-fb-text-muted">Phân tích ý định (Intent):</span>
          <span className="font-bold uppercase text-fb-blue">
            {data.rawResponse?.data?.debug?.intent || data.rawResponse?.debug?.intent || 'PRODUCT_SEARCH'}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-fb-text-muted">Trợ lý AI Model:</span>
          <span className="font-semibold">
            {data.rawResponse?.data?.debug?.model || data.rawResponse?.debug?.model || 'mock-gemini-3.5-flash'}
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-fb-text-muted">Bàn giao tự động:</span>
          <span className={`font-bold ${isHandoff ? 'text-red-600' : 'text-green-600'}`}>
            {isHandoff ? `CÓ (${data.handoffReason})` : 'KHÔNG'}
          </span>
        </div>
      </div>

      {data.errorCode && (
        <div className="p-2.5 bg-red-50 border border-red-200 rounded text-red-700 flex items-start gap-1.5 leading-snug">
          <AlertCircle size={14} className="shrink-0 mt-0.5" />
          <div>
            <span className="font-bold block">Lỗi kết nối ({data.errorCode})</span>
            <span>Không thể nhận câu trả lời từ máy chủ AI.</span>
          </div>
        </div>
      )}

      {retrievedProducts.length > 0 && (
        <div className="space-y-1.5 border-t border-fb-border/30 pt-3">
          <span className="text-fb-text-muted block font-medium">Sản phẩm lấy từ Pancake POS ({retrievedProducts.length}):</span>
          <div className="space-y-1 bg-fb-bg/40 p-2 rounded border border-fb-border/40 max-h-24 overflow-y-auto">
            {retrievedProducts.map((p, i) => (
              <div key={i} className="flex justify-between border-b border-gray-100/40 last:border-0 py-0.5">
                <span className="font-semibold text-fb-text truncate max-w-[120px]" title={p.name}>
                  {p.productCode} - {p.name}
                </span>
                <span className="font-bold text-fb-text shrink-0">
                  {p.finalPrice ? p.finalPrice.toLocaleString('vi-VN') + 'đ' : '-'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-1.5 border-t border-fb-border/30 pt-3">
        <span className="text-fb-text-muted flex items-center gap-1 font-medium">
          <Terminal size={12} /> Chi tiết payload JSON
        </span>
        <details className="cursor-pointer group">
          <summary className="text-[10px] text-fb-blue hover:underline outline-none list-none font-bold">
            Xem Raw JSON Request & Response
          </summary>
          <div className="mt-1.5 space-y-2 text-[10px] font-mono text-gray-700">
            <div>
              <span className="text-[9px] text-fb-text-muted block uppercase font-bold mb-0.5">Raw Request</span>
              <pre className="bg-gray-50 border border-fb-border p-2 rounded max-h-32 overflow-y-auto whitespace-pre-wrap leading-tight">
                {JSON.stringify(data.rawRequest, null, 2)}
              </pre>
            </div>
            <div>
              <span className="text-[9px] text-fb-text-muted block uppercase font-bold mb-0.5">Raw Response</span>
              <pre className="bg-gray-50 border border-fb-border p-2 rounded max-h-32 overflow-y-auto whitespace-pre-wrap leading-tight">
                {JSON.stringify(data.rawResponse, null, 2)}
              </pre>
            </div>
          </div>
        </details>
      </div>
    </div>
  );
};
export default AiDebugPanel;
