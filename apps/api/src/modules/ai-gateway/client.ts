import axios from 'axios';
import { IAiGateway, ChatRequestPayload, ChatResponseData, SyncKbResponseData, ChatImageInput } from './types';
import { env } from '../../config/env';
import { ProductDTO } from '@fakebook/shared';

const client = axios.create({
  baseURL: env.AI_BASE_URL,
  timeout: env.AI_TIMEOUT_MS,
});

export const liveAiGateway: IAiGateway = {
  async chat(payload: ChatRequestPayload): Promise<ChatResponseData> {
    try {
      const response = await client.post('/v1/chat', payload, {
        headers: {
          'Authorization': `Bearer ${env.AI_API_KEY}`,
          'Content-Type': 'application/json',
        },
      });
      
      if (response.data && response.data.success && response.data.data) {
        return response.data.data;
      }
      
      throw new Error(response.data?.error?.message || 'Lỗi phản hồi từ AI Server');
    } catch (error: any) {
      console.error('❌ Lỗi kết nối AI Server:', error.message);
      return {
        reply: 'Dạ hệ thống tư vấn tự động hiện đang bận, em xin phép tạm chuyển cuộc trò chuyện cho nhân viên hỗ trợ mình ngay ạ.',
        confidence: 0,
        handoff: true,
        handoffReason: 'AI_SERVER_ERROR',
        tags: ['Lỗi AI Server'],
        retrievedProducts: [],
        debug: {
          error: error.message,
          code: 'AI_SERVER_ERROR',
        },
      };
    }
  },

  async chatImage(payload: ChatRequestPayload, image: ChatImageInput): Promise<ChatResponseData> {
    try {
      const form = new FormData();
      form.append('conversationId', payload.conversationId);
      form.append('customer', JSON.stringify(payload.customer));
      form.append('channel', payload.channel);
      form.append('text', payload.message.text || '');
      form.append('conversationHistory', JSON.stringify(payload.conversationHistory));
      form.append('businessRules', JSON.stringify(payload.businessRules));
      form.append('image', new Blob([image.buffer as any], { type: image.mimetype }), image.filename);

      const response = await client.post('/v1/chat/image', form, {
        headers: { 'Authorization': `Bearer ${env.AI_API_KEY}` },
        timeout: env.AI_IMAGE_TIMEOUT_MS,
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
      });

      if (response.data && response.data.success && response.data.data) {
        return response.data.data;
      }
      throw new Error(response.data?.error?.message || 'Lỗi nhận diện ảnh từ AI Server');
    } catch (error: any) {
      console.error('❌ Lỗi nhận diện ảnh AI:', error.message);
      return {
        reply: 'Dạ hệ thống nhận diện ảnh hiện đang bận, em xin chuyển tư vấn viên hỗ trợ mình ngay ạ.',
        confidence: 0,
        handoff: true,
        handoffReason: 'AI_SERVER_ERROR',
        tags: ['Lỗi AI Server'],
        retrievedProducts: [],
        debug: { error: error.message, code: 'AI_SERVER_ERROR' },
      };
    }
  },

  async syncKb(products: ProductDTO[]): Promise<SyncKbResponseData> {
    try {
      const response = await client.post(
        '/v1/kb/products/sync',
        {
          source: 'product_crm',
          syncMode: 'full',
          products,
        },
        {
          headers: {
            'Authorization': `Bearer ${env.AI_API_KEY}`,
            'Content-Type': 'application/json',
          },
        }
      );
      
      if (response.data && response.data.success && response.data.data) {
        return response.data.data;
      }
      
      throw new Error(response.data?.error?.message || 'Lỗi đồng bộ sản phẩm');
    } catch (error: any) {
      console.error('❌ Lỗi đồng bộ AI Knowledge Base:', error.message);
      throw error;
    }
  },
};
export default liveAiGateway;
