import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Spinner } from '../components/common/Spinner';
import { ChevronLeft, ChevronRight, AlertTriangle, ShieldAlert, Cpu, Hourglass, MessageSquare, Bot } from 'lucide-react';

export const LogsPage: React.FC = () => {
  const [page, setPage] = useState(1);
  const [limit] = useState(15);

  const { data: statsData } = useQuery({
    queryKey: ['logs-stats'],
    queryFn: async () => {
      const res = await api.get('/logs/stats');
      return res.data.data;
    },
    refetchInterval: 5000,
  });

  const { data: logsData, isLoading: isLoadingLogs } = useQuery({
    queryKey: ['logs-list', page, limit],
    queryFn: async () => {
      const res = await api.get('/logs', {
        params: { page, limit },
      });
      return res.data.data;
    },
    refetchInterval: 5000,
  });

  const stats = statsData || {
    totalMessages: 0,
    aiHandled: 0,
    totalHandoffs: 0,
    totalErrors: 0,
    avgConfidence: 0,
    avgLatency: 0,
  };

  const logsList = logsData?.logs || [];
  const pagination = logsData?.pagination || { page: 1, limit: 15, total: 0 };
  const totalPages = Math.ceil(pagination.total / pagination.limit) || 1;

  const formatTime = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString('vi-VN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="flex flex-col h-full overflow-hidden p-6">
      <div className="mb-6 shrink-0">
        <h1 className="text-2xl font-bold text-fb-text">Nhật ký AI & Giám sát</h1>
        <p className="text-fb-text-muted text-sm">
          Phân tích hiệu năng, độ trễ và tỷ lệ chuyển giao tự động của Trợ lý AI.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6 shrink-0">
        <div className="bg-white p-4 rounded-lg border border-fb-border shadow-sm flex items-center gap-3">
          <div className="p-3 bg-blue-50 text-fb-blue rounded-full">
            <MessageSquare size={20} />
          </div>
          <div>
            <span className="text-xs text-fb-text-muted block font-medium">Tổng tin nhắn</span>
            <span className="text-lg font-bold text-fb-text">{stats.totalMessages}</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-fb-border shadow-sm flex items-center gap-3">
          <div className="p-3 bg-indigo-50 text-indigo-500 rounded-full">
            <Bot size={20} />
          </div>
          <div>
            <span className="text-xs text-fb-text-muted block font-medium">Lượt AI xử lý</span>
            <span className="text-lg font-bold text-fb-text">{stats.aiHandled}</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-fb-border shadow-sm flex items-center gap-3">
          <div className="p-3 bg-red-50 text-red-500 rounded-full">
            <ShieldAlert size={20} />
          </div>
          <div>
            <span className="text-xs text-fb-text-muted block font-medium">Số ca chuyển giao</span>
            <span className="text-lg font-bold text-fb-text">{stats.totalHandoffs}</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-fb-border shadow-sm flex items-center gap-3">
          <div className="p-3 bg-green-50 text-green-600 rounded-full">
            <Cpu size={20} />
          </div>
          <div>
            <span className="text-xs text-fb-text-muted block font-medium">Độ tự tin TB</span>
            <span className="text-lg font-bold text-fb-text">
              {stats.avgConfidence ? `${Math.round(stats.avgConfidence * 100)}%` : '0%'}
            </span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-fb-border shadow-sm flex items-center gap-3">
          <div className="p-3 bg-orange-50 text-orange-500 rounded-full">
            <Hourglass size={20} />
          </div>
          <div>
            <span className="text-xs text-fb-text-muted block font-medium">Độ trễ TB (Latency)</span>
            <span className="text-lg font-bold text-fb-text">
              {stats.avgLatency ? `${stats.avgLatency}ms` : '0ms'}
            </span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-lg border border-fb-border shadow-sm flex items-center gap-3">
          <div className="p-3 bg-red-100 text-red-700 rounded-full">
            <AlertTriangle size={20} />
          </div>
          <div>
            <span className="text-xs text-fb-text-muted block font-medium">Lỗi hệ thống AI</span>
            <span className="text-lg font-bold text-red-600">{stats.totalErrors}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden min-h-0 flex flex-col">
        {isLoadingLogs ? (
          <div className="flex-1 flex items-center justify-center bg-white rounded-lg border border-fb-border shadow-sm">
            <Spinner size={32} />
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto min-h-0 bg-white rounded-lg border border-fb-border shadow-sm">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-fb-bg text-fb-text-muted text-xs font-semibold uppercase border-b border-fb-border sticky top-0 z-10">
                    <th className="px-4 py-3 w-40">Thời gian</th>
                    <th className="px-4 py-3 w-40">Khách hàng</th>
                    <th className="px-4 py-3 max-w-xs">Tin nhắn khách</th>
                    <th className="px-4 py-3 max-w-sm">Trợ lý phản hồi</th>
                    <th className="px-4 py-3 text-center w-24">Độ tự tin</th>
                    <th className="px-4 py-3 text-center w-24">Bàn giao</th>
                    <th className="px-4 py-3 text-center w-24">Trễ</th>
                    <th className="px-4 py-3 w-32">Lỗi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-fb-border text-xs leading-normal">
                  {logsList.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-fb-text-muted">
                        Chưa có nhật ký hoạt động nào được ghi lại.
                      </td>
                    </tr>
                  ) : (
                    logsList.map((log: any) => {
                      const confidence = log.confidence ? Number(log.confidence) : null;
                      const hasError = log.errorCode !== null;
                      return (
                        <tr key={log.id} className="hover:bg-fb-hover transition-colors">
                          <td className="px-4 py-3 text-fb-text-muted font-mono whitespace-nowrap">
                            {formatTime(log.createdAt)}
                          </td>
                          <td className="px-4 py-3 font-semibold text-fb-text">
                            {log.conversation?.customerName || 'U - ' + log.conversationId.substring(0, 6)}
                          </td>
                          <td className="px-4 py-3 truncate max-w-xs text-fb-text-muted" title={log.userMessage}>
                            {log.userMessage}
                          </td>
                          <td className="px-4 py-3 truncate max-w-sm" title={log.aiResponse}>
                            {log.aiResponse}
                          </td>
                          <td
                            className={`px-4 py-3 text-center font-bold ${
                              confidence !== null && confidence < 0.65 ? 'text-red-500' : 'text-green-600'
                            }`}
                          >
                            {confidence !== null ? `${Math.round(confidence * 100)}%` : '-'}
                          </td>
                          <td className="px-4 py-3 text-center font-medium">
                            {log.handoff ? (
                              <span className="bg-red-50 border border-red-100 text-red-600 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase">
                                {log.handoffReason || 'CÓ'}
                              </span>
                            ) : (
                              <span className="text-green-600">Không</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-center font-medium text-fb-text-muted font-mono">
                            {log.latencyMs ? `${log.latencyMs}ms` : '-'}
                          </td>
                          <td className="px-4 py-3">
                            {hasError ? (
                              <span className="bg-red-100 text-red-700 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase border border-red-200">
                                {log.errorCode}
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {logsList.length > 0 && (
              <div className="flex items-center justify-between bg-white border border-fb-border rounded-lg px-4 py-3 mt-4 shrink-0 shadow-sm text-sm">
                <span className="text-fb-text-muted">
                  Hiển thị dòng <b>{pagination.page * pagination.limit - pagination.limit + 1}</b> đến{' '}
                  <b>{Math.min(pagination.page * pagination.limit, pagination.total)}</b> của{' '}
                  <b>{pagination.total}</b> logs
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
    </div>
  );
};
export default LogsPage;
