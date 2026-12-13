'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '../../../components/Navbar';
import { useToast, queueToast } from '../../../components/ui/ToastProvider';

function formatDateTime(dateStr) {
  if (!dateStr) return 'Unknown';
  return new Date(dateStr).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getSessionBadge(session) {
  if (session.isCurrent) {
    return {
      label: 'CURRENT',
      classes: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300',
    };
  }
  if (!session.isActive || session.logoutAt) {
    return {
      label: 'SIGNED OUT',
      classes: 'bg-zinc-800 border-white/10 text-zinc-400',
    };
  }
  if (session.expiresAt && new Date(session.expiresAt) < new Date()) {
    return {
      label: 'EXPIRED',
      classes: 'bg-zinc-800 border-white/10 text-zinc-400',
    };
  }
  return {
    label: 'ACTIVE',
    classes: 'bg-sky-500/15 border-sky-500/30 text-sky-300',
  };
}

export default function ManageSessionsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [token, setToken] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [recentHistory, setRecentHistory] = useState([]);
  const [alertsEnabled, setAlertsEnabled] = useState(true);
  const [updatingAlerts, setUpdatingAlerts] = useState(false);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [revokingAll, setRevokingAll] = useState(false);
  const [statusBanner, setStatusBanner] = useState({ type: '', text: '' });

  // Change Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  const notifyStatus = useCallback(
    (type, text) => {
      setStatusBanner({ type, text });
      if (!text) return;
      if (type === 'error') toast.error(text, 'Security Notice');
      else toast.success(text, 'Security Updated');
    },
    [toast]
  );

  const handleSessionExpired = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('activeProfileId');
    queueToast('Your session ended. Please sign in again.', 'info', 'Signed Out');
    window.location.replace('/login');
  }, []);

  const fetchSessions = useCallback(
    async (authToken) => {
      try {
        const res = await fetch(`${API_URL}/api/sessions`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });

        if (res.status === 401) {
          handleSessionExpired();
          return;
        }

        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to fetch sessions');

        setSessions(data.sessions || []);
        setRecentHistory(data.recentHistory || []);
        if (typeof data.securityAlertsEnabled === 'boolean') {
          setAlertsEnabled(data.securityAlertsEnabled);
        }
      } catch (err) {
        notifyStatus('error', err.message);
      } finally {
        setLoading(false);
      }
    },
    [API_URL, handleSessionExpired, notifyStatus]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      const storedToken = localStorage.getItem('token');
      if (!storedToken) {
        router.replace('/login');
        return;
      }
      setToken(storedToken);
      fetchSessions(storedToken);
    }, 0);
    return () => clearTimeout(t);
  }, [fetchSessions, router]);

  const handleToggleAlerts = async () => {
    if (!token || updatingAlerts) return;
    const nextValue = !alertsEnabled;
    setUpdatingAlerts(true);
    setStatusBanner({ type: '', text: '' });

    try {
      const res = await fetch(`${API_URL}/api/sessions/alert-preference`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ securityAlertsEnabled: nextValue }),
      });

      if (res.status === 401) {
        handleSessionExpired();
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not update alert setting');

      setAlertsEnabled(Boolean(data.securityAlertsEnabled));
      notifyStatus('success', data.message);
    } catch (err) {
      notifyStatus('error', err.message);
    } finally {
      setUpdatingAlerts(false);
    }
  };

  const handleRevokeOne = async (sessionId, isCurrent) => {
    setActionLoadingId(sessionId);
    setStatusBanner({ type: '', text: '' });

    try {
      const res = await fetch(`${API_URL}/api/sessions/${sessionId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) {
        handleSessionExpired();
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not revoke session');

      if (isCurrent || data.revokedCurrent) {
        handleSessionExpired();
        return;
      }

      setSessions((prev) => prev.filter((s) => s._id !== sessionId));
      setRecentHistory((prev) =>
        prev.map((s) =>
          s._id === sessionId ? { ...s, isActive: false, logoutAt: new Date().toISOString() } : s
        )
      );
      notifyStatus('success', 'Device session revoked.');
    } catch (err) {
      notifyStatus('error', err.message);
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRevokeAll = async (includeCurrent = false) => {
    setRevokingAll(true);
    setStatusBanner({ type: '', text: '' });

    try {
      const query = includeCurrent ? '?includeCurrent=true' : '';
      const res = await fetch(`${API_URL}/api/sessions${query}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) {
        handleSessionExpired();
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to log out devices');

      if (includeCurrent) {
        handleSessionExpired();
        return;
      }

      setSessions((prev) => prev.filter((s) => s.isCurrent));
      setRecentHistory((prev) =>
        prev.map((s) =>
          s.isCurrent ? s : { ...s, isActive: false, logoutAt: s.logoutAt || new Date().toISOString() }
        )
      );
      notifyStatus('success', `Logged out of ${data.revokedCount || 0} other device(s).`);
    } catch (err) {
      notifyStatus('error', err.message);
    } finally {
      setRevokingAll(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setUpdatingPassword(true);
    setStatusBanner({ type: '', text: '' });

    try {
      const res = await fetch(`${API_URL}/api/auth/change-password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ currentPassword, newPassword }),
      });

      if (res.status === 401 && !currentPassword) {
        handleSessionExpired();
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update password');

      setCurrentPassword('');
      setNewPassword('');
      setSessions((prev) => prev.filter((s) => s.isCurrent));
      notifyStatus(
        'success',
        'Password changed, confirmation email sent, and other devices logged out.'
      );
    } catch (err) {
      notifyStatus('error', err.message);
    } finally {
      setUpdatingPassword(false);
    }
  };

  if (!token) return null;

  const otherSessionsCount = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="min-h-screen bg-ink text-white pb-20">
      <Navbar
        brandSubtitle="Security"
        actions={
          <button
            type="button"
            onClick={() => router.push('/')}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition cursor-pointer"
          >
            ← Back to Browse
          </button>
        }
      />

      <main className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 space-y-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            Manage Devices & Security
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Review every device signed in to your account, configure alerts, and remotely end unrecognized sessions.
          </p>
        </div>

        {statusBanner.text && (
          <div
            className={`animate-pop p-4 rounded-xl border text-xs font-semibold ${
              statusBanner.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            {statusBanner.text}
          </div>
        )}

        {/* Security Email Alert Toggle */}
        <section className="rounded-2xl bg-surface border border-white/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm sm:text-base font-bold">New-Device & Suspicious Sign-In Email Alerts</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Receive an email when a new browser/device signs in or after repeated failed login attempts.
            </p>
          </div>
          <button
            type="button"
            onClick={handleToggleAlerts}
            disabled={updatingAlerts}
            className={`px-4 py-2 rounded-xl border text-xs font-bold transition cursor-pointer shrink-0 disabled:opacity-50 ${
              alertsEnabled
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                : 'bg-zinc-900 border-white/15 text-zinc-400 hover:text-white'
            }`}
          >
            {updatingAlerts ? 'Saving...' : alertsEnabled ? '✓ Alerts Enabled' : 'Alerts Paused'}
          </button>
        </section>

        {/* Active Devices List */}
        <section className="rounded-2xl bg-surface border border-white/10 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-lg font-bold">Active Sessions ({sessions.length})</h2>
              <p className="text-xs text-zinc-400">
                Revoking a device immediately blocks its playback and API access.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {otherSessionsCount > 0 && (
                <button
                  type="button"
                  onClick={() => handleRevokeAll(false)}
                  disabled={revokingAll}
                  className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {revokingAll ? 'Signing out...' : `Log Out Other Devices (${otherSessionsCount})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRevokeAll(true)}
                disabled={revokingAll}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
              >
                Log Out All Devices
              </button>
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((n) => (
                <div key={n} className="h-24 rounded-xl skeleton-shimmer" />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <p className="text-sm text-zinc-400">No active sessions found.</p>
          ) : (
            <div className="space-y-3">
              {sessions.map((session) => (
                <div
                  key={session._id}
                  className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    session.isCurrent
                      ? 'bg-zinc-950 border-red-500/40'
                      : 'bg-zinc-950/70 border-white/10'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-white">
                        {session.deviceType} • {session.browser} on {session.os}
                      </span>

                      {session.isCurrent && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300">
                          THIS DEVICE
                        </span>
                      )}

                      {session.isSuspicious && (
                        <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300">
                          NEW / FLAGGED SIGN-IN
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-zinc-400">
                      Location: <span className="text-zinc-200">{session.approxLocation}</span> • IP:{' '}
                      <span className="text-zinc-200">{session.ipAddress}</span>
                    </p>

                    <p className="text-[11px] text-zinc-500">
                      Signed in: {formatDateTime(session.loginAt)} • Last active:{' '}
                      {formatDateTime(session.lastActivityAt)}
                    </p>

                    {session.suspiciousReason && (
                      <p className="text-[11px] text-amber-400/90">
                        Alert note: {session.suspiciousReason}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRevokeOne(session._id, session.isCurrent)}
                    disabled={actionLoadingId === session._id}
                    className="self-start sm:self-center px-4 py-2 rounded-xl bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/25 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                  >
                    {actionLoadingId === session._id
                      ? 'Revoking...'
                      : session.isCurrent
                        ? 'Sign Out'
                        : 'Revoke Device'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Login Activity Log */}
        {recentHistory.length > 0 && (
          <section className="rounded-2xl bg-surface border border-white/10 p-6 space-y-4">
            <div>
              <h2 className="text-lg font-bold">Recent Login Activity</h2>
              <p className="text-xs text-zinc-400">
                Your latest 15 sign-ins, including ended and expired sessions.
              </p>
            </div>

            <div className="divide-y divide-white/5">
              {recentHistory.map((item) => {
                const badge = getSessionBadge(item);
                return (
                  <div
                    key={`hist-${item._id}`}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-white">
                          {item.deviceType} • {item.browser} on {item.os}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                        {item.isSuspicious && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300">
                            FLAGGED
                          </span>
                        )}
                      </div>
                      <p className="text-zinc-400">
                        {item.approxLocation} ({item.ipAddress})
                      </p>
                    </div>
                    <div className="text-[11px] text-zinc-500 sm:text-right">
                      <p>In: {formatDateTime(item.loginAt)}</p>
                      {item.logoutAt && <p>Out: {formatDateTime(item.logoutAt)}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Change Password Section */}
        <section className="rounded-2xl bg-surface border border-white/10 p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold">Change Password</h2>
            <p className="text-xs text-zinc-400">
              Updating your password sends a security confirmation email and signs out all other devices.
            </p>
          </div>

          <form onSubmit={handlePasswordChange} className="grid sm:grid-cols-3 gap-3">
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current password"
              className="field text-sm"
            />
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 6 chars)"
              className="field text-sm"
            />
            <button
              type="submit"
              disabled={updatingPassword}
              className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold transition cursor-pointer disabled:opacity-50"
            >
              {updatingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}
