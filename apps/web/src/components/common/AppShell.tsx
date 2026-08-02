import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Database, Images, LogOut, MessageSquare, Settings, ShieldAlert, Users } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || '?';
}

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const navItems = [
    { path: '/products', label: 'CRM Sản phẩm', icon: Database },
    { path: '/pancake-pages', label: 'Pancake Pages', icon: Settings },
    { path: '/quick-reply-images', label: 'Ảnh Quick Reply', icon: Images },
    { path: '/chat-demo', label: 'Fake Messenger', icon: MessageSquare },
    { path: '/logs', label: 'Nhật ký AI', icon: ShieldAlert },
    ...(user?.role === 'ADMIN' ? [{ path: '/users', label: 'Users', icon: Users }] : []),
  ];

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-fb-bg text-fb-text">
      <header className="flex items-center justify-between px-4 h-14 bg-white border-b border-fb-border shadow-sm shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-fb-blue font-bold text-2xl tracking-tight">fakebook</span>
          <span className="bg-fb-blue text-white text-[11px] font-bold px-1.5 py-0.5 rounded uppercase">AI Sales</span>
        </div>

        <nav className="flex items-center gap-1 overflow-x-auto">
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
                <span className="whitespace-nowrap">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-full bg-fb-blue text-white flex items-center justify-center font-bold text-sm shadow-sm">
            {user ? initials(user.name) : '—'}
          </div>
          <div className="hidden md:flex flex-col leading-tight">
            <span className="text-sm font-semibold">{user?.name ?? ''}</span>
            <span className="text-[11px] text-fb-text-muted">{user?.role ?? ''}</span>
          </div>
          <button
            type="button"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-fb-text-muted hover:text-fb-text"
            aria-label="Log out"
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
          >
            <LogOut size={18} />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-hidden relative">{children}</main>
    </div>
  );
};
export default AppShell;
