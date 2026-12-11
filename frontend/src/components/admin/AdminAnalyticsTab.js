'use client';

import { useEffect, useState, useCallback } from 'react';

function MiniBarChart({ title, subtitle, data, valueKey, colorClass = 'bg-red-500', valuePrefix = '' }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const maxVal = Math.max(1, ...data.map((d) => Number(d[valueKey]) || 0));

  return (
    <div className="rounded-2xl bg-surface border border-white/10 p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white">{title}</h3>
          <p className="text-[11px] text-zinc-400">{subtitle}</p>
        </div>
        {hoveredIdx !== null && data[hoveredIdx] && (
          <span className="text-xs font-mono px-2.5 py-1 rounded-lg bg-zinc-950 border border-white/15 text-white">
            {data[hoveredIdx].date}: {valuePrefix}
            {data[hoveredIdx][valueKey]}
          </span>
        )}
      </div>

      {data.length === 0 ? (
        <div className="h-36 flex items-center justify-center text-xs text-zinc-500 border border-dashed border-white/10 rounded-xl">
          No activity recorded in this date range
        </div>
      ) : (
        <div className="h-36 flex items-end gap-1.5 pt-4">
          {data.slice(-20).map((point, idx) => {
            const val = Number(point[valueKey]) || 0;
            const heightPct = Math.max(8, Math.round((val / maxVal) * 100));
            return (
              <div
                key={point.date}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
              >
                <div
                  className={`w-full rounded-t-md transition-all ${colorClass} opacity-80 group-hover:opacity-100`}
                  style={{ height: `${heightPct}%` }}
                  title={`${point.date}: ${valuePrefix}${val}`}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function AdminAnalyticsTab({ token, apiUrl, onToast }) {
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [exporting, setExporting] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      const now = new Date();
      const past = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      setEndDate(now.toISOString().slice(0, 10));
      setStartDate(past.toISOString().slice(0, 10));
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const loadAnalytics = useCallback(async () => {
    if (!token || !startDate || !endDate) return;
    setLoading(true);
    try {
      const res = await fetch(
        `${apiUrl}/api/admin/analytics?startDate=${startDate}&endDate=${endDate}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || 'Failed to load analytics');
      setData(json);
    } catch (err) {
      onToast?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [apiUrl, endDate, onToast, startDate, token]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadAnalytics();
    }, 0);
    return () => clearTimeout(t);
  }, [loadAnalytics]);

  const applyPreset = (days) => {
    const now = new Date();
    const past = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
    setEndDate(now.toISOString().slice(0, 10));
    setStartDate(past.toISOString().slice(0, 10));
  };

  const handleDownloadCsv = async (resource) => {
    if (!token || exporting) return;
    setExporting(resource);
    try {
      const res = await fetch(
        `${apiUrl}/api/admin/export/${resource}?startDate=${startDate}&endDate=${endDate}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!res.ok) throw new Error('CSV export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${resource}-${endDate || 'export'}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onToast?.(`Exported ${resource}.csv`);
    } catch (err) {
      onToast?.(err.message, 'error');
    } finally {
      setExporting('');
    }
  };

  const kpis = data?.kpis || {};
  const totalSubs = (data?.subscriptionDistribution || []).reduce((acc, s) => acc + s.count, 0);

  return (
    <div className="space-y-6 animate-rise">
      {/* Filter & Export Toolbar */}
      <div className="p-4 rounded-2xl bg-surface border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => applyPreset(d)}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-xs font-semibold cursor-pointer"
            >
              Last {d}d
            </button>
          ))}
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-white"
          />
          <span className="text-xs text-zinc-500">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 rounded-lg bg-zinc-950 border border-white/10 text-xs text-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {['users', 'payments', 'audit-logs'].map((resName) => (
            <button
              key={resName}
              type="button"
              disabled={Boolean(exporting)}
              onClick={() => handleDownloadCsv(resName)}
              className="px-3 py-1.5 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {exporting === resName ? 'Exporting...' : `⬇ Export ${resName} CSV`}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl skeleton-shimmer" />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-surface border border-white/10">
              <p className="text-[11px] uppercase tracking-wider text-zinc-400">Registered Users</p>
              <p className="text-2xl sm:text-3xl font-black mt-1">{kpis.totalUsers ?? 0}</p>
              <p className="text-xs text-emerald-400 mt-1">{kpis.activeUsers ?? 0} active now · {kpis.totalProfiles ?? 0} profiles</p>
            </div>

            <div className="p-5 rounded-2xl bg-surface border border-white/10">
              <p className="text-[11px] uppercase tracking-wider text-zinc-400">Revenue (INR)</p>
              <p className="text-2xl sm:text-3xl font-black mt-1">₹{kpis.totalRevenueInr ?? 0}</p>
              <p className="text-xs text-zinc-400 mt-1">
                {kpis.successfulPayments ?? 0} paid · <span className="text-red-400">{kpis.failedPayments ?? 0} failed</span>
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-surface border border-white/10">
              <p className="text-[11px] uppercase tracking-wider text-zinc-400">Content Library</p>
              <p className="text-2xl sm:text-3xl font-black mt-1">
                {(kpis.totalMovies ?? 0) + (kpis.totalSeries ?? 0)}
              </p>
              <p className="text-xs text-zinc-400 mt-1">
                {kpis.totalMovies ?? 0} movies · {kpis.totalSeries ?? 0} series ({kpis.totalEpisodes ?? 0} eps)
              </p>
            </div>

            <div className="p-5 rounded-2xl bg-surface border border-white/10">
              <p className="text-[11px] uppercase tracking-wider text-zinc-400">Watchlist Adds</p>
              <p className="text-2xl sm:text-3xl font-black mt-1">{kpis.watchlistAdditions ?? 0}</p>
              <p className="text-xs text-zinc-400 mt-1">In selected date range</p>
            </div>
          </div>

          {/* Interactive Charts */}
          <div className="grid lg:grid-cols-2 gap-5">
            <MiniBarChart
              title="Viewing Activity Trend"
              subtitle="Playback sessions per day"
              data={data?.viewingTrends || []}
              valueKey="streams"
              colorClass="bg-red-500"
            />
            <MiniBarChart
              title="Revenue Trend (INR)"
              subtitle="Verified payments per day"
              data={data?.revenueTrends || []}
              valueKey="revenue"
              valuePrefix="₹"
              colorClass="bg-emerald-500"
            />
          </div>

          {/* Subscription Distribution & Top Content */}
          <div className="grid lg:grid-cols-3 gap-5">
            <div className="rounded-2xl bg-surface border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-bold">Subscription Distribution</h3>
              {(data?.subscriptionDistribution || []).length === 0 ? (
                <p className="text-xs text-zinc-500">No subscriptions yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {data.subscriptionDistribution.map((row, idx) => {
                    const pct = totalSubs > 0 ? Math.round((row.count / totalSubs) * 100) : 0;
                    return (
                      <div key={idx} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="capitalize font-semibold text-zinc-200">
                            {row.plan} ({row.status})
                          </span>
                          <span className="text-zinc-400">{row.count} ({pct}%)</span>
                        </div>
                        <div className="h-2 rounded-full bg-zinc-900 overflow-hidden">
                          <div className="h-full bg-red-600 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-surface border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-bold">Popular Movies & Series</h3>
              <div className="space-y-2 text-xs">
                {(data?.popularMovies || []).map((m) => (
                  <div key={m._id} className="flex justify-between items-center py-1 border-b border-white/5">
                    <span className="truncate text-zinc-200">🎬 {m.title}</span>
                    <span className="text-zinc-400 shrink-0">{m.views} views</span>
                  </div>
                ))}
                {(data?.popularSeries || []).map((s) => (
                  <div key={s._id} className="flex justify-between items-center py-1 border-b border-white/5">
                    <span className="truncate text-zinc-200">📺 {s.title}</span>
                    <span className="text-zinc-400 shrink-0">{s.views} ep views</span>
                  </div>
                ))}
                {!data?.popularMovies?.length && !data?.popularSeries?.length && (
                  <p className="text-zinc-500">No playback data in range.</p>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-surface border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-bold">Most-Watched Episodes</h3>
              <div className="space-y-2 text-xs">
                {(data?.mostWatchedEpisodes || []).length === 0 ? (
                  <p className="text-zinc-500">No episode playback data yet.</p>
                ) : (
                  data.mostWatchedEpisodes.map((ep) => (
                    <div key={ep._id} className="flex justify-between items-center gap-2 py-1 border-b border-white/5">
                      <span className="truncate text-zinc-200">
                        {ep.seriesTitle ? `${ep.seriesTitle} · ` : ''}S{ep.seasonNumber}:E{ep.episodeNumber} {ep.title}
                      </span>
                      <span className="text-zinc-400 shrink-0">{ep.views}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Failed Payments & Recent Login Activity */}
          <div className="grid lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-surface border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-bold">Recent Failed Payments</h3>
              {(data?.recentFailedPayments || []).length === 0 ? (
                <p className="text-xs text-zinc-500">No failed payments in this date range.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {data.recentFailedPayments.map((fp) => (
                    <div key={fp._id} className="py-2 flex justify-between gap-2">
                      <div>
                        <p className="font-semibold text-white">{fp.userId?.email || 'User'}</p>
                        <p className="text-red-300 text-[11px]">{fp.failureReason || 'Failed'}</p>
                      </div>
                      <span className="font-bold text-zinc-300">₹{fp.amountInr}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-surface border border-white/10 p-5 space-y-3">
              <h3 className="text-sm font-bold">Recent Login Activity</h3>
              {(data?.recentLogins || []).length === 0 ? (
                <p className="text-xs text-zinc-500">No recent logins.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {data.recentLogins.map((sess) => (
                    <div key={sess._id} className="py-2 flex justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">
                          {sess.userId?.email || 'Account'} · {sess.browser} on {sess.os}
                        </p>
                        <p className="text-zinc-400 text-[11px]">
                          {sess.approxLocation} ({sess.ipAddress})
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold h-fit ${
                          sess.isSuspicious
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-white/10 text-zinc-300'
                        }`}
                      >
                        {sess.isSuspicious ? 'FLAGGED' : 'OK'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
