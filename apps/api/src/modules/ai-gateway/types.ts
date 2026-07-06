import { ProductDTO, ConversationStatus } from '@fakebook/shared';

export type HandoffReason =
  | 'CUSTOMER_PHONE'
  | 'ORDER_INTENT'
  | 'COMPLAINT'
  | 'LOW_CONFIDENCE'
  | 'OUT_OF_KB'
  | 'ASK_HUMAN'
  | 'PRICE_NEGOTIATION'
  | 'AI_SERVER_ERROR';

export interface ChatRequestHistoryItem {
  role: 'customer' | 'assistant';
  content: string;
}

export interface ChatRequestPayload {
  conversationId: string;
  customer: {
    id: string;
    name: string;
  };
  channel: 'fake_facebook' | 'pancake' | string;
  message: {
    id: string;
    text: string;
    type: 'text';
    timestamp: string;
  };
  conversationHistory: ChatRequestHistoryItem[];
  businessRules: {
    allowCreateOrder: boolean;
    allowDiscountPromise: boolean;
    handoffWhenPhoneDetected: boolean;
    handoffWhenLowConfidence: boolean;
    minConfidence: number;
    activeOrderWorkflow?: boolean;
    activeOrderStatus?: string | null;
  };
}

export interface ChatResponseData {
  reply: string;
  confidence: number;
  handoff: boolean;
  handoffReason: HandoffReason | null;
  tags: string[];
  retrievedProducts: ProductDTO[];
  debug?: Record<string, any>;
}

export interface SyncKbPayload {
  source: 'product_crm';
  syncMode: 'full';
  products: ProductDTO[];
}

export interface SyncKbResponseData {
  received: number;
  indexed: number;
  failed: number;
  indexName?: string;
  embeddingModel?: string;
}

export interface ChatImageInput {
  buffer: Buffer;
  filename: string;
  mimetype: string;
}

export interface IAiGateway {
  chat(payload: ChatRequestPayload): Promise<ChatResponseData>;
  chatImage(payload: ChatRequestPayload, image: ChatImageInput): Promise<ChatResponseData>;
  syncKb(products: ProductDTO[]): Promise<SyncKbResponseData>;
}
