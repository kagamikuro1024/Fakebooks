import React from 'react';

export const Spinner: React.FC<{ size?: number; className?: string }> = ({ size = 20, className = '' }) => (
  <div
    style={{ width: size, height: size }}
    className={`animate-spin rounded-full border-2 border-gray-200 border-t-fb-blue ${className}`}
  />
);
export default Spinner;
