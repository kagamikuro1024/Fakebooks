import React, { useState } from 'react';
import { ConversationDTO } from '@fakebook/shared';
import { ConversationStatusBadge } from '../common/ConversationStatusBadge';
import { ArrowRight, UserCheck } from 'lucide-react';

interface CustomerInfoPanelProps {
  conversation: ConversationDTO;
  onHandoff: (reason: string) => void;
}

export const CustomerInfoPanel: React.FC<CustomerInfoPanelProps> = ({
  conversation,
  onHandoff,
}) => {
  const [reason, setReason] = useState('ASK_HUMAN');

  const handoffReasons = [
    { value: 'CUSTOMER_PHONE', label: 'Phát hiện SĐT' },
    { value: 'ORDER_INTENT', label: 'Ý định mua hàng' },
    { value: 'COMPLAINT', label: 'Khiếu nại khách hàng' },
    { value: 'LOW_CONFIDENCE', label: 'Độ tự tin thấp' },
    { value: 'OUT_OF_KB', label: 'Ngoài dữ liệu' },
    { value: 'ASK_HUMAN', label: 'Khách yêu cầu gặp NV' },
    { value: 'PRICE_NEGOTIATION', label: 'Thương lượng giá' },
    { value: 'MANUAL', label: 'Yêu cầu thủ công' },
  ];

  const handleHandoff = () => {
    onHandoff(reason);
  };

  return (
    <div className="space-y-4">
      <div className="space-y-3 bg-fb-bg/50 p-4 rounded-lg border border-fb-border/40">
        <div>
          <span className="text-xs text-fb-text-muted block font-medium">Họ và tên</span>
          <span className="text-base font-bold text-fb-text">{conversation.customerName || 'Khách hàng'}</span>
        </div>
        
        <div>
          <span className="text-xs text-fb-text-muted block font-medium">ID Facebook giả lập</span>
          <span className="text-sm font-mono text-fb-text-muted">{conversation.fakeUserId || '-'}</span>
        </div>
        
        <div>
          <span className="text-xs text-fb-text-muted block font-medium mb-1">Trạng thái chatbot</span>
          <ConversationStatusBadge status={conversation.status} />
        </div>

        {conversation.handoffReason && (
          <div>
            <span className="text-xs text-fb-text-muted block font-medium">Lý do bàn giao</span>
            <span className="inline-block mt-1 text-xs font-semibold text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded">
              {conversation.handoffReason}
            </span>
          </div>
        )}
      </div>

      {conversation.status === 'BOT' && (
        <div className="p-4 bg-red-50/50 border border-red-200 rounded-lg space-y-3">
          <h4 className="text-sm font-bold text-red-800 flex items-center gap-1.5">
            <UserCheck size={16} /> Chuyển giao hội thoại
          </h4>
          <p className="text-xs text-red-700 leading-normal">
            Bật chế độ tư vấn thủ công (Tạm dừng chatbot tự động của hội thoại này).
          </p>
          <div className="flex gap-2">
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="flex-1 px-2.5 py-1.5 border border-red-300 rounded text-xs bg-white focus:outline-none focus:border-red-500 cursor-pointer"
            >
              {handoffReasons.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
            <button
              onClick={handleHandoff}
              className="px-3 py-1.5 bg-[#FA383E] hover:bg-red-600 text-white rounded text-xs font-bold transition-colors flex items-center gap-1 shrink-0 shadow-sm"
            >
              <span>Chuyển</span>
              <ArrowRight size={12} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
export default CustomerInfoPanel;
