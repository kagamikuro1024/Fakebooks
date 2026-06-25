import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Database, MessageSquare, ShieldAlert } from 'lucide-react';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();

  const navItems = [
    { path: '/products', label: 'CRM Sản phẩm', icon: Database },
    { path: '/chat-demo', label: 'Fake Messenger', icon: MessageSquare },
    { path: '/logs', label: 'Nhật ký AI', icon: ShieldAlert },
  ];

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-fb-bg text-fb-text">
      {/* Top Bar */}
      <header className="flex items-center justify-between px-4 h-14 bg-white border-b border-fb-border shadow-sm shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-fb-blue font-bold text-2xl tracking-tight">fakebook</span>
          <span className="bg-fb-blue text-white text-[11px] font-bold px-1.5 py-0.5 rounded uppercase">AI Sales</span>
        </div>
        
        {/* Navigation */}
        <nav className="flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={`flex items-center gap-2 px-4 py-2 rounded-md font-medium text-sm transition-colors ${
                  isActive
                    ? 'bg-[#E7F3FF] text-fb-blue'
                    : 'text-fb-text-muted hover:bg-fb-hover hover:text-fb-text'
                }`}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-fb-blue text-white flex items-center justify-center font-bold text-sm shadow-sm">
            AD
          </div>
          <span className="text-sm font-semibold hidden md:inline">Admin Shop</span>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 overflow-hidden relative">
        {children}
      </main>
    </div>
  );
};
export default AppShell;
