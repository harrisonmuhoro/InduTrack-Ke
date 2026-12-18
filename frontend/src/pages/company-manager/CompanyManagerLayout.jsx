import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Briefcase,
  Building2,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../../components/NotificationBell';

const PRIMARY_NAV = [
  { to: '/company-manager', end: true, icon: LayoutDashboard, label: 'Overview' },
  { to: '/company-manager/opportunities', end: false, icon: Briefcase, label: 'Opportunities' },
  { to: '/company-manager/applicants', end: false, icon: Users, label: 'Applicants' },
  { to: '/company-manager/placements', end: false, icon: GraduationCap, label: 'Placements' },
  { to: '/company-manager/profile', end: false, icon: Building2, label: 'Company Profile' },
];

const UPCOMING_NAV = [
  { icon: UserCheck, label: 'Supervisors' },
  { icon: UserCheck, label: 'Assignments' },
  { icon: BarChart3, label: 'Reports' },
];

const PAGE_TITLES = {
  '/company-manager': 'Overview',
  '/company-manager/opportunities': 'Opportunities',
  '/company-manager/applicants': 'Applicants',
  '/company-manager/placements': 'Placements',
  '/company-manager/profile': 'Company Profile',
};

export default function CompanyManagerLayout() {
  const { user, context, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  const pageTitle = PAGE_TITLES[location.pathname] || 'Company Manager';

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex h-full flex-col py-6 bg-[#064D37] text-white">
      <div className="px-6 mb-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center text-[#064D37] shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-white font-headline-md font-bold leading-tight truncate">InduTrack KE</h2>
            <p className="text-white/70 text-[10px] font-label-caps uppercase tracking-widest truncate">
              Company Manager
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 flex flex-col gap-1 px-3 overflow-y-auto" aria-label="Company Manager Navigation">
        {PRIMARY_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-[#0a6e4f] text-white border-l-4 border-[#F59E0B] shadow-sm'
                    : 'text-white/80 hover:text-white hover:bg-white/10'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}

        <div className="mt-4 mb-1 px-4">
          <span className="text-[10px] uppercase tracking-wider text-white/50 font-semibold">
            Management Modules
          </span>
        </div>

        {UPCOMING_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.label}
              aria-disabled="true"
              title={`${item.label} will be enabled in CM-1C-B4–B6`}
              className="flex items-center justify-between gap-2 px-4 py-2 rounded-lg text-sm text-white/45 cursor-not-allowed select-none"
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              <span className="text-[10px] uppercase tracking-wide px-1.5 py-0.5 rounded bg-white/10 text-white/60">
                Next
              </span>
            </div>
          );
        })}

        <div className="my-4 border-t border-white/15" />

        <NavLink
          to="/messages"
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors"
        >
          <Mail className="w-4 h-4 shrink-0" />
          <span>Messages</span>
        </NavLink>

        <NavLink
          to="/profile"
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium text-white/80 hover:text-white hover:bg-white/10 transition-colors"
        >
          <User className="w-4 h-4 shrink-0" />
          <span>Account</span>
        </NavLink>
      </nav>

      <div className="px-3 pt-4 border-t border-white/15">
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-3 px-4 py-2.5 rounded-lg w-full text-left text-sm font-medium text-white/85 hover:text-white hover:bg-red-600/20 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-on-surface font-body-md overflow-x-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block fixed left-0 top-0 h-screen w-64 z-40 shadow-sm">
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="lg:pl-64 min-h-screen flex flex-col min-w-0">
        <header className="h-16 bg-white border-b border-border px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-on-surface-variant hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-on-surface-variant">
                <span>Company Manager</span>
                <span>/</span>
                <span className="font-medium text-on-surface truncate">{pageTitle}</span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-on-surface leading-tight truncate">
                {pageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <NotificationBell />
            <div className="hidden sm:flex items-center gap-3 pl-3 border-l border-border">
              <div className="text-right">
                <p className="text-sm font-semibold text-on-surface leading-tight">
                  {user?.name || 'Company Manager'}
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  {context || 'Company Manager'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/company-manager/profile')}
                className="w-9 h-9 rounded-lg bg-[#064D37] text-white font-semibold text-sm flex items-center justify-center hover:bg-[#0a6e4f] transition-colors"
                aria-label="Go to company profile"
              >
                {(user?.name || 'CM').charAt(0).toUpperCase()}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
