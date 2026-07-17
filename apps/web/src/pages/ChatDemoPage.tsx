import React, { useEffect, useState } from 'react';
import { useChatStore } from '../store/chatStore';
import { ConversationList } from '../components/chat/ConversationList';
import { ChatWindow } from '../components/chat/ChatWindow';
import { CustomerInfoPanel } from '../components/chat/CustomerInfoPanel';
import { AiDebugPanel } from '../components/chat/AiDebugPanel';
import { ProductDrawer } from '../components/crm/ProductDrawer';
import { ProductDTO } from '@fakebook/shared';
import { api } from '../lib/api';
import { X, ChevronLeft } from 'lucide-react';

export const ChatDemoPage: React.FC = () => {
  const {
    conversations,
    activeConversationId,
    messages,
    isSendingMessage,
    fetchConversations,
    selectConversation,
    clearActiveConversation,
    createConversation,
    sendMessage,
    sendImage,
    handoffConversation,
    resumeAi,
  } = useChatStore();

  const [activeTab, setActiveTab] = useState<'info' | 'debug'>('info');
  // Mặc định hiện panel phải ở desktop (≥1024px), ẩn ở <1024px (mở bằng nút ⓘ) — Blueprint §6.3.
  const [showRightPanel, setShowRightPanel] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true)
  );
  const [selectedProduct, setSelectedProduct] = useState<ProductDTO | null>(null);

  const API_URL = (api.defaults.baseURL || 'http://localhost:4000/api') as string;

  useEffect(() => {
    fetchConversations();
  }, [fetchConversations]);

  const activeConversation = conversations.find((c) => c.id === activeConversationId) || null;
  const conversationMessages = activeConversationId ? messages[activeConversationId] || [] : [];

  const handleToggleRightPanel = () => {
    setShowRightPanel(!showRightPanel);
  };

  const handleBackToConversations = () => {
    clearActiveConversation();
  };

  return (
    <div className="flex h-full overflow-hidden bg-fb-bg relative">
      {/* Column 1 */}
      <div
        className={`h-full shrink-0 md:block ${
          activeConversationId ? 'hidden md:block' : 'w-full md:w-auto'
        }`}
      >
        <ConversationList
          conversations={conversations}
          activeId={activeConversationId}
          onSelect={selectConversation}
          onCreate={async (name) => {
            await createConversation(name);
          }}
        />
      </div>

      {/* Column 2 */}
      <div
        className={`flex-1 flex flex-col h-full overflow-hidden bg-white ${
          !activeConversationId ? 'hidden md:flex' : 'flex'
        }`}
      >
        {activeConversationId && (
          <div className="md:hidden flex items-center bg-white border-b border-fb-border px-2 py-1 shrink-0">
            <button
              onClick={handleBackToConversations}
              className="flex items-center gap-1 text-fb-blue text-sm font-semibold p-1 hover:bg-fb-hover rounded"
            >
              <ChevronLeft size={20} />
              <span>Hộp thư</span>
            </button>
          </div>
        )}

        <ChatWindow
          conversation={activeConversation}
          messages={conversationMessages}
          isSending={isSendingMessage}
          onSend={sendMessage}
          onSendImage={sendImage}
          onResume={resumeAi}
          onProductDetailClick={setSelectedProduct}
          onToggleSidebar={handleToggleRightPanel}
          apiUrl={API_URL}
        />
      </div>

      {/* Column 3 */}
      {activeConversation && showRightPanel && (
        <div className="fixed inset-y-0 right-0 w-full max-w-[320px] bg-white border-l border-fb-border shadow-lg z-30 flex flex-col h-full lg:relative lg:shadow-none lg:z-0 shrink-0">
          <div className="flex items-center justify-between p-3 border-b border-fb-border shrink-0 lg:hidden">
            <span className="font-bold text-sm text-fb-text">Thông tin chi tiết</span>
            <button
              onClick={() => setShowRightPanel(false)}
              className="text-fb-text-muted hover:bg-fb-hover p-1 rounded-full"
            >
              <X size={18} />
            </button>
          </div>

          <div className="flex border-b border-fb-border shrink-0 text-sm">
            <button
              onClick={() => setActiveTab('info')}
              className={`flex-1 text-center py-2.5 font-bold border-b-2 transition-colors ${
                activeTab === 'info'
                  ? 'border-fb-blue text-fb-blue'
                  : 'border-transparent text-fb-text-muted hover:text-fb-text'
              }`}
            >
              Thông tin
            </button>
            <button
              onClick={() => setActiveTab('debug')}
              className={`flex-1 text-center py-2.5 font-bold border-b-2 transition-colors ${
                activeTab === 'debug'
                  ? 'border-fb-blue text-fb-blue'
                  : 'border-transparent text-fb-text-muted hover:text-fb-text'
              }`}
            >
              AI Debug
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === 'info' ? (
              <CustomerInfoPanel
                conversation={activeConversation}
                onHandoff={(reason) => handoffConversation(reason)}
              />
            ) : (
              <AiDebugPanel conversationId={activeConversation.id} />
            )}
          </div>
        </div>
      )}

      <ProductDrawer
        product={selectedProduct}
        onClose={() => setSelectedProduct(null)}
        apiUrl={API_URL}
      />
    </div>
  );
};
export default ChatDemoPage;
