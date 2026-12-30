import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Calendar,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  Smartphone,
  Users,
  Sparkles,
  Activity,
} from 'lucide-react';
import { getApiUrl } from '../config';

type AuthMode = 'loading' | 'env' | 'setup' | 'claimed';

interface TrackedUserRow {
  id: string;
  firstOpen: string;
  lastOpen: string;
  openCount: number;
  phoneModel: string;
  appVersion: string;
  city: string;
  country: string;
}

interface StatsResponse {
  ok: boolean;
  storageMode: 'kv' | 'memory';
  totalUsers: number;
  newUsersToday: number;
  activeToday: number;
  updatedAt: string;
  users: TrackedUserRow[];
}

interface AdminStatsScreenProps {
  onBackToApp: () => void;
}

function formatDate(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  return new Date(ts).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCity(city: string, country: string): string {
  if (!city || city === 'Unknown') {
    return country ? country : 'Unknown';
  }
  return country ? `${city}, ${country}` : city;
}

export function AdminStatsScreen({ onBackToApp }: AdminStatsScreenProps) {
  const [authMode, setAuthMode] = useState<AuthMode>('loading');
  // Session Bearer token lives strictly in React memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [stats, setStats] = useState<StatsResponse | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [filter, setFilter] = useState('');

  const apiEndpoint = useMemo(() => getApiUrl('/api/admin-stats'), []);

  useEffect(() => {
    let active = true;
    fetch(apiEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ action: 'status' }),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('status failed'))))
      .then((data: { mode?: string }) => {
        if (!active) return;
        if (data.mode === 'env' || data.mode === 'setup' || data.mode === 'claimed') {
          setAuthMode(data.mode);
        } else {
          setAuthMode('env');
        }
      })
      .catch(() => {
        if (active) setAuthMode('env');
      });
    return () => {
      active = false;
    };
  }, [apiEndpoint]);

  const fetchStats = useCallback(
    async (bearer: string) => {
      setLoadingStats(true);
      setStatsError(null);
      try {
        const res = await fetch(apiEndpoint, {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${bearer}`,
            Accept: 'application/json',
          },
          cache: 'no-store',
        });

        if (res.status === 401) {
          setToken(null);
          setStats(null);
          setAuthError('Session expired. Please sign in again.');
          return;
        }

        const data = (await res.json()) as StatsResponse & { error?: string };
        if (!res.ok || !data.ok) {
          setStatsError(data.error || 'Could not load stats.');
          return;
        }
        setStats(data);
      } catch {
        setStatsError('Network error while loading stats.');
      } finally {
        setLoadingStats(false);
      }
    },
    [apiEndpoint]
  );

  useEffect(() => {
    if (token) {
      void fetchStats(token);
    }
  }, [token, fetchStats]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    const isSetup = authMode === 'setup';
    if (!password) {
      setAuthError('Enter a password to continue.');
      return;
    }
    if (isSetup) {
      if (password.trim().length < 6) {
        setAuthError('Use at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch(apiEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          action: isSetup ? 'setup' : 'login',
          password,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        mode?: AuthMode;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.token) {
        setAuthError(data.error || 'Incorrect password.');
        return;
      }
      setPassword('');
      setConfirmPassword('');
      if (data.mode) setAuthMode(data.mode);
      setToken(data.token);
    } catch {
      setAuthError('Unable to reach server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    setToken(null);
    setStats(null);
    setFilter('');
    setAuthError(null);
  };

  const filteredUsers = useMemo(() => {
    if (!stats) return [];
    const q = filter.trim().toLowerCase();
    if (!q) return stats.users;
    return stats.users.filter(
      (u) =>
        u.phoneModel.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q) ||
        u.country.toLowerCase().includes(q) ||
        u.appVersion.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
    );
  }, [stats, filter]);

  return (
    <div
      className="min-h-screen w-full px-4 py-8 text-slate-100"
      style={{
        background:
          'radial-gradient(circle at 18% 12%, rgba(34,211,238,0.16), transparent 40%), radial-gradient(circle at 85% 20%, rgba(168,85,247,0.16), transparent 42%), #050b14',
      }}
    >
      <div className="mx-auto w-full max-w-4xl">
        {/* Top bar */}
        <div className="mb-6 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/14 active:scale-95"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to EchoGlass</span>
          </button>
          {token && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => token && void fetchStats(token)}
                disabled={loadingStats}
                className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-400/12 px-3.5 py-2 text-xs font-semibold text-cyan-200 transition hover:bg-cyan-400/20 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/14"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Lock</span>
              </button>
            </div>
          )}
        </div>

        {/* Auth gate */}
        {!token ? (
          <div className="mx-auto mt-10 max-w-sm rounded-3xl border border-white/14 bg-white/[0.06] p-6 shadow-2xl backdrop-blur-2xl">
            <div className="mb-5 flex flex-col items-center text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-cyan-400/35 bg-cyan-400/15 text-cyan-300">
                <Lock className="h-5 w-5" />
              </div>
              <h1 className="font-display text-lg font-bold tracking-tight text-white">
                {authMode === 'setup' ? 'Set Admin Password' : 'Admin Stats'}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                {authMode === 'setup'
                  ? 'ADMIN_PASSWORD is not set yet. Choose a temporary password for this preview, or set ADMIN_PASSWORD in Vercel Environment Variables.'
                  : 'Enter your admin password to view anonymous install stats.'}
              </p>
            </div>

            {authMode === 'loading' ? (
              <div className="py-6 text-center text-xs text-slate-400">Checking access...</div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authMode === 'setup' ? 'Create password (min 6 chars)' : 'Admin password'}
                    autoComplete={authMode === 'setup' ? 'new-password' : 'current-password'}
                    className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {authMode === 'setup' && (
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm password"
                    autoComplete="new-password"
                    className="w-full rounded-2xl border border-white/15 bg-black/35 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400/60 focus:outline-none"
                  />
                )}

                {authError && (
                  <p className="rounded-xl border border-rose-500/30 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-400 py-3 text-sm font-bold text-slate-950 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-60"
                >
                  {submitting
                    ? 'Verifying...'
                    : authMode === 'setup'
                    ? 'Save & Open Stats'
                    : 'Unlock Dashboard'}
                </button>
              </form>
            )}
          </div>
        ) : (
          /* Authenticated Stats Dashboard */
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                  Install Overview
                </h1>
                <p className="mt-0.5 text-xs text-slate-400">
                  Anonymous device counts only — no names, phone numbers, contacts, or location permissions.
                </p>
              </div>
              {stats && (
                <span className="rounded-full border border-white/12 bg-white/6 px-3 py-1 text-[11px] font-medium text-slate-300">
                  {stats.storageMode === 'kv'
                    ? 'Persistent Cloud KV'
                    : 'Memory & Log Mode (add KV env vars for persistence)'}
                </span>
              )}
            </div>

            {statsError && (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-500/12 px-4 py-3 text-xs text-rose-200">
                {statsError}
              </div>
            )}

            {/* KPI Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-3xl border border-white/12 bg-white/[0.06] p-5 backdrop-blur-xl">
                <div className="flex items-center justify-between text-cyan-300">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Total Users
                  </span>
                  <Users className="h-4 w-4" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-white">
                  {stats ? stats.totalUsers.toLocaleString() : '—'}
                </p>
              </div>

              <div className="rounded-3xl border border-white/12 bg-white/[0.06] p-5 backdrop-blur-xl">
                <div className="flex items-center justify-between text-emerald-300">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    New Today
                  </span>
                  <Sparkles className="h-4 w-4" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-white">
                  {stats ? stats.newUsersToday.toLocaleString() : '—'}
                </p>
              </div>

              <div className="rounded-3xl border border-white/12 bg-white/[0.06] p-5 backdrop-blur-xl">
                <div className="flex items-center justify-between text-violet-300">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Active Today
                  </span>
                  <Activity className="h-4 w-4" />
                </div>
                <p className="mt-2 font-display text-3xl font-bold text-white">
                  {stats ? stats.activeToday.toLocaleString() : '—'}
                </p>
              </div>
            </div>

            {/* Installs list */}
            <div className="overflow-hidden rounded-3xl border border-white/12 bg-white/[0.05] backdrop-blur-xl">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-4">
                <div>
                  <h2 className="text-sm font-semibold text-white">Recent Installs</h2>
                  <p className="text-[11px] text-slate-400">
                    {filteredUsers.length} shown
                    {stats?.updatedAt ? ` · Updated ${formatDate(stats.updatedAt)}` : ''}
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    placeholder="Filter model, city, version..."
                    className="w-full rounded-full border border-white/14 bg-black/30 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400/50 focus:outline-none"
                  />
                </div>
              </div>

              {loadingStats && !stats ? (
                <div className="p-8 text-center text-xs text-slate-400">Loading install stats...</div>
              ) : filteredUsers.length === 0 ? (
                <div className="p-10 text-center text-xs text-slate-400">
                  {stats && stats.totalUsers === 0
                    ? 'No installs recorded yet. Open EchoGlass to send the first anonymous ping.'
                    : 'No matching entries found.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-white/10 text-[10.5px] uppercase tracking-wider text-slate-400">
                        <th className="px-4 py-3 font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar className="h-3 w-3" /> Date
                          </span>
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <Smartphone className="h-3 w-3" /> Phone Model
                          </span>
                        </th>
                        <th className="px-4 py-3 font-semibold">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="h-3 w-3" /> City
                          </span>
                        </th>
                        <th className="px-4 py-3 font-semibold">Version</th>
                        <th className="px-4 py-3 text-right font-semibold">Opens</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.07]">
                      {filteredUsers.map((row) => (
                        <tr key={row.id} className="transition hover:bg-white/[0.04]">
                          <td className="whitespace-nowrap px-4 py-3 text-slate-200">
                            <div>{formatDate(row.firstOpen)}</div>
                            <div className="text-[10px] text-slate-500">{row.id}</div>
                          </td>
                          <td className="px-4 py-3 font-medium text-white">{row.phoneModel}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-300">
                            {formatCity(row.city, row.country)}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-slate-400">
                            v{row.appVersion}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-cyan-300">
                            {row.openCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
