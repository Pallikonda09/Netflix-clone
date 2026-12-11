'use client';

import { useEffect, useState, useCallback } from 'react';

export default function AdminUsersBillingTab({ token, apiUrl, mode = 'users', onToast }) {
  // Users state
  const [users, setUsers] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userPage, setUserPage] = useState(1);
  const [userTotalPages, setUserTotalPages] = useState(1);
  const [userSessionsModal, setUserSessionsModal] = useState(null); // { user, sessions }

  // Profiles state
  const [profiles, setProfiles] = useState([]);

  // Plans & Payments state
  const [plans, setPlans] = useState([]);
  const [editingPlanId, setEditingPlanId] = useState(null);
  const [planForm, setPlanForm] = useState({});
  const [payments, setPayments] = useState([]);
  const [payStatus, setPayStatus] = useState('');
  const [paySearch, setPaySearch] = useState('');
  const [payPage, setPayPage] = useState(1);
  const [payTotalPages, setPayTotalPages] = useState(1);

  const loadUsers = useCallback(async () => {
    if (!token) return;
    const params = new URLSearchParams({
      search: userSearch,
      role: userRoleFilter,
      page: String(userPage),
      limit: '10',
    });
    const res = await fetch(`${apiUrl}/api/admin/users?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setUsers(data.users || []);
      setUserTotalPages(data.totalPages || 1);
    }
  }, [apiUrl, token, userPage, userRoleFilter, userSearch]);

  const loadProfiles = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`${apiUrl}/api/admin/profiles?limit=12`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setProfiles(data.profiles || []);
    }
  }, [apiUrl, token]);

  const loadPlansAndPayments = useCallback(async () => {
    if (!token) return;
    const params = new URLSearchParams({
      status: payStatus,
      search: paySearch,
      page: String(payPage),
      limit: '10',
    });
    const [plansRes, payRes] = await Promise.all([
      fetch(`${apiUrl}/api/admin/plans`, { headers: { Authorization: `Bearer ${token}` } }),
      fetch(`${apiUrl}/api/admin/payments?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);
    if (plansRes.ok) {
      const pData = await plansRes.json();
      setPlans(pData.plans || []);
    }
    if (payRes.ok) {
      const tData = await payRes.json();
      setPayments(tData.payments || []);
      setPayTotalPages(tData.totalPages || 1);
    }
  }, [apiUrl, payPage, paySearch, payStatus, token]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (mode === 'users') {
        loadUsers();
        loadProfiles();
      } else {
        loadPlansAndPayments();
      }
    }, 0);
    return () => clearTimeout(t);
  }, [loadPlansAndPayments, loadProfiles, loadUsers, mode]);

  const handleToggleRole = async (userObj) => {
    const nextRole = userObj.role === 'admin' ? 'user' : 'admin';
    const res = await fetch(`${apiUrl}/api/admin/users/${userObj._id}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ role: nextRole }),
    });
    const data = await res.json();
    if (res.ok) {
      onToast?.(data.message);
      loadUsers();
    } else {
      onToast?.(data.message || 'Role update failed', 'error');
    }
  };

  const handleInspectSessions = async (userObj) => {
    const res = await fetch(`${apiUrl}/api/admin/users/${userObj._id}/sessions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setUserSessionsModal({ user: userObj, sessions: data.sessions || [] });
    }
  };

  const handleRevokeSession = async (sessionId) => {
    const res = await fetch(`${apiUrl}/api/admin/sessions/${sessionId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      onToast?.('Session revoked');
      setUserSessionsModal((prev) =>
        prev
          ? {
              ...prev,
              sessions: prev.sessions.map((s) =>
                s._id === sessionId ? { ...s, isActive: false } : s
              ),
            }
          : null
      );
      loadUsers();
    }
  };

  const handleSavePlan = async (planId) => {
    const res = await fetch(`${apiUrl}/api/admin/plans/${planId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(planForm),
    });
    const data = await res.json();
    if (res.ok) {
      setEditingPlanId(null);
      onToast?.(data.message);
      loadPlansAndPayments();
    } else {
      onToast?.(data.message || 'Plan update failed', 'error');
    }
  };

  if (mode === 'users') {
    return (
      <div className="space-y-6 animate-rise">
        <div className="rounded-2xl bg-surface border border-white/10 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-bold">Users & Session Management</h2>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={userSearch}
                onChange={(e) => {
                  setUserSearch(e.target.value);
                  setUserPage(1);
                }}
                placeholder="Search email or name..."
                className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white"
              />
              <select
                value={userRoleFilter}
                onChange={(e) => {
                  setUserRoleFilter(e.target.value);
                  setUserPage(1);
                }}
                className="px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white"
              >
                <option value="">All Roles</option>
                <option value="user">User</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-white/10 text-[10px] uppercase text-zinc-400">
                <tr>
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4">Plan</th>
                  <th className="py-2.5 pr-4">Profiles</th>
                  <th className="py-2.5 pr-4">Active Sessions</th>
                  <th className="py-2.5">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {users.map((u) => (
                  <tr key={u._id} className="text-zinc-200">
                    <td className="py-3 pr-4">
                      <p className="font-semibold text-white">{u.name || 'Unnamed'}</p>
                      <p className="text-[11px] text-zinc-400">{u.email}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          u.role === 'admin'
                            ? 'bg-red-500/20 text-red-300'
                            : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="py-3 pr-4 capitalize">
                      {u.subscriptionInfo?.planCode || u.subscriptionInfo?.plan || 'none'} (
                      {u.subscriptionInfo?.status || 'unpaid'})
                    </td>
                    <td className="py-3 pr-4">{u.profilesCount}</td>
                    <td className="py-3 pr-4">{u.activeSessionsCount}</td>
                    <td className="py-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleInspectSessions(u)}
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold cursor-pointer"
                      >
                        Sessions
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleRole(u)}
                        className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 text-[11px] font-semibold cursor-pointer"
                      >
                        {u.role === 'admin' ? 'Make User' : 'Make Admin'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between pt-2 text-xs text-zinc-400">
            <span>
              Page {userPage} of {userTotalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={userPage <= 1}
                onClick={() => setUserPage((p) => p - 1)}
                className="px-3 py-1 rounded-lg bg-white/5 disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={userPage >= userTotalPages}
                onClick={() => setUserPage((p) => p + 1)}
                className="px-3 py-1 rounded-lg bg-white/5 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* Profiles Summary */}
        <div className="rounded-2xl bg-surface border border-white/10 p-6 space-y-3">
          <h3 className="text-base font-bold">Recent Profiles ({profiles.length})</h3>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            {profiles.map((p) => (
              <div key={p._id} className="p-3 rounded-xl bg-zinc-950 border border-white/10 space-y-1">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-white">{p.name}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-zinc-300">
                    {p.isKidsProfile ? 'KIDS' : p.maturityLevel}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 truncate">
                  Account: {p.userId?.email || '—'} · {p.preferredLanguage}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Inspect Sessions Modal */}
        {userSessionsModal && (
          <div
            onClick={() => setUserSessionsModal(null)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="animate-pop w-full max-w-2xl rounded-2xl bg-zinc-900 border border-white/15 p-6 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h3 className="text-base font-bold">
                  Sessions for {userSessionsModal.user.email}
                </h3>
                <button
                  type="button"
                  onClick={() => setUserSessionsModal(null)}
                  className="text-zinc-400 hover:text-white text-sm cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {userSessionsModal.sessions.length === 0 ? (
                <p className="text-xs text-zinc-400">No sessions recorded.</p>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {userSessionsModal.sessions.map((s) => (
                    <div
                      key={s._id}
                      className="p-3 rounded-xl bg-zinc-950 border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="font-semibold text-white">
                          {s.deviceType} · {s.browser} on {s.os}
                        </p>
                        <p className="text-[11px] text-zinc-400">
                          {s.approxLocation} ({s.ipAddress}) ·{' '}
                          {s.isActive ? 'Active' : 'Ended'}
                        </p>
                      </div>
                      {s.isActive && (
                        <button
                          type="button"
                          onClick={() => handleRevokeSession(s._id)}
                          className="px-3 py-1.5 rounded-lg bg-red-600/20 hover:bg-red-600 text-red-300 hover:text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Billing & Plans Tab
  return (
    <div className="space-y-6 animate-rise">
      {/* Manage Plans */}
      <div className="rounded-2xl bg-surface border border-white/10 p-6 space-y-4">
        <h2 className="text-lg font-bold">Subscription Plans Configuration</h2>
        <div className="grid md:grid-cols-3 gap-4">
          {plans.map((p) => {
            const isEdit = editingPlanId === p._id;
            return (
              <div key={p._id} className="p-4 rounded-xl bg-zinc-950 border border-white/10 space-y-3 text-xs">
                {isEdit ? (
                  <>
                    <input
                      type="text"
                      value={planForm.name}
                      onChange={(e) => setPlanForm((f) => ({ ...f, name: e.target.value }))}
                      className="field text-xs"
                    />
                    <input
                      type="number"
                      value={planForm.priceInr}
                      onChange={(e) => setPlanForm((f) => ({ ...f, priceInr: Number(e.target.value) }))}
                      className="field text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={planForm.maxQuality}
                        onChange={(e) => setPlanForm((f) => ({ ...f, maxQuality: e.target.value }))}
                        className="field text-xs"
                      >
                        {['720p', '1080p', '4K'].map((q) => (
                          <option key={q} value={q}>
                            {q}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        value={planForm.maxConcurrentDevices}
                        onChange={(e) =>
                          setPlanForm((f) => ({
                            ...f,
                            maxConcurrentDevices: Number(e.target.value),
                          }))
                        }
                        className="field text-xs"
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSavePlan(p._id)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingPlanId(null)}
                        className="px-3 py-1.5 rounded-lg bg-white/10 text-zinc-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-white">{p.name}</span>
                      <span className="text-base font-black text-red-400">₹{p.priceInr}/mo</span>
                    </div>
                    <p className="text-zinc-400">
                      Quality: {p.maxQuality} · Screens: {p.maxConcurrentDevices}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPlanId(p._id);
                        setPlanForm({
                          name: p.name,
                          priceInr: p.priceInr,
                          maxQuality: p.maxQuality,
                          maxConcurrentDevices: p.maxConcurrentDevices,
                        });
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 font-semibold cursor-pointer"
                    >
                      Edit Plan
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Payments Table */}
      <div className="rounded-2xl bg-surface border border-white/10 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Payment Transactions</h2>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={paySearch}
              onChange={(e) => {
                setPaySearch(e.target.value);
                setPayPage(1);
              }}
              placeholder="Search Order or Receipt ID..."
              className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white"
            />
            <select
              value={payStatus}
              onChange={(e) => {
                setPayStatus(e.target.value);
                setPayPage(1);
              }}
              className="px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white"
            >
              <option value="">All Statuses</option>
              <option value="succeeded">Succeeded</option>
              <option value="failed">Failed</option>
              <option value="created">Pending</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-[10px] uppercase text-zinc-400">
              <tr>
                <th className="py-2.5 pr-4">User</th>
                <th className="py-2.5 pr-4">Plan</th>
                <th className="py-2.5 pr-4">Amount</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Receipt #</th>
                <th className="py-2.5">Order ID</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {payments.map((tx) => (
                <tr key={tx._id} className="text-zinc-200">
                  <td className="py-3 pr-4">{tx.userId?.email || '—'}</td>
                  <td className="py-3 pr-4 capitalize">{tx.planCode}</td>
                  <td className="py-3 pr-4 font-bold">₹{tx.amountInr}</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        tx.status === 'succeeded'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : tx.status === 'failed'
                            ? 'bg-red-500/15 text-red-300'
                            : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      {tx.status}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-[11px]">{tx.receiptNumber || '—'}</td>
                  <td className="py-3 font-mono text-[11px] text-zinc-400">{tx.orderId}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between pt-2 text-xs text-zinc-400">
          <span>
            Page {payPage} of {payTotalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={payPage <= 1}
              onClick={() => setPayPage((p) => p - 1)}
              className="px-3 py-1 rounded-lg bg-white/5 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={payPage >= payTotalPages}
              onClick={() => setPayPage((p) => p + 1)}
              className="px-3 py-1 rounded-lg bg-white/5 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
