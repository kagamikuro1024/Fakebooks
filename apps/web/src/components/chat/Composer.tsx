import React, { useState, useRef, useEffect } from 'react';
import { Send, Play, Paperclip } from 'lucide-react';
import { ConversationStatus } from '@fakebook/shared';

interface ComposerProps {
  status: ConversationStatus;
  onSend: (text: string) => void;
  onSendImage: (file: File, caption?: string) => void;
  onResume: () => void;
  isSending: boolean;
}

export const Composer: React.FC<ComposerProps> = ({
  status,
  onSend,
  onSendImage,
  onResume,
  isSending,
}) => {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && !isSending) {
      onSendImage(file, text.trim() || undefined);
      setText('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }
    e.target.value = '';
  };

  const handleSend = () => {
    if (text.trim() && !isSending) {
      onSend(text.trim());
      setText('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${textareaRef.current.scrollHeight}px`;
    }
  }, [text]);

  const isPaused = status === 'HUMAN' || status === 'PAUSED';

  if (isPaused) {
    return (
      <div className="p-4 border-t border-fb-border bg-amber-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        <div className="text-sm text-amber-800 font-medium">
          ⚠️ Bot đã tạm dừng. Bấm "Resume AI" để bật lại.
        </div>
        <button
          onClick={onResume}
          className="flex items-center justify-center gap-1.5 px-4 py-2 bg-fb-blue text-white rounded-md text-sm font-semibold hover:bg-blue-600 transition-colors shadow-sm shrink-0 animate-pulse"
        >
          <Play size={16} fill="white" />
          <span>Resume AI</span>
        </button>
      </div>
    );
  }

  return (
    <div className="p-3 border-t border-fb-border bg-white flex items-end gap-2 shrink-0">
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={isSending}
        title="Gửi ảnh sản phẩm để AI nhận diện"
        className="p-2.5 text-fb-blue hover:bg-fb-hover rounded-full transition-colors shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <Paperclip size={18} />
      </button>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleImageSelect}
        className="hidden"
      />
      <textarea
        ref={textareaRef}
        rows={1}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder="Nhập tin nhắn để giả lập khách nhắn..."
        className="flex-1 max-h-24 p-2.5 border border-fb-border rounded-lg text-sm bg-fb-bg outline-none focus:bg-white focus:border-fb-blue resize-none transition-colors"
      />
      <button
        onClick={handleSend}
        disabled={!text.trim() || isSending}
        className="p-2.5 bg-fb-blue text-white rounded-full hover:bg-blue-600 transition-colors shadow-sm disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
      >
        <Send size={16} fill="white" />
      </button>
    </div>
  );
};
export default Composer;
