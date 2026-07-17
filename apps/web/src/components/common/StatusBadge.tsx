import React from 'react';

export const StatusBadge: React.FC<{ status: string | null }> = ({ status }) => {
  const isOnline = status === 'Còn hàng';
  return (
    <span
      className="inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold"
      style={
        isOnline
          ? { color: 'var(--fb-online)', backgroundColor: '#E7F6EC' }
          : { color: 'var(--fb-text-muted)', backgroundColor: '#F0F2F5' }
      }
    >
      {status || 'Không rõ'}
    </span>
  );
};
export default StatusBadge;
