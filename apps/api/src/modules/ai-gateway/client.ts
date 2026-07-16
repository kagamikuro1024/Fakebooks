import axios from 'axios';
import { IAiGateway, ChatRequestPayload, ChatResponseData, ChatImageInput } from './types';
import { env } from '../../config/env';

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
        reply: 'Dạ em chưa tiếp kịp tin nhắn này, mình gửi lại giúp em nhé ạ.',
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
      form.append('productContext', JSON.stringify(payload.productContext || []));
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
        reply: 'Dạ em chưa nhận diện được ảnh này, mình gửi lại giúp em bức ảnh rõ hơn nhé ạ.',
        confidence: 0,
        handoff: true,
        handoffReason: 'AI_SERVER_ERROR',
        tags: ['Lỗi AI Server'],
        retrievedProducts: [],
        debug: { error: error.message, code: 'AI_SERVER_ERROR' },
      };
    }
  },
};
export default liveAiGateway;
