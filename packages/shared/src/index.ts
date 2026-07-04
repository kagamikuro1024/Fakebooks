export interface ProductDTO {
  id: string;
  productCode: string;
  name: string;
  imageUrl: string | null;
  imageSource: 'EMBEDDED' | 'URL' | 'NONE';
  quantity: number;
  status: string | null;
  description: string | null;
  price: number | null;
  discountPercent: number | null;
  finalPrice: number | null;
  brand: string | null;
  warranty: string | null;
  dimensions: string | null;
  color: string | null;
  source: string | null;
  productUrl: string | null;
}

export type ConversationStatus = 'BOT' | 'HUMAN' | 'PAUSED';
export type SenderType = 'CUSTOMER' | 'AI' | 'HUMAN' | 'SYSTEM';

export interface MessageDTO {
  id: string;
  conversationId: string;
  externalId?: string | null;
  senderType: SenderType;
  content: string;
  messageType: 'text' | 'product_cards' | 'image';
  metadata: {
    products?: ProductDTO[];
    imageUrl?: string;
    caption?: string;
  } | null;
  createdAt: Date | string;
}

export interface ConversationDTO {
  id: string;
  fakeUserId: string | null;
  externalId?: string | null;
  customerName: string | null;
  status: ConversationStatus;
  lastMessage: string | null;
  handoffReason: string | null;
  metadata?: Record<string, any> | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface ApiResponseEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

export interface ChatRequestPayload {
  conversationId: string;
  message: string;
}

export interface ChatResponsePayload {
  customerMessage: MessageDTO;
  aiMessage: MessageDTO | null;
  products: ProductDTO[];
  ai: {
    confidence: number;
    handoff: boolean;
    handoffReason: string | null;
    latencyMs: number;
  };
}

export interface SyncKbResponse {
  received: number;
  indexed: number;
  failed: number;
}
