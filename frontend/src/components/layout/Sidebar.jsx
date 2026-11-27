import { useState } from 'react';
import { Boxes, LayoutDashboard, LogOut, Plus, Warehouse } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import ThemeToggle from '../common/ThemeToggle.jsx';

const navigationItems = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'All Assets', to: '/assets', icon: Boxes },
  { label: 'Add Asset', to: '/assets/new', icon: Plus },
];

export default function Sidebar({ mobileOpen, onNavigate }) {
  const { operator, signOut } = useAuth();
  const [logoutError, setLogoutError] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    if (signingOut) {
      return;
    }

    setSigningOut(true);
    setLogoutError('');
    try {
      await signOut();
    } catch {
      setLogoutError('Could not sign out. Check the server connection and try again.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 lg:translate-x-0 ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full'
      }`}
      id="app-navigation"
    >
      <div className="flex h-20 items-center gap-3 border-b border-slate-100 px-6">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white">
          <Warehouse aria-hidden="true" className="h-5 w-5" />
        </span>
        <div>
          <p className="font-semibold leading-tight text-slate-900">Warehouse</p>
          <p className="mt-1 text-xs font-medium text-slate-500">Management</p>
        </div>
      </div>

      <nav aria-label="Main navigation" className="flex-1 px-4 py-6">
        <p className="px-3 pb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Workspace
        </p>
        <ul className="space-y-1">
          {navigationItems.map(({ label, to, icon: Icon }) => (
            <li key={to}>
              <NavLink
                className={({ isActive }) =>
                  `group flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
                    isActive
                      ? 'bg-blue-50 text-blue-800'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`
                }
                end
                onClick={onNavigate}
                to={to}
              >
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />
                <span>{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>

      <div className="border-t border-slate-100 px-6 py-4">
        <p className="truncate text-xs text-slate-500">Signed in as {operator?.username}</p>
        {logoutError && (
          <p className="mt-2 text-xs text-rose-700" role="alert">
            {logoutError}
          </p>
        )}
        <div className="mt-3">
          <ThemeToggle />
        </div>
        <button
          className="mt-3 inline-flex min-h-9 items-center gap-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={signingOut}
          onClick={handleSignOut}
          type="button"
        >
          <LogOut aria-hidden="true" className="h-4 w-4" />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </aside>
  );
}
