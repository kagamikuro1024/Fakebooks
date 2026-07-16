import React, { useRef, useEffect } from 'react';
import { ConversationDTO, MessageDTO, ProductDTO } from '@fakebook/shared';
import { MessageBubble } from './MessageBubble';
import { Composer } from './Composer';
import { ConversationStatusBadge } from '../common/ConversationStatusBadge';
import { Info } from 'lucide-react';

interface ChatWindowProps {
  conversation: ConversationDTO | null;
  messages: MessageDTO[];
  isSending: boolean;
  onSend: (text: string) => void;
  onSendImage: (file: File, caption?: string) => void;
  onResume: () => void;
  onProductDetailClick: (product: ProductDTO) => void;
  onToggleSidebar: () => void;
  apiUrl: string;
}

const TypingDots: React.FC = () => (
  <div className="flex items-center gap-1 bg-fb-bubble-ai px-4 py-3 rounded-bubble self-start my-1 max-w-[80px] shadow-sm shrink-0">
    <span className="w-1.5 h-1.5 bg-fb-text-muted rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
    <span className="w-1.5 h-1.5 bg-fb-text-muted rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
    <span className="w-1.5 h-1.5 bg-fb-text-muted rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
  </div>
);

export const ChatWindow: React.FC<ChatWindowProps> = ({
  conversation,
  messages,
  isSending,
  onSend,
  onSendImage,
  onResume,
  onProductDetailClick,
  onToggleSidebar,
  apiUrl,
}) => {
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isSending]);

  if (!conversation) {
    return (
      <div className="flex-1 flex items-center justify-center bg-fb-bg/30 text-fb-text-muted text-sm font-semibold">
        Chọn một cuộc hội thoại từ danh sách để bắt đầu tư vấn.
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col h-full bg-[#F0F2F5]/30 overflow-hidden relative">
      {/* Header */}
      <header className="flex items-center justify-between px-4 h-16 bg-white border-b border-fb-border shrink-0 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-fb-blue text-white flex items-center justify-center font-bold text-sm">
            {conversation.customerName ? conversation.customerName.charAt(0).toUpperCase() : 'U'}
          </div>
          <div>
            <h3 className="font-bold text-sm text-fb-text">{conversation.customerName || 'Khách hàng'}</h3>
            <div className="flex items-center gap-1.5 mt-0.5">
              <ConversationStatusBadge status={conversation.status} />
            </div>
          </div>
        </div>

        {/* Toggle Info Panel Button */}
        <button
          onClick={onToggleSidebar}
          className="p-2 text-fb-text-muted hover:bg-fb-hover rounded-full transition-colors"
          title="Thông tin hội thoại"
        >
          <Info size={20} />
        </button>
      </header>

      {/* Messages List Area */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col min-h-0">
        {messages.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-fb-text-muted text-xs">
            Chưa có tin nhắn trong hội thoại này.
          </div>
        ) : (
          messages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              onProductDetailClick={onProductDetailClick}
              apiUrl={apiUrl}
            />
          ))
        )}
        
        {/* Typing dots */}
        {isSending && <TypingDots />}
        
        <div ref={messagesEndRef} />
      </div>

      {/* Composer Input */}
      <Composer
        status={conversation.status}
        onSend={onSend}
        onSendImage={onSendImage}
        onResume={onResume}
        isSending={isSending}
      />
    </div>
  );
};
export default ChatWindow;
