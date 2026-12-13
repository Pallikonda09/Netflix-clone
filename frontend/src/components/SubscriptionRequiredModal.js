'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const DEFAULT_PLANS = [
  { code: 'basic', name: 'Basic', priceInr: 199, maxQuality: '720p HD', maxConcurrentDevices: 1 },
  {
    code: 'standard',
    name: 'Standard',
    priceInr: 499,
    maxQuality: '1080p Full HD',
    maxConcurrentDevices: 2,
    isPopular: true,
  },
  { code: 'premium', name: 'Premium', priceInr: 649, maxQuality: '4K Ultra HD', maxConcurrentDevices: 4 },
];

export default function SubscriptionRequiredModal({
  title = '',
  plans = [],
  onClose,
}) {
  const router = useRouter();

  useEffect(() => {
    if (!title) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, title]);

  if (!title) return null;

  const displayPlans = plans.length > 0 ? plans : DEFAULT_PLANS;

  return (
    <div
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-sheet relative w-full max-w-2xl rounded-3xl bg-zinc-900 border border-white/15 p-6 sm:p-8 space-y-6 shadow-2xl my-6"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close membership prompt"
          className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/10 hover:bg-red-600 text-white text-sm font-bold flex items-center justify-center transition cursor-pointer"
        >
          ✕
        </button>

        <div className="space-y-2 pr-8">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300">
            Membership Required
          </span>
          <h2 className="text-xl sm:text-2xl font-black text-white">
            Subscribe to watch &ldquo;{title}&rdquo;
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            New accounts require an active Basic, Standard, or Premium plan to stream movies and TV series. Complete Test Mode checkout in seconds with zero real money charged.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3.5">
          {displayPlans.map((plan) => (
            <div
              key={plan.code}
              className={`rounded-2xl p-4 border flex flex-col justify-between space-y-4 ${
                plan.isPopular
                  ? 'bg-gradient-to-br from-red-600/20 via-zinc-950 to-zinc-950 border-red-500/50'
                  : 'bg-zinc-950 border-white/10'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-black text-white">{plan.name}</span>
                  {plan.isPopular && (
                    <span className="text-[9px] font-extrabold px-2 py-0.5 rounded-full bg-red-600 text-white">
                      POPULAR
                    </span>
                  )}
                </div>
                <p className="text-xl font-black text-white">
                  ₹{plan.priceInr}
                  <span className="text-[11px] font-normal text-zinc-400">/mo</span>
                </p>
                <p className="text-[11px] text-zinc-400">
                  {plan.maxQuality} • {plan.maxConcurrentDevices}{' '}
                  {plan.maxConcurrentDevices === 1 ? 'Screen' : 'Screens'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  router.push(`/billing/checkout?plan=${encodeURIComponent(plan.code)}&action=subscribe`);
                }}
                className={`w-full py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  plan.isPopular
                    ? 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/25'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                Choose {plan.name}
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              onClose?.();
              router.push('/billing');
            }}
            className="text-xs font-semibold text-red-400 hover:text-red-300 cursor-pointer"
          >
            Compare all plan benefits →
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-zinc-200 cursor-pointer"
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
}
