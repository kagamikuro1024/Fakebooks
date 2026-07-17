import React, { useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { ConversationDTO } from '@fakebook/shared';
import { ConversationStatusBadge } from '../common/ConversationStatusBadge';

interface ConversationListProps {
  conversations: ConversationDTO[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: (name: string) => void;
}

export const ConversationList: React.FC<ConversationListProps> = ({
  conversations,
  activeId,
  onSelect,
  onCreate,
}) => {
  const [filterText, setFilterText] = useState('');

  const handleCreateChat = () => {
    const name = window.prompt('Nhập tên khách hàng giả lập mới:');
    if (name && name.trim()) {
      onCreate(name.trim());
    }
  };

  const filteredConversations = conversations.filter((c) =>
    (c.customerName || '').toLowerCase().includes(filterText.toLowerCase())
  );

  const formatTime = (dateStr: Date | string) => {
    const d = new Date(dateStr);
    return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex flex-col h-full bg-white border-r border-fb-border w-full md:w-[360px] shrink-0">
      {/* Header */}
      <div className="p-4 border-b border-fb-border space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold text-fb-text">Đoạn chat</h2>
          <button
            onClick={handleCreateChat}
            className="p-1.5 bg-fb-bg hover:bg-fb-hover text-fb-blue rounded-full transition-colors"
            title="Tạo cuộc hội thoại mới"
          >
            <Plus size={20} />
          </button>
        </div>

        {/* Search */}
        <div className="relative">
          <span className="absolute inset-y-0 left-0 flex items-center pl-3 pointer-events-none text-fb-text-muted">
            <Search size={16} />
          </span>
          <input
            type="text"
            placeholder="Tìm kiếm người nhắn..."
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            className="w-full pl-9 pr-4 py-1.5 border border-fb-border rounded-full text-sm bg-fb-bg outline-none focus:bg-white focus:border-fb-blue transition-colors"
          />
        </div>
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto divide-y divide-gray-50">
        {filteredConversations.length === 0 ? (
          <div className="p-8 text-center text-fb-text-muted text-sm">
            Chưa có cuộc hội thoại nào.
          </div>
        ) : (
          filteredConversations.map((c) => {
            const isActive = c.id === activeId;
            return (
              <div
                key={c.id}
                onClick={() => onSelect(c.id)}
                className={`flex items-start gap-3 p-3.5 cursor-pointer transition-colors ${
                  isActive ? 'bg-[#E7F3FF] hover:bg-[#E7F3FF]' : 'hover:bg-fb-hover'
                }`}
              >
                {/* Avatar */}
                <div className="w-12 h-12 rounded-full bg-fb-blue text-white flex items-center justify-center font-bold text-base shrink-0 shadow-sm">
                  {c.customerName ? c.customerName.charAt(0).toUpperCase() : 'U'}
                </div>

                {/* Meta details */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-0.5">
                    <span className={`text-sm truncate ${isActive ? 'text-fb-blue font-bold' : 'text-fb-text font-semibold'}`}>
                      {c.customerName || 'Khách hàng'}
                    </span>
                    <span className="text-xs text-fb-text-muted shrink-0">
                      {formatTime(c.updatedAt)}
                    </span>
                  </div>
                  
                  <p className="text-xs text-fb-text-muted truncate mb-1.5">
                    {c.lastMessage || 'Bắt đầu cuộc trò chuyện'}
                  </p>
                  
                  <div className="flex items-center gap-1.5">
                    <ConversationStatusBadge status={c.status} />
                    {c.handoffReason && (
                      <span className="text-[10px] text-red-600 bg-red-50 border border-red-100 px-1 rounded font-medium">
                        {c.handoffReason}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
export default ConversationList;
