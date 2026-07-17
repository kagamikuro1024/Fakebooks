import React, { useState, useEffect } from 'react';
import { MessageDTO, ProductDTO } from '@fakebook/shared';
import { ProductCardInChat } from './ProductCardInChat';

// Render **đậm** thành <strong>; giữ nguyên xuống dòng.
function renderRichText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    const m = /^\*\*([^*]+)\*\*$/.exec(part);
    return m ? <strong key={i}>{m[1]}</strong> : <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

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
  const isCustomer = senderType === 'CUSTOMER';
  const isSystem = senderType === 'SYSTEM';

  // Tách tin AI thành nhiều "bong bóng" theo ĐOẠN (ngăn bằng dòng trống), KHÔNG tách từng dòng.
  // Trong một bong bóng vẫn giữ xuống dòng đơn (whitespace-pre-wrap) -> cả nhóm sản phẩm gọn trong 1 tin.
  const rawLines =
    !isCustomer && !isSystem
      ? content.split(/\n[ \t]*\n+/).map((l) => l.trim()).filter(Boolean)
      : [content];
  const lines = rawLines.length ? rawLines : [content || ''];
  const multi = lines.length > 1;
  const fresh =
    !isCustomer && !isSystem && Date.now() - new Date(message.createdAt).getTime() < 6000;

  const [revealed, setRevealed] = useState(multi && fresh ? 1 : lines.length);

  useEffect(() => {
    if (!(multi && fresh) || revealed >= lines.length) return;
    const timer = setTimeout(() => setRevealed((r) => Math.min(r + 1, lines.length)), 700);
    return () => clearTimeout(timer);
  }, [revealed, multi, fresh, lines.length]);

  if (isSystem) {
    return (
      <div className="flex justify-center my-3.5 px-4 w-full">
        <div className="bg-[#F0F2F5] text-fb-text-muted text-xs font-semibold px-4 py-1.5 rounded-full border border-fb-border/40 text-center max-w-md shadow-sm">
          {content}
        </div>
      </div>
    );
  }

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

  const bubbleClass = isCustomer
    ? 'bg-fb-blue-msg text-white rounded-br-sm'
    : 'bg-fb-bubble-ai text-fb-text rounded-bl-sm';
  const shown = lines.slice(0, revealed);
  const cardsReady = revealed >= lines.length;

  return (
    <div className={`flex flex-col my-1 max-w-[85%] ${isCustomer ? 'self-end items-end' : 'self-start items-start'}`}>
      {shown.map((line, i) => (
        <div
          key={i}
          className={`px-3.5 py-2 my-0.5 rounded-bubble text-[15px] leading-relaxed whitespace-pre-wrap break-words shadow-sm ${bubbleClass}`}
        >
          {isCustomer ? line : renderRichText(line)}
        </div>
      ))}

      {messageType === 'product_cards' && cardsReady && products && products.length > 0 && (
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
