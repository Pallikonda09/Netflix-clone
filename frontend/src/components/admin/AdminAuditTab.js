'use client';

import { useEffect, useState, useCallback } from 'react';

export default function AdminAuditTab({ token, apiUrl }) {
  const [logs, setLogs] = useState([]);
  const [actionFilter, setActionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        action: actionFilter,
        page: String(page),
        limit: '15',
      });
      const res = await fetch(`${apiUrl}/api/admin/audit-logs?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        setTotalPages(data.totalPages || 1);
      }
    } finally {
      setLoading(false);
    }
  }, [actionFilter, apiUrl, page, token]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadLogs();
    }, 0);
    return () => clearTimeout(t);
  }, [loadLogs]);

  return (
    <div className="rounded-2xl bg-surface border border-white/10 p-6 space-y-4 animate-rise">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Admin Audit Logs</h2>
          <p className="text-xs text-zinc-400">
            Immutable trail of movie updates, role changes, plan edits, session revocations, and CSV exports.
          </p>
        </div>
        <input
          type="text"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          placeholder="Filter action (e.g., MOVIE, PLAN, ROLE)..."
          className="sm:w-64 px-3.5 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white"
        />
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-12 rounded-xl skeleton-shimmer" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <p className="text-xs text-zinc-500 py-4">No audit log entries recorded yet.</p>
      ) : (
        <div className="divide-y divide-white/5 text-xs">
          {logs.map((log) => (
            <div key={log._id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-red-600/20 text-red-300 font-bold text-[10px]">
                    {log.action}
                  </span>
                  <span className="font-semibold text-white">{log.targetType}</span>
                  {log.targetId && (
                    <span className="font-mono text-[10px] text-zinc-500">{log.targetId}</span>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400">
                  By {log.adminEmail || 'Admin'} · {JSON.stringify(log.details || {})}
                </p>
              </div>
              <span className="text-[11px] text-zinc-500 shrink-0">
                {new Date(log.createdAt).toLocaleString()}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between pt-2 text-xs text-zinc-400">
        <span>
          Page {page} of {totalPages}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1 rounded-lg bg-white/5 disabled:opacity-40 cursor-pointer"
          >
            Prev
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1 rounded-lg bg-white/5 disabled:opacity-40 cursor-pointer"
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
