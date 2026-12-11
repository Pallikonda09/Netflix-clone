'use client';

import { Suspense, useEffect, useState, useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Navbar from '../../../components/Navbar';
import { useToast } from '../../../components/ui/ToastProvider';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(false);
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const PAYMENT_METHODS = [
  { id: 'upi', label: 'UPI', badge: 'Instant' },
  { id: 'card', label: 'Card', badge: 'Visa / MC' },
  { id: 'netbanking', label: 'NetBanking', badge: 'All Banks' },
  { id: 'wallet', label: 'Wallets', badge: 'Paytm / PhonePe' },
];

const BANKS = ['HDFC Bank', 'ICICI Bank', 'State Bank of India', 'Axis Bank', 'Kotak Mahindra'];
const WALLETS = ['PhonePe', 'Paytm', 'Amazon Pay', 'Mobikwik'];

function CheckoutContent() {
  const router = useRouter();
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const planParam = searchParams.get('plan') || 'standard';
  const actionParam = searchParams.get('action') || 'subscribe';

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [razorpayConfigured, setRazorpayConfigured] = useState(false);
  const [loading, setLoading] = useState(true);

  // Payment method state
  const [method, setMethod] = useState('upi');
  const [upiId, setUpiId] = useState('success@razorpay');
  const [cardNumber, setCardNumber] = useState('4111 1111 1111 1111');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvv, setCardCvv] = useState('123');
  const [cardName, setCardName] = useState('');
  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [selectedWallet, setSelectedWallet] = useState(WALLETS[0]);

  const [processing, setProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [receipt, setReceipt] = useState(null);

  const loadPlanAndStatus = useCallback(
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
        const plans = data.plans || [];
        const match =
          plans.find((p) => p.code === planParam) ||
          plans.find((p) => p.code === 'standard') ||
          plans[0] ||
          null;
        setSelectedPlan(match);
        setRazorpayConfigured(Boolean(data.razorpayConfigured));
      } catch (err) {
        const msg = err.message || 'Failed to load plan details';
        setErrorMsg(msg);
        toast.error(msg, 'Checkout Error');
      } finally {
        setLoading(false);
      }
    },
    [API_URL, planParam, router, toast]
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
          const parsed = JSON.parse(storedUser);
          setUser(parsed);
          if (parsed?.name) setCardName(parsed.name);
        } catch {}
      }
      loadPlanAndStatus(storedToken);
    }, 0);
    return () => clearTimeout(t);
  }, [loadPlanAndStatus, router]);

  const buildPaymentDetails = () => {
    if (method === 'upi') return `UPI (${upiId.trim()})`;
    if (method === 'card') {
      const digits = cardNumber.replace(/\s+/g, '');
      return `Card •••• ${digits.slice(-4) || '1111'}`;
    }
    if (method === 'netbanking') return `NetBanking (${selectedBank})`;
    return `Wallet (${selectedWallet})`;
  };

  const validateInputs = () => {
    if (method === 'upi') {
      if (!/^[\w.-]+@[\w.-]+$/.test(upiId.trim())) {
        return 'Enter a valid UPI ID (e.g., success@razorpay or name@okaxis).';
      }
    } else if (method === 'card') {
      const digits = cardNumber.replace(/\s+/g, '');
      if (digits.length < 12 || digits.length > 19) {
        return 'Enter a valid 12–19 digit test card number.';
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry.trim())) {
        return 'Enter expiry as MM/YY.';
      }
      if (!/^\d{3,4}$/.test(cardCvv.trim())) {
        return 'Enter a valid 3 or 4 digit CVV.';
      }
    }
    return '';
  };

  const verifyPaymentOnBackend = async (payload) => {
    const res = await fetch(`${API_URL}/api/billing/verify-payment`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Payment verification failed');
    return data;
  };

  const handlePayNow = async (forceFailure = false) => {
    if (!selectedPlan || !token || processing) return;
    setErrorMsg('');

    if (!forceFailure && !razorpayConfigured) {
      const validationErr = validateInputs();
      if (validationErr) {
        setErrorMsg(validationErr);
        toast.error(validationErr, 'Invalid Payment Details');
        return;
      }
    }

    setProcessing(true);
    setProcessingStage('Creating secure Razorpay order...');

    try {
      const orderRes = await fetch(`${API_URL}/api/billing/create-order`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          planCode: selectedPlan.code,
          actionType: actionParam,
        }),
      });

      const orderData = await orderRes.json();
      if (!orderRes.ok) throw new Error(orderData.message || 'Could not initialize order');

      if (!orderData.isSimulated) {
        setProcessingStage('Opening Razorpay Test Mode Checkout...');
        const loaded = await loadRazorpayScript();
        if (!loaded) throw new Error('Unable to load Razorpay Checkout script.');

        const rzp = new window.Razorpay({
          key: orderData.keyId,
          amount: orderData.amountPaise,
          currency: orderData.currency,
          name: 'AdiCinemas',
          description: `${selectedPlan.name} Monthly Subscription`,
          order_id: orderData.orderId,
          prefill: {
            name: user?.name || cardName || '',
            email: user?.email || '',
          },
          theme: { color: '#e50914' },
          modal: {
            ondismiss: () => {
              setProcessing(false);
              setProcessingStage('');
              const msg = 'Checkout closed before payment completion.';
              setErrorMsg(msg);
              toast.info(msg, 'Payment Cancelled');
            },
          },
          handler: async (response) => {
            try {
              setProcessingStage('Verifying Razorpay HMAC signature...');
              const verified = await verifyPaymentOnBackend({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature,
                paymentMethod: method,
                paymentMethodDetails: buildPaymentDetails(),
              });
              setReceipt(verified);
              toast.success(`${selectedPlan.name} plan activated!`, 'Payment Successful');
            } catch (err) {
              setErrorMsg(err.message);
              toast.error(err.message, 'Payment Verification Failed');
            } finally {
              setProcessing(false);
              setProcessingStage('');
            }
          },
        });

        rzp.on('payment.failed', async (resp) => {
          try {
            await verifyPaymentOnBackend({
              orderId: orderData.orderId,
              paymentMethod: method,
              paymentMethodDetails: buildPaymentDetails(),
              simulateFailure: true,
              failureReason: resp?.error?.description || 'Razorpay payment failed',
            });
          } catch (err) {
            setErrorMsg(err.message);
            toast.error(err.message, 'Payment Failed');
          } finally {
            setProcessing(false);
            setProcessingStage('');
          }
        });

        rzp.open();
        return;
      }

      // Simulated Test Mode flow with authentic bank-step & HMAC verification
      setProcessingStage(`Authorizing ${buildPaymentDetails()}...`);
      await new Promise((r) => setTimeout(r, 700));
      setProcessingStage('Verifying HMAC-SHA256 signature on backend...');

      const shouldFail =
        forceFailure || (method === 'upi' && upiId.trim().toLowerCase().startsWith('fail'));

      const verified = await verifyPaymentOnBackend({
        orderId: orderData.orderId,
        testAuthSignature: orderData.testAuthSignature,
        paymentMethod: method,
        paymentMethodDetails: buildPaymentDetails(),
        simulateFailure: shouldFail,
        failureReason: shouldFail
          ? `Declined by ${buildPaymentDetails()} in Razorpay Test Mode`
          : undefined,
      });

      setReceipt(verified);
      toast.success(`${selectedPlan.name} subscription activated!`, 'Payment Successful');
    } catch (err) {
      const msg = err.message || 'Payment failed';
      setErrorMsg(msg);
      toast.error(msg, 'Payment Failed');
    } finally {
      if (!razorpayConfigured) {
        setProcessing(false);
        setProcessingStage('');
      }
    }
  };

  if (!token) return null;

  const totalInr = selectedPlan?.priceInr || 0;
  const baseInr = Math.round(totalInr / 1.18);
  const gstInr = Math.max(0, totalInr - baseInr);

  return (
    <div className="min-h-screen bg-ink text-white pb-24">
      <Navbar
        brandSubtitle="Secure Checkout"
        actions={
          <button
            type="button"
            onClick={() => router.push('/billing')}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition cursor-pointer"
          >
            ← Back to Plans
          </button>
        }
      />

      <main className="max-w-5xl mx-auto px-4 sm:px-8 pt-8">
        {loading ? (
          <div className="grid lg:grid-cols-[1.3fr_1fr] gap-6">
            <div className="h-96 rounded-3xl skeleton-shimmer" />
            <div className="h-80 rounded-3xl skeleton-shimmer" />
          </div>
        ) : receipt ? (
          /* Success Receipt Screen */
          <div className="animate-modal-sheet max-w-xl mx-auto rounded-3xl bg-surface border border-emerald-500/30 p-8 space-y-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <span className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 flex items-center justify-center text-xl font-bold">
                ✓
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                  Payment Verified & Activated
                </p>
                <h1 className="text-2xl font-black text-white">{receipt.message}</h1>
              </div>
            </div>

            <div className="rounded-2xl bg-zinc-950 border border-white/10 p-5 space-y-2.5 text-xs">
              <div className="flex justify-between">
                <span className="text-zinc-400">Receipt Number</span>
                <span className="font-mono font-bold text-white">
                  {receipt.transaction?.receiptNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Payment Method</span>
                <span className="font-semibold text-zinc-200">
                  {receipt.transaction?.paymentMethodDetails || receipt.transaction?.paymentMethod}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Amount Paid</span>
                <span className="font-bold text-white">₹{receipt.transaction?.amountInr} INR</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Order ID</span>
                <span className="font-mono text-zinc-400">{receipt.transaction?.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-400">Next Renewal</span>
                <span className="text-zinc-200">
                  {receipt.subscription?.currentPeriodEnd
                    ? new Date(receipt.subscription.currentPeriodEnd).toDateString()
                    : 'In 30 days'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => router.push('/')}
                className="btn-press flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
              >
                ▶ Start Streaming Now
              </button>
              <button
                type="button"
                onClick={() => router.push('/billing')}
                className="btn-press px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                Billing Dashboard
              </button>
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-[1.35fr_1fr] gap-8 items-start">
            {/* Left: Payment Method Form */}
            <section className="rounded-3xl bg-surface border border-white/10 p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h1 className="text-xl sm:text-2xl font-black">Complete Your Payment</h1>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {razorpayConfigured
                      ? 'Connected to Razorpay Test Mode Gateway'
                      : 'Razorpay Test Mode Flow · HMAC-SHA256 Backend Verified'}
                  </p>
                </div>
                <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                  TEST MODE (₹0 REAL CHARGE)
                </span>
              </div>

              {errorMsg && (
                <div className="animate-pop p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 font-semibold">
                  {errorMsg}
                </div>
              )}

              {/* Payment Method Tabs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PAYMENT_METHODS.map((pm) => {
                  const active = method === pm.id;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => {
                        setMethod(pm.id);
                        setErrorMsg('');
                      }}
                      className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                        active
                          ? 'bg-red-600/15 border-red-500 text-white'
                          : 'bg-zinc-950 border-white/10 text-zinc-400 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <p className="text-xs font-bold">{pm.label}</p>
                      <p className="text-[10px] opacity-75 mt-0.5">{pm.badge}</p>
                    </button>
                  );
                })}
              </div>

              {/* Dynamic Payment Details Form */}
              <div className="p-5 rounded-2xl bg-zinc-950 border border-white/10 space-y-4">
                {method === 'upi' && (
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-zinc-300">
                      UPI ID / VPA
                    </label>
                    <input
                      type="text"
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="success@razorpay"
                      className="field text-sm"
                    />
                    <div className="flex flex-wrap gap-2 text-[11px]">
                      <span className="text-zinc-500">Test VPAs:</span>
                      <button
                        type="button"
                        onClick={() => setUpiId('success@razorpay')}
                        className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 cursor-pointer"
                      >
                        success@razorpay (Pass)
                      </button>
                      <button
                        type="button"
                        onClick={() => setUpiId('failure@razorpay')}
                        className="px-2.5 py-0.5 rounded-full bg-red-500/15 text-red-300 cursor-pointer"
                      >
                        failure@razorpay (Fail)
                      </button>
                    </div>
                  </div>
                )}

                {method === 'card' && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Cardholder Name</label>
                      <input
                        type="text"
                        value={cardName}
                        onChange={(e) => setCardName(e.target.value)}
                        placeholder="Name on card"
                        className="field text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Test Card Number</label>
                      <input
                        type="text"
                        value={cardNumber}
                        onChange={(e) => setCardNumber(e.target.value)}
                        placeholder="4111 1111 1111 1111"
                        className="field text-sm font-mono"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">Expiry (MM/YY)</label>
                        <input
                          type="text"
                          value={cardExpiry}
                          onChange={(e) => setCardExpiry(e.target.value)}
                          placeholder="12/28"
                          className="field text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-zinc-400 mb-1">CVV</label>
                        <input
                          type="password"
                          maxLength={4}
                          value={cardCvv}
                          onChange={(e) => setCardCvv(e.target.value)}
                          placeholder="123"
                          className="field text-sm font-mono"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {method === 'netbanking' && (
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-zinc-300">
                      Select Your Bank
                    </label>
                    <div className="grid sm:grid-cols-2 gap-2">
                      {BANKS.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setSelectedBank(b)}
                          className={`p-3 rounded-xl border text-xs font-semibold text-left cursor-pointer transition ${
                            selectedBank === b
                              ? 'bg-red-600/15 border-red-500 text-white'
                              : 'bg-zinc-900 border-white/10 text-zinc-300'
                          }`}
                        >
                          {b}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {method === 'wallet' && (
                  <div className="space-y-3">
                    <label className="block text-xs font-semibold text-zinc-300">
                      Choose Mobile Wallet
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {WALLETS.map((w) => (
                        <button
                          key={w}
                          type="button"
                          onClick={() => setSelectedWallet(w)}
                          className={`p-3 rounded-xl border text-xs font-semibold text-left cursor-pointer transition ${
                            selectedWallet === w
                              ? 'bg-red-600/15 border-red-500 text-white'
                              : 'bg-zinc-900 border-white/10 text-zinc-300'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={processing}
                  onClick={() => handlePayNow(false)}
                  className="btn-press w-full py-3.5 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-bold text-white shadow-lg shadow-red-600/25 cursor-pointer disabled:opacity-60"
                >
                  {processing
                    ? processingStage || 'Processing Payment...'
                    : `Pay Securely ₹${totalInr} (${PAYMENT_METHODS.find((p) => p.id === method)?.label})`}
                </button>

                {!razorpayConfigured && (
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => handlePayNow(true)}
                    className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-400 hover:text-red-300 cursor-pointer disabled:opacity-50"
                  >
                    Simulate Payment Failure (Test Past-Due & Email Alert)
                  </button>
                )}
              </div>
            </section>

            {/* Right: Order Summary */}
            {selectedPlan && (
              <aside className="rounded-3xl bg-surface border border-white/10 p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-zinc-500 font-bold">
                      Order Summary
                    </p>
                    <h2 className="text-xl font-black text-white mt-0.5">
                      {selectedPlan.name} Plan
                    </h2>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-red-600/20 text-red-300 text-xs font-bold">
                    {selectedPlan.maxQuality}
                  </span>
                </div>

                <ul className="space-y-2 text-xs text-zinc-300">
                  {(selectedPlan.features || []).map((f) => (
                    <li key={f} className="flex items-center gap-2">
                      <span className="text-emerald-400 font-bold">✓</span>
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>

                <div className="pt-4 border-t border-white/10 space-y-2 text-xs">
                  <div className="flex justify-between text-zinc-400">
                    <span>Plan Subtotal</span>
                    <span>₹{baseInr}</span>
                  </div>
                  <div className="flex justify-between text-zinc-400">
                    <span>GST (18% included)</span>
                    <span>₹{gstInr}</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-white pt-2 border-t border-white/10">
                    <span>Total Due Today</span>
                    <span>₹{totalInr} / mo</span>
                  </div>
                </div>

                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  Cancel anytime from your Billing Dashboard. Payment signature is verified on the server before activating streaming access.
                </p>
              </aside>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ink text-white p-8 max-w-5xl mx-auto">
          <div className="h-96 rounded-3xl skeleton-shimmer" />
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
