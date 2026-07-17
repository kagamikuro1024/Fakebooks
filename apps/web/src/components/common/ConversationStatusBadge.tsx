import React from 'react';
import { ConversationStatus } from '@fakebook/shared';

// Badge màu cho TRẠNG THÁI HỘI THOẠI (khác với StatusBadge dùng cho trạng thái sản phẩm).
// Bám đúng Design System §6.4: BOT = xanh, HUMAN = đỏ ("Cần hỗ trợ"), PAUSED = vàng.
const MAP: Record<ConversationStatus, { bg: string; color: string; label: string }> = {
  BOT: { bg: '#E7F3FF', color: 'var(--fb-bot)', label: 'BOT' },
  HUMAN: { bg: '#FFEBE9', color: 'var(--fb-human)', label: 'Cần hỗ trợ' },
  PAUSED: { bg: '#FFF4D6', color: 'var(--fb-paused)', label: 'Tạm dừng' },
};

export const ConversationStatusBadge: React.FC<{ status: string | null }> = ({ status }) => {
  const cfg = (status && MAP[status as ConversationStatus]) || {
    bg: '#F0F2F5',
    color: 'var(--fb-text-muted)',
    label: status || 'Không rõ',
  };
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold"
      style={{ color: cfg.color, backgroundColor: cfg.bg }}
    >
      {cfg.label}
    </span>
  );
};
export default ConversationStatusBadge;
