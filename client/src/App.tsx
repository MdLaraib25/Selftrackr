import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signOut as firebaseSignOut,
  onIdTokenChanged,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseClientConfigured } from './firebase';
import { ChallengesPage } from './components/ChallengesPage';
import { ShareStudioWidget } from './components/ShareCardStudio';

/* ─── Types ──────────────────────────────────────────────────────────────── */
type User = { id: string; email: string; username: string; fullName: string };
type Task = {
  id: string;
  title: string;
  notes: string | null;
  status: 'pending' | 'partial' | 'completed' | 'not_completed';
  progress_percent: number;
  estimated_minutes: number | null;
  actual_minutes: number | null;
  position: number;
};
type Plan = { id: string; date: string; title: string };
type DayPlan = { plan: Plan | null; tasks: Task[]; readOnly: boolean };
type Profile = {
  username: string;
  full_name: string;
  bio: string;
  profession: string;
  goal: string;
  goal_target_date: string | null;
  social_links: Record<string, string>;
};
type HeatDay = { date: string; activeTasks: number; completedMinutes: number; highProductivity: boolean };
type Stats = {
  totalCompletedMinutes: number;
  totalCompletedHours: number;
  currentStreak: number;
  todayActive: boolean;
  heatmap: HeatDay[];
  goalDaysRemaining: number | null;
  goalDaysElapsed?: number | null;
  goalTotalDays?: number | null;
  goalStartDate?: string | null;
  goalProgressPct?: number | null;
};
type TaskTag = 'completed' | 'partial' | 'not_completed';
type ProfileResponse = { profile: Profile; stats: Stats };
type LeaderboardUser = {
  rank: number;
  userId: string;
  username: string;
  fullName: string;
  profession: string;
  totalHours: number;
  completedTasks: number;
  streak: number;
};

type IconName =
  | 'home' | 'calendar' | 'user' | 'sun' | 'moon' | 'logout' | 'chevron'
  | 'plus' | 'check' | 'clock' | 'copy' | 'edit' | 'trash' | 'arrow'
  | 'spark' | 'menu' | 'close' | 'external' | 'target' | 'flame'
  | 'play' | 'pause' | 'rotate' | 'search' | 'filter' | 'zap' | 'x'
  | 'xTwitter' | 'github' | 'trophy' | 'sidebarLeft' | 'sidebarRight' | 'lock'
  | 'codeforces' | 'leetcode' | 'codechef' | 'atcoder' | 'linkedin' | 'medium' | 'globe' | 'google'
  | 'flag' | 'users' | 'shield' | 'mail';

const iconPaths: Record<IconName, React.ReactNode> = {
  mail: (
    <><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></>
  ),
  google: (
    <g fill="none" stroke="none">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335" />
    </g>
  ),
  lock:     <><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></>,
  home:     <><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9M9 20v-6h6v6"/></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></>,
  user:     <><circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/></>,
  sun:      <><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></>,
  moon:     <path d="M20.8 13A8.5 8.5 0 0 1 11 3.2 8.5 8.5 0 1 0 20.8 13Z"/>,
  logout:   <><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7"/></>,
  chevron:  <path d="m9 18 6-6-6-6"/>,
  plus:     <path d="M12 5v14m-7-7h14"/>,
  check:    <path d="m5 12 4 4L19 6"/>,
  clock:    <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
  copy:     <><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
  edit:     <><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L9 17l-4 1 1-4Z"/></>,
  trash:    <><path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v7m6-7v7"/></>,
  arrow:    <><path d="M5 12h14M13 6l6 6-6 6"/></>,
  spark:    <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z"/></>,
  menu:     <><path d="M4 6h16M4 12h16M4 18h16"/></>,
  close:    <path d="m18 6-12 12M6 6l12 12"/>,
  external: <><path d="M14 3h7v7m-11 4L21 3"/><path d="M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h6"/></>,
  target:   <><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/></>,
  flame:    <path d="M12 22c4.4 0 7-3.1 7-7.1 0-3.3-2.2-5.8-4.5-7.9-.1 2.3-1 3.3-2 4.1C12.8 7.2 10.7 3.9 7.2 2 8 5.9 5 8.2 5 13.2 5 18.3 7.8 22 12 22Z"/>,
  play:     <polygon points="5 3 19 12 5 21 5 3"/>,
  pause:    <><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></>,
  rotate:   <><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></>,
  search:   <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></>,
  filter:   <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>,
  zap:      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>,
  x:        <><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6m0-6 6 6"/></>,
  globe:    <><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18"/></>,
  xTwitter: (
    <path fill="currentColor" stroke="none" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  ),
  github: (
    <path fill="currentColor" stroke="none" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
  ),
  linkedin: (
    <path fill="currentColor" stroke="none" d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.45a1.6 1.6 0 0 0-1.6 1.6 1.6 1.6 0 0 0 1.6 1.6 1.6 1.6 0 0 0 1.6-1.6 1.6 1.6 0 0 0-1.6-1.6Z"/>
  ),
  codeforces: (
    <g fill="currentColor" stroke="none">
      <rect x="3.5" y="10" width="4.5" height="11" rx="1" fill="#ffbe0b" />
      <rect x="9.75" y="3" width="4.5" height="18" rx="1" fill="#2196f3" />
      <rect x="16" y="6.5" width="4.5" height="14.5" rx="1" fill="#f44336" />
    </g>
  ),
  leetcode: (
    <path fill="currentColor" stroke="none" d="M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.144L14.444.438A1.374 1.374 0 0 0 13.483 0zm-2.866 12.815a1.38 1.38 0 0 0-1.38 1.382 1.38 1.38 0 0 0 1.38 1.381H20.79a1.38 1.38 0 0 0 1.38-1.381 1.38 1.38 0 0 0-1.38-1.382H10.617z" />
  ),
  codechef: (
    <path fill="currentColor" stroke="none" d="M12 2C8.69 2 6 4.69 6 8c0 1.25.39 2.41 1.05 3.37L6.2 13.7c-.26.45-.04 1.03.44 1.2.22.08.46.06.67-.04l2.12-1.06c.8.44 1.7.7 2.57.7s1.77-.26 2.57-.7l2.12 1.06c.21.1.45.12.67.04.48-.17.7-.75.44-1.2l-.85-2.33C17.61 10.41 18 9.25 18 8c0-3.31-2.69-6-6-6zm-4 15v3c0 .55.45 1 1 1h6c.55 0 1-.45 1-1v-3H8z" />
  ),
  atcoder: (
    <path fill="currentColor" stroke="none" d="M12 2L1 21h5.3l2.2-4.1h7l2.2 4.1H23L12 2zm0 6.6l2.3 4.4H9.7L12 8.6z" />
  ),
  medium: (
    <g fill="currentColor" stroke="none">
      <ellipse cx="6" cy="12" rx="4" ry="7" />
      <ellipse cx="14.8" cy="12" rx="2.4" ry="6.6" />
      <ellipse cx="20.5" cy="12" rx="0.95" ry="6.1" />
    </g>
  ),
  trophy: (
    <><path d="M6 9H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h2M18 9h2a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2h-2"/><path d="M6 3h12a2 2 0 0 1 2 2v6a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6V5a2 2 0 0 1 2-2z"/><path d="M9 21h6M12 17v4"/></>
  ),
  sidebarLeft: (
    <><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/></>
  ),
  sidebarRight: (
    <><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M15 3v18"/></>
  ),
  flag: (
    <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1zm0 7v-7"/>
  ),
  users: (
    <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>
  ),
  shield: (
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
  ),
};

function Icon({ name, size = 18, className, style }: { name: IconName; size?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={className} style={style} width={size} height={size} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {iconPaths[name]}
    </svg>
  );
}

/* ─── Compulsory Attractive Live Clock & Date Badge ─────────────────────── */
function LiveClockDateBadge({ now, className = '' }: { now: Date; className?: string }) {
  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const timeStr = now
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    .replace(/\s?(AM|PM)$/i, '');
  const secStr = String(now.getSeconds()).padStart(2, '0');
  const ampm = now.getHours() >= 12 ? 'PM' : 'AM';

  return (
    <div className={`live-clock-date-badge ${className}`} aria-label="Current date and time">
      <span className="live-clock-pulse-dot" />
      <span className="live-clock-date">{dateStr}</span>
      <span className="live-clock-sep">•</span>
      <span className="live-clock-time">
        {timeStr}
        <small className="live-clock-sec">:{secStr}</small>
        <span className="live-clock-ampm">{ampm}</span>
      </span>
    </div>
  );
}

/* ─── Accurate Site Visitor Badge ────────────────────────────────────────── */
interface VisitorStats {
  totalVisitors: number;
  todayVisitors: number;
}

function NavbarVisitorBadge({
  stats,
  onRefresh,
  className = '',
}: {
  stats?: VisitorStats | null;
  onRefresh?: () => void;
  className?: string;
}) {
  const [showTooltip, setShowTooltip] = useState(false);
  const [popoverStyle, setPopoverStyle] = useState<React.CSSProperties>({});
  const wrapperRef = useRef<HTMLDivElement>(null);
  const total = stats?.totalVisitors ?? 0;

  const updatePopoverPosition = () => {
    if (wrapperRef.current) {
      const rect = wrapperRef.current.getBoundingClientRect();
      const screenWidth = window.innerWidth;
      const popoverWidth = 210;

      if (screenWidth > 640) {
        if (rect.left < screenWidth / 2) {
          setPopoverStyle({ left: 0, right: 'auto' });
        } else {
          setPopoverStyle({ right: 0, left: 'auto' });
        }
      } else {
        // On phone/mobile: ensure the popover is strictly bounded within screen viewport.
        // Starting point is kept at least 12px from left screen edge and never overflows right edge.
        let targetScreenLeft = rect.left;
        if (targetScreenLeft + popoverWidth > screenWidth - 12) {
          targetScreenLeft = screenWidth - 12 - popoverWidth;
        }
        if (targetScreenLeft < 12) {
          targetScreenLeft = 12;
        }

        const offsetLeft = Math.round(targetScreenLeft - rect.left);
        setPopoverStyle({
          left: `${offsetLeft}px`,
          right: 'auto',
        });
      }
    }
  };

  const handleToggle = () => {
    updatePopoverPosition();
    setShowTooltip((prev) => !prev);
    if (onRefresh) onRefresh();
  };

  const handleMouseEnter = () => {
    updatePopoverPosition();
    setShowTooltip(true);
  };

  // Close smoothly when clicking or tapping outside on mobile/tablet/desktop
  useEffect(() => {
    if (!showTooltip) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setShowTooltip(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showTooltip]);

  return (
    <div
      ref={wrapperRef}
      className={`navbar-visitor-wrapper ${className}`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <button
        type="button"
        className="navbar-visitor-badge"
        onClick={handleToggle}
        aria-label={`Total page visitors: ${total.toLocaleString()}`}
      >
        <span className="visitor-badge-text">Visitors :{total.toLocaleString()}</span>
      </button>

      {showTooltip && (
        <div
          className="visitor-stats-popover"
          style={popoverStyle}
          role="tooltip"
        >
          <div className="visitor-popover-header">
            <strong>Total Page Visitors</strong>
            <span className="popover-alltime-tag">ALL TIME</span>
          </div>
          <div className="visitor-popover-row">
            <span>Total Visitors:</span>
            <strong>{total.toLocaleString()}</strong>
          </div>
          {stats?.todayVisitors !== undefined && (
            <div className="visitor-popover-row">
              <span>Today:</span>
              <strong>{stats.todayVisitors.toLocaleString()}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ─── Helpers ────────────────────────────────────────────────────────────── */
const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

function getApiUrl(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${cleanPath}` : cleanPath;
}

async function api<T>(path: string, token: string | null, options: RequestInit = {}): Promise<T> {
  const url = getApiUrl(path);

  let activeToken = token;
  const isPublicAuthRoute = path.startsWith('/api/auth/login') || path.startsWith('/api/auth/register');

  if (isPublicAuthRoute) {
    activeToken = null;
  } else if (!activeToken && auth?.currentUser) {
    try {
      activeToken = await auth.currentUser.getIdToken();
    } catch {
      // Fallback
    }
  } else if (activeToken && auth?.currentUser) {
    try {
      activeToken = await auth.currentUser.getIdToken();
    } catch {
      // Fallback to existing token
    }
  }

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
      ...options.headers,
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error ?? 'Something went wrong.');
    (error as any).status = response.status;
    (error as any).details = data.details;
    throw error;
  }
  return data as T;
}

const localDate = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const toDate = (value: string) => new Date(`${value}T12:00:00`);

const dateLabel = (
  value: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'long', month: 'long', day: 'numeric' }
) => toDate(value).toLocaleDateString(undefined, options);

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

const initials = (name: string) =>
  name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'S';

const fmtDuration = (minutes: number) => {
  const m = Math.max(0, Math.round(minutes));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  if (h > 0 && rem > 0) return `${h} h ${rem} m`;
  if (h > 0) return `${h} h`;
  return `${rem} m`;
};

const profileEndpoint = () =>
  `/api/profiles/me?timezone=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')}`;

/* ─── Heatmap Flame Icon (Realistic HD Burning Flame) ──────────────────── */
function PixelHeatFlame({ isLegend, delay }: { isLegend?: boolean; delay?: number }) {
  const sz = isLegend ? 12 : 12;
  const style = delay !== undefined ? { animationDelay: `${delay.toFixed(2)}s` } : undefined;
  return (
    <span className="live-burning-flame-container" style={style}>
      <svg
        viewBox="0 0 24 24"
        width={sz}
        height={sz}
        className="live-burning-flame-svg"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="liveFlameOuter" x1="12" y1="1" x2="12" y2="23" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ff2a00" />
            <stop offset="25%" stopColor="#ff5e00" />
            <stop offset="55%" stopColor="#ff9900" />
            <stop offset="85%" stopColor="#e61a1a" />
            <stop offset="100%" stopColor="#7a0505" />
          </linearGradient>
          <linearGradient id="liveFlameMid" x1="12" y1="6" x2="12" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fff700" />
            <stop offset="35%" stopColor="#ff9900" />
            <stop offset="80%" stopColor="#ff3b00" />
          </linearGradient>
          <linearGradient id="liveFlameCore" x1="12" y1="12" x2="12" y2="22" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="40%" stopColor="#fff59d" />
            <stop offset="85%" stopColor="#ffb300" />
            <stop offset="100%" stopColor="#ff6d00" />
          </linearGradient>
        </defs>

        {/* Outer Fire Silhouette: Curving Licks & Tips */}
        <path
          d="M12 1.5C11.1 3.8 9.3 6.3 8.2 8.8C6.9 11.6 7.3 13.8 7.9 14.8C6.4 14.2 5.2 12.5 5.4 10.5C3.8 12.6 2.8 15.3 2.8 18C2.8 21.8 6.5 23.5 12 23.5C17.5 23.5 21.2 21.8 21.2 18C21.2 13.8 17.8 11 17.8 7.8C17.8 5.4 15.8 3.2 14.2 1.5C13.8 2.8 13.5 4.5 12.5 5.5C12.2 4 12.1 2.5 12 1.5Z"
          fill="url(#liveFlameOuter)"
        />

        {/* Middle Bright Fire Tongue */}
        <path
          d="M12.3 6.2C11.2 8.5 9.8 10.6 9 12.8C8.2 15 9.1 16.8 9.7 17.6C8.5 17.1 7.5 15.8 7.6 14.5C6.4 16 5.8 17.8 5.8 19.5C5.8 22 8.5 23 12.3 23C16.1 23 18.8 22 18.8 19.5C18.8 16.5 16.2 14.5 16.2 12C16.2 10.2 15 8.2 13.8 7C13.5 8 13.1 9.2 12.5 9.8C12.4 8.2 12.4 7 12.3 6.2Z"
          fill="url(#liveFlameMid)"
        />

        {/* Incandescent Hot Core Hearth */}
        <path
          className="live-flame-core"
          d="M12 13.5C11.2 15.2 10.2 17 10.2 18.8C10.2 21.2 11 22.5 12 22.8C13 22.5 13.8 21.2 13.8 18.8C13.8 17 12.8 15.2 12 13.5Z"
          fill="url(#liveFlameCore)"
        />

        {/* White-Hot Incandescent Spark Core */}
        <ellipse cx="12" cy="20.2" rx="1.6" ry="1.2" fill="#ffffff" />
      </svg>
    </span>
  );
}

/* ─── High-Performance Superbike (Stealth Black Racing Sportbike) ───── */
interface TrackerSuperbikeProps {
  progressPercent: number;
  alwaysOn?: boolean;
  carTheme?: 'black' | 'emerald' | 'amber' | 'cyan';
  label?: string;
  isDailyProgressBar?: boolean;
}

function TrackerSuperbike({
  progressPercent,
  alwaysOn = false,
  carTheme = 'black',
  label = 'Superbike',
  isDailyProgressBar = false,
}: TrackerSuperbikeProps) {
  const [motionState, setMotionState] = useState<'idle' | 'accelerating' | 'reversing'>(alwaysOn ? 'accelerating' : 'idle');
  const prevPctRef = useRef(progressPercent);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (alwaysOn) {
      setMotionState('accelerating');
      return;
    }
    const prev = prevPctRef.current;
    if (progressPercent !== prev) {
      if (progressPercent > prev) {
        setMotionState('accelerating');
      } else {
        setMotionState('reversing');
      }
      prevPctRef.current = progressPercent;

      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setMotionState('idle');
      }, 1600);
    }
  }, [progressPercent, alwaysOn]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const clampedPct = Math.min(97, Math.max(3, progressPercent));
  const isFiring = alwaysOn || motionState === 'accelerating' || motionState === 'reversing';
  const isBraking = !isFiring || motionState === 'idle' || motionState === 'reversing';

  const bodyGradientId = `bikeBodyGrad_${carTheme}_${alwaysOn ? 'on' : 'off'}`;
  const primaryPaint =
    carTheme === 'black'
      ? '#18181b'
      : carTheme === 'amber'
      ? '#f59e0b'
      : carTheme === 'cyan'
      ? '#0284c7'
      : '#059669';
  const highlightPaint =
    carTheme === 'black'
      ? '#3f3f46'
      : carTheme === 'amber'
      ? '#fbbf24'
      : carTheme === 'cyan'
      ? '#38bdf8'
      : '#34d399';
  const glowShadow =
    carTheme === 'black'
      ? 'rgba(0, 0, 0, 0.75)'
      : carTheme === 'amber'
      ? 'rgba(245, 158, 11, 0.45)'
      : carTheme === 'cyan'
      ? 'rgba(56, 189, 248, 0.45)'
      : 'rgba(16, 185, 129, 0.45)';

  return (
    <div
      className="supercar-track-anchor superbike-track-anchor"
      style={{ left: `${clampedPct}%` }}
      title={`${label}: ${clampedPct}%`}
      aria-hidden="true"
    >
      <div className={`supercar-body-wrap superbike-body-wrap bike-${motionState}`}>
        {/* Ambient Xenon Headlight Beam (Forward) */}
        <div className="car-headlight-beam bike-headlight-beam" />

        {/* Powerful Main Flashlight / High-Beam Spotlight (Active while moving in daily task bar) */}
        {isDailyProgressBar && isFiring && (
          <>
            <div className="car-highbeam-flash bike-highbeam-flash" />
            <div className="car-headlight-ground-glow bike-headlight-ground-glow" />
          </>
        )}

        {/* Realistic Glowing Red Rear Brake Light & Halo when Stopped / Braking */}
        {isBraking && (
          <>
            <div className="bike-brake-light" title="Brake Light Active" />
            <div className="bike-brake-halo" />
          </>
        )}

        {/* Billowing Drift Smoke ("Dhua Udate Hue") */}
        <div className={`car-smoke-cluster bike-smoke-cluster ${isFiring ? 'active' : ''}`}>
          <div className="smoke-puff smoke-puff-1" />
          <div className="smoke-puff smoke-puff-2" />
          <div className="smoke-puff smoke-puff-3" />
          <div className="smoke-puff smoke-puff-4" />
        </div>

        {/* Flying Tire Dirt & Soil Dust Motes ("Mitti Udate Hue") */}
        <div className={`car-dirt-cluster bike-dirt-cluster ${isFiring ? 'active' : ''}`}>
          <div className="dirt-grain dirt-1" />
          <div className="dirt-grain dirt-2" />
          <div className="dirt-grain dirt-3" />
          <div className="dirt-grain dirt-4" />
          <div className="dirt-grain dirt-5" />
          <div className="dirt-grain dirt-6" />
        </div>

        {/* Nitro Exhaust Flames (Spitting Fire from Underslung Racing Pipe) */}
        <div className={`car-exhaust-flame bike-exhaust-flame ${isFiring ? 'active' : ''}`}>
          <svg viewBox="0 0 24 12" className="exhaust-flame-tongue" fill="none">
            <path
              d="M24 6 C20 4, 15 2, 8 3 C3 4, 0 6, 0 6 C0 6, 3 8, 8 9 C15 10, 20 8, 24 6 Z"
              fill="url(#nitroOuterGradBike)"
            />
            <path
              d="M24 6 C18 4.5, 13 3.5, 7 4.5 C4 5.2, 2 6, 2 6 C2 6, 4 6.8, 7 7.5 C13 8.5, 18 7.5, 24 6 Z"
              fill="url(#nitroMidGradBike)"
            />
            <path
              d="M24 6 C19 5.2, 14 4.8, 9 5.2 C6 5.6, 4 6, 4 6 C4 6, 6 6.4, 9 6.8 C14 7.2, 19 6.8, 24 6 Z"
              fill="#ffffff"
            />
            <defs>
              <linearGradient id="nitroOuterGradBike" x1="24" y1="6" x2="0" y2="6" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#f43f5e" />
                <stop offset="50%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="nitroMidGradBike" x1="24" y1="6" x2="2" y2="6" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="60%" stopColor="#a78bfa" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        {/* Vector Stealth Superbike SVG (Creative Top-Notch MotoGP Silhouette) */}
        <svg
          viewBox="0 0 62 26"
          width="60"
          height="24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ filter: `drop-shadow(0 2px 6px ${glowShadow})` }}
        >
          <defs>
            <linearGradient id={bodyGradientId} x1="30" y1="4" x2="30" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor={highlightPaint} />
              <stop offset="50%" stopColor={primaryPaint} />
              <stop offset="100%" stopColor="#09090b" />
            </linearGradient>
            <linearGradient id="bikeRimGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#e2e8f0" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
            <linearGradient id="bikeVisorGrad" x1="43" y1="4" x2="48" y2="9" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.8" />
              <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
            </linearGradient>
            <linearGradient id="titaniumExhaustGrad" x1="11" y1="13" x2="24" y2="15" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="35%" stopColor="#818cf8" />
              <stop offset="70%" stopColor="#cbd5e1" />
              <stop offset="100%" stopColor="#475569" />
            </linearGradient>
          </defs>

          {/* Underbody Neon Ground Glow */}
          <ellipse
            cx="32"
            cy="23"
            rx="21"
            ry="1.6"
            fill={carTheme === 'black' ? '#8b5cf6' : primaryPaint}
            opacity={isFiring ? 0.6 : 0.25}
          />

          {/* Rear Swingarm (Aluminum Twin-Spar Arm) */}
          <polygon points="27,15.5 15,18.5 15,20 27,17.5" fill="#27272a" stroke="#3f3f46" strokeWidth="0.5" />
          <line x1="27" y1="17.2" x2="15" y2="19.5" stroke="#f59e0b" strokeWidth="0.6" strokeDasharray="1.2 0.8" />

          {/* Titanium Upswept Racing Exhaust Canister */}
          <path d="M 10 14.5 L 22 15.5 L 21 13.8 L 9.5 12.8 Z" fill="url(#titaniumExhaustGrad)" stroke="#64748b" strokeWidth="0.4" />

          {/* Engine Block & Dark Crankcase */}
          <rect x="25" y="13.5" width="11" height="6" rx="1.5" fill="#141416" stroke="#3f3f46" strokeWidth="0.5" />
          <circle cx="28.5" cy="16.5" r="1.8" fill="#1f1f23" stroke="#52525b" strokeWidth="0.4" />
          <line x1="28.5" y1="14.7" x2="28.5" y2="18.3" stroke="#f59e0b" strokeWidth="0.3" />

          {/* Carbon Fiber Belly Pan */}
          <path d="M 23 19.5 L 42 18.5 L 39 15 L 24 16 Z" fill="#09090b" stroke="#27272a" strokeWidth="0.4" />

          {/* Front Golden Inverted Telescopic Forks */}
          <line x1="49" y1="18.5" x2="42.5" y2="7.5" stroke="#f59e0b" strokeWidth="1.2" strokeLinecap="round" />
          <line x1="47.8" y1="18.5" x2="41.3" y2="7.5" stroke="#fbbf24" strokeWidth="0.6" strokeLinecap="round" />

          {/* Front Carbon Fender / Mudguard */}
          <path d="M 45 15.2 Q 48.5 12.2 53.5 15" fill="#18181b" stroke="#3f3f46" strokeWidth="0.5" />

          {/* Aerodynamic Sportbike Chassis & Fairings */}
          <path
            d="M 11 11.5
               L 18 11.5
               L 22 13.5
               L 27 8.5
               L 35 8
               L 39 10
               L 44 6.8
               L 50 10
               L 54 13.5
               L 54 15
               L 49 15.2
               L 43 14
               L 38 15.5
               L 28 15.5
               L 19 13.5
               L 11 12.8 Z"
            fill={`url(#${bodyGradientId})`}
            stroke="#27272a"
            strokeWidth="0.6"
          />

          {/* Tinted Aerodynamic Racing Windscreen / Bubble Visor */}
          <path
            d="M 43 7.2 L 46 4.6 L 50.5 9 L 45 9 Z"
            fill="url(#bikeVisorGrad)"
            stroke="rgba(255,255,255,0.4)"
            strokeWidth="0.4"
          />

          {/* Clip-On Racing Handlebars & Brake Lever */}
          <line x1="42" y1="7.5" x2="45.5" y2="7" stroke="#cbd5e1" strokeWidth="0.8" strokeLinecap="round" />
          <line x1="45.5" y1="7" x2="47" y2="7.8" stroke="#ef4444" strokeWidth="0.6" strokeLinecap="round" />

          {/* Aerodynamic MotoGP Winglet */}
          <polygon points="46,12.5 52,12 51,13.2 45,13.5" fill="#09090b" stroke="#8b5cf6" strokeWidth="0.4" />

          {/* Aerodynamic Rider in Low Racing Tuck */}
          <ellipse cx="35" cy="5.2" rx="3.1" ry="2.3" fill="#09090b" stroke="#8b5cf6" strokeWidth="0.4" />
          <path d="M 36.5 4.6 Q 38.2 5.3 36.5 6.1" fill="none" stroke="#38bdf8" strokeWidth="0.8" />
          <path d="M 23 12.8 Q 28 7.8 33.5 6.2 L 35.5 8 Q 29.5 10.2 24 13.2 Z" fill="#18181b" stroke="#27272a" strokeWidth="0.3" />

          {/* Xenon Laser Dual Headlights (Front Fairing) */}
          <polygon
            points="51,11.5 54,12.8 52,13.5"
            fill="#f8fafc"
            filter="drop-shadow(0 0 3px #38bdf8)"
          />

          {/* Rear LED Brake Light (On the Tail Cowl) */}
          <polygon
            points="10,11 12.5,11 11.5,12.6"
            fill={isBraking ? '#ff0033' : '#ef4444'}
            filter={isBraking ? 'drop-shadow(0 0 5px #ff0033) drop-shadow(0 0 9px #ff0033)' : 'drop-shadow(0 0 2px #ef4444)'}
          />

          {/* Rear Wheel (17-inch Racing Alloy Rim + Sport Tire) */}
          <g transform="translate(15, 18.5)">
            <circle cx="0" cy="0" r="5" fill="#09090b" stroke="#27272a" strokeWidth="0.8" />
            <circle cx="0" cy="0" r="3.4" fill="url(#bikeRimGrad)" />
            <circle cx="0" cy="0" r="1.8" fill="#1e293b" stroke="#64748b" strokeWidth="0.3" />
            <g className={isFiring ? 'wheel-rotating' : ''}>
              <line x1="0" y1="-3.2" x2="0" y2="3.2" stroke="#09090b" strokeWidth="0.7" />
              <line x1="-2.8" y1="-1.6" x2="2.8" y2="1.6" stroke="#09090b" strokeWidth="0.7" />
              <line x1="-2.8" y1="1.6" x2="2.8" y2="-1.6" stroke="#09090b" strokeWidth="0.7" />
            </g>
            <circle cx="0" cy="0" r="0.9" fill="#ef4444" />
          </g>

          {/* Front Wheel (Perforated Disc Brake + Red Brembo Caliper + Racing Rim) */}
          <g transform="translate(49, 18.5)">
            <circle cx="0" cy="0" r="5" fill="#09090b" stroke="#27272a" strokeWidth="0.8" />
            <circle cx="0" cy="0" r="3.4" fill="url(#bikeRimGrad)" />
            {/* Drilled Rotor Disc */}
            <circle cx="0" cy="0" r="2.6" fill="none" stroke="#94a3b8" strokeWidth="0.7" strokeDasharray="1 0.7" />
            <g className={isFiring ? 'wheel-rotating' : ''}>
              <line x1="0" y1="-3.2" x2="0" y2="3.2" stroke="#09090b" strokeWidth="0.7" />
              <line x1="-2.8" y1="-1.6" x2="2.8" y2="1.6" stroke="#09090b" strokeWidth="0.7" />
              <line x1="-2.8" y1="1.6" x2="2.8" y2="-1.6" stroke="#09090b" strokeWidth="0.7" />
            </g>
            {/* Brembo-Style Racing Brake Caliper */}
            <rect x="-3.2" y="-1.5" width="1.6" height="2.8" rx="0.4" fill="#ef4444" filter="drop-shadow(0 0 1px #dc2626)" />
            <circle cx="0" cy="0" r="0.9" fill="#8b5cf6" />
          </g>
        </svg>
      </div>
    </div>
  );
}

// Backward-compatible alias so existing usages resolve seamlessly
const TrackerSupercar = TrackerSuperbike;


/* ─── Root App ───────────────────────────────────────────────────────────── */
/* ─── Leaderboard Component ─────────────────────────────────────────────── */
function LeaderboardWidget({
  users,
  loading,
  currentUserId,
  onRefresh,
  title,
  subtitle,
  compact = false,
}: {
  users: LeaderboardUser[];
  loading: boolean;
  currentUserId?: string;
  onRefresh?: () => void;
  title?: string;
  subtitle?: string;
  compact?: boolean;
}) {
  const displayUsers = users.slice(0, 10);

  return (
    <div className={`leaderboard-panel ${compact ? 'leaderboard-compact' : ''}`}>
      {title && (
        <div className="leaderboard-header">
          <div className="leaderboard-title-group">
            <span className="leaderboard-icon-badge"><Icon name="trophy" size={16} /></span>
            <div>
              <h3>{title}</h3>
              {subtitle && <small>{subtitle}</small>}
            </div>
          </div>
          <div className="live-badge">
            <span className="live-badge-dot" />
            <span>LIVE</span>
          </div>
        </div>
      )}

      <div className="leaderboard-list">
        {loading && users.length === 0 ? (
          <div className="loading-lines" style={{ padding: '16px' }}><i /><i /><i /></div>
        ) : displayUsers.length === 0 ? (
          <div className="leaderboard-empty-state">
            <Icon name="trophy" size={26} style={{ color: 'var(--amber)', opacity: 0.5 }} />
            <p>No activity recorded this week yet.</p>
            <small>Complete today's tasks to claim rank #1 on the leaderboard!</small>
          </div>
        ) : (
          displayUsers.map((item, idx) => {
            const isUser = item.userId === currentUserId;
            const rank = idx + 1;
            const rankClass = rank === 1 ? 'rank-1' : rank === 2 ? 'rank-2' : rank === 3 ? 'rank-3' : '';
            return (
              <div className={`leaderboard-item ${isUser ? 'is-current-user' : ''}`} key={item.userId || idx}>
                <span className={`rank-badge ${rankClass}`}>{rank}</span>
                <span className="avatar avatar-small" style={{ width: 28, height: 28, fontSize: 11 }}>
                  {initials(item.fullName || item.username)}
                </span>
                <div className="leader-info">
                  <div className="leader-name-row">
                    <span className="leader-name" title={item.fullName}>{item.fullName}</span>
                    {isUser && <span className="leader-you-pill">YOU</span>}
                  </div>
                  <span className="leader-sub">@{item.username}{item.profession ? ` · ${item.profession}` : ''}</span>
                </div>
                <div className="leader-metrics">
                  <span className="leader-hours" title={`${item.completedTasks} completed tasks`}>
                    {item.totalHours} <small>h</small>
                  </span>
                  {item.streak > 0 && (
                    <span className="leader-streak" title={`${item.streak} day streak`}>
                      <Icon name="flame" size={10} />
                      {item.streak} d
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="leaderboard-footer">
        <span>Top 10 Consistent Builders</span>
        {onRefresh && (
          <button className="text-button" onClick={onRefresh} style={{ padding: '2px 4px', fontSize: 11 }}>
            <Icon name="rotate" size={11} /> Refresh
          </button>
        )}
      </div>
    </div>
  );
}

/* ─── Dedicated Leaderboard Page (Clean Centered View) ───────────────────── */
function LeaderboardPage({
  users,
  loading,
  currentUserId,
  onRefresh,
}: {
  users: LeaderboardUser[];
  loading: boolean;
  currentUserId?: string;
  onRefresh?: () => void;
}) {
  return (
    <div className="leaderboard-page-container">
      <div className="page-header" style={{ marginBottom: 28 }}>
        <div className="page-header-left">
          <div className="eyebrow"><span className="eyebrow-dot" />Global Hall of Consistency</div>
          <h1 className="page-title">Top 10 Builders<span>.</span></h1>
          <p className="page-subtitle">Real-time weekly ranking based on deep work hours logged across the community.</p>
        </div>
        {onRefresh && (
          <button className="subtle-button" onClick={onRefresh} disabled={loading}>
            <Icon name="rotate" size={14} /> Refresh Ranks
          </button>
        )}
      </div>

      <div className="leaderboard-center-card">
        <LeaderboardWidget
          users={users}
          loading={loading}
          currentUserId={currentUserId}
          onRefresh={onRefresh}
          title="Weekly Leaderboard"
          subtitle="Updated in real time from verifiable activity"
          compact={false}
        />
      </div>
    </div>
  );
}

/* ─── Landing Page (Centered Mid Layout with Electric Iris & Clock) ─────── */
function LandingPage({
  onNavigate,
  dark,
  onToggleDark,
  leaderboard,
  leaderboardLoading,
  now,
  visitorStats,
  onRefreshVisitors,
}: {
  onNavigate: (path: string) => void;
  dark: boolean;
  onToggleDark: () => void;
  leaderboard: LeaderboardUser[];
  leaderboardLoading: boolean;
  now: Date;
  visitorStats?: VisitorStats | null;
  onRefreshVisitors?: () => void;
}) {
  const scrollTo = (id: string, path: string) => {
    onNavigate(path);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="landing-page-centered" id="hero">
      <div className="landing-centered-container">
        {/* ── Top Navigation with Live Clock & Date Badge ── */}
        <header className="landing-topbar-centered">
          <div className="topbar-brand-wrap">
            <a className="brand-centered" href="/" onClick={(e) => { e.preventDefault(); scrollTo('hero', '/'); }}>
              <span className="brand-mark-gold"><Icon name="spark" size={16} /></span>
              <span className="brand-text-serif">Selftrackr</span>
            </a>
          </div>

          <div className="landing-nav-center-clock">
            <LiveClockDateBadge now={now} />
          </div>

          <div className="landing-nav-right-actions">
            {/* Live Site Visitors Badge */}
            <NavbarVisitorBadge stats={visitorStats} onRefresh={onRefreshVisitors} />

            <button
              type="button"
              className="icon-pill-btn"
              aria-label={`Switch to ${dark ? 'light' : 'dark'} mode (D)`}
              onClick={onToggleDark}
              title="Toggle theme"
            >
              <Icon name={dark ? 'sun' : 'moon'} size={15} />
            </button>
            <button
              type="button"
              className="nav-pill-btn"
              onClick={() => onNavigate('/login')}
              style={{ padding: '6px 14px', fontSize: 13 }}
            >
              Sign In
            </button>
            <button
              type="button"
              className="topbar-gold-pill"
              onClick={() => onNavigate('/register')}
            >
              <span>Get Started Free</span>
              <Icon name="arrow" size={13} />
            </button>
          </div>
        </header>

        {/* ── Aesthetic Panoramic Cover Artwork (Skill Issue Style) ── */}
        <div className="landing-cover-artwork">
          <img
            src="/hero-banner.png"
            alt="Small steps. Every day. Discipline is a quiet kind of freedom."
            className="landing-cover-img"
          />
        </div>

        {/* ── 2-Column Hero: Compact Left Card + Top-Right Leaderboard ── */}
        <section className="landing-top-hero-grid">
          <div className="landing-compact-hero-card">
            <div className="eyebrow" style={{ marginBottom: 12 }}>
              <span className="eyebrow-dot" /> TIME ARCHITECTURE · MINDFUL MOMENTUM
            </div>
            <h1 className="landing-hero-title">
              Stop planning in the abstract. <br />
              <span>Build undeniable consistency.</span>
            </h1>
            <p className="landing-hero-desc">
              Selftrackr is an intentional execution engine engineered to turn ambitious goals into logged, verifiable hours of deep focus.
            </p>

            <div className="landing-hero-actions">
              <button
                type="button"
                className="topbar-gold-pill"
                onClick={() => onNavigate('/register')}
              >
                <span>Start Tracking Free</span>
                <Icon name="arrow" size={14} />
              </button>
              <button
                type="button"
                className="nav-pill-btn"
                onClick={() => scrollTo('methodology', '/methodology')}
              >
                <span>Explore System ↓</span>
              </button>
            </div>

            <div className="landing-hero-mini-stats">
              <div className="hero-mini-stat">
                <strong>100%</strong>
                <span>Distraction Free</span>
              </div>
              <div className="hero-mini-stat">
                <strong>52-Wk</strong>
                <span>Heatmap Proof</span>
              </div>
              <div className="hero-mini-stat">
                <strong>0</strong>
                <span>Vanity Metrics</span>
              </div>
            </div>
          </div>

          <div className="landing-top-leaderboard-side">
            <LeaderboardWidget
              users={leaderboard}
              loading={leaderboardLoading}
              title="Top 10 Builders"
              subtitle="Community ranking by deep work hours"
              compact={true}
            />
          </div>
        </section>

        {/* ── Horizontal Navigation Pills Bar ── */}
        <nav className="nav-pills-bar" aria-label="Landing Page Navigation">
          <button
            type="button"
            className="nav-pill-btn active"
            onClick={() => scrollTo('methodology', '/methodology')}
          >
            <Icon name="spark" size={14} />
            <span>Methodology</span>
          </button>
          <button
            type="button"
            className="nav-pill-btn"
            onClick={() => scrollTo('protocol', '/protocol')}
          >
            <Icon name="clock" size={14} />
            <span>Daily Rhythm</span>
          </button>
          <button
            type="button"
            className="nav-pill-btn"
            onClick={() => scrollTo('leaderboard', '/leaderboard')}
          >
            <Icon name="trophy" size={14} />
            <span>Community Leaders</span>
          </button>
        </nav>

        {/* ── Section: Core Methodology Pillars with Squircle Badges ── */}
        <section className="landing-centered-section" id="methodology">
          <div className="landing-section-header">
            <div className="eyebrow"><span className="eyebrow-dot" />THE SYSTEM</div>
            <h2>Engineered for those who take their craft seriously.</h2>
            <p>
              Traditional task managers fail because they treat tasks as checklists instead of finite time blocks. Selftrackr enforces four deliberate architectural principles.
            </p>
          </div>

          <div className="pillars-grid">
            <article className="pillar-card">
              <div className="card-squircle-badge" style={{ marginBottom: 16 }}>
                <Icon name="clock" size={20} />
              </div>
              <h3>Time Architecture vs. Todo Lists</h3>
              <p>
                Allocate estimated minutes before you start. Compare planned vs. actual minutes to kill planning optimism and sharpen your calendar intuition.
              </p>
            </article>

            <article className="pillar-card">
              <div className="card-squircle-badge" style={{ marginBottom: 16 }}>
                <Icon name="spark" size={20} />
              </div>
              <h3>Distraction-Free Focus Mode</h3>
              <p>
                A full-screen zen environment with continuous analog second-hand sweep, live digital counter, and single-click 25m & 50m Pomodoro sprint triggers.
              </p>
            </article>

            <article className="pillar-card">
              <div className="card-squircle-badge" style={{ marginBottom: 16 }}>
                <Icon name="calendar" size={20} />
              </div>
              <h3>52-Week Contribution Heatmap</h3>
              <p>
                A complete 365-day consistency record. See streaks compound day after day. Missing one day isn't failure; seeing unbroken chains is fuel.
              </p>
            </article>

            <article className="pillar-card">
              <div className="card-squircle-badge" style={{ marginBottom: 16 }}>
                <Icon name="copy" size={20} />
              </div>
              <h3>Proof of Work & Canvas Export</h3>
              <p>
                Turn your completed daily agenda into an elegant high-resolution social card with 1-click clipboard copy to share verified proof.
              </p>
            </article>
          </div>
        </section>

        {/* ── Section: Daily Protocol ── */}
        <section className="landing-centered-section" id="protocol">
          <div className="landing-section-header">
            <div className="eyebrow"><span className="eyebrow-dot" />DAILY RHYTHM</div>
            <h2>The 3-Step High-Performance Protocol</h2>
            <p>Simple enough to maintain every morning; rigorous enough to produce undeniable output.</p>
          </div>

          <div className="protocol-grid">
            <div className="protocol-step-card">
              <div className="card-squircle-badge" style={{ width: 38, height: 38, marginBottom: 12, fontWeight: 800, fontFamily: 'monospace' }}>
                01
              </div>
              <h4>Morning Allocation</h4>
              <p>
                Spend 5 minutes scoping only what fits. Assign honest estimated minutes to each task. Never lie to your schedule.
              </p>
            </div>

            <div className="protocol-step-card">
              <div className="card-squircle-badge" style={{ width: 38, height: 38, marginBottom: 12, fontWeight: 800, fontFamily: 'monospace' }}>
                02
              </div>
              <h4>Single-Task Flow</h4>
              <p>
                Enter Focus Mode (F). Run 25m or 50m intervals. No tabs, no context switching, just deep execution on one task.
              </p>
            </div>

            <div className="protocol-step-card">
              <div className="card-squircle-badge" style={{ width: 38, height: 38, marginBottom: 12, fontWeight: 800, fontFamily: 'monospace' }}>
                03
              </div>
              <h4>Evening Retrospective</h4>
              <p>
                Mark tasks complete or partial, log your true actual minutes, see your contribution square illuminate, and protect your streak.
              </p>
            </div>
          </div>
        </section>

        {/* ── Section: Community Leaderboard ── */}
        <section className="landing-centered-section" id="leaderboard">
          <LeaderboardWidget
            users={leaderboard}
            loading={leaderboardLoading}
            title="Community Leaders"
            subtitle="Top 10 consistent builders ranked by deep work hours"
          />
        </section>

        {/* ── Call To Action Banner ── */}
        <section className="app-hero-banner" style={{ padding: '44px 32px', marginTop: 12 }}>
          <div className="hero-banner-content">
            <h2 className="hero-banner-title" style={{ fontSize: 'clamp(24px, 3.2vw, 36px)', marginBottom: 8 }}>
              Consistency compounds. Today is Day 1.
            </h2>
            <p className="hero-banner-subtitle" style={{ maxWidth: 560 }}>
              Join software architects, founding engineers, and researchers logging hundreds of verified deep work hours on Selftrackr.
            </p>
            <div style={{ marginTop: 20 }}>
              <button
                type="button"
                className="topbar-gold-pill"
                onClick={() => onNavigate('/register')}
                style={{ padding: '11px 26px', fontSize: 14 }}
              >
                Claim Your Discipline Record →
              </button>
            </div>
          </div>
        </section>

        {/* ── Minimal Aesthetic Footer with GitHub & X (No shortcuts text) ── */}
        <footer className="footer-skill-issue">
          <div className="footer-main-row">
            <div className="footer-brand-side">
              <div className="footer-logo">
                <span className="brand-mark-gold" style={{ width: 24, height: 24, borderRadius: 6 }}>
                  <Icon name="spark" size={12} />
                </span>
                <span className="brand-text-serif" style={{ fontSize: 18 }}>Selftrackr</span>
              </div>
              <p className="footer-creator">
                Made with ❤️ for peak performance by{' '}
                <a
                  href="https://x.com/itslaraib786"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-creator-link"
                >
                  @itslaraib786
                </a>
              </p>
            </div>

            <div className="footer-links-side">
              <a
                href="https://x.com/itslaraib786"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-social-icon"
                title="Follow @itslaraib786 on X"
                aria-label="Follow itslaraib786 on X"
              >
                <Icon name="xTwitter" size={14} />
              </a>
              <a
                href="https://github.com/MdLaraib25"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-social-icon"
                title="View GitHub @MdLaraib25"
                aria-label="GitHub profile @MdLaraib25"
              >
                <Icon name="github" size={15} />
              </a>
            </div>
          </div>

          <div className="footer-watermark" aria-hidden="true">
            Selftrackr
          </div>
        </footer>
      </div>
    </div>
  );
}

/* ─── Root App ───────────────────────────────────────────────────────────── */
function App() {
  const [token, setToken] = useState(() => localStorage.getItem('selftrackr_token'));
  const [user, setUser] = useState<User | null>(() => {
    try { return JSON.parse(localStorage.getItem('selftrackr_user') ?? 'null') as User | null; }
    catch { return null; }
  });

  // Browser routing state
  const [currentPath, setCurrentPath] = useState(() => window.location.pathname || '/');

  const navigate = useCallback((to: string) => {
    if (window.location.pathname !== to) {
      window.history.pushState(null, '', to);
    }
    setCurrentPath(to);
  }, []);

  useEffect(() => {
    const onPop = () => {
      setCurrentPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Derive active page from currentPath
  const page: 'home' | 'planner' | 'profile' | 'leaderboard' | 'challenges' =
    currentPath.startsWith('/challenges')
      ? 'challenges'
      : currentPath === '/planner'
      ? 'planner'
      : currentPath === '/profile'
      ? 'profile'
      : currentPath === '/leaderboard'
      ? 'leaderboard'
      : 'home';

  const challengeIdFromUrl = useMemo(() => {
    if (currentPath.startsWith('/challenges/')) {
      const parts = currentPath.split('/');
      if (parts[2] && parts[2] !== '') {
        return decodeURIComponent(parts[2]);
      }
    }
    return null;
  }, [currentPath]);

  const focusMode = currentPath === '/focus';

  const [selectedDate, setSelectedDate] = useState(localDate());
  const [planData, setPlanData] = useState<DayPlan | null>(null);
  const [profileData, setProfileData] = useState<ProfileResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [dark, setDark] = useState(() => localStorage.getItem('selftrackr_theme') === 'dark');
  const [openPlannerAdd, setOpenPlannerAdd] = useState(false);
  const [now, setNow] = useState(() => new Date());

  // Real 1-week Leaderboard state (no fake mock users)
  const [leaderboard, setLeaderboard] = useState<LeaderboardUser[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);

  // Live Community Visitor Stats state
  const [visitorStats, setVisitorStats] = useState<VisitorStats | null>(null);

  const recordAndFetchVisitors = useCallback(async () => {
    try {
      let visitorId = localStorage.getItem('selftrackr_vid');
      if (!visitorId) {
        visitorId = 'vid_' + Math.random().toString(36).substring(2, 12) + Date.now().toString(36);
        localStorage.setItem('selftrackr_vid', visitorId);
      }
      const res = await api<VisitorStats>('/api/stats/visit', null, {
        method: 'POST',
        body: JSON.stringify({
          visitorId,
          referrer: document.referrer || undefined,
        }),
      });
      if (res && typeof res.totalVisitors === 'number') {
        setVisitorStats(res);
      }
    } catch {
      try {
        const getRes = await api<VisitorStats>('/api/stats/visitors', null);
        if (getRes && typeof getRes.totalVisitors === 'number') {
          setVisitorStats(getRes);
        }
      } catch {
        // Keep state
      }
    }
  }, []);

  useEffect(() => {
    void recordAndFetchVisitors();
    const interval = window.setInterval(() => {
      void recordAndFetchVisitors();
    }, 60000);
    return () => window.clearInterval(interval);
  }, [recordAndFetchVisitors]);

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('selftrackr_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (!notice && !error) return;
    const t = window.setTimeout(() => {
      setNotice('');
      setError('');
    }, 2200);
    return () => window.clearTimeout(t);
  }, [notice, error]);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardLoading(true);
    try {
      const data = await api<{ leaderboard: LeaderboardUser[] }>('/api/leaderboard', null);
      if (data?.leaderboard && Array.isArray(data.leaderboard)) {
        setLeaderboard(data.leaderboard);
      }
    } catch {
      // Keep state
    } finally {
      setLeaderboardLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        navigate(currentPath === '/focus' ? '/home' : '/focus');
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        navigate('/planner');
      } else if (e.key === 'c' || e.key === 'C') {
        e.preventDefault();
        navigate('/challenges');
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setSelectedDate(localDate());
        navigate('/home');
      } else if (e.key === 'u' || e.key === 'U') {
        e.preventDefault();
        navigate('/profile');
      } else if (e.key === 'l' || e.key === 'L') {
        e.preventDefault();
        navigate('/leaderboard');
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        setDark((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [currentPath, navigate]);

  const loadPlan = useCallback(async (date: string) => {
    if (!token) return;
    setLoading(true); setError('');
    try { setPlanData(await api<DayPlan>(`/api/plans/${date}`, token)); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load this day.'); }
    finally { setLoading(false); }
  }, [token]);

  const refreshProfileData = useCallback(async () => {
    if (!token) return;
    setProfileData(await api<ProfileResponse>(profileEndpoint(), token));
  }, [token]);

  const loadProfile = useCallback(async () => {
    if (!token) return;
    setLoading(true); setError('');
    try { await refreshProfileData(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not load profile.'); }
    finally { setLoading(false); }
  }, [token, refreshProfileData]);

  useEffect(() => {
    if (token && page !== 'profile' && !focusMode) void loadPlan(selectedDate);
    if (token && focusMode) void loadPlan(localDate());
  }, [token, selectedDate, page, focusMode, loadPlan]);

  useEffect(() => { if (token && page === 'profile') void loadProfile(); }, [token, page, loadProfile]);
  useEffect(() => { if (token) void refreshProfileData().catch(() => undefined); }, [token, refreshProfileData]);

  // Firebase auth state subscription & token auto-refresh
  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onIdTokenChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const isPassword = firebaseUser.providerData.some((p) => p.providerId === 'password');
        if (isPassword && !firebaseUser.emailVerified) {
          return;
        }

        try {
          const freshToken = await firebaseUser.getIdToken();
          const res = await api<{ user: { id: string; email: string; username: string; full_name?: string; fullName?: string } }>(
            '/api/auth/me',
            freshToken
          );
          const appUser: User = {
            id: res.user.id,
            email: res.user.email,
            username: res.user.username,
            fullName: res.user.fullName || res.user.full_name || res.user.username,
          };
          localStorage.setItem('selftrackr_token', freshToken);
          localStorage.setItem('selftrackr_user', JSON.stringify(appUser));
          setToken(freshToken);
          setUser(appUser);
        } catch {
          // Token or user fetch may gracefully wait for valid session
        }
      }
    });

    return () => unsubscribe();
  }, []);

  const dismissNotice = () => { setNotice(''); setError(''); };

  const changePage = (next: 'home' | 'planner' | 'profile' | 'leaderboard' | 'challenges') => {
    dismissNotice();
    if (next === 'home') setSelectedDate(localDate());
    if (next === 'leaderboard') void loadLeaderboard();
    navigate(`/${next}`);
  };

  const openPlannerForTask = () => {
    setOpenPlannerAdd(true);
    setSelectedDate(localDate());
    navigate('/planner');
  };

  const consumePlannerAdd = useCallback(() => setOpenPlannerAdd(false), []);

  const changeDate = (offset: number) => {
    const next = new Date(`${selectedDate}T12:00:00`);
    next.setDate(next.getDate() + offset);
    const value = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
    if (value < localDate(-10) || value > localDate(6)) return;
    setSelectedDate(value);
  };

  const onAuthenticated = (nextToken: string, nextUser: User) => {
    localStorage.setItem('selftrackr_token', nextToken);
    localStorage.setItem('selftrackr_user', JSON.stringify(nextUser));
    setToken(nextToken); setUser(nextUser); setSelectedDate(localDate());
    navigate('/home');
    void loadLeaderboard();
  };

  const signOut = async () => {
    if (auth) {
      try {
        await firebaseSignOut(auth);
      } catch (err) {
        console.warn('Firebase sign out error:', err);
      }
    }
    localStorage.removeItem('selftrackr_token'); localStorage.removeItem('selftrackr_user');
    setToken(null); setUser(null); setPlanData(null); setProfileData(null);
    navigate('/');
  };

  // ── SUB-200ms INSTANT OPTIMISTIC TASK UPDATES ──
  const updateAnyTask = (task: Task, updates: Record<string, unknown>) => {
    if (!token) return;
    const previousPlan = planData;
    // 1. Immediate UI update (<5ms)!
    setPlanData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, ...updates } as Task : t)),
      };
    });

    if (updates.status === 'completed') {
      setProfileData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stats: { ...prev.stats, todayActive: true },
        };
      });
    }

    // 2. Perform async sync in background
    api(`/api/plans/tasks/${task.id}`, token, { method: 'PATCH', body: JSON.stringify(updates) })
      .then(() => {
        void refreshProfileData().catch(() => undefined);
        void loadLeaderboard().catch(() => undefined);
      })
      .catch((err) => {
        setPlanData(previousPlan);
        setError(err instanceof Error ? err.message : 'Could not update task.');
      });
  };

  const updateTodayTask = (task: Task, status: TaskTag, customProgress?: number) => {
    const isDone = status === 'completed';
    const isPartial = status === 'partial';
    const newProgress = isDone
      ? 100
      : isPartial
      ? (customProgress ?? (status === task.status && task.progress_percent ? task.progress_percent : 50))
      : 0;
    const est = task.estimated_minutes ?? 60;
    const act = isDone
      ? (task.actual_minutes ?? est)
      : isPartial
      ? Math.max(1, Math.round((est * newProgress) / 100))
      : null;
    const updates: Record<string, unknown> = {
      status,
      progressPercent: newProgress,
      progress_percent: newProgress,
      actualMinutes: act,
      actual_minutes: act,
    };
    updateAnyTask(task, updates);
  };

  // ── QUICK ADD TASK IN FOCUS MODE OR HOME ──
  const quickAddTodayTask = async (title: string, estimatedMinutes: number) => {
    if (!token || !title.trim()) return;
    const tempId = `temp-${Date.now()}`;
    const optimisticTask: Task = {
      id: tempId,
      title: title.trim(),
      notes: null,
      status: 'pending',
      progress_percent: 0,
      estimated_minutes: estimatedMinutes,
      actual_minutes: null,
      position: (planData?.tasks?.length ?? 0) + 1,
    };

    // Immediate UI append (<5ms)
    setPlanData((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        tasks: [...prev.tasks, optimisticTask],
      };
    });

    try {
      const res = await api<{ task: Task }>(`/api/plans/${localDate()}/tasks`, token, {
        method: 'POST',
        body: JSON.stringify({ title: title.trim(), estimatedMinutes }),
      });
      setPlanData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.map((t) => (t.id === tempId ? res.task : t)),
        };
      });
      void refreshProfileData().catch(() => undefined);
    } catch (err) {
      setPlanData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          tasks: prev.tasks.filter((t) => t.id !== tempId),
        };
      });
      setError(err instanceof Error ? err.message : 'Could not add task.');
    }
  };

  // Global floating toast HUD (fixed at viewport top, visible anywhere user scrolls)
  const toastHud = (error || notice) && (
    <div className="toast-container" role="status" aria-live="polite">
      <div className={`toast ${error ? 'toast-error' : 'toast-success'}`}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {notice && <Icon name="check" size={15} />}
          {error && <Icon name="close" size={15} />}
          <span>{error || notice}</span>
        </span>
        <button
          className="icon-button"
          style={{ width: 22, height: 22, color: 'inherit', border: 'none', background: 'transparent', boxShadow: 'none' }}
          onClick={() => { setError(''); setNotice(''); }}
          aria-label="Dismiss alert"
        >
          <Icon name="close" size={13} />
        </button>
      </div>
    </div>
  );

  /* ── Not Authenticated: Landing Page OR Auth Modal/Screen ── */
  if (!token) {
    if (currentPath === '/login') {
      return (
        <>
          {toastHud}
          <AuthScreen
            initialMode="login"
            onAuthenticated={onAuthenticated}
            onBack={() => navigate('/')}
          />
        </>
      );
    }
    if (currentPath === '/register') {
      return (
        <>
          {toastHud}
          <AuthScreen
            initialMode="register"
            onAuthenticated={onAuthenticated}
            onBack={() => navigate('/')}
          />
        </>
      );
    }
    return (
      <>
        {toastHud}
        <LandingPage
          onNavigate={navigate}
          dark={dark}
          onToggleDark={() => setDark(!dark)}
          leaderboard={leaderboard}
          leaderboardLoading={leaderboardLoading}
          now={now}
          visitorStats={visitorStats}
          onRefreshVisitors={recordAndFetchVisitors}
        />
      </>
    );
  }

  const displayName = user?.fullName || user?.username || 'there';
  const shownDate = page === 'home' ? localDate() : selectedDate;

  if (focusMode) {
    return (
      <>
        {toastHud}
        <FocusModePage
          name={displayName}
          date={localDate()}
          tasks={planData?.tasks ?? []}
          loading={loading}
          now={now}
          error={error}
          onExit={() => navigate('/home')}
          onStatusChange={updateTodayTask}
          onPlanner={() => { navigate('/planner'); }}
          onAddTask={openPlannerForTask}
          onQuickAdd={quickAddTodayTask}
        />
      </>
    );
  }

  const isTodayDone = Boolean(profileData?.stats.todayActive);
  const streak = profileData?.stats.currentStreak ?? 0;

  return (
    <div className="app-shell-centered">
      {toastHud}

      {/* ── Centered Container with balanced Left & Right Gaps ── */}
      <div className="app-centered-container">

        {/* ── Topbar (Centered with container) ── */}
        <header className="topbar-centered">
          <div className="topbar-brand-wrap">
            <a className="brand-centered" href="#home" onClick={(e) => { e.preventDefault(); changePage('home'); }}>
              <span className="brand-mark-gold"><Icon name="spark" size={16} /></span>
              <span className="brand-text-serif">Selftrackr</span>
            </a>
          </div>

          <div className="topbar-centered-right">
            {/* Live Community Visitor Stats Counter */}
            <NavbarVisitorBadge stats={visitorStats} onRefresh={recordAndFetchVisitors} />

            {/* Live Clock & Date Badge: Compulsory on all pages except Profile page */}
            <LiveClockDateBadge now={now} />

            {/* Focus Mode button (Gold accent glow pill like MCP button in screenshot) */}
            <button
              type="button"
              className="topbar-gold-pill"
              onClick={() => {
                setSelectedDate(localDate());
                void loadPlan(localDate());
                navigate('/focus');
              }}
              title="Focus Mode (F)"
            >
              <Icon name="spark" size={13} />
              <span>Focus Mode</span>
              <kbd className="pill-kbd">F</kbd>
            </button>

            {/* Streak pill with burning flame if today done */}
            <div
              className={`streak-pill ${isTodayDone ? 'streak-active' : 'streak-dormant'}`}
              title={
                isTodayDone
                  ? `Streak: ${streak} day(s) · Today's activity completed! Flame burning`
                  : `Streak: ${streak} day(s) · Complete a task today to ignite flame!`
              }
            >
              <Icon
                name="flame"
                size={15}
                className={isTodayDone ? 'flame-burning' : 'flame-dormant'}
              />
              <span>{streak}</span>
            </div>

            {/* Theme toggle button */}
            <button
              type="button"
              className="icon-pill-btn"
              aria-label={`Switch to ${dark ? 'light' : 'dark'} mode (D)`}
              onClick={() => setDark(!dark)}
              title="Theme (D)"
            >
              <Icon name={dark ? 'sun' : 'moon'} size={15} />
            </button>

            {/* Profile Avatar */}
            <button
              type="button"
              className="avatar-top-centered"
              onClick={() => changePage('profile')}
              title="My Profile (U)"
            >
              {initials(displayName)}
            </button>
          </div>
        </header>

        {/* ── Aesthetic Panoramic Cover Artwork (Skill Issue Style) ── */}
        <div className="app-home-cover-banner">
          <img
            src="/hero-banner.png"
            alt="Small steps. Every day. Discipline is a quiet kind of freedom."
            className="home-cover-img"
          />
        </div>

        {/* ── Centered Horizontal Navigation Pills (Inspired by Screenshot 1 & 3) ── */}
        <nav className="nav-pills-bar" aria-label="Main Navigation">
          <button
            type="button"
            className={`nav-pill-btn ${page === 'home' ? 'active' : ''}`}
            onClick={() => changePage('home')}
          >
            <Icon name="home" size={14} />
            <span>Home</span>
          </button>

          <button
            type="button"
            className={`nav-pill-btn ${page === 'planner' ? 'active' : ''}`}
            onClick={() => changePage('planner')}
          >
            <Icon name="calendar" size={14} />
            <span>Planner</span>
          </button>

          <button
            type="button"
            className={`nav-pill-btn ${page === 'challenges' ? 'active' : ''}`}
            onClick={() => changePage('challenges')}
            title="Challenges (Press C)"
          >
            <Icon name="flag" size={14} />
            <span>Challenges</span>
          </button>

          <button
            type="button"
            className={`nav-pill-btn ${page === 'leaderboard' ? 'active' : ''}`}
            onClick={() => changePage('leaderboard')}
          >
            <Icon name="trophy" size={14} />
            <span>Leaderboard</span>
          </button>

          <button
            type="button"
            className={`nav-pill-btn ${page === 'profile' ? 'active' : ''}`}
            onClick={() => changePage('profile')}
          >
            <Icon name="user" size={14} />
            <span>Profile</span>
          </button>

          <button
            type="button"
            className="nav-pill-btn nav-pill-focus"
            onClick={() => {
              setSelectedDate(localDate());
              void loadPlan(localDate());
              navigate('/focus');
            }}
          >
            <Icon name="spark" size={14} />
            <span>Focus Mode</span>
          </button>
        </nav>

        {/* ── Centered Workspace: Function & details rendered directly below the pill buttons ── */}
        <main className="centered-page-workspace">
          {page === 'home' && (
            <HomePage
              name={displayName}
              date={localDate()}
              plan={planData}
              loading={loading}
              token={token}
              profileData={profileData}
              onPlanner={() => changePage('planner')}
              onAddTask={openPlannerForTask}
              onQuickAdd={quickAddTodayTask}
              onProfile={() => changePage('profile')}
              onFocus={() => { setSelectedDate(localDate()); void loadPlan(localDate()); navigate('/focus'); }}
              onTaskStatusChange={updateTodayTask}
              onMessage={(m) => { setError(''); setNotice(m); }}
              onError={setError}
            />
          )}

          {page === 'planner' && (
            <PlannerPage
              date={shownDate}
              planData={planData}
              loading={loading}
              token={token}
              openAddTask={openPlannerAdd}
              onAddPrompted={consumePlannerAdd}
              onDate={changeDate}
              onRefresh={() => loadPlan(shownDate)}
              onStatsRefresh={() => void refreshProfileData().catch(() => undefined)}
              onUpdateTask={updateAnyTask}
              onMessage={setNotice}
              onError={setError}
            />
          )}

          {page === 'challenges' && (
            <ChallengesPage
              token={token}
              onNavigate={navigate}
              onMessage={(m) => { setError(''); setNotice(m); }}
              onError={setError}
              initialChallengeId={challengeIdFromUrl}
              SuperbikeComponent={TrackerSuperbike}
              IconComponent={Icon}
              dateLabel={dateLabel}
            />
          )}

          {page === 'leaderboard' && (
            <LeaderboardPage
              users={leaderboard}
              loading={leaderboardLoading}
              currentUserId={user?.id}
              onRefresh={loadLeaderboard}
            />
          )}

          {page === 'profile' && (
            <ProfilePage
              data={profileData}
              loading={loading}
              token={token}
              onRefresh={loadProfile}
              onMessage={setNotice}
              onError={setError}
              onSignOut={signOut}
            />
          )}
        </main>

        {/* ── Aesthetic Minimal Footer (Inspired by Screenshot 2) ── */}
        <footer className="footer-skill-issue">
          <div className="footer-main-row">
            <div className="footer-brand-side">
              <div className="footer-logo">
                <span className="brand-mark-gold" style={{ width: 24, height: 24, borderRadius: 6 }}>
                  <Icon name="spark" size={12} />
                </span>
                <span className="brand-text-serif" style={{ fontSize: 18 }}>Selftrackr</span>
              </div>
              <p className="footer-creator">
                Made with ❤️ for peak performance by{' '}
                <a
                  href="https://x.com/itslaraib786"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-creator-link"
                >
                  @itslaraib786
                </a>
              </p>
            </div>

            <div className="footer-links-side">
              <a
                href="https://x.com/itslaraib786"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-social-icon"
                title="Follow @itslaraib786 on X"
                aria-label="Follow itslaraib786 on X"
              >
                <Icon name="xTwitter" size={14} />
              </a>
              <a
                href="https://github.com/MdLaraib25"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-social-icon"
                title="View GitHub @MdLaraib25"
                aria-label="GitHub profile @MdLaraib25"
              >
                <Icon name="github" size={15} />
              </a>
            </div>
          </div>

          {/* Giant faint watermark in background matching Screenshot 2 */}
          <div className="footer-watermark" aria-hidden="true">
            Selftrackr
          </div>
        </footer>
      </div>
      <Analytics />
    </div>
  );
}

function formatFirebaseAuthError(error: any): string {
  const code = error?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password should be at least 8 characters.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was closed before completing.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few moments and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    default:
      return error?.message || 'Authentication failed. Please try again.';
  }
}

/* ─── Auth Screen ────────────────────────────────────────────────────────── */
function AuthScreen({
  initialMode = 'register',
  onAuthenticated,
  onBack,
}: {
  initialMode?: 'login' | 'register';
  onAuthenticated: (token: string, user: User) => void;
  onBack?: () => void;
}) {
  const [unverifiedUser, setUnverifiedUser] = useState<FirebaseUser | null>(() => {
    if (auth?.currentUser && !auth.currentUser.emailVerified) {
      return auth.currentUser;
    }
    return null;
  });
  const [mode, setMode] = useState<'login' | 'register' | 'forgot_password' | 'verify_email' | 'link_legacy'>(() => {
    if (auth?.currentUser && !auth.currentUser.emailVerified) {
      return 'verify_email';
    }
    return initialMode;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [email, setEmail] = useState(() => auth?.currentUser?.email || '');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [legacyEmail, setLegacyEmail] = useState('');
  const [legacyPassword, setLegacyPassword] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);

  // Timer countdown for resend verification email
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleGoogleSignIn = async () => {
    if (!auth || !googleProvider) {
      setError('Firebase is not yet configured. Please set VITE_FIREBASE_* environment variables.');
      return;
    }
    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      // Sync or retrieve user from backend
      try {
        const res = await api<{ user: { id: string; email: string; username: string; full_name?: string; fullName?: string } }>(
          '/api/auth/me',
          idToken
        );
        const appUser: User = {
          id: res.user.id,
          email: res.user.email,
          username: res.user.username,
          fullName: res.user.fullName || res.user.full_name || res.user.username,
        };
        onAuthenticated(idToken, appUser);
      } catch (syncErr: any) {
        if (syncErr?.details?.code === 'LEGACY_ACCOUNT_EXISTS') {
          setLegacyEmail(syncErr.details.email || cred.user.email || '');
          setMode('link_legacy');
          return;
        }
        throw syncErr;
      }
    } catch (err: any) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailAuth = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccessMsg('');

    // If Firebase Web SDK is configured, use Firebase Auth
    if (isFirebaseClientConfigured && auth) {
      try {
        if (mode === 'register') {
          const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
          if (fullName.trim()) {
            await updateProfile(cred.user, { displayName: fullName.trim() }).catch(() => undefined);
          }
          await sendEmailVerification(cred.user);
          // Pre-sync profile with chosen username and name
          const idToken = await cred.user.getIdToken();
          await api('/api/auth/sync', idToken, {
            method: 'POST',
            body: JSON.stringify({ fullName: fullName.trim(), username: username.trim() }),
          }).catch(() => undefined);

          setUnverifiedUser(cred.user);
          setMode('verify_email');
          setResendCooldown(60);
          setSuccessMsg(`Verification email sent to ${email.trim()}. Please verify your address to continue.`);
        } else if (mode === 'login') {
          const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
          if (!cred.user.emailVerified) {
            setUnverifiedUser(cred.user);
            setMode('verify_email');
            setError('Your email is not verified yet. Please check your inbox or click resend below.');
            return;
          }

          const idToken = await cred.user.getIdToken();
          try {
            const res = await api<{ user: { id: string; email: string; username: string; full_name?: string; fullName?: string } }>(
              '/api/auth/me',
              idToken
            );
            const appUser: User = {
              id: res.user.id,
              email: res.user.email,
              username: res.user.username,
              fullName: res.user.fullName || res.user.full_name || res.user.username,
            };
            onAuthenticated(idToken, appUser);
          } catch (loginSyncErr: any) {
            if (loginSyncErr?.details?.code === 'LEGACY_ACCOUNT_EXISTS') {
              setLegacyEmail(loginSyncErr.details.email || email.trim());
              setMode('link_legacy');
              return;
            }
            throw loginSyncErr;
          }
        }
      } catch (err: any) {
        setError(formatFirebaseAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    // Fallback if Firebase client is not yet configured (legacy backend auth)
    try {
      const result = await api<{ token: string; user: User }>(
        `/api/auth/${mode === 'register' ? 'register' : 'login'}`,
        null,
        {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            password,
            ...(mode === 'register' ? { fullName: fullName.trim(), username: username.trim() } : {}),
          }),
        }
      );
      onAuthenticated(result.token, result.user);
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Could not sign you in.');
    } finally {
      setBusy(false);
    }
  };

  const handleLinkLegacy = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!legacyPassword.trim()) {
      setError('Please enter your previous account password.');
      return;
    }
    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : null;
      if (!idToken) throw new Error('Authentication session not found. Please sign in again.');

      const linkRes = await api<{ message: string; user: { id: string; email: string; username: string; full_name?: string; fullName?: string } }>(
        '/api/auth/link-legacy',
        idToken,
        {
          method: 'POST',
          body: JSON.stringify({ legacyEmail, legacyPassword }),
        }
      );

      const appUser: User = {
        id: linkRes.user.id,
        email: linkRes.user.email,
        username: linkRes.user.username,
        fullName: linkRes.user.fullName || linkRes.user.full_name || linkRes.user.username,
      };
      onAuthenticated(idToken, appUser);
    } catch (err: any) {
      setError(err instanceof Error ? err.message : 'Failed to link account.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!auth) {
      setError('Firebase is not yet configured.');
      return;
    }
    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setSuccessMsg(`Password reset instructions have been sent to ${email.trim()}. Check your inbox.`);
    } catch (err: any) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleCheckVerified = async () => {
    const targetUser = auth?.currentUser || unverifiedUser;
    if (!targetUser) {
      setError('No active session found. Please sign in again.');
      setMode('login');
      return;
    }

    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      await targetUser.reload();
      if (targetUser.emailVerified) {
        const idToken = await targetUser.getIdToken(true);
        const res = await api<{ user: { id: string; email: string; username: string; full_name?: string; fullName?: string } }>(
          '/api/auth/me',
          idToken
        );
        const appUser: User = {
          id: res.user.id,
          email: res.user.email,
          username: res.user.username,
          fullName: res.user.fullName || res.user.full_name || res.user.username,
        };
        onAuthenticated(idToken, appUser);
      } else {
        setError('Your email has not been verified yet. Click the link in your email and tap this button again.');
      }
    } catch (err: any) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    const targetUser = auth?.currentUser || unverifiedUser;
    if (!targetUser) {
      setError('Session expired. Please sign in again.');
      setMode('login');
      return;
    }

    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      await sendEmailVerification(targetUser);
      setResendCooldown(60);
      setSuccessMsg('A new verification email has been sent. Please check your inbox and spam folder.');
    } catch (err: any) {
      setError(formatFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-story">
        <a className="brand auth-brand" href="#top">
          <span className="brand-mark"><Icon name="spark" size={14} /></span>
          <span>selftrackr<span className="brand-period">.</span></span>
        </a>

        <div className="auth-quote">
          <div className="eyebrow" style={{ color: 'rgba(255,255,255,0.4)' }}>
            <span className="eyebrow-dot" />Mindful Productivity
          </div>
          <h1>Make room for<br /><em>what matters.</em></h1>
          <p>A calmer, sharper way to structure your day, measure your time, and build real consistency.</p>

          <div className="quote-card">
            <div className="quote-top">
              <span>TODAY'S PLAN</span>
              <Icon name="spark" size={14} />
            </div>
            <div className="quote-task">
              <span className="quote-check"><Icon name="check" size={11} /></span>
              <span>Deep work session</span>
              <b>1h 30m</b>
            </div>
            <div className="quote-task">
              <span className="quote-check quote-empty" />
              <span>Ship critical feature</span>
              <b>2h</b>
            </div>
            <div className="quote-task">
              <span className="quote-check quote-empty" />
              <span>Review + inbox zero</span>
              <b>30m</b>
            </div>
            <div className="quote-progress">
              <span /><span /><span style={{ flex: 2, background: 'rgba(255,255,255,0.08)' }} />
            </div>
            <small>Consistency compounds. One focused day at a time.</small>
          </div>
        </div>

        <div className="auth-story-foot">
          <span>PLAN INTENTIONALLY</span>
          <i />
          <span>EXECUTE RELENTLESSLY</span>
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-card">
          {onBack && (
            <button type="button" className="text-button" onClick={onBack} style={{ marginBottom: 16 }}>
              <Icon name="arrow" size={13} style={{ transform: 'rotate(180deg)' }} /> Back to landing page
            </button>
          )}

          <div className="auth-mobile-brand">
            <a className="brand" href="#top">
              <span className="brand-mark"><Icon name="spark" size={14} /></span>
              <span>selftrackr<span className="brand-period">.</span></span>
            </a>
          </div>

          {/* Heading */}
          <div className="auth-heading">
            <div className="eyebrow">
              <span className="eyebrow-dot" />
              {mode === 'verify_email'
                ? 'Email Verification'
                : mode === 'forgot_password'
                ? 'Password Reset'
                : mode === 'link_legacy'
                ? 'Account Migration'
                : mode === 'register'
                ? 'Get started'
                : 'Welcome back'}
            </div>
            <h2>
              {mode === 'verify_email'
                ? 'Verify your email'
                : mode === 'forgot_password'
                ? 'Reset your password'
                : mode === 'link_legacy'
                ? 'Link your account'
                : mode === 'register'
                ? 'Create your account'
                : 'Sign in'}
            </h2>
            <p>
              {mode === 'verify_email'
                ? 'One quick step to secure your account.'
                : mode === 'forgot_password'
                ? "We'll send you a link to choose a new password."
                : mode === 'link_legacy'
                ? 'Connect your previous Selftrackr profile and keep all your history.'
                : mode === 'register'
                ? 'Start your tracking journey in 30 seconds.'
                : 'Pick up right where you left off.'}
            </p>
          </div>

          {/* Switch tabs (only in login/register modes) */}
          {(mode === 'register' || mode === 'login') && (
            <div className="auth-switch">
              <button
                className={mode === 'register' ? 'selected' : ''}
                onClick={() => { setMode('register'); setError(''); setSuccessMsg(''); }}
              >
                Create account
              </button>
              <button
                className={mode === 'login' ? 'selected' : ''}
                onClick={() => { setMode('login'); setError(''); setSuccessMsg(''); }}
              >
                Sign in
              </button>
            </div>
          )}

          {/* Google Sign In Button */}
          {(mode === 'register' || mode === 'login') && (
            <>
              <button
                type="button"
                className="google-auth-button"
                onClick={handleGoogleSignIn}
                disabled={busy}
              >
                <Icon name="google" size={18} />
                <span>Continue with Google</span>
              </button>

              <div className="auth-divider">
                <span>or continue with email</span>
              </div>
            </>
          )}

          {/* Link Legacy Account Screen */}
          {mode === 'link_legacy' && (
            <form onSubmit={handleLinkLegacy} className="form-stack">
              <div className="auth-verification-box" style={{ marginBottom: 16 }}>
                <div className="auth-verify-icon">
                  <Icon name="shield" size={24} />
                </div>
                <h3>Existing Account Found</h3>
                <p>
                  We found a previous Selftrackr account with <strong>{legacyEmail}</strong>. Enter your password to safely link your habits, goals, and streak data to this login.
                </p>
              </div>
              <label className="field-label">
                Previous account password
                <input
                  name="legacyPassword"
                  type="password"
                  required
                  placeholder="Enter your previous password"
                  value={legacyPassword}
                  onChange={(e) => setLegacyPassword(e.target.value)}
                />
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              <button className="primary-button auth-submit" disabled={busy}>
                {busy ? 'Verifying & Linking…' : 'Link Account & Sign In'}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={async () => {
                  if (auth) await firebaseSignOut(auth).catch(() => undefined);
                  setMode('login');
                  setError('');
                  setSuccessMsg('');
                }}
                style={{ marginTop: 8, justifyContent: 'center' }}
              >
                Cancel & Return to Sign In
              </button>
            </form>
          )}

          {/* Verification Screen */}
          {mode === 'verify_email' && (
            <div className="auth-verification-box">
              <div className="auth-verify-icon">
                <Icon name="mail" size={24} />
              </div>
              <h3>Check your inbox</h3>
              <p>
                We've sent a verification link to <strong>{unverifiedUser?.email || email}</strong>. Please click the link to confirm your account and access Selftrackr.
              </p>
              {error && <p className="form-error" role="alert">{error}</p>}
              {successMsg && <p className="form-success" role="status">{successMsg}</p>}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleCheckVerified}
                  disabled={busy}
                  style={{ width: '100%', height: 42 }}
                >
                  {busy ? 'Checking…' : "I've verified my email"}
                </button>
                <button
                  type="button"
                  className="subtle-button"
                  onClick={handleResendVerification}
                  disabled={busy || resendCooldown > 0}
                  style={{ width: '100%', height: 40, justifyContent: 'center' }}
                >
                  {resendCooldown > 0 ? `Resend email in ${resendCooldown}s` : 'Resend verification link'}
                </button>
                <button
                  type="button"
                  className="text-button"
                  onClick={async () => {
                    if (auth) await firebaseSignOut(auth).catch(() => undefined);
                    setUnverifiedUser(null);
                    setMode('login');
                    setError('');
                    setSuccessMsg('');
                  }}
                  style={{ marginTop: 6, justifyContent: 'center' }}
                >
                  Back to Sign In
                </button>
              </div>
            </div>
          )}

          {/* Forgot Password Screen */}
          {mode === 'forgot_password' && (
            <form onSubmit={handleForgotPassword} className="form-stack">
              <label className="field-label">
                Email address
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              {successMsg && <p className="form-success" role="status">{successMsg}</p>}
              <button className="primary-button auth-submit" disabled={busy}>
                {busy ? 'Sending link…' : 'Send password reset link'}
              </button>
              <button
                type="button"
                className="text-button"
                onClick={() => { setMode('login'); setError(''); setSuccessMsg(''); }}
                style={{ marginTop: 8, justifyContent: 'center' }}
              >
                Back to Sign In
              </button>
            </form>
          )}

          {/* Email / Password Form */}
          {(mode === 'register' || mode === 'login') && (
            <form onSubmit={handleEmailAuth} className="form-stack">
              {mode === 'register' && (
                <>
                  <label className="field-label">
                    Full name
                    <input
                      name="fullName"
                      required
                      maxLength={100}
                      autoComplete="name"
                      placeholder="e.g. Alex Morgan"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                    />
                  </label>
                  <label className="field-label">
                    Username
                    <input
                      name="username"
                      required
                      minLength={3}
                      maxLength={24}
                      pattern="[A-Za-z0-9_]+"
                      autoComplete="username"
                      placeholder="e.g. alexmorgan"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                    />
                  </label>
                </>
              )}
              <label className="field-label">
                Email address
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="field-label">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span>Password</span>
                  {mode === 'login' && (
                    <button
                      type="button"
                      className="text-button"
                      onClick={() => { setMode('forgot_password'); setError(''); setSuccessMsg(''); }}
                      style={{ fontSize: '12px', padding: 0, color: 'var(--accent)' }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  name="password"
                  type="password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder="At least 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              {error && <p className="form-error" role="alert">{error}</p>}
              {successMsg && <p className="form-success" role="status">{successMsg}</p>}
              <button className="primary-button auth-submit" disabled={busy}>
                {busy ? 'Please wait…' : <>{mode === 'register' ? 'Get started free' : 'Sign in'} <Icon name="arrow" size={16} /></>}
              </button>
            </form>
          )}

          <p className="auth-terms">By continuing, you agree to show up for yourself every day.</p>
        </div>
      </section>
    </main>
  );
}

/* ─── Status Tag ──────────────────────────────────────────────��──────────── */
function TaskStatusTag({
  task,
  onChange,
  compact = false,
  disabled = false,
  onTogglePartial,
}: {
  task: Task;
  onChange: (task: Task, status: TaskTag, progress?: number) => void;
  compact?: boolean;
  disabled?: boolean;
  onTogglePartial?: () => void;
}) {
  const value: TaskTag = task.status === 'completed' || task.status === 'partial' ? task.status : 'not_completed';
  return (
    <label className={`status-tag status-tag-${value} ${compact ? 'status-tag-compact' : ''}`} title="Change status">
      <span className="status-tag-dot" />
      <select
        aria-label={`Status: ${task.title}`}
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value as TaskTag;
          onChange(task, next);
          if (next === 'partial' && onTogglePartial) {
            onTogglePartial();
          }
        }}
      >
        <option value="completed">Done</option>
        <option value="partial">Partial</option>
        <option value="not_completed">To Do</option>
      </select>
      <Icon name="chevron" size={11} className="status-tag-chevron" />
    </label>
  );
}

/* ─── Home Single Task Item (With Smooth Self-Hiding Partial Picker) ──────── */
function HomeTaskItem({
  task,
  onTaskStatusChange,
}: {
  task: Task;
  onTaskStatusChange: (task: Task, status: TaskTag, progress?: number) => void;
}) {
  const [showPartialPicker, setShowPartialPicker] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);

  // Close partial picker when tapping/clicking outside on mobile/desktop
  useEffect(() => {
    if (!showPartialPicker) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setShowPartialPicker(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside, { passive: true });
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [showPartialPicker]);

  const handleSelectPercentage = (pctVal: number) => {
    onTaskStatusChange(task, 'partial', pctVal);
    setShowPartialPicker(false); // Automatically hide options after selection!
  };

  const handleStatusChange = (t: Task, status: TaskTag, progress?: number) => {
    onTaskStatusChange(t, status, progress);
    if (status === 'partial') {
      setShowPartialPicker(true);
    } else {
      setShowPartialPicker(false);
    }
  };

  const currentPct = task.progress_percent || 50;

  return (
    <div className={`preview-task ${task.status === 'completed' ? 'is-done' : ''}`} key={task.id}>
      <div className="card-squircle-badge">
        <Icon name={task.status === 'completed' ? 'check' : 'spark'} size={15} />
      </div>
      <button
        type="button"
        className={`check-box ${task.status === 'completed' ? 'checked' : ''}`}
        aria-label={`Mark ${task.title} ${task.status === 'completed' ? 'incomplete' : 'complete'}`}
        aria-pressed={task.status === 'completed'}
        onClick={() => onTaskStatusChange(task, task.status === 'completed' ? 'not_completed' : 'completed')}
      >
        <Icon name="check" size={11} />
      </button>
      <div className="preview-task-copy">
        <div className="task-title-row">
          <span className={`status-dot-indicator ${task.status}`} />
          <span>{task.title}</span>
        </div>
        {task.notes && <small style={{ color: 'var(--ink-4)', marginTop: 2, display: 'block' }}>{task.notes}</small>}
      </div>
      <span className="task-duration">
        <Icon name="clock" size={11} />
        {task.status === 'partial'
          ? `${fmtDuration(task.actual_minutes ?? Math.round((task.estimated_minutes ?? 60) * (currentPct / 100)))} / ${fmtDuration(task.estimated_minutes ?? 0)}`
          : fmtDuration(task.actual_minutes ?? task.estimated_minutes ?? 0)}
      </span>

      <div
        className="preview-task-actions"
        ref={pickerRef}
        style={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 6 }}
      >
        {task.status === 'partial' && (
          <button
            type="button"
            className={`partial-badge-btn ${showPartialPicker ? 'active' : ''}`}
            onClick={() => setShowPartialPicker((prev) => !prev)}
            title="Click to change partial percentage"
          >
            <span>{currentPct}%</span>
            <Icon
              name="chevron"
              size={9}
              style={{
                transform: showPartialPicker ? 'rotate(180deg)' : 'none',
                transition: 'transform 0.15s',
              }}
            />
          </button>
        )}

        <TaskStatusTag
          task={task}
          compact
          onChange={handleStatusChange}
          onTogglePartial={() => setShowPartialPicker(true)}
        />

        {/* Popover / Options Menu for Partial Percentage */}
        {task.status === 'partial' && showPartialPicker && (
          <div className="home-partial-popover" role="menu">
            <span className="home-partial-popover-title">Select progress:</span>
            <div className="home-partial-popover-chips">
              {[25, 50, 75, 90].map((pctVal) => {
                const isCurrent = currentPct === pctVal;
                return (
                  <button
                    key={pctVal}
                    type="button"
                    className={`partial-chip ${isCurrent ? 'active' : ''}`}
                    onClick={() => handleSelectPercentage(pctVal)}
                  >
                    {pctVal}%
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Home Page ──────────────────────────────────────────────────────────── */
function HomePage({
  name,
  date,
  plan,
  loading,
  token: _token,
  profileData,
  onPlanner,
  onAddTask,
  onQuickAdd,
  onProfile,
  onFocus,
  onTaskStatusChange,
  onMessage,
  onError,
}: {
  name: string;
  date: string;
  plan: DayPlan | null;
  loading: boolean;
  token: string;
  profileData: ProfileResponse | null;
  onPlanner: () => void;
  onAddTask: () => void;
  onQuickAdd?: (title: string, mins: number) => Promise<void>;
  onProfile: () => void;
  onFocus: () => void;
  onTaskStatusChange: (task: Task, status: TaskTag, progress?: number) => void;
  onMessage: (m: string) => void;
  onError: (m: string) => void;
}) {
  const tasks = plan?.tasks ?? [];
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const minutes = tasks.reduce((s, t) => s + (t.estimated_minutes ?? 0), 0);
  const completedMinutes = tasks.reduce((s, t) => {
    if (t.status === 'completed') {
      return s + (t.actual_minutes ?? t.estimated_minutes ?? 0);
    }
    if (t.status === 'partial') {
      const est = t.estimated_minutes ?? 60;
      const pctVal = t.progress_percent || 50;
      return s + (t.actual_minutes ?? Math.round((est * pctVal) / 100));
    }
    return s;
  }, 0);
  const pct = tasks.length
    ? Math.round(tasks.reduce((s, t) => s + (t.status === 'completed' ? 100 : t.status === 'partial' ? t.progress_percent : 0), 0) / tasks.length)
    : 0;
  const streak = profileData?.stats.currentStreak ?? 0;

  // Target Goal Duration metrics (Timeline from Start to Target Date)
  const goalTargetDate = profileData?.profile?.goal_target_date;
  const goalDaysRemaining = profileData?.stats.goalDaysRemaining;
  const goalDaysElapsed = profileData?.stats.goalDaysElapsed ?? 0;
  const goalTotalDays = profileData?.stats.goalTotalDays;
  const goalProgressPct = profileData?.stats.goalProgressPct ?? (
    goalTotalDays && goalTotalDays > 0
      ? Math.min(100, Math.round((goalDaysElapsed / goalTotalDays) * 100))
      : goalDaysRemaining != null && goalDaysRemaining <= 0
      ? 100
      : Math.min(100, Math.max(0, goalDaysElapsed * 2))
  );

  // Home Quick Add state (strictly 4 duration choices: 15 mins, 30 mins, 1 hr, 2 hrs)
  const [quickTitle, setQuickTitle] = useState('');
  const [quickMins, setQuickMins] = useState(30);
  const [quickAdding, setQuickAdding] = useState(false);


  const durationChoices = [
    { mins: 15, label: '15 mins' },
    { mins: 30, label: '30 mins' },
    { mins: 60, label: '1 hr' },
    { mins: 120, label: '2 hrs' },
  ];

  const handleHomeQuickSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !onQuickAdd) return;
    setQuickAdding(true);
    try {
      await onQuickAdd(quickTitle.trim(), quickMins);
      setQuickTitle('');
    } finally {
      setQuickAdding(false);
    }
  };

  return (
    <>
      {/* Greeting */}
      <div className="home-greeting">
        <div className="eyebrow">
          <span className="eyebrow-dot" />
          {dateLabel(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
        </div>
        <h1>{greeting()}, <span>{name.split(' ')[0]}</span></h1>
        <p>Here's your day at a glance. Let's make it count.</p>
      </div>

      {/* Primary Goal & Target Reminder Banner */}
      {profileData?.profile?.goal && (
        <div className="home-goal-banner">
          <div className="home-goal-top-row">
            <div className="home-goal-icon">
              <Icon name="target" size={20} />
            </div>
            <div className="home-goal-content">
              <div className="home-goal-header">
                <span className="home-goal-label">TARGET</span>
                {goalDaysRemaining !== null && goalDaysRemaining !== undefined && (
                  <span className="home-goal-countdown">
                    <Icon name="clock" size={12} />
                    <strong>
                      {goalDaysRemaining > 0
                        ? `${goalDaysRemaining} days remaining`
                        : goalDaysRemaining === 0
                        ? 'Target deadline is today!'
                        : `${Math.abs(goalDaysRemaining)} days past target`}
                    </strong>
                  </span>
                )}
                {goalTargetDate && (
                  <span className="home-goal-countdown" style={{ background: 'var(--surface-2)', color: 'var(--ink-3)' }}>
                    Target: {dateLabel(goalTargetDate, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                )}
              </div>
              <p className="home-goal-text">{profileData.profile.goal}</p>
            </div>
            <button className="home-goal-edit-btn" onClick={onProfile} title="Update goal in Profile">
              <Icon name="edit" size={13} /> Edit
            </button>
          </div>

          {/* Horizontal Goal Duration Bar with Always-On Cruising Supercar */}
          <div className="home-goal-progress-box">
            <div className="home-goal-bar-labels">
              <span><strong>{goalDaysElapsed}</strong> days elapsed</span>

              {goalDaysRemaining !== null && goalDaysRemaining !== undefined && (
                <span>
                  <strong>
                    {goalDaysRemaining > 0
                      ? `${goalDaysRemaining} days remaining`
                      : goalDaysRemaining === 0
                      ? 'Target is today'
                      : `${Math.abs(goalDaysRemaining)} days overdue`}
                  </strong>
                </span>
              )}
            </div>
            <div className="home-goal-bar-container">
              <div className="home-goal-bar-track">
                <div className="home-goal-bar-fill" style={{ width: `${goalProgressPct}%` }} />
              </div>
              {/* Always-on Lambo Supercar on Target Track (Continuous exhaust fire & drift smoke) */}
              <TrackerSupercar
                progressPercent={goalProgressPct}
                alwaysOn={true}
                carTheme="black"
                label="Goal Highway Beast"
                isDailyProgressBar={false}
              />
            </div>
          </div>
        </div>
      )}

      {/* Stat cards */}
      <div className="home-grid">
        {/* Stat: Planned */}
        <div className="stat-card">
          <div className="stat-card-label">
            <span className="stat-card-icon accent-icon"><Icon name="clock" size={14} /></span>
            Planned today
          </div>
          <div className="stat-card-value">
            {Math.floor(minutes / 60)} <small>h</small> {minutes % 60} <small>m</small>
          </div>
          <div className="stat-card-sub">{completedMinutes > 0 ? `${fmtDuration(completedMinutes)} completed` : 'No time logged yet'}</div>
        </div>

        {/* Stat: Streak */}
        <div className="stat-card">
          <div className="stat-card-label">
            <span className="stat-card-icon amber-icon"><Icon name="flame" size={14} /></span>
            Day streak
          </div>
          <div className="stat-card-value">{streak} <small>days</small></div>
          <div className="stat-card-sub">{profileData?.stats.todayActive ? 'Active today ✓' : 'Log a task to extend'}</div>
        </div>

        {/* Stat: Total hours */}
        <div className="stat-card">
          <div className="stat-card-label">
            <span className="stat-card-icon blue-icon"><Icon name="target" size={14} /></span>
            Total hours
          </div>
          <div className="stat-card-value">{profileData?.stats.totalCompletedHours ?? 0} <small>h</small></div>
          <div className="stat-card-sub">across all sessions</div>
        </div>

        {/* Progress hero */}
        <div className="hero-progress-card" style={{ gridColumn: '1 / -1' }}>
          <div>
            <div className="hero-kicker">TODAY'S PROGRESS</div>
            <h2>{pct === 100 ? 'Day complete!' : pct > 0 ? 'Making progress.' : 'Ready to start.'}</h2>
            <p>{tasks.length ? `${completed} of ${tasks.length} tasks · ${fmtDuration(minutes)} planned` : 'No tasks yet — add your first one below.'}</p>
            <div className="hero-prog-bar-container">
              <div className="hero-prog-bar">
                <div className="hero-prog-bar-fill" style={{ width: `${pct}%` }} />
              </div>
              {/* Daily Task Racer Lambo: stops when resting, accelerates with nitro fire & drift smoke when task checked, reverses on uncheck! */}
              <TrackerSupercar
                progressPercent={pct}
                alwaysOn={false}
                carTheme="black"
                label="Daily Task Racer"
                isDailyProgressBar={true}
              />
            </div>
            <div className="hero-prog-label">
              <span>{completed} done</span>
              <span>{tasks.length - completed} remaining</span>
            </div>
          </div>
          <div className="hero-prog-right">
            <div className="hero-prog-pct">{pct}<span>%</span></div>
            <small>completion</small>
          </div>
        </div>
      </div>

      {/* Today tasks */}
      <div className="section-bar">
        <h2>Today, in focus</h2>
        <div className="section-actions">
          <button className="focus-entry-btn" onClick={onFocus} title="Focus mode (F)">
            <Icon name="spark" size={14} />
            Focus Mode
            <kbd style={{ fontFamily: 'monospace', fontSize: 11, opacity: 0.6, marginLeft: 2 }}>F</kbd>
          </button>
          <button className="text-button" onClick={onProfile}>
            Journey <Icon name="arrow" size={14} />
          </button>
        </div>
      </div>

      <div className="today-card">
        <div className="today-card-header">
          <h3>{plan?.plan?.title ?? "Today's Plan"}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="today-task-count"><b>{completed}</b>/{tasks.length} done</span>
            <button className="today-add-button" onClick={onAddTask}><Icon name="plus" size={14} /> Add task</button>
          </div>
        </div>

        {loading ? (
          <div className="loading-lines" style={{ padding: '16px 22px' }}><i /><i /><i /></div>
        ) : tasks.length ? (
          <div className="preview-tasks">
            {tasks.map((task) => (
              <HomeTaskItem
                key={task.id}
                task={task}
                onTaskStatusChange={onTaskStatusChange}
              />
            ))}
          </div>
        ) : (
          <div className="empty-plan">
            <div className="empty-icon"><Icon name="spark" size={20} /></div>
            <h3>Clean slate</h3>
            <p>Your list is empty. Add a task to get started.</p>
          </div>
        )}

        {/* Home Quick Add Bar with Standard 4 Duration Options */}
        {onQuickAdd && (
          <form onSubmit={handleHomeQuickSubmit} className="home-quick-add">
            <input
              type="text"
              className="home-quick-add-input"
              placeholder="Quick add a task for today..."
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              disabled={quickAdding}
            />
            <div className="duration-4-options">
              {durationChoices.map((d) => (
                <button
                  type="button"
                  key={d.mins}
                  className={`duration-chip ${quickMins === d.mins ? 'active' : ''}`}
                  onClick={() => setQuickMins(d.mins)}
                  title="Direct duration"
                >
                  {d.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="home-quick-add-btn"
              disabled={!quickTitle.trim() || quickAdding}
            >
              {quickAdding ? 'Adding...' : 'Add'}
            </button>
          </form>
        )}

        <div className="today-card-footer">
          <button className="today-cta" onClick={onPlanner}>
            {tasks.length ? 'Open planner' : 'Set up today'} <Icon name="arrow" size={14} />
          </button>
          <span style={{ fontSize: 12, color: 'var(--ink-4)' }}>{tasks.length} tasks</span>
        </div>
      </div>

      {/* Social Share Card Studio */}
      <ShareStudioWidget
        data={{
          title: plan?.plan?.title || "Today's Plan",
          eyebrow: "TODAY'S LOG",
          dateFormatted: dateLabel(date, { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' }),
          completedCount: completed,
          totalCount: tasks.length,
          plannedMinutes: minutes,
          completedMinutes: completedMinutes,
          streak: streak,
          tasks: tasks.map((t) => {
            const isDone = t.status === 'completed';
            const isPartial = t.status === 'partial';
            const est = t.estimated_minutes ?? undefined;
            const act = isDone
              ? (t.actual_minutes ?? est)
              : isPartial
              ? (t.actual_minutes ?? Math.round((t.estimated_minutes ?? 60) * ((t.progress_percent || 50) / 100)))
              : undefined;
            return {
              title: t.title,
              status: t.status,
              progressPercent: t.progress_percent,
              durationMinutes: t.actual_minutes ?? t.estimated_minutes ?? undefined,
              estimatedMinutes: est,
              actualMinutes: act,
            };
          }),
          authorName: profileData?.profile?.full_name || name,
        }}
        authorFullName={profileData?.profile?.full_name || name}
        onMessage={onMessage}
        onError={onError}
      />
    </>
  );
}

/* ─── Focus Mode ─────────────────────────────────────────────────────────── */
function FocusModePage({
  name,
  date,
  tasks,
  loading,
  now,
  error,
  onExit,
  onStatusChange,
  onPlanner,
  onAddTask,
  onQuickAdd,
}: {
  name: string;
  date: string;
  tasks: Task[];
  loading: boolean;
  now: Date;
  error: string;
  onExit: () => void;
  onStatusChange: (task: Task, status: TaskTag) => void;
  onPlanner: () => void;
  onAddTask: () => void;
  onQuickAdd?: (title: string, mins: number) => Promise<void>;
}) {
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(25 * 60);
  const [timerMode, setTimerMode] = useState<number>(25);
  const [customTimerMins, setCustomTimerMins] = useState('');
  const [showTimerOptions, setShowTimerOptions] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const [quickMins, setQuickMins] = useState(30);
  const [quickAdding, setQuickAdding] = useState(false);

  // Strictly 4 standardized duration choices across all pages: 15 mins, 30 mins, 1 hr, 2 hrs
  const durationChoices = [
    { mins: 15, label: '15 mins' },
    { mins: 30, label: '30 mins' },
    { mins: 60, label: '1 hr' },
    { mins: 120, label: '2 hrs' },
  ];

  const handleQuickSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim() || !onQuickAdd) return;
    setQuickAdding(true);
    try {
      await onQuickAdd(quickTitle.trim(), quickMins);
      setQuickTitle('');
    } finally {
      setQuickAdding(false);
    }
  };

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((p) => { if (p <= 1) { setTimerRunning(false); return 0; } return p - 1; });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const toggleTimer = () => setTimerRunning((p) => !p);
  const resetTimer = (mins: number) => {
    setTimerRunning(false);
    setTimerMode(mins);
    setTimerSeconds(mins * 60);
  };

  const applyCustomTimer = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const m = parseInt(customTimerMins, 10);
    if (!isNaN(m) && m > 0 && m <= 720) {
      resetTimer(m);
      setCustomTimerMins('');
      setShowTimerOptions(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onExit();
      if (e.code === 'Space') {
        const tag = (e.target as HTMLElement)?.tagName?.toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') { e.preventDefault(); toggleTimer(); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onExit]);

  const completed = tasks.filter((t) => t.status === 'completed').length;
  const partial   = tasks.filter((t) => t.status === 'partial').length;
  const dm = Math.floor(timerSeconds / 60);
  const ds = timerSeconds % 60;
  const pct = tasks.length
    ? Math.round(tasks.reduce((s, t) => s + (t.status === 'completed' ? 100 : t.status === 'partial' ? t.progress_percent : 0), 0) / tasks.length)
    : 0;

  return (
    <main className="focus-mode-screen">
      <header className="focus-mode-header">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); onExit(); }}>
          <span className="brand-mark"><Icon name="spark" size={14} /></span>
          <span>selftrackr<span className="brand-period">.</span></span>
        </a>
        <button className="focus-exit-button" onClick={onExit} title="Press Escape to exit">
          <Icon name="close" size={14} /> Exit Focus <span className="focus-escape-hint">ESC</span>
        </button>
      </header>

      <section className="focus-center">
        <div className="eyebrow focus-date-label">
          <span className="eyebrow-dot" />
          {dateLabel(date, { weekday: 'long', month: 'long', day: 'numeric' })}
        </div>

        <div className="focus-time-wrap">
          <div className="focus-digital-clock">
            <span className="focus-clock-digits">{String(now.getHours() % 12 || 12).padStart(2, '0')}</span>
            <span className="focus-clock-colon">:</span>
            <span className="focus-clock-digits">{String(now.getMinutes()).padStart(2, '0')}</span>
            <div className="focus-clock-meta">
              <span className="focus-clock-seconds">.{String(now.getSeconds()).padStart(2, '0')}</span>
              <span className="focus-clock-ampm">{now.getHours() >= 12 ? 'PM' : 'AM'}</span>
            </div>
          </div>
        </div>

        {/* Pomodoro Countdown Timer: Minimal clean view by default */}
        <div className="pomodoro-wrap">
          <div className="pomodoro-main-row">
            <div className={`pomodoro-display ${timerRunning ? 'running' : ''}`}>
              <span className="pomodoro-time">
                {String(dm).padStart(2, '0')}:{String(ds).padStart(2, '0')}
              </span>
              <button className="pomodoro-btn" onClick={toggleTimer} title="Space to toggle (Play/Pause)">
                <Icon name={timerRunning ? 'pause' : 'play'} size={12} />
              </button>
              <button className="pomodoro-btn pomodoro-reset" onClick={() => resetTimer(timerMode)} title="Reset timer">
                <Icon name="rotate" size={12} />
              </button>
            </div>

            {/* Quick boost buttons: +5 min and +10 min only, plus Options toggle */}
            <div className="pomodoro-quick-actions">
              <button
                type="button"
                className="pomodoro-quick-boost"
                onClick={() => setTimerSeconds((p) => p + 300)}
                title="Add 5 minutes to countdown"
              >
                +5 min
              </button>
              <button
                type="button"
                className="pomodoro-quick-boost"
                onClick={() => setTimerSeconds((p) => p + 600)}
                title="Add 10 minutes to countdown"
              >
                +10 min
              </button>
              <button
                type="button"
                className={`pomodoro-options-toggle ${showTimerOptions ? 'active' : ''}`}
                onClick={() => setShowTimerOptions(!showTimerOptions)}
                title="Presets & custom timer options"
              >
                <Icon name="clock" size={12} />
                <span>{showTimerOptions ? 'Hide' : 'Options'}</span>
              </button>
            </div>
          </div>

          {/* Collapsible presets & custom countdown (hidden by default) */}
          {showTimerOptions && (
            <div className="pomodoro-drawer-options">
              <div className="pomodoro-presets">
                <button className={`pomodoro-preset ${timerMode === 15 ? 'active' : ''}`} onClick={() => { resetTimer(15); setShowTimerOptions(false); }}>15m</button>
                <button className={`pomodoro-preset ${timerMode === 25 ? 'active' : ''}`} onClick={() => { resetTimer(25); setShowTimerOptions(false); }}>25m</button>
                <button className={`pomodoro-preset ${timerMode === 50 ? 'active' : ''}`} onClick={() => { resetTimer(50); setShowTimerOptions(false); }}>50m</button>
                <button className={`pomodoro-preset ${timerMode === 90 ? 'active' : ''}`} onClick={() => { resetTimer(90); setShowTimerOptions(false); }}>90m</button>
              </div>
              <form onSubmit={applyCustomTimer} className="pomodoro-custom-wrap">
                <input
                  type="number"
                  min="1"
                  max="720"
                  placeholder="Mins"
                  value={customTimerMins}
                  onChange={(e) => setCustomTimerMins(e.target.value)}
                  className="pomodoro-custom-input"
                  title="Set custom countdown minutes"
                />
                <button type="submit" className="pomodoro-custom-btn" disabled={!customTimerMins}>
                  Set
                </button>
              </form>
            </div>
          )}
        </div>

        <h1>One thing at a time.</h1>
        <p className="focus-subtitle">{name.split(' ')[0]}, protect your attention.</p>

        {/* Horizontal focus progress line with TrackerSupercar */}
        <div className="focus-prog-bar-container">
          <div className="focus-progress-line">
            <span style={{ width: `${pct}%` }} />
          </div>
          <TrackerSupercar
            progressPercent={pct}
            alwaysOn={false}
            carTheme="black"
            label="Focus Mode Racer"
            isDailyProgressBar={false}
          />
        </div>
        <div className="focus-counts">
          <span><b>{completed}</b> completed</span>
          <i />
          <span><b>{partial}</b> partial</span>
          <i />
          <span><b>{tasks.length}</b> total</span>
        </div>
      </section>

      <section className="focus-task-panel">
        <div className="focus-task-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" />Agenda</div>
            <h2>Current Tasks</h2>
          </div>
          <div className="focus-task-actions">
            <button className="today-add-button" onClick={onAddTask}><Icon name="plus" size={14} /> Add task</button>
            <button className="text-button" onClick={onPlanner}>Edit plan <Icon name="arrow" size={14} /></button>
          </div>
        </div>

        {/* Quick Add Task in Focus Mode (4 direct options: 15 mins, 30 min, 1 hr, 2 hrs) */}
        {onQuickAdd && (
          <form onSubmit={handleQuickSubmit} className="focus-quick-add">
            <div className="focus-quick-input-row">
              <Icon name="plus" size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
              <input
                type="text"
                className="focus-quick-input"
                placeholder="Add a task right here in focus mode..."
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                disabled={quickAdding}
              />
            </div>
            <div className="focus-quick-controls-row">
              <div className="duration-4-options">
                {durationChoices.map((d) => (
                  <button
                    type="button"
                    key={d.mins}
                    className={`duration-chip ${quickMins === d.mins ? 'active' : ''}`}
                    onClick={() => setQuickMins(d.mins)}
                    title="Direct duration"
                  >
                    {d.label}
                  </button>
                ))}
              </div>
              <button
                type="submit"
                className="focus-quick-submit"
                disabled={!quickTitle.trim() || quickAdding}
              >
                <Icon name="plus" size={12} />
                <span>{quickAdding ? 'Adding...' : 'Add'}</span>
              </button>
            </div>
          </form>
        )}

        {error && <p className="form-error" role="alert" style={{ marginTop: 12 }}>{error}</p>}

        {loading ? (
          <div className="loading-lines"><i /><i /><i /></div>
        ) : tasks.length ? (
          <div className="focus-task-list">
            {tasks.map((task, i) => (
              <article className={`focus-task-row ${task.status === 'completed' ? 'focus-task-complete' : ''}`} key={task.id}>
                <span className="focus-task-index">{String(i + 1).padStart(2, '0')}</span>
                <button
                  type="button"
                  className={`check-box ${task.status === 'completed' ? 'checked' : ''}`}
                  aria-label={`Mark ${task.title} ${task.status === 'completed' ? 'incomplete' : 'complete'}`}
                  aria-pressed={task.status === 'completed'}
                  onClick={() => onStatusChange(task, task.status === 'completed' ? 'not_completed' : 'completed')}
                >
                  <Icon name="check" size={11} />
                </button>
                <div className="focus-task-info">
                  <strong>{task.title}</strong>
                  <small>
                    <Icon name="clock" size={11} />
                    {fmtDuration(task.estimated_minutes ?? 0)}
                    {task.status === 'partial' ? ` · ${task.progress_percent}%` : ''}
                  </small>
                  {task.status === 'partial' && (
                    <div className="partial-track" style={{ marginTop: 6 }}>
                      <span style={{ width: `${task.progress_percent}%` }} />
                    </div>
                  )}
                </div>
                <TaskStatusTag task={task} onChange={onStatusChange} />
              </article>
            ))}
          </div>
        ) : (
          /* Empty state in Focus Mode allows adding tasks directly without leaving */
          <div className="empty-plan">
            <div className="empty-icon"><Icon name="spark" size={20} /></div>
            <h3>No tasks planned yet</h3>
            <p style={{ margin: '4px 0 12px 0' }}>Add your first task using the input above, or start from planner.</p>
            <button className="primary-button" onClick={onAddTask}>Add Task</button>
          </div>
        )}

        <div className="focus-panel-foot">
          <span>Progress over perfection. Consistent beats perfect.</span>
          <span className="focus-escape-hint">ESC</span>
        </div>
      </section>

      <footer className="focus-mode-footer">selftrackr · mindful momentum</footer>
    </main>
  );
}

/* ─── Planner Page ───────────────────────────────────────────────────────── */
function PlannerPage({
  date,
  planData,
  loading,
  token,
  openAddTask,
  onAddPrompted,
  onDate,
  onRefresh,
  onStatsRefresh,
  onMessage,
  onError,
  onUpdateTask,
}: {
  date: string;
  planData: DayPlan | null;
  loading: boolean;
  token: string;
  openAddTask: boolean;
  onAddPrompted: () => void;
  onDate: (offset: number) => void;
  onRefresh: () => void;
  onStatsRefresh: () => void;
  onMessage: (m: string) => void;
  onError: (m: string) => void;
  onUpdateTask?: (task: Task, updates: Record<string, unknown>) => void;
}) {
  const [adding, setAdding] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskHours, setTaskHours] = useState('');
  const [taskMins, setTaskMins] = useState('');
  const [planTitle, setPlanTitle] = useState('');
  const [working, setWorking] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [selectedPreset, setSelectedPreset] = useState<string | null>(null);

  useEffect(() => { setAdding(false); setEditingTitle(false); }, [date]);
  useEffect(() => {
    if (openAddTask && !planData?.readOnly) { setAdding(true); onAddPrompted(); }
  }, [openAddTask, planData?.readOnly, onAddPrompted]);

  const tasks = planData?.tasks ?? [];
  const completed = tasks.filter((t) => t.status === 'completed').length;
  const partial   = tasks.filter((t) => t.status === 'partial').length;
  const totalPlannedMinutes = tasks.reduce((s, t) => s + (t.estimated_minutes ?? 0), 0);
  const totalCompletedMinutes = tasks.reduce((s, t) => {
    if (t.status === 'completed') return s + (t.actual_minutes ?? t.estimated_minutes ?? 0);
    if (t.status === 'partial') {
      const est = t.estimated_minutes ?? 60;
      const pctVal = t.progress_percent || 50;
      return s + (t.actual_minutes ?? Math.round((est * pctVal) / 100));
    }
    return s;
  }, 0);
  const progressPercent = tasks.length
    ? Math.round(tasks.reduce((s, t) => s + (t.status === 'completed' ? 100 : t.status === 'partial' ? t.progress_percent : 0), 0) / tasks.length)
    : 0;
  const editable = !planData?.readOnly;
  const today = date === localDate();

  const filteredTasks = tasks.filter((t) => {
    if (filter === 'pending' && t.status === 'completed') return false;
    if (filter === 'completed' && t.status !== 'completed') return false;
    if (search.trim() && !t.title.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const addTask = async (e: FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    const estimatedMinutes = (Number(taskHours) || 0) * 60 + (Number(taskMins) || 0);
    if (estimatedMinutes < 1 || estimatedMinutes > 1440) { onError('Duration must be 1 min – 24 hours.'); return; }
    setWorking(true); onError('');
    try {
      await api(`/api/plans/${date}/tasks`, token, { method: 'POST', body: JSON.stringify({ title: taskTitle.trim(), estimatedMinutes }) });
      setTaskTitle(''); setTaskHours(''); setTaskMins(''); setAdding(false); setSelectedPreset(null);
      onRefresh(); onStatsRefresh();
    } catch (err) { onError(err instanceof Error ? err.message : 'Could not add task.'); }
    finally { setWorking(false); }
  };

  const updateTask = (task: Task, updates: Record<string, unknown>) => {
    if (onUpdateTask) {
      onUpdateTask(task, updates);
      return;
    }
    onError('');
    api(`/api/plans/tasks/${task.id}`, token, { method: 'PATCH', body: JSON.stringify(updates) })
      .then(() => { onRefresh(); onStatsRefresh(); })
      .catch((err) => { onError(err instanceof Error ? err.message : 'Could not update task.'); });
  };

  const removeTask = async (task: Task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    try { await api(`/api/plans/tasks/${task.id}`, token, { method: 'DELETE' }); onMessage('Task removed.'); onRefresh(); onStatsRefresh(); }
    catch (err) { onError(err instanceof Error ? err.message : 'Could not delete task.'); }
  };

  const renamePlan = async (e: FormEvent) => {
    e.preventDefault();
    try { await api(`/api/plans/${date}`, token, { method: 'PATCH', body: JSON.stringify({ title: planTitle }) }); setEditingTitle(false); onRefresh(); }
    catch (err) { onError(err instanceof Error ? err.message : 'Could not rename plan.'); }
  };

  const copyToTomorrow = async () => {
    const next = new Date(`${date}T12:00:00`); next.setDate(next.getDate() + 1);
    const targetDate = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
    try {
      const result = await api<{ copiedTasks: number }>(`/api/plans/${date}/copy`, token, { method: 'POST', body: JSON.stringify({ targetDate, mode: 'append' }) });
      onMessage(`${result.copiedTasks} task${result.copiedTasks === 1 ? '' : 's'} copied to tomorrow.`);
    } catch (err) { onError(err instanceof Error ? err.message : 'Could not copy plan.'); }
  };

  const deletePlan = async () => {
    if (!window.confirm("Delete this day's entire plan?")) return;
    try { await api(`/api/plans/${date}`, token, { method: 'DELETE' }); onMessage('Plan deleted.'); onRefresh(); onStatsRefresh(); }
    catch (err) { onError(err instanceof Error ? err.message : 'Could not delete plan.'); }
  };

  const quickPresets = [
    { label: '15 mins', h: '0', m: '15' },
    { label: '30 mins', h: '0', m: '30' },
    { label: '1 hr',    h: '1', m: '0'  },
    { label: '2 hrs',   h: '2', m: '0'  },
  ];

  return (
    <>
      {/* Header */}
      <div className="page-header">
        <div className="page-header-left">
          <div className="eyebrow"><span className="eyebrow-dot" />Time Architecture</div>
          <h1 className="page-title">Daily Plan<span>.</span></h1>
          <p className="page-subtitle">Organise your day with clear time allocations.</p>
        </div>
        <div className="planner-week">
          <button className="week-arrow" aria-label="Previous day" disabled={date <= localDate(-10)} onClick={() => onDate(-1)}>
            <Icon name="chevron" size={16} className="flip" />
          </button>
          <div className="week-date">
            <small>{today ? 'TODAY' : date === localDate(1) ? 'TOMORROW' : date < localDate() ? `${Math.round((new Date(`${localDate()}T12:00:00`).getTime() - new Date(`${date}T12:00:00`).getTime()) / 86400000)} DAYS AGO` : 'UPCOMING'}</small>
            <strong>{dateLabel(date, { weekday: 'short', month: 'short', day: 'numeric' })}</strong>
          </div>
          <button className="week-arrow" aria-label="Next day" disabled={date >= localDate(6)} onClick={() => onDate(1)}>
            <Icon name="chevron" size={16} />
          </button>
        </div>
      </div>

      {planData?.readOnly && (
        <div className="readonly-banner">
          <Icon name="clock" size={16} />
          <span>Archived day — preserved in read-only mode to protect your historical record.</span>
        </div>
      )}

      <div className="planner-layout">
        {/* Main card */}
        <div className="planner-main-card">
          {/* Top */}
          <div className="plan-card-top">
            <div className="plan-date-icon"><Icon name="calendar" size={18} /></div>
            <div className="plan-title-wrap">
              {editingTitle ? (
                <form onSubmit={renamePlan} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input autoFocus value={planTitle} onChange={(e) => setPlanTitle(e.target.value)} maxLength={100}
                    style={{ flex: 1, padding: '6px 10px', borderRadius: 'var(--r-sm)', border: '1.5px solid var(--accent)', background: 'var(--surface-2)', color: 'var(--ink)', fontSize: 14, outline: 'none' }} />
                  <button className="icon-button" aria-label="Save"><Icon name="check" size={15} /></button>
                  <button type="button" className="icon-button" onClick={() => setEditingTitle(false)}><Icon name="close" size={15} /></button>
                </form>
              ) : (
                <>
                  <div className="eyebrow">{dateLabel(date, { weekday: 'long', month: 'long', day: 'numeric' })}</div>
                  <h2>{planData?.plan?.title ?? "Today's Plan"}</h2>
                </>
              )}
            </div>
            {editable && (
              <div className="plan-actions">
                <button className="subtle-button" onClick={() => { setPlanTitle(planData?.plan?.title ?? "Today's Plan"); setEditingTitle(true); }}>
                  <Icon name="edit" size={13} /><span>Rename</span>
                </button>
                <button className="subtle-button" onClick={() => void copyToTomorrow()} disabled={date >= localDate(6)}>
                  <Icon name="copy" size={13} /><span>Copy</span>
                </button>
                {tasks.length > 0 && (
                  <button className="icon-button danger-icon" aria-label="Delete plan" onClick={() => void deletePlan()}>
                    <Icon name="trash" size={14} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Progress */}
          <div className="plan-progress-row">
            <div className="plan-progress-meta">
              <span>{tasks.length ? `${completed} of ${tasks.length} done${partial ? ` · ${partial} partial` : ''} · ${fmtDuration(totalCompletedMinutes)} study time logged` : 'Your day awaits.'}</span>
              <strong>{progressPercent}%</strong>
            </div>
            <div className="plan-progress"><span style={{ width: `${progressPercent}%` }} /></div>
          </div>

          {/* Filters */}
          {tasks.length > 0 && (
            <div className="filter-bar">
              <div className="filter-pills">
                <button className={`filter-pill ${filter === 'all' ? 'active' : ''}`} onClick={() => setFilter('all')}>All ({tasks.length})</button>
                <button className={`filter-pill ${filter === 'pending' ? 'active' : ''}`} onClick={() => setFilter('pending')}>Active ({tasks.length - completed})</button>
                <button className={`filter-pill ${filter === 'completed' ? 'active' : ''}`} onClick={() => setFilter('completed')}>Done ({completed})</button>
              </div>
              {tasks.length > 3 && (
                <div className="filter-search">
                  <Icon name="search" size={13} />
                  <input placeholder="Search tasks…" value={search} onChange={(e) => setSearch(e.target.value)} />
                  {search && <button onClick={() => setSearch('')} style={{ color: 'var(--ink-4)', fontSize: 14 }}>×</button>}
                </div>
              )}
            </div>
          )}

          {/* Task list */}
          <div className="task-list-wrap">
            {editable && !adding && (
              <button className="add-task-button" onClick={() => setAdding(true)}>
                <Icon name="plus" size={15} />
                <span>Add a new task</span>
                <kbd>↵</kbd>
              </button>
            )}

            {adding && (
              <form className="add-task-form" onSubmit={addTask}>
                <span className="add-number">{String(tasks.length + 1).padStart(2, '0')}</span>
                <div className="add-fields">
                  <input autoFocus value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)}
                    placeholder="What are you dedicating time to?" maxLength={200} required />

                  {/* Quick presets */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 11.5, color: 'var(--ink-4)', fontWeight: 500 }}>Quick:</span>
                    {quickPresets.map((p) => (
                      <button key={p.label} type="button"
                        className={`quick-pill ${selectedPreset === p.label ? 'selected' : ''}`}
                        onClick={() => { setTaskHours(p.h); setTaskMins(p.m); setSelectedPreset(p.label); }}>
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <div className="add-task-bottom">
                    <div className="add-task-bottom-left">
                      <div className="duration-inputs">
                        <span className="duration-icon-wrap" title="Estimated duration">
                          <Icon name="clock" size={13} />
                        </span>
                        <div className="duration-field-group">
                          <input aria-label="Hours" type="number" min="0" max="24" value={taskHours}
                            onChange={(e) => { setTaskHours(e.target.value); setSelectedPreset(null); }} placeholder="0" />
                          <span className="duration-unit-label">hr</span>
                        </div>
                        <div className="duration-field-group">
                          <input aria-label="Minutes" type="number" min="0" max="59" value={taskMins}
                            onChange={(e) => { setTaskMins(e.target.value); setSelectedPreset(null); }} placeholder="0" />
                          <span className="duration-unit-label">min</span>
                        </div>
                      </div>
                    </div>
                    <div className="add-task-bottom-right">
                      <button type="button" className="subtle-button" onClick={() => { setAdding(false); setSelectedPreset(null); }}>Cancel</button>
                      <button className="primary-button small-primary" disabled={working}>{working ? 'Saving…' : 'Add task'}</button>
                    </div>
                  </div>
                </div>
              </form>
            )}

            {loading ? (
              <div className="loading-lines"><i /><i /><i /></div>
            ) : filteredTasks.length ? (
              <div className="task-list">
                {filteredTasks.map((task, i) => (
                  <TaskRow key={task.id} task={task} index={i} editable={editable} onUpdate={updateTask} onDelete={removeTask} />
                ))}
              </div>
            ) : (
              <div className="empty-plan">
                <div className="empty-icon"><Icon name="spark" size={20} /></div>
                <h3>{planData?.readOnly ? 'Quiet day' : 'Nothing here'}</h3>
                <p>{planData?.readOnly ? 'No tasks were logged on this date.' : search ? 'Try clearing your search.' : 'Add a task to get moving.'}</p>
              </div>
            )}

            <div className="plan-card-foot">
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Icon name="spark" size={13} /> Scope realistically. Quality over quantity.
              </span>
              <span>{tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}</span>
            </div>
          </div>
        </div>

        {/* Aside */}
        <aside className="planner-aside">
          <article className="aside-progress-card">
            <div className="eyebrow"><span className="eyebrow-dot" />Completion</div>
            <div className="progress-ring" style={{ '--progress': `${progressPercent}%` } as React.CSSProperties}>
              <div>
                <strong>{tasks.length ? progressPercent : '—'}<small>{tasks.length ? '%' : ''}</small></strong>
                <small>Score</small>
              </div>
            </div>

            {/* Horizontal progress bar with Supercar */}
            <div className="planner-prog-bar-container">
              <div className="planner-prog-bar-track">
                <div className="planner-prog-bar-fill" style={{ width: `${progressPercent}%` }} />
              </div>
              <TrackerSupercar
                progressPercent={progressPercent}
                alwaysOn={false}
                carTheme="black"
                label="Planner Racer"
                isDailyProgressBar={false}
              />
            </div>

            <h3>{tasks.length && progressPercent === 100 ? 'Day complete!' : 'Step by step.'}</h3>
            <p>{tasks.length ? `${completed} done${partial ? `, ${partial} partial` : ''} · ${fmtDuration(totalCompletedMinutes)} of ${fmtDuration(totalPlannedMinutes)} completed.` : 'Your score activates as you complete tasks.'}</p>
          </article>

          <article className="aside-tip-card">
            <span className="tip-icon"><Icon name="target" size={15} /></span>
            <div className="eyebrow">Habit design</div>
            <p>Schedule deliberate rest between blocks. High performers oscillate between deep focus and true recovery.</p>
          </article>

          <div className="date-boundary">
            <Icon name="clock" size={14} />
            <span>History: 10 days back.<br />Future: 6 days ahead.</span>
          </div>
        </aside>
      </div>
    </>
  );
}

/* ─── Task Row ───────────────────────────────────────────────────────────── */
function TaskRow({ task, index, editable, onUpdate, onDelete }: {
  task: Task; index: number; editable: boolean;
  onUpdate: (task: Task, updates: Record<string, unknown>) => void;
  onDelete: (task: Task) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [hours, setHours] = useState(task.estimated_minutes == null ? '' : String(Math.floor(task.estimated_minutes / 60)));
  const [minutes, setMinutes] = useState(task.estimated_minutes == null ? '' : String(task.estimated_minutes % 60));
  const [showProgress, setShowProgress] = useState(false);
  const [progress, setProgress] = useState(task.progress_percent || 50);
  const [durationError, setDurationError] = useState('');

  useEffect(() => {
    setTitle(task.title);
    setHours(task.estimated_minutes == null ? '' : String(Math.floor(task.estimated_minutes / 60)));
    setMinutes(task.estimated_minutes == null ? '' : String(task.estimated_minutes % 60));
  }, [task.title, task.estimated_minutes]);

  const saveEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const em = (Number(hours) || 0) * 60 + (Number(minutes) || 0);
    if (em < 1 || em > 1440) { setDurationError('1 min – 24 hours.'); return; }
    setDurationError('');
    onUpdate(task, { title: title.trim(), estimatedMinutes: em });
    setEditing(false);
  };

  const changeTag = (t: Task, status: TaskTag) => {
    if (status === 'partial') {
      setShowProgress(true);
      const curPct = t.progress_percent || 50;
      const est = t.estimated_minutes ?? 60;
      const act = Math.max(1, Math.round((est * curPct) / 100));
      onUpdate(t, { status: 'partial', progressPercent: curPct, progress_percent: curPct, actualMinutes: act, actual_minutes: act });
    } else {
      setShowProgress(false);
      onUpdate(t, { status });
    }
  };

  const partial = task.status === 'partial';

  return (
    <article className={`task-row ${task.status === 'completed' ? 'task-complete' : ''} ${partial ? 'task-partial' : ''}`}>
      <span className="task-index">{String(index + 1).padStart(2, '0')}</span>
      <div className="card-squircle-badge" style={{ width: 36, height: 36, borderRadius: 9 }}>
        <Icon name={task.status === 'completed' ? 'check' : 'spark'} size={14} />
      </div>
      <button
        type="button"
        className={`check-box ${task.status === 'completed' ? 'checked' : ''}`}
        aria-label={`Mark ${task.title} ${task.status === 'completed' ? 'incomplete' : 'complete'}`}
        aria-pressed={task.status === 'completed'}
        disabled={!editable}
        onClick={() => {
          const nextStatus = task.status === 'completed' ? 'not_completed' : 'completed';
          const nextPct = nextStatus === 'completed' ? 100 : 0;
          const act = nextStatus === 'completed' ? (task.actual_minutes ?? task.estimated_minutes ?? 30) : null;
          onUpdate(task, {
            status: nextStatus,
            progressPercent: nextPct,
            progress_percent: nextPct,
            actualMinutes: act,
            actual_minutes: act,
          });
        }}
      >
        <Icon name="check" size={11} />
      </button>

      <div className="task-content">
        {editing ? (
          <form onSubmit={saveEdit} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200}
              style={{ flex: 1, padding: '6px 10px', borderRadius: 'var(--r-sm)', border: '1.5px solid var(--accent)', background: 'var(--surface-2)', color: 'var(--ink)', fontSize: 14, outline: 'none' }} />
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <div className="duration-field-group">
                <input aria-label="Hours" type="number" min="0" max="24" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="0"
                  className="task-edit-duration-input" />
                <span className="duration-unit-label" style={{ fontSize: 11.5 }}>hr</span>
              </div>
              <div className="duration-field-group">
                <input aria-label="Minutes" type="number" min="0" max="59" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="0"
                  className="task-edit-duration-input" />
                <span className="duration-unit-label" style={{ fontSize: 11.5 }}>min</span>
              </div>
            </div>
            <button className="icon-button" title="Save"><Icon name="check" size={14} /></button>
            <button type="button" className="icon-button" onClick={() => setEditing(false)}><Icon name="close" size={14} /></button>
            {durationError && <small style={{ color: 'var(--red)', fontSize: 12 }}>{durationError}</small>}
          </form>
        ) : (
          <>
            <div className="task-title-row">
              <span className={`status-dot-indicator ${task.status}`} />
              <p>{task.title}</p>
            </div>
            {task.notes && <small>{task.notes}</small>}
            {partial && <div className="partial-track"><span style={{ width: `${task.progress_percent}%` }} /></div>}
          </>
        )}
      </div>

      <div className="task-meta">
        <span className="task-duration">
          <Icon name="clock" size={11} />
          {partial
            ? `${fmtDuration(task.actual_minutes ?? Math.round((task.estimated_minutes ?? 60) * ((task.progress_percent || 50) / 100)))} / ${fmtDuration(task.estimated_minutes ?? 0)}`
            : fmtDuration(task.actual_minutes ?? task.estimated_minutes ?? 0)}
        </span>
        {editable && partial && (
          <button
            type="button"
            className="partial-progress-chip-btn"
            onClick={() => setShowProgress(!showProgress)}
            title="Click to adjust partial % and study hours"
          >
            <span>{task.progress_percent || 50}%</span>
            <Icon name="edit" size={10} />
          </button>
        )}
      </div>

      <TaskStatusTag task={task} onChange={changeTag} compact disabled={!editable} />

      {editable && (
        <div className="task-tools">
          <button className="icon-button" aria-label="Edit task" onClick={() => setEditing(true)}><Icon name="edit" size={13} /></button>
          <button className="icon-button danger-icon" aria-label="Delete task" onClick={() => onDelete(task)}><Icon name="trash" size={13} /></button>
        </div>
      )}

      {showProgress && (
        <div className="partial-popover">
          <div className="partial-popover-header">
            <strong>Partial Study Progress</strong>
            <span className="partial-est-hint">Planned: {fmtDuration(task.estimated_minutes ?? 60)}</span>
          </div>

          {/* Quick Preset Buttons (25%, 50%, 75%, 90%) */}
          <div className="partial-quick-presets">
            {[25, 50, 75, 90].map((presetPct) => {
              const est = task.estimated_minutes ?? 60;
              const calcMins = Math.max(1, Math.round((est * presetPct) / 100));
              const isActive = (task.progress_percent || 50) === presetPct;
              return (
                <button
                  key={presetPct}
                  type="button"
                  className={`partial-preset-btn ${isActive ? 'active' : ''}`}
                  onClick={() => {
                    setProgress(presetPct);
                    onUpdate(task, {
                      status: 'partial',
                      progressPercent: presetPct,
                      progress_percent: presetPct,
                      actualMinutes: calcMins,
                      actual_minutes: calcMins,
                    });
                    setShowProgress(false);
                  }}
                  title={`Set to ${presetPct}% (${fmtDuration(calcMins)} added to total study hours)`}
                >
                  <span className="preset-pct">{presetPct}%</span>
                  <span className="preset-hrs">{fmtDuration(calcMins)}</span>
                </button>
              );
            })}
          </div>

          {/* Slider for custom percentage */}
          <div className="partial-slider-section">
            <div className="partial-slider-row">
              <input
                type="range"
                min="1"
                max="99"
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
              />
              <span className="partial-live-pct">{progress}%</span>
            </div>
            <div className="partial-calc-result">
              <span>Adds to study hours:</span>
              <strong>+{fmtDuration(Math.max(1, Math.round(((task.estimated_minutes ?? 60) * progress) / 100)))}</strong>
            </div>
          </div>

          <div className="partial-popover-actions">
            <button
              type="button"
              className="primary-button small-primary"
              onClick={() => {
                const est = task.estimated_minutes ?? 60;
                const calcMins = Math.max(1, Math.round((est * progress) / 100));
                onUpdate(task, {
                  status: 'partial',
                  progressPercent: progress,
                  progress_percent: progress,
                  actualMinutes: calcMins,
                  actual_minutes: calcMins,
                });
                setShowProgress(false);
              }}
            >
              Apply ({progress}%)
            </button>
            <button
              type="button"
              className="subtle-button"
              onClick={() => setShowProgress(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </article>
  );
}

const SOCIAL_PLATFORM_META: Record<string, { label: string; icon: IconName; color: string; border: string; bg: string }> = {
  codeforces: { label: 'Codeforces', icon: 'codeforces', color: '#38bdf8', border: 'rgba(56,189,248,0.3)',   bg: 'rgba(56,189,248,0.08)' },
  leetcode:   { label: 'LeetCode',   icon: 'leetcode',   color: '#ffa116', border: 'rgba(255,161,22,0.3)',   bg: 'rgba(255,161,22,0.08)' },
  codechef:   { label: 'CodeChef',   icon: 'codechef',   color: '#fbbf24', border: 'rgba(251,191,36,0.3)',   bg: 'rgba(251,191,36,0.08)' },
  atcoder:    { label: 'AtCoder',    icon: 'atcoder',    color: '#a78bfa', border: 'rgba(167,139,250,0.3)',  bg: 'rgba(167,139,250,0.08)' },
  github:     { label: 'GitHub',     icon: 'github',     color: '#f4f4f5', border: 'rgba(255,255,255,0.18)', bg: 'rgba(255,255,255,0.04)' },
  medium:     { label: 'Medium',     icon: 'medium',     color: '#34d399', border: 'rgba(52,211,153,0.3)',   bg: 'rgba(52,211,153,0.08)' },
  linkedin:   { label: 'LinkedIn',   icon: 'linkedin',   color: '#0a66c2', border: 'rgba(10,102,194,0.35)',  bg: 'rgba(10,102,194,0.08)' },
  x:          { label: 'X (Twitter)',icon: 'xTwitter',   color: '#e2e8f0', border: 'rgba(255,255,255,0.18)', bg: 'rgba(255,255,255,0.04)' },
  website:    { label: 'Website',    icon: 'globe',      color: '#c084fc', border: 'rgba(192,132,252,0.3)',  bg: 'rgba(192,132,252,0.08)' },
};

function normalizeSocialUrl(platform: string, input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
  const clean = trimmed.replace(/^@/, '');
  switch (platform) {
    case 'codeforces':
      return clean.includes('codeforces.com') ? `https://${clean}` : `https://codeforces.com/profile/${clean}`;
    case 'leetcode':
      return clean.includes('leetcode.com') ? `https://${clean}` : `https://leetcode.com/u/${clean}`;
    case 'codechef':
      return clean.includes('codechef.com') ? `https://${clean}` : `https://www.codechef.com/users/${clean}`;
    case 'atcoder':
      return clean.includes('atcoder.jp') ? `https://${clean}` : `https://atcoder.jp/users/${clean}`;
    case 'github':
      return clean.includes('github.com') ? `https://${clean}` : `https://github.com/${clean}`;
    case 'medium':
      return clean.includes('medium.com') ? `https://${clean}` : `https://medium.com/@${clean}`;
    case 'linkedin':
      return clean.includes('linkedin.com') ? `https://${clean}` : `https://linkedin.com/in/${clean}`;
    case 'x':
      return clean.includes('x.com') || clean.includes('twitter.com') ? `https://${clean}` : `https://x.com/${clean}`;
    case 'website':
      return `https://${clean}`;
    default:
      return `https://${clean}`;
  }
}

/* ─── Profile Page ───────────────────────────────────────────────────────── */
function ProfilePage({ data, loading, token, onRefresh, onMessage, onError, onSignOut }: {
  data: ProfileResponse | null; loading: boolean; token: string;
  onRefresh: () => void; onMessage: (m: string) => void; onError: (m: string) => void;
  onSignOut?: () => void;
}) {
  const profile = data?.profile;
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState({
    fullName: '', username: '', bio: '', profession: '', goal: '', goalTargetDate: '',
    socialLinks: {
      codeforces: '',
      leetcode: '',
      codechef: '',
      atcoder: '',
      github: '',
      medium: '',
      linkedin: '',
      x: '',
      website: '',
    },
  });

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');
    if (!currentPassword) {
      setPasswordError('Please enter your previous password.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }
    setPasswordLoading(true);
    try {
      await api('/api/auth/change-password', token, {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPasswordSuccess('Password changed successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onMessage('Password changed successfully.');
    } catch (err) {
      setPasswordError(err instanceof Error ? err.message : 'Could not change password.');
    } finally {
      setPasswordLoading(false);
    }
  };

  useEffect(() => {
    if (profile) {
      setValues({
        fullName: profile.full_name,
        username: profile.username,
        bio: profile.bio,
        profession: profile.profession,
        goal: profile.goal,
        goalTargetDate: profile.goal_target_date ?? '',
        socialLinks: {
          codeforces: profile.social_links?.codeforces ?? '',
          leetcode: profile.social_links?.leetcode ?? '',
          codechef: profile.social_links?.codechef ?? '',
          atcoder: profile.social_links?.atcoder ?? '',
          github: profile.social_links?.github ?? '',
          medium: profile.social_links?.medium ?? '',
          linkedin: profile.social_links?.linkedin ?? '',
          x: profile.social_links?.x ?? '',
          website: profile.social_links?.website ?? '',
        },
      });
    }
  }, [profile]);

  const saveProfile = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    onError('');
    const socialLinks = Object.fromEntries(
      Object.entries(values.socialLinks)
        .map(([k, v]) => [k, normalizeSocialUrl(k, v)])
        .filter(([, v]) => v.length > 0)
    );
    try {
      await api('/api/profiles/me', token, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: values.fullName,
          username: values.username,
          profession: values.profession,
          bio: values.bio,
          socialLinks,
        }),
      });
      setEditing(false);
      onMessage('Profile information and links updated.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save profile.');
    }
  };

  const saveGoal = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    onError('');
    try {
      await api('/api/profiles/me', token, {
        method: 'PATCH',
        body: JSON.stringify({
          goal: values.goal,
          goalTargetDate: values.goalTargetDate || null,
        }),
      });
      onMessage('Primary goal updated.');
      onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not save goal.');
    }
  };

  const totalHours = data?.stats.totalCompletedHours ?? 0;
  const heatmap = data?.stats.heatmap ?? [];
  const recentActivity = heatmap.slice(-30);
  const activeDaysInMonth = recentActivity.filter((d) => d.activeTasks > 0).length;
  const recentHours = Math.round((recentActivity.reduce((s, d) => s + d.completedMinutes, 0) / 60) * 10) / 10;

  // Heatmap scroll ref to ensure current month & today's progress are visible by default
  const heatmapScrollRef = useRef<HTMLDivElement>(null);
  const [fitWholeYear, setFitWholeYear] = useState(() => {
    return localStorage.getItem('selftrackr_heatmap_fit') === 'true';
  });

  const toggleFitWholeYear = () => {
    setFitWholeYear((prev) => {
      const next = !prev;
      localStorage.setItem('selftrackr_heatmap_fit', String(next));
      return next;
    });
  };

  // ── LeetCode Heatmap: Rolling 365 Days Grouped by Month Clusters ──
  interface HeatMonthGroup {
    key: string;
    year: number;
    month: number;
    label: string;
    weeks: (HeatDay | null)[][];
  }

  const { totalTasksInYear, totalHoursInYear, activeDaysInYear, maxStreak } = useMemo(() => {
    let tasks = 0;
    let mins = 0;
    let activeDays = 0;
    let maxS = 0;
    let curS = 0;

    for (const d of heatmap) {
      tasks += d.activeTasks;
      mins += d.completedMinutes;
      if (d.activeTasks > 0 || d.completedMinutes > 0) {
        activeDays++;
        curS++;
        if (curS > maxS) maxS = curS;
      } else {
        curS = 0;
      }
    }

    return {
      totalTasksInYear: tasks,
      totalHoursInYear: Math.round((mins / 60) * 10) / 10,
      activeDaysInYear: activeDays,
      maxStreak: maxS,
    };
  }, [heatmap]);

  const leetCodeMonthGroups = useMemo<HeatMonthGroup[]>(() => {
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const heatMap = new Map<string, HeatDay>();
    for (const d of heatmap) {
      heatMap.set(d.date, d);
    }

    // Rolling 365-day window ending today
    const today = new Date();
    today.setHours(12, 0, 0, 0);

    const daysList: HeatDay[] = [];
    for (let i = 364; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const ds = `${y}-${m}-${day}`;
      daysList.push(
        heatMap.get(ds) ?? {
          date: ds,
          activeTasks: 0,
          completedMinutes: 0,
          highProductivity: false,
        },
      );
    }

    // Group days into distinct month clusters with Sunday-Saturday 7-row columns
    const groups: HeatMonthGroup[] = [];
    let curGroup: HeatMonthGroup | null = null;

    for (const d of daysList) {
      const [yStr, mStr, dStr] = d.date.split('-');
      const year = parseInt(yStr, 10);
      const month = parseInt(mStr, 10) - 1;
      const dayNum = parseInt(dStr, 10);
      const localDate = new Date(year, month, dayNum);
      const dow = localDate.getDay(); // 0 = Sun .. 6 = Sat
      const key = `${year}-${month}`;

      if (!curGroup || curGroup.key !== key) {
        curGroup = {
          key,
          year,
          month,
          label: monthNames[month],
          weeks: [],
        };
        groups.push(curGroup);
      }

      if (curGroup.weeks.length === 0) {
        curGroup.weeks.push(new Array<HeatDay | null>(7).fill(null));
      } else if (dow === 0) {
        curGroup.weeks.push(new Array<HeatDay | null>(7).fill(null));
      }

      const curWeek = curGroup.weeks[curGroup.weeks.length - 1];
      curWeek[dow] = d;
    }

    return groups;
  }, [heatmap]);

  useEffect(() => {
    // When month groups load, scroll to the end (current month / today) so recent progress is visible immediately
    if (heatmapScrollRef.current && !fitWholeYear) {
      const el = heatmapScrollRef.current;
      requestAnimationFrame(() => {
        el.scrollLeft = el.scrollWidth;
      });
    }
  }, [leetCodeMonthGroups, fitWholeYear]);

  const heatLevel = (d: HeatDay | null) => {
    if (!d || (d.activeTasks === 0 && d.completedMinutes === 0)) return 0;
    const hours = d.completedMinutes / 60;
    if (hours >= 10 || d.highProductivity) return 5;
    if (hours >= 7) return 4;
    if (hours >= 4) return 3;
    if (hours >= 2) return 2;
    return 1;
  };

  const formatHeatTooltip = (day: HeatDay) => {
    const [y, m, d] = day.date.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    const dateText = dt.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const isFire = day.completedMinutes >= 600 || day.highProductivity;
    const hoursFormatted = Math.round((day.completedMinutes / 60) * 10) / 10;
    if (day.activeTasks === 0 && day.completedMinutes === 0) {
      return `${dateText}: No activity logged`;
    }
    return `${dateText}: ${day.activeTasks} task${day.activeTasks !== 1 ? 's' : ''}, ${hoursFormatted} h${
      isFire ? ' 🔥 Legendary 10h+ Fire Day!' : ''
    }`;
  };

  return (
    <>
      <div className="page-header">
        <div className="page-header-left">
          <div className="eyebrow"><span className="eyebrow-dot" />Discipline Record</div>
          <h1 className="page-title">Your Journey<span>.</span></h1>
          <p className="page-subtitle">Every logged hour and streak day proves your consistency.</p>
        </div>
        {!editing && (
          <button className="primary-button" onClick={() => setEditing(true)}>
            <Icon name="edit" size={14} /> Edit Profile
          </button>
        )}
      </div>

      {loading && !data ? (
        <div className="loading-lines"><i /><i /><i /></div>
      ) : (
        <>
          {/* Profile hero */}
          <section className="profile-hero">
            <div className="profile-identity">
              <div className="avatar avatar-large">{initials(profile?.full_name ?? 'S')}</div>
              <div>
                <div className="eyebrow" style={{ marginBottom: 6 }}><span className="eyebrow-dot" />User Profile</div>
                <h2>{profile?.full_name}</h2>
                <span className="profile-handle">@{profile?.username}{profile?.profession ? ` · ${profile.profession}` : ''}</span>
                <p style={{ marginTop: 6 }}>{profile?.bio || 'Building discipline day by day.'}</p>
              </div>
            </div>
            <div className="profile-stats">
              <div className="profile-stat">
                <span className="profile-stat-icon"><Icon name="clock" size={16} /></span>
                <strong>{totalHours} <small>h</small></strong>
                <span>hours logged</span>
              </div>
              <div className="profile-stat">
                <span className="profile-stat-icon flame"><Icon name="flame" size={16} /></span>
                <strong>{data?.stats.currentStreak ?? 0} <small>days</small></strong>
                <span>current streak</span>
              </div>
            </div>
          </section>

          {/* 3 Separate Modular Cards when Editing */}
          {editing && (
            <div className="profile-edit-stack">
              {/* Card 1: Edit Profile Details */}
              <section className="profile-modular-card">
                <div className="modular-card-header">
                  <div className="modular-card-title-group">
                    <span className="card-squircle-badge"><Icon name="edit" size={16} /></span>
                    <div>
                      <div className="eyebrow" style={{ marginBottom: 2 }}><span className="eyebrow-dot" />IDENTITY</div>
                      <h3>Edit Personal Information</h3>
                    </div>
                  </div>
                  <button type="button" className="icon-button" aria-label="Close" onClick={() => setEditing(false)}><Icon name="close" size={16} /></button>
                </div>
                <div className="profile-form-grid">
                  <label className="field-label">Full name<input required maxLength={100} value={values.fullName} onChange={(e) => setValues({ ...values, fullName: e.target.value })} /></label>
                  <label className="field-label">Username<input required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" value={values.username} onChange={(e) => setValues({ ...values, username: e.target.value })} /></label>
                  <label className="field-label">Profession<input maxLength={100} placeholder="e.g. Software Engineer / Competitive Programmer" value={values.profession} onChange={(e) => setValues({ ...values, profession: e.target.value })} /></label>
                  <label className="field-label">Bio<input maxLength={500} placeholder="What drives you" value={values.bio} onChange={(e) => setValues({ ...values, bio: e.target.value })} /></label>

                  {/* Section 1: Competitive Programming & Developer Profiles */}
                  <div className="profile-form-divider">
                    <span className="divider-tag"><Icon name="spark" size={12} /> Competitive Programming & Developer Profiles</span>
                  </div>

                  <label className="field-label">
                    <span className="field-label-text"><Icon name="codeforces" size={13} /> Codeforces</span>
                    <input
                      type="text"
                      placeholder="handle or https://codeforces.com/profile/..."
                      value={values.socialLinks.codeforces}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, codeforces: e.target.value } })}
                    />
                  </label>

                  <label className="field-label">
                    <span className="field-label-text"><Icon name="leetcode" size={13} /> LeetCode</span>
                    <input
                      type="text"
                      placeholder="username or https://leetcode.com/u/..."
                      value={values.socialLinks.leetcode}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, leetcode: e.target.value } })}
                    />
                  </label>

                  <label className="field-label">
                    <span className="field-label-text"><Icon name="codechef" size={13} /> CodeChef</span>
                    <input
                      type="text"
                      placeholder="handle or https://codechef.com/users/..."
                      value={values.socialLinks.codechef}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, codechef: e.target.value } })}
                    />
                  </label>

                  <label className="field-label">
                    <span className="field-label-text"><Icon name="atcoder" size={13} /> AtCoder</span>
                    <input
                      type="text"
                      placeholder="handle or https://atcoder.jp/users/..."
                      value={values.socialLinks.atcoder}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, atcoder: e.target.value } })}
                    />
                  </label>

                  <label className="field-label field-wide">
                    <span className="field-label-text"><Icon name="github" size={13} /> GitHub</span>
                    <input
                      type="text"
                      placeholder="username or https://github.com/..."
                      value={values.socialLinks.github}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, github: e.target.value } })}
                    />
                  </label>

                  {/* Section 2: Professional, Writing & Social Networks */}
                  <div className="profile-form-divider">
                    <span className="divider-tag"><Icon name="user" size={12} /> Professional, Writing & Social Networks</span>
                  </div>

                  <label className="field-label">
                    <span className="field-label-text"><Icon name="linkedin" size={13} /> LinkedIn</span>
                    <input
                      type="text"
                      placeholder="username or https://linkedin.com/in/..."
                      value={values.socialLinks.linkedin}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, linkedin: e.target.value } })}
                    />
                  </label>

                  <label className="field-label">
                    <span className="field-label-text"><Icon name="xTwitter" size={13} /> X (Twitter)</span>
                    <input
                      type="text"
                      placeholder="username or https://x.com/..."
                      value={values.socialLinks.x}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, x: e.target.value } })}
                    />
                  </label>

                  <label className="field-label">
                    <span className="field-label-text"><Icon name="medium" size={13} /> Medium</span>
                    <input
                      type="text"
                      placeholder="@username or https://medium.com/@..."
                      value={values.socialLinks.medium}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, medium: e.target.value } })}
                    />
                  </label>

                  <label className="field-label field-wide">
                    <span className="field-label-text"><Icon name="globe" size={13} /> Website / Portfolio</span>
                    <input
                      type="text"
                      placeholder="https://yoursite.com"
                      value={values.socialLinks.website}
                      onChange={(e) => setValues({ ...values, socialLinks: { ...values.socialLinks, website: e.target.value } })}
                    />
                  </label>
                </div>
                <div className="modular-card-actions">
                  <button type="button" className="subtle-button" onClick={() => setEditing(false)}>Cancel</button>
                  <button type="button" className="primary-button" onClick={saveProfile}>
                    <Icon name="check" size={14} /> Save Profile
                  </button>
                </div>
              </section>

              {/* Card 2: Primary Goal & Deadline */}
              <section className="profile-modular-card">
                <div className="modular-card-header">
                  <div className="modular-card-title-group">
                    <span className="card-squircle-badge"><Icon name="target" size={16} /></span>
                    <div>
                      <div className="eyebrow" style={{ marginBottom: 2 }}><span className="eyebrow-dot" />TARGET</div>
                      <h3>Primary Goal & Deadline</h3>
                    </div>
                  </div>
                </div>
                <p className="profile-card-subtext">
                  Set your overarching ambition and milestone deadline to anchor daily focus.
                </p>
                <div className="profile-form-grid" style={{ marginTop: 8 }}>
                  <label className="field-label field-wide">
                    Primary Goal
                    <input
                      maxLength={500}
                      placeholder="e.g. Launch AI SaaS platform to 1,000 active users"
                      value={values.goal}
                      onChange={(e) => setValues({ ...values, goal: e.target.value })}
                    />
                  </label>
                  <label className="field-label">
                    Milestone Target Date
                    <input
                      type="date"
                      value={values.goalTargetDate}
                      onChange={(e) => setValues({ ...values, goalTargetDate: e.target.value })}
                    />
                  </label>
                </div>
                <div className="modular-card-actions">
                  <button type="button" className="primary-button" onClick={saveGoal}>
                    <Icon name="check" size={14} /> Update Goal
                  </button>
                </div>
              </section>

              {/* Card 3: Change Password */}
              <section className="profile-modular-card">
                <div className="modular-card-header">
                  <div className="modular-card-title-group">
                    <span className="card-squircle-badge"><Icon name="lock" size={16} /></span>
                    <div>
                      <div className="eyebrow" style={{ marginBottom: 2 }}><span className="eyebrow-dot" />SECURITY</div>
                      <h3>Change Password</h3>
                    </div>
                  </div>
                </div>
                {passwordError && <div className="auth-alert error" style={{ margin: '10px 0' }}>{passwordError}</div>}
                {passwordSuccess && <div className="auth-alert success" style={{ margin: '10px 0' }}>{passwordSuccess}</div>}
                <div className="password-grid" style={{ marginTop: 8 }}>
                  <label className="field-label">
                    Previous Password *
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Your current password"
                      autoComplete="current-password"
                    />
                  </label>
                  <label className="field-label">
                    New Password (min 8 chars) *
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New secure password"
                      minLength={8}
                      autoComplete="new-password"
                    />
                  </label>
                  <label className="field-label">
                    Confirm New Password *
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      minLength={8}
                      autoComplete="new-password"
                    />
                  </label>
                </div>
                <div className="modular-card-actions">
                  <button
                    type="button"
                    className="primary-button"
                    onClick={handleChangePassword}
                    disabled={passwordLoading || !currentPassword || !newPassword || !confirmPassword}
                  >
                    <Icon name="check" size={14} />
                    {passwordLoading ? 'Updating Password...' : 'Update Password'}
                  </button>
                </div>
              </section>
            </div>
          )}

          {/* Goal card */}
          <section className="goal-card">
            <div className="goal-icon"><Icon name="target" size={20} /></div>
            <div className="goal-copy">
              <div className="eyebrow" style={{ marginBottom: 6 }}><span className="eyebrow-dot" />PRIMARY GOAL</div>
              <h3>{profile?.goal || 'Set a bold goal to anchor your daily focus.'}</h3>
              <p>
                {profile?.goal_target_date && data?.stats.goalDaysRemaining != null
                  ? data.stats.goalDaysRemaining >= 0
                    ? `${data.stats.goalDaysRemaining} days remaining · Target: ${dateLabel(profile.goal_target_date, { month: 'long', day: 'numeric', year: 'numeric' })}`
                    : `Deadline passed — ${dateLabel(profile.goal_target_date, { month: 'long', day: 'numeric' })}`
                  : 'Define a specific milestone date to activate your countdown.'}
              </p>
            </div>
          </section>

          {/* LeetCode-style Consistency Heatmap — 1 Year Segmented by Months */}
          <section className="lc-heatmap-card">
            <div className="lc-heatmap-header">
              <div className="lc-header-left">
                <span className="lc-submissions-count">{totalTasksInYear.toLocaleString()}</span>
                <span className="lc-submissions-text">tasks completed in the past one year</span>
                <span
                  className="lc-info-icon"
                  title={`${totalTasksInYear} tasks completed and ${totalHoursInYear} hours logged across your daily plans in the last 365 days.`}
                >
                  ⓘ
                </span>
              </div>

              <div className="lc-header-right">
                <button
                  type="button"
                  className={`lc-view-mode-btn ${fitWholeYear ? 'active' : ''}`}
                  onClick={toggleFitWholeYear}
                  title={fitWholeYear ? 'Switch to detailed scroll view' : 'Fit entire 1 year in card with no sliders'}
                  aria-pressed={fitWholeYear}
                >
                  <Icon name="spark" size={11} />
                  <span>{fitWholeYear ? 'Full Year Fit' : 'Fit Whole Year'}</span>
                </button>
                <div className="lc-stat-item">
                  <span className="lc-stat-label">Total active days:</span>
                  <span className="lc-stat-val">{activeDaysInYear}</span>
                </div>
                <div className="lc-stat-item">
                  <span className="lc-stat-label">Max streak:</span>
                  <span className="lc-stat-val">{maxStreak}</span>
                </div>
              </div>
            </div>

            <div
              className={`lc-heatmap-scroll ${fitWholeYear ? 'lc-heatmap-scroll-fit' : ''}`}
              ref={heatmapScrollRef}
            >
              <div className={`lc-heatmap-months-container ${fitWholeYear ? 'lc-heatmap-months-fit' : ''}`}>
                {leetCodeMonthGroups.map((mg) => (
                  <div className="lc-month-group" key={mg.key}>
                    <div className="lc-month-weeks">
                      {mg.weeks.map((week, wi) => (
                        <div className="lc-week-col" key={wi}>
                          {week.map((day, di) => {
                            if (!day) {
                              return <div key={di} className="lc-heat-cell lc-heat-blank" />;
                            }
                            const isFire = day.completedMinutes >= 600 || day.highProductivity;
                            const lvl = isFire ? 5 : heatLevel(day);
                            const tip = formatHeatTooltip(day);

                            return (
                              <div
                                key={di}
                                className={`lc-heat-cell heat-${lvl}${isFire ? ' heat-fire heat-cell-fire' : ''}`}
                                title={tip}
                                aria-label={tip}
                              >
                                {isFire && (
                                  <span className="cell-flame" title="10+ hours fire day">
                                    <PixelHeatFlame delay={(di * 0.23 + wi * 0.17) % 1.2} />
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                    <div className="lc-month-label">{mg.weeks.length >= 2 ? mg.label : ''}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="lc-heatmap-footer">
              <span className="lc-footer-info">
                {totalHoursInYear} h total logged across {activeDaysInYear} active days
              </span>
              <div className="heatmap-legend">
                <span>0 h</span>
                <i className="lc-heat-legend-cell heat-0" title="0 h" />
                <i className="lc-heat-legend-cell heat-1" title="1–2 h" />
                <i className="lc-heat-legend-cell heat-2" title="2–4 h" />
                <i className="lc-heat-legend-cell heat-3" title="4–7 h" />
                <i className="lc-heat-legend-cell heat-4" title="7–10 h" />
                <i className="legend-fire" title="≥ 10 h Fire Day"><PixelHeatFlame isLegend /></i>
                <span>≥ 10 h</span>
              </div>
            </div>
          </section>

          {/* Bottom grid */}
          <div className="profile-bottom-grid">
            <div className="activity-summary-card">
              <div className="eyebrow" style={{ marginBottom: 6 }}><span className="eyebrow-dot" />Last 30 Days</div>
              <h3>Monthly Summary</h3>
              <p>Your recent consistency at a glance.</p>
              <div className="activity-summary-stats">
                <div>
                  <strong>{activeDaysInMonth} <small>days</small></strong>
                  <span>active days</span>
                </div>
                <div>
                  <strong>{recentHours} <small>h</small></strong>
                  <span>deep work hours</span>
                </div>
              </div>
            </div>

            <div className="social-card">
              <div className="eyebrow" style={{ marginBottom: 6 }}><span className="eyebrow-dot" />Links</div>
              <h3>Social & Portfolio</h3>
              <p>Share your journey and connect.</p>
              {Object.entries(profile?.social_links ?? {}).filter(([, v]) => v).length > 0 ? (
                <div className="social-links">
                  {Object.entries(profile!.social_links).filter(([, v]) => v).map(([key, url]) => {
                    const meta = SOCIAL_PLATFORM_META[key.toLowerCase()] ?? {
                      label: key.charAt(0).toUpperCase() + key.slice(1),
                      icon: 'external' as IconName,
                      color: 'var(--ink)',
                      border: 'var(--border)',
                      bg: 'var(--surface-2)',
                    };
                    return (
                      <a
                        key={key}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="social-platform-pill"
                        style={{
                          '--pill-color': meta.color,
                          '--pill-border': meta.border,
                          '--pill-bg': meta.bg,
                        } as React.CSSProperties}
                        title={`Open ${meta.label}: ${url}`}
                      >
                        <Icon name={meta.icon} size={14} />
                        <span>{meta.label}</span>
                      </a>
                    );
                  })}
                </div>
              ) : (
                <p style={{ marginTop: 12, color: 'var(--ink-4)', fontSize: 13 }}>
                  No links added yet. Edit your profile to add social links.
                </p>
              )}
            </div>
          </div>

          {/* Separate Card to Change Password */}
          {!editing && (
            <section className="profile-modular-card" style={{ marginTop: 20 }}>
              <div className="modular-card-header">
                <div className="modular-card-title-group">
                  <span className="card-squircle-badge"><Icon name="lock" size={16} /></span>
                  <div>
                    <div className="eyebrow" style={{ marginBottom: 2 }}><span className="eyebrow-dot" />SECURITY</div>
                    <h3>Change Password</h3>
                  </div>
                </div>
              </div>
              <p className="profile-card-subtext">
                Update your login credentials using your previous password.
              </p>
              {passwordError && <div className="auth-alert error" style={{ margin: '10px 0' }}>{passwordError}</div>}
              {passwordSuccess && <div className="auth-alert success" style={{ margin: '10px 0' }}>{passwordSuccess}</div>}
              <div className="password-grid" style={{ marginTop: 8 }}>
                <label className="field-label">
                  Previous Password *
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Your current password"
                    autoComplete="current-password"
                  />
                </label>
                <label className="field-label">
                  New Password (min 8 chars) *
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New secure password"
                    minLength={8}
                    autoComplete="new-password"
                  />
                </label>
                <label className="field-label">
                  Confirm New Password *
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password"
                    minLength={8}
                    autoComplete="new-password"
                  />
                </label>
              </div>
              <div className="modular-card-actions">
                <button
                  type="button"
                  className="primary-button"
                  onClick={handleChangePassword}
                  disabled={passwordLoading || !currentPassword || !newPassword || !confirmPassword}
                >
                  <Icon name="check" size={14} />
                  {passwordLoading ? 'Updating Password...' : 'Update Password'}
                </button>
              </div>
            </section>
          )}

          {/* Simple Clean Sign Out Button at very bottom */}
          {onSignOut && (
            <div className="profile-signout-row">
              <button
                type="button"
                className="profile-signout-minimal-btn"
                onClick={onSignOut}
                title="Sign out of your account"
              >
                <Icon name="logout" size={15} />
                <span>Sign Out</span>
              </button>
            </div>
          )}
        </>
      )}
    </>
  );
}

export default App;
