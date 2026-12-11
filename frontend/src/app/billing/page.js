'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '../../components/Navbar';
import { useToast } from '../../components/ui/ToastProvider';

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

const PLAN_RANK = { none: 0, basic: 1, standard: 2, premium: 3 };

export default function BillingPage() {
  const router = useRouter();
  const { toast } = useToast();
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState([]);
  const [subscription, setSubscription] = useState(null);
  const [activePlan, setActivePlan] = useState(null);
  const [activeDevicesCount, setActiveDevicesCount] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [razorpayKeyPrefix, setRazorpayKeyPrefix] = useState('');

  const [actionBusy, setActionBusy] = useState(false);
  const [banner, setBanner] = useState({ type: '', text: '' });
  const [selectedTx, setSelectedTx] = useState(null);

  const notifyBanner = useCallback(
    (type, text) => {
      setBanner({ type, text });
      if (!text) return;
      if (type === 'error') toast.error(text, 'Billing Error');
      else toast.success(text, 'Billing Updated');
    },
    [toast]
  );

  const fetchBillingStatus = useCallback(
    async (authToken) => {
      try {
        const res = await fetch(`${API_URL}/api/billing/status`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.status === 401) {
          localStorage.removeItem('token');
          router.replace('/login');
          return;
        }
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Failed to load billing status');

        setPlans(data.plans || []);
        setSubscription(data.subscription || null);
        setActivePlan(data.activePlan || null);
        setActiveDevicesCount(data.activeDevicesCount || 0);
        setTransactions(data.transactions || []);
        setRazorpayConfigured(Boolean(data.razorpayConfigured));
        setRazorpayKeyPrefix(data.razorpayKeyPrefix || '');
      } catch (err) {
        notifyBanner('error', err.message);
      } finally {
        setLoading(false);
      }
    },
    [API_URL, notifyBanner, router]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');
      if (!storedToken) {
        router.replace('/login');
        return;
      }
      setToken(storedToken);
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch {}
      }
      fetchBillingStatus(storedToken);
    }, 0);
    return () => clearTimeout(t);
  }, [fetchBillingStatus, router]);

  const handleSelectPlan = (plan) => {
    if (!token) return;
    const currentRank = PLAN_RANK[subscription?.planCode || 'none'] || 0;
    const targetRank = PLAN_RANK[plan.code] || 1;
    const actionType =
      subscription?.status === 'active'
        ? targetRank > currentRank
          ? 'upgrade'
          : targetRank < currentRank
            ? 'downgrade'
            : 'renewal'
        : 'subscribe';

    router.push(
      `/billing/checkout?plan=${encodeURIComponent(plan.code)}&action=${encodeURIComponent(actionType)}`
    );
  };

  const handleReactivate = async () => {
    if (!token || actionBusy) return;
    setActionBusy(true);
    setBanner({ type: '', text: '' });
    try {
      const res = await fetch(`${API_URL}/api/billing/reactivate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not resume auto-renewal');
      notifyBanner('success', data.message);
      await fetchBillingStatus(token);
    } catch (err) {
      notifyBanner('error', err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancel = async (immediate = false) => {
    if (!token || actionBusy) return;
    setActionBusy(true);
    setBanner({ type: '', text: '' });
    try {
      const res = await fetch(`${API_URL}/api/billing/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ immediate }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Cancellation failed');
      notifyBanner('success', data.message);
      await fetchBillingStatus(token);
    } catch (err) {
      notifyBanner('error', err.message);
    } finally {
      setActionBusy(false);
    }
  };

  const handleReconcile = async () => {
    if (!token || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await fetch(`${API_URL}/api/billing/reconcile`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Reconciliation failed');
      notifyBanner('success', data.message);
      await fetchBillingStatus(token);
    } catch (err) {
      notifyBanner('error', err.message);
    } finally {
      setActionBusy(false);
    }
  };

  if (!token) return null;

  const currentStatus = subscription?.status || 'none';
  const currentCode = subscription?.planCode || 'none';
  const isActiveSub = currentStatus === 'active';

  return (
    <div className="min-h-screen bg-ink text-white pb-24">
      <Navbar
        brandSubtitle="Billing & Plans"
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

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-8 space-y-10">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-4xl font-black tracking-tight">
                Subscription & Billing
              </h1>
              <span
                className={`text-[10px] font-extrabold px-2.5 py-1 rounded-full border ${
                  razorpayConfigured
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                }`}
              >
                {razorpayConfigured
                  ? `Razorpay Test Mode (${razorpayKeyPrefix}...)`
                  : 'Test Simulator Mode (Add RAZORPAY_KEY_ID in backend/.env)'}
              </span>
            </div>
            <p className="text-sm text-zinc-400 mt-1">
              Test Mode billing powered by Razorpay Orders & backend-verified HMAC-SHA256 signatures. No real money is charged.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReconcile}
            disabled={actionBusy}
            className="self-start sm:self-auto px-4 py-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
          >
            ↻ Reconcile Payments
          </button>
        </div>

        {banner.text && (
          <div
            className={`animate-pop p-4 rounded-2xl border text-xs font-semibold ${
              banner.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
            }`}
          >
            {banner.text}
          </div>
        )}

        {/* Current Plan Overview Card */}
        <section className="rounded-3xl bg-surface border border-white/10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                Current Membership
              </span>
              <span
                className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border uppercase ${
                  currentStatus === 'active'
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                    : currentStatus === 'past_due'
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                      : 'bg-zinc-800 border-white/10 text-zinc-300'
                }`}
              >
                {currentStatus === 'none' ? 'No Plan' : currentStatus.replace('_', ' ')}
              </span>
              {subscription?.cancelAtPeriodEnd && (
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-red-500/15 border border-red-500/30 text-red-300">
                  Cancels on {formatDate(subscription.currentPeriodEnd)}
                </span>
              )}
            </div>

            <h2 className="text-2xl font-black text-white">
              {activePlan ? `${activePlan.name} Plan — ₹${activePlan.priceInr}/mo` : 'Free Preview Tier'}
            </h2>

            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-400 pt-1">
              <span>
                Quality:{' '}
                <strong className="text-zinc-200">{activePlan?.maxQuality || '720p'}</strong>
              </span>
              <span>•</span>
              <span>
                Active Devices:{' '}
                <strong
                  className={
                    activePlan && activeDevicesCount > activePlan.maxConcurrentDevices
                      ? 'text-red-400'
                      : 'text-zinc-200'
                  }
                >
                  {activeDevicesCount} / {activePlan?.maxConcurrentDevices || 1}
                </strong>
              </span>
              {subscription?.currentPeriodEnd && (
                <>
                  <span>•</span>
                  <span>
                    {subscription.cancelAtPeriodEnd ? 'Ends:' : 'Renews:'}{' '}
                    <strong className="text-zinc-200">
                      {formatDate(subscription.currentPeriodEnd)}
                    </strong>
                  </span>
                </>
              )}
            </div>
          </div>

          {(isActiveSub || currentStatus === 'past_due') && (
            <div className="flex flex-wrap gap-2.5 shrink-0">
              {currentStatus === 'past_due' && currentCode !== 'none' && (
                <button
                  type="button"
                  onClick={() =>
                    router.push(
                      `/billing/checkout?plan=${encodeURIComponent(currentCode)}&action=renewal`
                    )
                  }
                  className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black transition cursor-pointer"
                >
                  Retry Payment
                </button>
              )}
              {isActiveSub &&
                (subscription?.cancelAtPeriodEnd ? (
                  <button
                    type="button"
                    onClick={handleReactivate}
                    disabled={actionBusy}
                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    Resume Auto-Renewal
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleCancel(false)}
                    disabled={actionBusy}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50"
                  >
                    Cancel at Period End
                  </button>
                ))}
              {isActiveSub && (
                <button
                  type="button"
                  onClick={() => handleCancel(true)}
                  disabled={actionBusy}
                  className="px-4 py-2.5 rounded-xl bg-red-600/15 hover:bg-red-600 text-red-400 hover:text-white border border-red-500/25 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  Cancel Immediately
                </button>
              )}
            </div>
          )}
        </section>

        {/* Plans Grid */}
        <section className="space-y-5">
          <h2 className="text-xl font-bold">Choose Your Plan</h2>

          {loading ? (
            <div className="grid md:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-72 rounded-3xl skeleton-shimmer" />
              ))}
            </div>
          ) : (
            <div className="grid md:grid-cols-3 gap-6">
              {plans.map((plan) => {
                const isCurrent = isActiveSub && currentCode === plan.code;
                const currentRank = PLAN_RANK[currentCode] || 0;
                const targetRank = PLAN_RANK[plan.code] || 1;
                const ctaLabel = isCurrent
                  ? 'Renew Current Plan'
                  : isActiveSub
                    ? targetRank > currentRank
                      ? `Upgrade to ${plan.name}`
                      : `Switch to ${plan.name}`
                    : `Subscribe to ${plan.name}`;

                return (
                  <div
                    key={plan.code}
                    className={`relative rounded-3xl p-6 border flex flex-col justify-between transition ${
                      isCurrent
                        ? 'bg-zinc-900 border-red-500/60 shadow-2xl shadow-red-600/15'
                        : plan.isPopular
                          ? 'bg-surface border-white/20'
                          : 'bg-surface border-white/10'
                    }`}
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-lg font-black text-white">{plan.name}</span>
                        {isCurrent ? (
                          <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-red-600 text-white">
                            ACTIVE
                          </span>
                        ) : (
                          plan.isPopular && (
                            <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300">
                              MOST POPULAR
                            </span>
                          )
                        )}
                      </div>

                      <div>
                        <span className="text-3xl font-black text-white">₹{plan.priceInr}</span>
                        <span className="text-xs text-zinc-400"> / month</span>
                        <p className="text-xs text-zinc-400 mt-1">{plan.tagline}</p>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-xs">
                        <div className="p-2.5 rounded-xl bg-zinc-950 border border-white/5">
                          <p className="text-[10px] text-zinc-500 uppercase">Max Quality</p>
                          <p className="font-bold text-white mt-0.5">{plan.maxQuality}</p>
                        </div>
                        <div className="p-2.5 rounded-xl bg-zinc-950 border border-white/5">
                          <p className="text-[10px] text-zinc-500 uppercase">Screens</p>
                          <p className="font-bold text-white mt-0.5">
                            {plan.maxConcurrentDevices} {plan.maxConcurrentDevices === 1 ? 'Device' : 'Devices'}
                          </p>
                        </div>
                      </div>

                      <ul className="space-y-2 pt-2 text-xs text-zinc-300">
                        {(plan.features || []).map((feat) => (
                          <li key={feat} className="flex items-center gap-2">
                            <span className="text-emerald-400 font-bold">✓</span>
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectPlan(plan)}
                      className={`mt-6 w-full py-3 rounded-xl text-xs font-bold transition cursor-pointer ${
                        isCurrent
                          ? 'bg-white/10 hover:bg-white/20 text-white'
                          : 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/20'
                      }`}
                    >
                      {ctaLabel}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Payment & Transaction History */}
        <section className="rounded-3xl bg-surface border border-white/10 p-6 sm:p-8 space-y-4">
          <div>
            <h2 className="text-lg font-bold">Payment History & Receipts</h2>
            <p className="text-xs text-zinc-400">
              Every transaction is verified via server-side HMAC signature before activation.
            </p>
          </div>

          {transactions.length === 0 ? (
            <p className="text-xs text-zinc-400 py-4">No payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 text-zinc-400 uppercase text-[10px]">
                  <tr>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Plan</th>
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Payment Method</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 pr-4">Receipt #</th>
                    <th className="py-2.5">Invoice</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {transactions.map((tx) => (
                    <tr key={tx._id} className="text-zinc-200">
                      <td className="py-3 pr-4 whitespace-nowrap">{formatDate(tx.createdAt)}</td>
                      <td className="py-3 pr-4 capitalize font-semibold">{tx.planCode}</td>
                      <td className="py-3 pr-4 capitalize text-zinc-400">{tx.actionType}</td>
                      <td className="py-3 pr-4 text-zinc-300 whitespace-nowrap">
                        {tx.paymentMethodDetails ||
                          (tx.paymentMethod ? tx.paymentMethod.toUpperCase() : '—')}
                      </td>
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
                      <td className="py-3 pr-4 font-mono text-[11px] text-zinc-300">
                        {tx.receiptNumber || '—'}
                      </td>
                      <td className="py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedTx(tx)}
                          className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[11px] font-semibold text-zinc-200 transition cursor-pointer"
                        >
                          View Receipt
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      {/* Tax Invoice / Payment Receipt Modal */}
      {selectedTx && (
        <div
          onClick={() => setSelectedTx(null)}
          className="animate-backdrop-in fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-sheet w-full max-w-lg rounded-3xl bg-zinc-900 border border-white/15 p-6 sm:p-7 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-red-500">
                  AdiCinemas Tax Invoice
                </p>
                <h3 className="text-xl font-black text-white capitalize mt-0.5">
                  {selectedTx.planCode} Plan ({selectedTx.actionType})
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Issued {formatDate(selectedTx.paidAt || selectedTx.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="text-zinc-400 hover:text-white text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-zinc-950 border border-white/10 rounded-2xl p-4">
              <div>
                <p className="text-zinc-500 text-[10px] uppercase">Billed To</p>
                <p className="font-semibold text-white mt-0.5">{user?.name || 'Member'}</p>
                <p className="text-zinc-400 truncate">{user?.email || '—'}</p>
              </div>
              <div>
                <p className="text-zinc-500 text-[10px] uppercase">Payment Method</p>
                <p className="font-semibold text-white mt-0.5">
                  {selectedTx.paymentMethodDetails ||
                    (selectedTx.paymentMethod
                      ? selectedTx.paymentMethod.toUpperCase()
                      : 'Test Mode')}
                </p>
                <p className="text-zinc-400 uppercase text-[10px] mt-0.5">
                  Status: {selectedTx.status}
                </p>
              </div>
              <div>
                <p className="text-zinc-500 text-[10px] uppercase">Receipt #</p>
                <p className="font-mono text-zinc-200 mt-0.5">
                  {selectedTx.receiptNumber || 'Pending'}
                </p>
              </div>
              <div>
                <p className="text-zinc-500 text-[10px] uppercase">Order / Payment ID</p>
                <p className="font-mono text-zinc-300 mt-0.5 truncate" title={selectedTx.orderId}>
                  {selectedTx.paymentId || selectedTx.orderId}
                </p>
              </div>
            </div>

            <div className="space-y-2 text-xs border-t border-white/10 pt-4">
              <div className="flex justify-between text-zinc-400">
                <span>Subscription Base Amount (excl. GST)</span>
                <span>₹{((selectedTx.amountInr || 0) / 1.18).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>IGST / CGST+SGST (18% included)</span>
                <span>₹{((selectedTx.amountInr || 0) - (selectedTx.amountInr || 0) / 1.18).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-base font-black text-white border-t border-white/10 pt-2">
                <span>Total Paid (INR)</span>
                <span>₹{selectedTx.amountInr}</span>
              </div>
            </div>

            {selectedTx.failureReason && (
              <p className="text-xs text-red-300 bg-red-500/10 border border-red-500/25 rounded-xl p-3">
                Failure Note: {selectedTx.failureReason}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition cursor-pointer"
              >
                Print / Save PDF
              </button>
              <button
                type="button"
                onClick={() => setSelectedTx(null)}
                className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
