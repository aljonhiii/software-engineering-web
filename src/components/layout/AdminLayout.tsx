import React, { useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Cpu,
  Footprints,
  Users,
  MessageSquare,
  ShieldCheck,
  LogOut,
  Search,
  Flag,
  RefreshCw,
  ChevronDown,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { fetchAdminInquiries } from '../../api/client';
import { ADMIN_REFRESH_EVENT, ADMIN_SEARCH_EVENT } from '../../hooks/useAdminSocket';

const NAV_ITEMS = [
  { to: '/admin', end: true, label: 'Overview', title: 'General overview', icon: LayoutDashboard },
  { to: '/admin/kiosks', end: false, label: 'Kiosks & Hardware', title: 'Kiosks & Hardware', icon: Cpu },
  { to: '/admin/shoe-types', end: false, label: 'Shoe Types', title: 'Shoe Types', icon: Footprints },
  { to: '/admin/buyers', end: false, label: 'Buyers', title: 'Buyers', icon: Users },
  { to: '/admin/inquiries', end: false, label: 'Orders & Inquiries', title: 'Orders & Inquiries', icon: MessageSquare },
  { to: '/admin/superadmins', end: false, label: 'Super Admins', title: 'Super Admins', icon: ShieldCheck },
];

export const AdminLayout: React.FC = () => {
  const { user, isLoading, isAuthenticated, isSuperAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  const loadPendingCount = () =>
    fetchAdminInquiries()
      .then((res) => {
        if (res.success && Array.isArray(res.inquiries)) {
          setPendingCount(res.inquiries.filter((i) => i.status === 'pending').length);
        }
      })
      .catch(() => {});

  useEffect(() => {
    loadPendingCount();
  }, [location.pathname]);

  // Close the mobile drawer and profile menu after navigating
  useEffect(() => {
    setDrawerOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    const onDown = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProfileOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [profileOpen]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#ECEEEF] text-xs text-neutral-500">
        Loading...
      </div>
    );
  }

  if (!isAuthenticated || !isSuperAdmin) {
    return <Navigate to="/admin/login" replace />;
  }

  const handleLogout = () => {
    logout();
    navigate('/admin/login', { replace: true });
  };

  const path = location.pathname.replace(/\/$/, '') || '/admin';
  const active =
    NAV_ITEMS.find((item) => (item.end ? path === item.to : path.startsWith(item.to))) ?? NAV_ITEMS[0];

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (['/admin', '/admin/kiosks', '/admin/buyers', '/admin/superadmins'].includes(path)) {
      window.dispatchEvent(new CustomEvent(ADMIN_SEARCH_EVENT, { detail: { query: q } }));
    } else {
      navigate(q ? `/admin/kiosks?q=${encodeURIComponent(q)}` : '/admin/kiosks');
    }
  };

  const handleRefresh = () => {
    setRefreshing(true);
    window.dispatchEvent(new CustomEvent(ADMIN_REFRESH_EVENT));
    loadPendingCount().finally(() => setTimeout(() => setRefreshing(false), 500));
  };

  const initials = (user?.fullName || 'Super Admin')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('');

  const navLinks = (variant: 'rail' | 'drawer') =>
    NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const badge = item.to === '/admin/inquiries' ? pendingCount : 0;
      return (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          aria-label={item.label}
          className={({ isActive }) =>
            variant === 'rail'
              ? `group relative flex h-11 w-11 items-center justify-center rounded-2xl transition ${
                  isActive
                    ? 'bg-[#111827] text-white shadow-[0_8px_18px_-8px_rgba(17,24,39,0.7)]'
                    : 'text-[#6B7280] hover:bg-white hover:text-[#111827]'
                }`
              : `flex items-center justify-between rounded-2xl px-3 py-2.5 text-sm font-medium transition ${
                  isActive ? 'bg-[#111827] text-white' : 'text-[#4B5563] hover:bg-white'
                }`
          }
        >
          {variant === 'rail' ? (
            <>
              <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
              {badge > 0 && (
                <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-white ring-2 ring-[#ECEEEF]">
                  {badge}
                </span>
              )}
              <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#111827] px-2.5 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100 group-focus-visible:opacity-100">
                {item.label}
              </span>
            </>
          ) : (
            <>
              <span className="flex items-center gap-3">
                <Icon className="h-4 w-4" />
                {item.label}
              </span>
              {badge > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-white">
                  {badge}
                </span>
              )}
            </>
          )}
        </NavLink>
      );
    });

  const searchInput = (extra: string) => (
    <label className="relative block">
      <span className="sr-only">Search kiosks, parts, buyers</span>
      <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9CA3AF]" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search kiosks, parts, buyers..."
        className={`h-11 w-full rounded-full border border-white/70 pl-11 pr-4 text-sm text-[#111827] placeholder:text-[#9CA3AF] outline-none transition focus:border-[#C7CDF9] focus:bg-white focus:ring-4 focus:ring-[#5B6CF0]/10 ${extra}`}
      />
    </label>
  );

  return (
    <div className="min-h-screen bg-[#ECEEEF] text-[#111827]">
      {/* Desktop icon rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[76px] flex-col items-center py-5 lg:flex">
        <Link to="/admin" aria-label="KixCleen admin home" className="mb-7 flex h-11 w-11 items-center justify-center">
          <img src="/kixcleen-logo.png" alt="KixCleen" className="h-9 w-9 rounded-xl object-contain" />
        </Link>
        <nav className="flex flex-1 flex-col items-center gap-2.5" aria-label="Admin sections">
          {navLinks('rail')}
        </nav>
        <button
          type="button"
          onClick={handleLogout}
          aria-label="Sign out"
          className="group relative flex h-11 w-11 items-center justify-center rounded-2xl text-[#6B7280] transition hover:bg-white hover:text-rose-600"
        >
          <LogOut className="h-[18px] w-[18px]" strokeWidth={1.8} />
          <span className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-[#111827] px-2.5 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition group-hover:opacity-100">
            Sign out
          </span>
        </button>
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/30" onClick={() => setDrawerOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-[#ECEEEF] p-4 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <Link to="/admin" className="flex items-center gap-2.5">
                <img src="/kixcleen-logo.png" alt="" className="h-8 w-8 rounded-lg object-contain" />
                <span className="font-display text-sm font-bold uppercase tracking-[0.12em]">KixCleen</span>
              </Link>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close menu" className="rounded-xl p-2 hover:bg-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex flex-1 flex-col gap-1">{navLinks('drawer')}</nav>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 flex items-center justify-center gap-2 rounded-2xl border border-neutral-300 py-2.5 text-sm font-medium text-neutral-700 hover:bg-white"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      )}

      <div className="flex min-h-screen flex-col lg:pl-[76px]">
        {/* Top header */}
        <header className="sticky top-0 z-20 bg-[#ECEEEF]/85 px-4 py-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-white text-[#111827] shadow-sm lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <h1 className="font-display min-w-0 shrink truncate text-xl font-semibold tracking-tight text-[#111827] sm:text-[28px]">
              {active.title}
            </h1>

            <form onSubmit={handleSearch} role="search" className="mx-auto hidden w-full max-w-sm md:block">
              {searchInput('bg-white/70')}
            </form>

            <div className="ml-auto flex shrink-0 items-center gap-2">
              <Link
                to="/admin/inquiries"
                aria-label={pendingCount > 0 ? `${pendingCount} pending inquiries` : 'Orders and inquiries'}
                className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-[#374151] shadow-sm transition hover:bg-white"
              >
                <Flag className="h-[18px] w-[18px]" strokeWidth={1.8} />
                {pendingCount > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white" />}
              </Link>
              <button
                type="button"
                onClick={handleRefresh}
                aria-label="Refresh data"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white/80 text-[#374151] shadow-sm transition hover:bg-white"
              >
                <RefreshCw className={`h-[18px] w-[18px] ${refreshing ? 'animate-spin' : ''}`} strokeWidth={1.8} />
              </button>

              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  className="flex h-11 items-center gap-2.5 rounded-full bg-white/80 pl-1.5 pr-3 shadow-sm transition hover:bg-white"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111827] text-[11px] font-bold text-white">
                    {initials || 'SA'}
                  </span>
                  <span className="hidden text-left leading-tight sm:block">
                    <span className="block text-[10px] text-[#6B7280]">Super Admin</span>
                    <span className="block max-w-[140px] truncate text-[13px] font-semibold text-[#111827]">
                      {user?.fullName || 'Administrator'}
                    </span>
                  </span>
                  <ChevronDown className="h-4 w-4 text-[#6B7280]" />
                </button>
                {profileOpen && (
                  <div role="menu" className="absolute right-0 top-[calc(100%+8px)] z-40 w-60 rounded-2xl border border-white bg-white p-2 shadow-xl">
                    <div className="px-3 py-2">
                      <p className="truncate text-sm font-semibold">{user?.fullName}</p>
                      <p className="truncate text-xs text-[#6B7280]">{user?.email}</p>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Sign out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Search on small screens */}
          <form onSubmit={handleSearch} role="search" className="mt-3 md:hidden">
            {searchInput('bg-white/80')}
          </form>
        </header>

        <main className="flex-1 px-4 pb-10 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
