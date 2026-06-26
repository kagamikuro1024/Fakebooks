import React from 'react';
import { MessageDTO, ProductDTO } from '@fakebook/shared';
import { ProductCardInChat } from './ProductCardInChat';

interface MessageBubbleProps {
  message: MessageDTO;
  onProductDetailClick: (product: ProductDTO) => void;
  apiUrl: string;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  onProductDetailClick,
  apiUrl,
}) => {
  const { senderType, content, messageType, metadata } = message;

  if (senderType === 'SYSTEM') {
    return (
      <div className="flex justify-center my-3.5 px-4 w-full">
        <div className="bg-[#F0F2F5] text-fb-text-muted text-xs font-semibold px-4 py-1.5 rounded-full border border-fb-border/40 text-center max-w-md shadow-sm">
          {content}
        </div>
      </div>
    );
  }

  const isCustomer = senderType === 'CUSTOMER';
  const products = (metadata as any)?.products as ProductDTO[] | undefined;
  const imageUrl = (metadata as any)?.imageUrl as string | undefined;
  const caption = (metadata as any)?.caption as string | undefined;
  const resolveImg = (url: string) => {
    if (url.startsWith('blob:') || url.startsWith('http')) return url;
    return `${apiUrl.replace('/api', '')}${url}`;
  };

  if (messageType === 'image' && imageUrl) {
    return (
      <div className={`flex flex-col my-1 max-w-[85%] ${isCustomer ? 'self-end items-end' : 'self-start items-start'}`}>
        <div
          className={`overflow-hidden shadow-sm border border-fb-border rounded-bubble ${
            isCustomer ? 'rounded-br-sm' : 'rounded-bl-sm'
          }`}
        >
          <img
            src={resolveImg(imageUrl)}
            alt="Ảnh khách gửi"
            className="max-w-[220px] max-h-[260px] object-cover block"
          />
        </div>
        {caption && (
          <div
            className={`px-3.5 py-1.5 mt-1 rounded-bubble text-[15px] shadow-sm ${
              isCustomer ? 'bg-fb-blue-msg text-white rounded-br-sm' : 'bg-fb-bubble-ai text-fb-text rounded-bl-sm'
            }`}
          >
            {caption}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`flex flex-col my-1 max-w-[85%] ${isCustomer ? 'self-end items-end' : 'self-start items-start'}`}>
      <div
        className={`px-3.5 py-2 rounded-bubble text-[15px] leading-snug max-w-lg leading-relaxed whitespace-pre-wrap break-words shadow-sm ${
          isCustomer
            ? 'bg-fb-blue-msg text-white rounded-br-sm'
            : 'bg-fb-bubble-ai text-fb-text rounded-bl-sm'
        }`}
      >
        {content}
      </div>

      {messageType === 'product_cards' && products && products.length > 0 && (
        <div className="flex gap-2.5 overflow-x-auto py-2 max-w-full scrollbar-thin self-start mt-2">
          {products.map((p, idx) => (
            <ProductCardInChat
              key={p.id || idx}
              product={p}
              onDetailClick={onProductDetailClick}
              apiUrl={apiUrl}
            />
          ))}
        </div>
      )}
    </div>
  );
};
export default MessageBubble;
