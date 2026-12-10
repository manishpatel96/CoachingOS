import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Users,
  CalendarCheck,
  Award,
  BarChart3,
  MessageSquare,
  IndianRupee,
  Settings,
  UserPlus,
  ShieldCheck,
  GraduationCap,
  HeartHandshake,
  Search,
  Bell,
  LogOut,
  Menu,
  X,
  ExternalLink,
  PanelLeftClose,
  PanelLeftOpen,
  Palette,
  Sparkles,
  Brain,
  Globe,
  MessagesSquare,
  ChevronDown,
  KeyRound,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../app/AuthContext';
import api from '../services/api';
import { connectChatSocket, disconnectChatSocket } from '../services/socket';
import { useToast } from '../components/ui/Toast';
import { cn, Badge, Modal, Input, Button } from '../components/ui/Primitives';

const THEME_PRESETS = {
  indigo: {
    label: 'Royal Sapphire',
    dot: 'bg-gradient-to-br from-blue-500 to-indigo-600',
    brandBg: 'from-blue-600 via-indigo-600 to-violet-600',
    activeNav: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-600/30',
    pillText: 'text-indigo-400',
    pillTextLight: 'text-indigo-600',
  },
  emerald: {
    label: 'Ocean Emerald',
    dot: 'bg-gradient-to-br from-emerald-500 to-cyan-600',
    brandBg: 'from-emerald-600 via-teal-600 to-cyan-600',
    activeNav: 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/30',
    pillText: 'text-emerald-400',
    pillTextLight: 'text-emerald-600',
  },
  violet: {
    label: 'Cosmic Berry',
    dot: 'bg-gradient-to-br from-purple-500 to-pink-600',
    brandBg: 'from-purple-600 via-fuchsia-600 to-pink-600',
    activeNav: 'bg-gradient-to-r from-purple-600 to-pink-600 text-white shadow-lg shadow-purple-600/30',
    pillText: 'text-fuchsia-400',
    pillTextLight: 'text-purple-600',
  },
  amber: {
    label: 'Sunset Saffron',
    dot: 'bg-gradient-to-br from-orange-500 to-rose-600',
    brandBg: 'from-orange-500 via-amber-500 to-rose-600',
    activeNav: 'bg-gradient-to-r from-orange-500 to-rose-600 text-white shadow-lg shadow-orange-500/30',
    pillText: 'text-amber-400',
    pillTextLight: 'text-orange-600',
  },
  slate: {
    label: 'Obsidian Slate',
    dot: 'bg-gradient-to-br from-slate-700 to-slate-900',
    brandBg: 'from-slate-700 via-slate-800 to-zinc-900',
    activeNav: 'bg-gradient-to-r from-slate-700 to-slate-800 text-white shadow-lg shadow-slate-900/30 border border-white/10',
    pillText: 'text-slate-300',
    pillTextLight: 'text-slate-700',
  },
};

export default function AppLayout({ children }) {
  const { user, logout, hasRole, hasPermission } = useAuth();
  const { toast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [themeKey, setThemeKey] = useState(() => localStorage.getItem('coachingos_theme') || 'indigo');
  const [sidebarMode, setSidebarMode] = useState(() => localStorage.getItem('coachingos_sidebar') || 'dark');
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [passForm, setPassForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [passSaving, setPassSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [notifications, setNotifications] = useState({ items: [], unreadCount: 0 });
  const [notifOpen, setNotifOpen] = useState(false);
  const topControlsRef = useRef(null);

  const theme = THEME_PRESETS[themeKey] || THEME_PRESETS.indigo;
  const isDarkSidebar = sidebarMode === 'dark';

  useEffect(() => {
    document.documentElement.dataset.theme = themeKey;
  }, [themeKey]);

  useEffect(() => {
    const onDocMouseDown = (e) => {
      if (topControlsRef.current && !topControlsRef.current.contains(e.target)) {
        setThemeMenuOpen(false);
        setNotifOpen(false);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, []);

  const getHomeRoute = () => {
    if (hasRole('super_admin')) return '/platform';
    if (hasRole('parent')) return '/parent-portal';
    if (hasRole('student')) return '/student-portal';
    if (hasRole('teacher') && !hasRole('institute_owner', 'branch_admin')) return '/faculty-dashboard';
    return '/dashboard';
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passForm.newPassword.length < 8) {
      toast('New password must be at least 8 characters', 'error');
      return;
    }
    if (passForm.newPassword !== passForm.confirmPassword) {
      toast('New password and confirmation do not match', 'error');
      return;
    }
    setPassSaving(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: passForm.currentPassword,
        newPassword: passForm.newPassword,
      });
      toast('Password updated successfully!');
      setPassModalOpen(false);
      setPassForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast(err.response?.data?.message || 'Failed to update password', 'error');
    } finally {
      setPassSaving(false);
    }
  };

  const selectTheme = (k) => {
    setThemeKey(k);
    localStorage.setItem('coachingos_theme', k);
    document.documentElement.dataset.theme = k;
  };

  const toggleSidebarMode = (mode) => {
    setSidebarMode(mode);
    localStorage.setItem('coachingos_sidebar', mode);
  };

  useEffect(() => {
    api
      .get('/communication/notifications')
      .then((res) => setNotifications(res.data.data || { items: [], unreadCount: 0 }))
      .catch(() => {});
  }, [location.pathname]);

  useEffect(() => {
    if (!user?.tenantId) return;
    const sock = connectChatSocket();
    const onNotif = (payload) => {
      if (!payload?.title) return;
      setNotifications((prev) => ({
        items: [{ id: `rt-${Date.now()}`, title: payload.title, body: payload.body, is_read: 0 }, ...(prev.items || [])].slice(0, 20),
        unreadCount: (prev.unreadCount || 0) + 1,
      }));
      if (location.pathname !== '/chat') {
        toast(`${payload.title}: ${payload.body || ''}`);
      }
    };
    sock.on('notification:new', onNotif);
    return () => {
      sock.off('notification:new', onNotif);
    };
  }, [user?.tenantId, location.pathname]);

  useEffect(() => {
    if (!searchQuery.trim() || hasRole('super_admin', 'student', 'parent')) {
      setSearchResults(null);
      return;
    }
    const t = setTimeout(() => {
      api
        .get(`/analytics/search?q=${encodeURIComponent(searchQuery.trim())}`)
        .then((res) => setSearchResults(res.data.data))
        .catch(() => setSearchResults(null));
    }, 220);
    return () => clearTimeout(t);
  }, [searchQuery, hasRole]);

  const markAllRead = async () => {
    await api.patch('/communication/notifications/read-all').catch(() => {});
    setNotifications((prev) => ({
      items: prev.items.map((n) => ({ ...n, is_read: 1 })),
      unreadCount: 0,
    }));
  };

  const navItems = [];
  if (hasRole('super_admin')) {
    navItems.push(
      { to: '/platform', label: 'Platform Overview', icon: ShieldCheck },
      { to: '/platform?tab=institutes', label: 'Coaching Institutes', icon: Users },
      { to: '/platform?tab=billing', label: 'SaaS Billing & Invoices', icon: IndianRupee },
      { to: '/platform?tab=tickets', label: 'Support & SLA', icon: HeartHandshake },
      { to: '/platform?tab=plans', label: 'SaaS Packages', icon: Sparkles }
    );
  } else {
    if (hasRole('parent')) {
      navItems.push({ to: '/parent-portal', label: 'Parent Dashboard', icon: HeartHandshake });
    } else if (hasRole('student')) {
      navItems.push({ to: '/student-portal', label: 'Student Dashboard', icon: GraduationCap });
      navItems.push({ to: '/chat', label: 'Live Chat & PDFs', icon: MessagesSquare });
    } else if (hasRole('teacher') && !hasRole('institute_owner', 'branch_admin')) {
      navItems.push({ to: '/faculty-dashboard', label: 'Faculty Dashboard', icon: LayoutDashboard });
      navItems.push({ to: '/chat', label: 'Live Chat & PDFs', icon: MessagesSquare });
    } else {
      navItems.push({ to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard });
      if (hasRole('institute_owner', 'branch_admin')) {
        navItems.push({ to: '/faculty-dashboard', label: 'Faculty Workspace', icon: GraduationCap });
        navItems.push({ to: '/chat', label: 'Live Chat & PDFs', icon: MessagesSquare });
      }
    }

    if (hasPermission('academics.view') && !hasRole('student', 'parent')) {
      navItems.push({ to: '/academics', label: 'Classes & Academics', icon: BookOpen });
    }
    if (hasPermission('admissions.view')) {
      navItems.push({ to: '/admissions', label: 'Admissions & Visits', icon: UserPlus });
    }
    if (hasPermission('students.view')) {
      navItems.push({ to: '/students', label: 'Students', icon: Users });
    }
    if (hasPermission('attendance.view')) {
      navItems.push({ to: '/attendance', label: 'Attendance', icon: CalendarCheck });
    }
    if (hasPermission('exams.view')) {
      navItems.push({ to: '/ai-tests', label: 'AI Tests & Question Bank', icon: Brain });
      navItems.push({ to: '/exams', label: 'Exams & Results', icon: Award });
    }
    if (hasPermission('analytics.view')) {
      navItems.push({ to: '/reports', label: 'Reports & Analytics', icon: BarChart3 });
    }
    if (hasPermission('communication.view') || hasPermission('automation.manage')) {
      navItems.push({ to: '/communication', label: 'Communication & Auto', icon: MessageSquare });
    }
    if (hasPermission('fees.view')) {
      navItems.push({ to: '/fees', label: 'Fees Management', icon: IndianRupee });
    }
    if (hasRole('institute_owner', 'branch_admin', 'teacher', 'receptionist')) {
      navItems.push({ to: '/parent-portal', label: 'Parent Portal View', icon: HeartHandshake });
    }
    if (hasPermission('institute.manage') || hasPermission('users.manage')) {
      navItems.push({ to: '/settings', label: 'Settings & RBAC', icon: Settings });
    }
  }

  const instituteName = user?.tenant?.name || 'CoachingOS SaaS';
  const initials = (user?.name || 'U')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen flex text-slate-900">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-xs lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 border-r flex flex-col transition-all duration-300 lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:shrink-0 shadow-xl',
          isDarkSidebar
            ? 'bg-gradient-to-b from-slate-950 via-slate-900 to-indigo-950/95 border-slate-800/80 text-slate-100'
            : 'bg-white/95 backdrop-blur-md border-slate-200/80 text-slate-900 shadow-sm',
          collapsed ? 'w-[78px]' : 'w-64',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Brand Block */}
        <div
          className={cn(
            'px-4 pt-5 pb-4 border-b',
            isDarkSidebar ? 'border-white/10' : 'border-slate-100',
            collapsed && 'px-3'
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {user?.tenant?.logoUrl ? (
                <img
                  src={user.tenant.logoUrl}
                  alt={instituteName}
                  className="h-10 w-10 shrink-0 rounded-xl object-cover border border-slate-200 bg-white shadow-sm"
                />
              ) : (
                <div
                  className={cn(
                    'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white font-bold shadow-md transition-transform hover:scale-105',
                    theme.brandBg
                  )}
                  style={
                    user?.tenant?.primaryColor
                      ? { background: `linear-gradient(135deg, ${user.tenant.primaryColor}, ${user.tenant.secondaryColor || user.tenant.primaryColor})` }
                      : undefined
                  }
                >
                  <GraduationCap className="h-5 w-5" />
                </div>
              )}
              {!collapsed && (
                <div className="min-w-0 animate-fade-up">
                  <div className={cn('text-sm font-extrabold truncate', isDarkSidebar ? 'text-white' : 'text-slate-900')}>
                    {instituteName}
                  </div>
                  <div className={cn('text-[10px] font-bold tracking-wider uppercase', isDarkSidebar ? theme.pillText : theme.pillTextLight)}>
                    CoachingOS ERP
                  </div>
                </div>
              )}
            </div>
            <button onClick={() => setSidebarOpen(false)} className={cn('lg:hidden', isDarkSidebar ? 'text-slate-300' : 'text-slate-500')}>
              <X className="h-5 w-5" />
            </button>
            <button
              onClick={() => setCollapsed(!collapsed)}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={cn(
                'hidden lg:flex h-7 w-7 items-center justify-center rounded-lg transition-colors cursor-pointer',
                isDarkSidebar
                  ? 'text-slate-400 hover:bg-white/10 hover:text-white'
                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
              )}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5">
          {navItems.map((item) => {
            const currentFull = `${location.pathname}${location.search}`;
            const active = item.to.includes('?')
              ? currentFull === item.to
              : location.pathname === item.to && !location.search;
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                title={collapsed ? item.label : undefined}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  'group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-all duration-150',
                  collapsed && 'justify-center px-2',
                  active
                    ? theme.activeNav
                    : isDarkSidebar
                    ? 'text-slate-300 hover:bg-white/10 hover:text-white hover:translate-x-0.5'
                    : 'text-slate-600 hover:bg-slate-100/90 hover:text-slate-900 hover:translate-x-0.5'
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-110',
                    active
                      ? 'text-white'
                      : isDarkSidebar
                      ? 'text-slate-400 group-hover:text-white'
                      : 'text-slate-400 group-hover:text-slate-700'
                  )}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}

          {user?.tenant?.slug && !collapsed && (
            <div className="pt-4 mt-4 border-t border-slate-100 space-y-2">
              <Link
                to={`/site/${user.tenant.slug}`}
                target="_blank"
                className="flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-gradient-to-r from-emerald-50 to-teal-50 border border-emerald-200 hover:border-emerald-300 transition-all hover:shadow-xs"
              >
                <span className="flex items-center gap-1.5">
                  <Globe className="h-3.5 w-3.5" /> Public Institute Website
                </span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <Link
                to={`/app/${user.tenant.slug}`}
                target="_blank"
                className="flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold text-violet-700 bg-gradient-to-r from-violet-50 to-purple-50 border border-violet-200 hover:border-violet-300 transition-all hover:shadow-xs"
              >
                <span className="flex items-center gap-1.5">
                  <Brain className="h-3.5 w-3.5" /> White-Label Test App
                </span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
              <Link
                to={`/apply/${user.tenant.slug}`}
                target="_blank"
                className="flex items-center justify-between rounded-xl px-3.5 py-2 text-xs font-semibold text-blue-700 bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 hover:border-blue-300 transition-all hover:shadow-xs"
              >
                <span className="flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" /> Public Admission Form
                </span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}
        </nav>

        {/* Bottom Profile Card */}
        <div className={cn('p-3 border-t', isDarkSidebar ? 'border-white/10' : 'border-slate-100')}>
          <div
            className={cn(
              'flex items-center gap-2.5 rounded-xl border p-2.5 transition-all',
              isDarkSidebar
                ? 'border-white/10 bg-white/5 hover:bg-white/10'
                : 'border-slate-200/80 bg-slate-50/80 hover:bg-white hover:shadow-xs',
              collapsed && 'justify-center p-2'
            )}
          >
            <div
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-xs font-bold text-white shadow-xs',
                theme.brandBg
              )}
            >
              {initials}
            </div>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <div className={cn('text-xs font-bold truncate', isDarkSidebar ? 'text-white' : 'text-slate-900')}>
                  {user?.name}
                </div>
                <div className={cn('text-[11px] truncate', isDarkSidebar ? 'text-slate-400' : 'text-slate-500')}>
                  {user?.designation || user?.roles?.[0]?.replace('_', ' ')}
                </div>
              </div>
            )}
            <button
              onClick={async () => {
                disconnectChatSocket();
                navigate('/login', { replace: true, state: null });
                await logout();
              }}
              title="Sign Out"
              className={cn(
                'rounded-lg p-1.5 transition-colors cursor-pointer',
                isDarkSidebar
                  ? 'text-slate-400 hover:bg-rose-500/20 hover:text-rose-300'
                  : 'text-slate-400 hover:bg-red-50 hover:text-red-600'
              )}
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Glass Sticky Top Bar */}
        <header className="sticky top-0 z-30 glass-panel border-b border-slate-200/80 px-4 lg:px-7 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 max-w-xl relative">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden rounded-xl border border-slate-200 bg-white p-2 text-slate-600"
            >
              <Menu className="h-4 w-4" />
            </button>

            {!hasRole('super_admin', 'student', 'parent') && (
              <div className="relative flex-1">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search students, batches, assignments..."
                  className="w-full rounded-xl border border-slate-200/90 bg-slate-50/90 pl-10 pr-4 py-2 text-xs text-slate-900 placeholder:text-slate-400 transition-all focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 focus:outline-none"
                />
                {searchResults && (
                  <div className="absolute left-0 right-0 top-11 z-50 rounded-2xl border border-slate-200 bg-white shadow-2xl p-3 space-y-2 text-xs animate-scale-in">
                    <div className="flex items-center justify-between text-slate-400 px-1">
                      <span className="font-semibold">Quick Search Results</span>
                      <button onClick={() => setSearchQuery('')} className="hover:text-slate-700 cursor-pointer">
                        Close
                      </button>
                    </div>
                    {searchResults.students?.map((s) => (
                      <button
                        key={`s-${s.id}`}
                        onClick={() => {
                          setSearchQuery('');
                          navigate('/students');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 flex justify-between transition-colors cursor-pointer"
                      >
                        <span className="font-semibold text-slate-800">{s.name}</span>
                        <span className="font-mono text-blue-600">{s.enrollment_id}</span>
                      </button>
                    ))}
                    {searchResults.batches?.map((b) => (
                      <button
                        key={`b-${b.id}`}
                        onClick={() => {
                          setSearchQuery('');
                          navigate('/academics');
                        }}
                        className="w-full text-left px-3 py-2 rounded-xl hover:bg-blue-50 flex justify-between transition-colors cursor-pointer"
                      >
                        <span className="font-semibold text-slate-800">{b.name}</span>
                        <Badge tone="blue">Batch</Badge>
                      </button>
                    ))}
                    {!searchResults.students?.length && !searchResults.batches?.length && (
                      <div className="text-slate-400 py-3 text-center">No matches found</div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div ref={topControlsRef} className="flex items-center gap-2.5">
            <Badge tone="emerald" pulse className="hidden md:inline-flex">
              Live Sync
            </Badge>

            {/* Theme Accent Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setThemeMenuOpen((o) => !o);
                  setNotifOpen(false);
                  setProfileMenuOpen(false);
                }}
                title="Customize Theme & Color Palette"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-blue-600 transition-colors cursor-pointer shadow-2xs"
              >
                <span className={cn('h-3 w-3 rounded-full', theme.dot)} />
                <Palette className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Theme</span>
              </button>
              {themeMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-slate-200 bg-white shadow-2xl p-3 z-50 animate-scale-in space-y-2.5">
                  <div>
                    <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Color Theme Palette
                    </div>
                    <div className="space-y-1">
                      {Object.entries(THEME_PRESETS).map(([k, val]) => (
                        <button
                          key={k}
                          onClick={() => selectTheme(k)}
                          className={cn(
                            'w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors cursor-pointer',
                            themeKey === k ? 'bg-slate-100 text-slate-900 font-bold' : 'text-slate-600 hover:bg-slate-50'
                          )}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className={cn('h-3.5 w-3.5 rounded-full shadow-xs', val.dot)} />
                            {val.label}
                          </span>
                          {themeKey === k && <span className="h-1.5 w-1.5 rounded-full bg-blue-600" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100">
                    <div className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Sidebar Contrast
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => toggleSidebarMode('dark')}
                        className={cn(
                          'py-1.5 rounded-lg transition-all cursor-pointer',
                          isDarkSidebar ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600'
                        )}
                      >
                        Midnight Dark
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSidebarMode('light')}
                        className={cn(
                          'py-1.5 rounded-lg transition-all cursor-pointer',
                          !isDarkSidebar ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        )}
                      >
                        Crisp Light
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setThemeMenuOpen(false);
                  setProfileMenuOpen(false);
                }}
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 hover:text-blue-600 transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4" />
                {notifications.unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white shadow-sm animate-bounce">
                    {notifications.unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white shadow-2xl p-3.5 z-50 animate-scale-in">
                  <div className="flex items-center justify-between pb-2.5 border-b border-slate-100">
                    <span className="text-xs font-bold text-slate-900">Notifications</span>
                    <button onClick={markAllRead} className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer">
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {notifications.items?.length ? (
                      notifications.items.map((n) => (
                        <div key={n.id} className="py-2.5 text-xs hover:bg-slate-50/70 rounded-lg px-1.5 transition-colors">
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            {!n.is_read && <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0" />}
                            {n.title}
                          </div>
                          <p className="text-slate-500 mt-0.5 line-clamp-2">{n.body}</p>
                        </div>
                      ))
                    ) : (
                      <p className="py-6 text-center text-xs text-slate-400">All caught up!</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive User Profile Dropdown */}
            <div className="relative pl-2 border-l border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((o) => !o);
                  setThemeMenuOpen(false);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 rounded-2xl px-2 py-1 hover:bg-slate-100/90 transition-all cursor-pointer"
              >
                <div
                  className={cn(
                    'flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br text-white text-xs font-bold shadow-xs',
                    theme.brandBg
                  )}
                >
                  {initials}
                </div>
                <div className="hidden sm:block text-left">
                  <div className="text-xs font-bold text-slate-900">{user?.name}</div>
                  <div className="text-[10px] font-medium text-slate-500 capitalize">
                    {user?.roles?.[0]?.replace('_', ' ')}
                  </div>
                </div>
                <ChevronDown
                  className={cn(
                    'hidden sm:block h-3.5 w-3.5 text-slate-400 transition-transform duration-150',
                    profileMenuOpen && 'rotate-180 text-blue-600'
                  )}
                />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white shadow-2xl p-2.5 z-50 animate-scale-in space-y-1.5">
                  <div className="rounded-xl bg-slate-50 border border-slate-100 p-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-white text-xs font-bold shadow-xs',
                          theme.brandBg
                        )}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-slate-900 truncate">{user?.name}</div>
                        <div className="text-[11px] text-slate-500 truncate">{user?.email}</div>
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-slate-200/70 flex flex-wrap items-center gap-1.5">
                      <Badge tone="indigo">
                        <UserCheck className="h-3 w-3" /> {user?.roles?.[0]?.replace('_', ' ')}
                      </Badge>
                      <Badge tone="slate">{user?.tenant?.name || 'Platform Global'}</Badge>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigate(getHomeRoute());
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <LayoutDashboard className="h-3.5 w-3.5 text-blue-600" /> Workspace Home
                  </button>

                  {!hasRole('super_admin') && (hasPermission('institute.manage') || hasPermission('users.manage')) && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
                    >
                      <Settings className="h-3.5 w-3.5 text-slate-500" /> Settings &amp; Branding
                    </button>
                  )}

                  {user?.tenant?.slug && (
                    <a
                      href={`/site/${user.tenant.slug}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => setProfileMenuOpen(false)}
                      className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 transition-colors"
                    >
                      <span className="flex items-center gap-2.5">
                        <Globe className="h-3.5 w-3.5 text-emerald-600" /> Public Institute Site
                      </span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      toggleSidebarMode(isDarkSidebar ? 'light' : 'dark');
                    }}
                    className="w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <Palette className="h-3.5 w-3.5 text-indigo-600" /> Switch Sidebar Theme
                    </span>
                    <span className="text-[10px] font-bold uppercase text-indigo-600">
                      {isDarkSidebar ? 'Light' : 'Dark'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setPassModalOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-blue-700 transition-colors cursor-pointer"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-amber-600" /> Change Password
                  </button>

                  <div className="pt-1 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileMenuOpen(false);
                        disconnectChatSocket();
                        navigate('/login', { replace: true, state: null });
                        await logout();
                      }}
                      className="w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main key={location.pathname} className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto animate-fade-up">
          {children}
        </main>
      </div>

      {/* Change Password Modal */}
      <Modal
        open={passModalOpen}
        onClose={() => setPassModalOpen(false)}
        title="Change Account Password"
        subtitle={`Updating credentials for ${user?.email || ''}`}
        size="sm"
      >
        <form onSubmit={handleChangePassword} className="space-y-3.5">
          <Input
            label="Current Password *"
            type="password"
            value={passForm.currentPassword}
            onChange={(e) => setPassForm({ ...passForm, currentPassword: e.target.value })}
            required
          />
          <Input
            label="New Password (min 8 chars) *"
            type="password"
            value={passForm.newPassword}
            onChange={(e) => setPassForm({ ...passForm, newPassword: e.target.value })}
            required
          />
          <Input
            label="Confirm New Password *"
            type="password"
            value={passForm.confirmPassword}
            onChange={(e) => setPassForm({ ...passForm, confirmPassword: e.target.value })}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setPassModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={passSaving}>
              {passSaving ? 'Updating...' : 'Update Password'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
