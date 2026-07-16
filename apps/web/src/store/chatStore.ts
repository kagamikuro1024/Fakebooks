import { create } from 'zustand';
import { ConversationDTO, MessageDTO } from '@fakebook/shared';
import { api } from '../lib/api';

interface ChatState {
  conversations: ConversationDTO[];
  activeConversationId: string | null;
  messages: Record<string, MessageDTO[]>;
  isLoadingConversations: boolean;
  isLoadingMessages: boolean;
  isSendingMessage: boolean;
  
  fetchConversations: () => Promise<void>;
  fetchMessages: (id: string) => Promise<void>;
  selectConversation: (id: string) => void;
  clearActiveConversation: () => void;
  createConversation: (customerName: string) => Promise<string | null>;
  sendMessage: (content: string) => Promise<void>;
  sendImage: (file: File, caption?: string) => Promise<void>;
  handoffConversation: (reason: string) => Promise<void>;
  resumeAi: () => Promise<void>;
}

export const useChatStore = create<ChatState>((set, get) => ({
  conversations: [],
  activeConversationId: null,
  messages: {},
  isLoadingConversations: false,
  isLoadingMessages: false,
  isSendingMessage: false,

  fetchConversations: async () => {
    set({ isLoadingConversations: true });
    try {
      const res = await api.get('/conversations');
      if (res.data.success) {
        set({ conversations: res.data.data });
      }
    } catch (err) {
      console.error('Failed to fetch conversations:', err);
    } finally {
      set({ isLoadingConversations: false });
    }
  },

  fetchMessages: async (id: string) => {
    set({ isLoadingMessages: true });
    try {
      const res = await api.get(`/conversations/${id}/messages`);
      if (res.data.success) {
        set((state) => ({
          messages: {
            ...state.messages,
            [id]: res.data.data,
          },
        }));
      }
    } catch (err) {
      console.error('Failed to fetch messages:', err);
    } finally {
      set({ isLoadingMessages: false });
    }
  },

  selectConversation: (id: string) => {
    set({ activeConversationId: id });
    get().fetchMessages(id);
  },

  clearActiveConversation: () => {
    set({ activeConversationId: null });
  },

  createConversation: async (customerName: string) => {
    try {
      const res = await api.post('/conversations', { customerName });
      if (res.data.success) {
        const newConv = res.data.data;
        set((state) => ({
          conversations: [newConv, ...state.conversations],
        }));
        get().selectConversation(newConv.id);
        return newConv.id;
      }
    } catch (err) {
      console.error('Failed to create conversation:', err);
    }
    return null;
  },

  sendMessage: async (content: string) => {
    const { activeConversationId } = get();
    if (!activeConversationId) return;

    // 1. Optimistic Update (CUSTOMER message)
    const tempCustomerMsg: MessageDTO = {
      id: 'temp-' + Date.now(),
      conversationId: activeConversationId,
      senderType: 'CUSTOMER',
      content,
      messageType: 'text',
      metadata: null,
      createdAt: new Date().toISOString(),
    };

    set((state) => {
      const currentMsgs = state.messages[activeConversationId] || [];
      return {
        isSendingMessage: true,
        messages: {
          ...state.messages,
          [activeConversationId]: [...currentMsgs, tempCustomerMsg],
        },
      };
    });

    try {
      const res = await api.post('/chat/send', {
        conversationId: activeConversationId,
        message: content,
      });

      if (res.data.success) {
        const { customerMessage, aiMessage } = res.data.data;
        
        // Update messages with actual DB instances
        set((state) => {
          const currentMsgs = (state.messages[activeConversationId] || [])
            .filter((msg) => msg.id !== tempCustomerMsg.id); // remove temp
          
          const newMsgs = [...currentMsgs, customerMessage];
          if (aiMessage) {
            newMsgs.push(aiMessage);
          }
          
          // Also check if any SYSTEM message was generated (e.g. from Handoff)
          // We can fetch from DB again to make sure everything matches or just append
          return {
            messages: {
              ...state.messages,
              [activeConversationId]: newMsgs,
            },
          };
        });

        // Sync local history with DB (covers SYSTEM message insertion)
        await get().fetchMessages(activeConversationId);
        await get().fetchConversations();
      }
    } catch (err) {
      console.error('Failed to send message:', err);
    } finally {
      set({ isSendingMessage: false });
    }
  },

  sendImage: async (file: File, caption?: string) => {
    const { activeConversationId } = get();
    if (!activeConversationId) return;

    const previewUrl = URL.createObjectURL(file);
    const tempMsg: MessageDTO = {
      id: 'temp-' + Date.now(),
      conversationId: activeConversationId,
      senderType: 'CUSTOMER',
      content: caption?.trim() || '[Đã gửi một hình ảnh]',
      messageType: 'image',
      metadata: { imageUrl: previewUrl, caption: caption?.trim() || '' },
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      isSendingMessage: true,
      messages: {
        ...state.messages,
        [activeConversationId]: [...(state.messages[activeConversationId] || []), tempMsg],
      },
    }));

    try {
      const form = new FormData();
      form.append('conversationId', activeConversationId);
      if (caption?.trim()) form.append('message', caption.trim());
      form.append('image', file);

      const res = await api.post('/chat/send-image', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (res.data.success) {
        await get().fetchMessages(activeConversationId);
        await get().fetchConversations();
      }
    } catch (err) {
      console.error('Failed to send image:', err);
    } finally {
      URL.revokeObjectURL(previewUrl);
      set({ isSendingMessage: false });
    }
  },

  handoffConversation: async (reason: string) => {
    const { activeConversationId } = get();
    if (!activeConversationId) return;

    try {
      const res = await api.post(`/conversations/${activeConversationId}/handoff`, { reason });
      if (res.data.success) {
        await get().fetchMessages(activeConversationId);
        await get().fetchConversations();
      }
    } catch (err) {
      console.error('Failed to handoff conversation:', err);
    }
  },

  resumeAi: async () => {
    const { activeConversationId } = get();
    if (!activeConversationId) return;

    try {
      const res = await api.post(`/conversations/${activeConversationId}/resume-ai`);
      if (res.data.success) {
        await get().fetchMessages(activeConversationId);
        await get().fetchConversations();
      }
    } catch (err) {
      console.error('Failed to resume AI:', err);
    }
  },
}));
