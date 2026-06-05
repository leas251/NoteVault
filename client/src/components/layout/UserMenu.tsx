import { useState, useRef, useEffect } from 'react';
import { User, LogOut, KeyRound, ChevronDown } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { logout } from '../../api/client';
import { useAuthStore } from '../../store/authStore';
import { ChangePasswordModal } from '../modals/ChangePasswordModal';

export function UserMenu() {
  const navigate = useNavigate();
  const { user, logout: clearAuth } = useAuthStore();
  const [open, setOpen] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleLogout = async () => {
    await logout();
    clearAuth();
    navigate('/login', { replace: true });
  };

  if (!user) return null;

  return (
    <>
      <div className="user-menu" ref={menuRef}>
        <button className="user-menu-trigger" onClick={() => setOpen((o) => !o)} title="User menu">
          <User size={14} />
          <span className="user-display-name">{user.displayName}</span>
          <ChevronDown size={12} />
        </button>
        {open && (
          <div className="user-menu-dropdown">
            <div className="user-menu-name">{user.displayName}</div>
            <div className="user-menu-username">@{user.username}</div>
            <hr className="user-menu-divider" />
            <button
              className="user-menu-item"
              onClick={() => { setOpen(false); setShowChangePassword(true); }}
            >
              <KeyRound size={14} />
              Change Password
            </button>
            <button className="user-menu-item user-menu-item--danger" onClick={handleLogout}>
              <LogOut size={14} />
              Sign out
            </button>
          </div>
        )}
      </div>
      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} />}
    </>
  );
}
