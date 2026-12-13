
// 'use client';

// import { useEffect, useId, useMemo, useState } from 'react';
// import { useRouter } from 'next/navigation';

// /* ---------- Showcase "posters" (abstract, no copyrighted art) ---------- */
// const POSTERS = [
//   { t: 'Midnight Signal', g: 'Thriller', c: 'from-red-700 to-zinc-900' },
//   { t: 'Paper Planets', g: 'Animation', c: 'from-indigo-600 to-fuchsia-800' },
//   { t: 'The Long Monsoon', g: 'Drama', c: 'from-emerald-700 to-slate-900' },
//   { t: 'Neon Harbour', g: 'Sci-Fi', c: 'from-cyan-600 to-blue-950' },
//   { t: 'Last Train Home', g: 'Romance', c: 'from-amber-600 to-rose-900' },
//   { t: 'Static', g: 'Horror', c: 'from-zinc-600 to-black' },
//   { t: 'Saffron Road', g: 'Adventure', c: 'from-orange-600 to-red-950' },
//   { t: 'Glass Ocean', g: 'Mystery', c: 'from-sky-600 to-violet-950' },
// ];

// function PosterColumn({ items, className }) {
//   // Duplicate the list so the -50% translate loops seamlessly
//   const loop = [...items, ...items];
//   return (
//     <div className={`flex flex-col gap-4 ${className}`} aria-hidden="true">
//       {loop.map((p, i) => (
//         <div
//           key={i}
//           className={`aspect-[2/3] rounded-xl bg-gradient-to-br ${p.c} border border-white/10 p-4 flex flex-col justify-end`}
//         >
//           <p className="text-[11px] text-white/60">{p.g}</p>
//           <p className="text-base font-semibold leading-tight">{p.t}</p>
//         </div>
//       ))}
//     </div>
//   );
// }

// /* ---------- Small helpers ---------- */
// function EyeIcon({ off }) {
//   return (
//     <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
//       {off ? (
//         <>
//           <path d="M3 3l18 18" />
//           <path d="M10.6 6.1A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.2 3.9M6.4 7.6A16.6 16.6 0 0 0 2.5 12S6 18 12 18c1.3 0 2.5-.3 3.6-.7" />
//           <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
//         </>
//       ) : (
//         <>
//           <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z" />
//           <circle cx="12" cy="12" r="3" />
//         </>
//       )}
//     </svg>
//   );
// }

// function Spinner() {
//   return (
//     <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
//       <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
//       <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
//     </svg>
//   );
// }

// function strengthOf(pw) {
//   let s = 0;
//   if (pw.length >= 8) s++;
//   if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
//   if (/\d/.test(pw)) s++;
//   if (/[^A-Za-z0-9]/.test(pw)) s++;
//   return s; // 0–4
// }

// const STRENGTH_LABEL = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'];
// const STRENGTH_COLOR = ['bg-zinc-700', 'bg-red-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'];

// /* ---------- Page ---------- */
// export default function LoginPage() {
//   const router = useRouter();
//   const uid = useId();
//   const [isRegister, setIsRegister] = useState(false);
//   const [name, setName] = useState('');
//   const [email, setEmail] = useState('');
//   const [password, setPassword] = useState('');
//   const [showPassword, setShowPassword] = useState(false);
//   const [error, setError] = useState('');
//   const [loading, setLoading] = useState(false);
//   // Inputs stay read-only until focused, so browsers can't auto-fill them on load
//   const [armed, setArmed] = useState(false);
//   const noFill = { readOnly: !armed, onFocus: () => setArmed(true) };

//   const strength = useMemo(() => strengthOf(password), [password]);

//   const switchMode = (register) => {
//     setIsRegister(register);
//     setError('');
//   };

//   const handleSubmit = async (e) => {
//     e.preventDefault();
//     setError('');
//     setLoading(true);

//     const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
//     const payload = isRegister ? { name, email, password } : { email, password };

//     try {
//       const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${endpoint}`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json' },
//         body: JSON.stringify(payload),
//       });

//       const data = await res.json();
//       if (!res.ok) throw new Error(data.message || 'Authentication failed');

//     localStorage.setItem('token', data.token);

// if (data.user) {
//   localStorage.setItem('user', JSON.stringify(data.user));
// }

// if (data.user?.role === 'admin') {
//   router.push('/admin');
// } else {
//   router.push('/');
// }
//     } catch (err) {
//       setError(err.message || 'Something went wrong. Check your connection and try again.');
//     } finally {
//       setLoading(false);
//     }
//   }
//   const tab = (active) =>
//     `flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
//       active ? 'bg-white text-zinc-900 shadow' : 'text-zinc-400 hover:text-white'
//     }`;

//   return (
//     <main className="grid min-h-screen bg-ink text-white lg:grid-cols-[1.1fr_1fr]">
//       {/* ============ Left: poster reel (desktop only) ============ */}
//       <section className="relative hidden overflow-hidden border-r border-line bg-surface lg:block">
//         <div className="absolute inset-0 grid grid-cols-3 gap-4 px-8 -rotate-6 scale-125 reel-mask">
//           <PosterColumn items={POSTERS.slice(0, 4)} className="animate-reel-up" />
//           <PosterColumn items={POSTERS.slice(4, 8)} className="animate-reel-down mt-10" />
//           <PosterColumn items={[...POSTERS].reverse().slice(0, 4)} className="animate-reel-up" />
//         </div>

//         {/* Readability scrim + tagline */}
//         <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/30" />
//         <div className="absolute inset-x-0 bottom-0 p-12">
//           <p className="max-w-sm text-3xl font-semibold leading-tight tracking-tight text-balance">
//             Tell us the mood. We’ll pick tonight’s movie.
//           </p>
//           <p className="mt-3 max-w-sm text-sm text-zinc-400">
//             AI recommendations that learn from what you actually finish watching.
//           </p>
//         </div>
//       </section>

//       {/* ============ Right: auth form ============ */}
//       <section className="relative flex flex-col px-6 py-8 sm:px-12">
//         <header className="flex items-center gap-2 animate-rise">
//           <span className="text-xl font-black tracking-tighter text-brand">ADICINEMAS</span>
//           <span className="rounded-md border border-line bg-white/5 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-300">
//             AI
//           </span>
//         </header>

//         <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
//           <div className="animate-rise" style={{ animationDelay: '80ms' }}>
//             {/* Mode switch */}
//             <div role="tablist" aria-label="Authentication mode" className="mb-8 flex rounded-xl border border-line bg-surface p-1">
//               <button type="button" role="tab" aria-selected={!isRegister} onClick={() => switchMode(false)} className={tab(!isRegister)}>
//                 Sign in
//               </button>
//               <button type="button" role="tab" aria-selected={isRegister} onClick={() => switchMode(true)} className={tab(isRegister)}>
//                 Create account
//               </button>
//             </div>

//             <h1 className="text-3xl font-semibold tracking-tight">
//               {isRegister ? 'Start watching smarter' : 'Welcome back'}
//             </h1>
//             <p className="mt-2 text-sm text-zinc-400">
//               {isRegister
//                 ? 'Create a free account to get picks tailored to you.'
//                 : 'Sign in to pick up where you left off.'}
//             </p>

//             {/* Error (announced to screen readers) */}
//             <div aria-live="assertive">
//               {error && (
//                 <div role="alert" className="animate-pop mt-6 flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
//                   <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
//                     <circle cx="12" cy="12" r="9" /><path d="M12 8v5M12 16h.01" />
//                   </svg>
//                   <span>{error}</span>
//                 </div>
//               )}
//             </div>

//             <form onSubmit={handleSubmit} autoComplete="off" className="mt-6 space-y-5">
//               {isRegister && (
//                 <div className="animate-pop">
//                   <label htmlFor={`${uid}-name`} className="mb-1.5 block text-sm font-medium text-zinc-300">
//                     Full name
//                   </label>
//                   <input
//                     id={`${uid}-name`}
//                     type="text"
//                     autoComplete="off"
//                     {...noFill}
//                     placeholder="Aditya Pallikonda"
//                     value={name}
//                     onChange={(e) => setName(e.target.value)}
//                     required
//                     className="field"
//                   />
//                 </div>
//               )}

//               <div>
//                 <label htmlFor={`${uid}-email`} className="mb-1.5 block text-sm font-medium text-zinc-300">
//                   Email
//                 </label>
//                 <input
//                   id={`${uid}-email`}
//                   type="email"
//                   autoComplete="off"
//                   {...noFill}
//                   placeholder="you@example.com"
//                   value={email}
//                   onChange={(e) => setEmail(e.target.value)}
//                   required
//                   className="field"
//                 />
//               </div>

//               <div>
//                 <label htmlFor={`${uid}-pw`} className="mb-1.5 block text-sm font-medium text-zinc-300">
//                   Password
//                 </label>
//                 <div className="relative">
//                   <input
//                     id={`${uid}-pw`}
//                     type={showPassword ? 'text' : 'password'}
//                     autoComplete="new-password"
//                     {...noFill}
//                     placeholder={isRegister ? 'At least 8 characters' : 'Your password'}
//                     value={password}
//                     onChange={(e) => setPassword(e.target.value)}
//                     required
//                     minLength={isRegister ? 8 : undefined}
//                     className="field pr-12"
//                   />
//                   <button
//                     type="button"
//                     onClick={() => setShowPassword((v) => !v)}
//                     aria-label={showPassword ? 'Hide password' : 'Show password'}
//                     aria-pressed={showPassword}
//                     className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-zinc-400 transition-colors hover:text-white"
//                   >
//                     <EyeIcon off={showPassword} />
//                   </button>
//                 </div>

//                 {isRegister && password && (
//                   <div className="animate-pop mt-2.5" aria-live="polite">
//                     <div className="flex gap-1.5">
//                       {[1, 2, 3, 4].map((n) => (
//                         <span
//                           key={n}
//                           className={`h-1 flex-1 rounded-full transition-colors ${
//                             strength >= n ? STRENGTH_COLOR[strength] : 'bg-zinc-800'
//                           }`}
//                         />
//                       ))}
//                     </div>
//                     <p className="mt-1.5 text-xs text-zinc-400">Password strength: {STRENGTH_LABEL[strength]}</p>
//                   </div>
//                 )}
//               </div>

//               <button
//                 type="submit"
//                 disabled={loading}
//                 className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-semibold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-soft active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
//               >
//                 {loading && <Spinner />}
//                 {loading
//                   ? isRegister ? 'Creating account…' : 'Signing in…'
//                   : isRegister ? 'Create account' : 'Sign in'}
//               </button>
//             </form>

//             <p className="mt-8 text-center text-sm text-zinc-400">
//               {isRegister ? 'Already have an account?' : 'New to AdiCinemas?'}{' '}
//               <button
//                 type="button"
//                 onClick={() => switchMode(!isRegister)}
//                 className="font-medium text-white underline decoration-white/30 underline-offset-4 transition hover:decoration-brand-soft"
//               >
//                 {isRegister ? 'Sign in' : 'Create an account'}
//               </button>
//             </p>
//           </div>
//         </div>
//       </section>
//     </main>
//   );
// }






'use client';

import { Suspense, useEffect, useId, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast, queueToast } from '../../components/ui/ToastProvider';

/* ---------- Showcase posters ---------- */
const POSTERS = [
  { t: 'Midnight Signal', g: 'Thriller', c: 'from-red-700 to-zinc-900' },
  { t: 'Paper Planets', g: 'Animation', c: 'from-indigo-600 to-fuchsia-800' },
  { t: 'The Long Monsoon', g: 'Drama', c: 'from-emerald-700 to-slate-900' },
  { t: 'Neon Harbour', g: 'Sci-Fi', c: 'from-cyan-600 to-blue-950' },
  { t: 'Last Train Home', g: 'Romance', c: 'from-amber-600 to-rose-900' },
  { t: 'Static', g: 'Horror', c: 'from-zinc-600 to-black' },
  { t: 'Saffron Road', g: 'Adventure', c: 'from-orange-600 to-red-950' },
  { t: 'Glass Ocean', g: 'Mystery', c: 'from-sky-600 to-violet-950' },
];

function PosterColumn({ items, className = '' }) {
  const loop = [...items, ...items]; // duplicated so -50% translate loops seamlessly
  return (
    <div className={`flex flex-col ${className}`} aria-hidden="true">
      {loop.map((p, i) => (
        <div key={i} className="pb-4">
          <div
            className={`flex aspect-[2/3] flex-col justify-end rounded-xl border border-white/10 bg-gradient-to-br ${p.c} p-4`}
          >
            <p className="text-[11px] text-white/60">{p.g}</p>
            <p className="text-base font-semibold leading-tight">{p.t}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- Helpers ---------- */
function EyeIcon({ off }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {off ? (
        <>
          <path d="M3 3l18 18" />
          <path d="M10.6 6.1A10.7 10.7 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3.2 3.9M6.4 7.6A16.6 16.6 0 0 0 2.5 12S6 18 12 18c1.3 0 2.5-.3 3.6-.7" />
          <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
        </>
      ) : (
        <>
          <path d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  );
}

function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function strengthOf(pw) {
  let s = 0;
  if (pw.length >= 8) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return s; // 0–4
}

const STRENGTH_LABEL = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'];
const STRENGTH_COLOR = ['bg-zinc-700', 'bg-red-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'];

function clearAuth() {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  } catch {}
}

/* ---------- Page ---------- */
function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRegister = searchParams.get('mode') === 'register';
  const uid = useId();
  const { toast } = useToast();
  const [isRegister, setIsRegister] = useState(initialRegister);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    const redirectIfAuthenticated = () => {
      try {
        const existingToken = localStorage.getItem('token');
        if (existingToken) {
          const rawUser = localStorage.getItem('user');
          const parsedUser = rawUser ? JSON.parse(rawUser) : null;
          window.location.replace(parsedUser?.role === 'admin' ? '/admin' : '/');
          return true;
        }
      } catch {
        // Ignore storage errors and show login form
      }
      setCheckingSession(false);
      return false;
    };

    const t = setTimeout(redirectIfAuthenticated, 0);
    const onPageShow = () => {
      redirectIfAuthenticated();
    };
    window.addEventListener('pageshow', onPageShow);
    return () => {
      clearTimeout(t);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  const strength = useMemo(() => strengthOf(password), [password]);

  const switchMode = (register) => {
    setIsRegister(register);
    setError('');
    setNotice('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    setError('');
    setNotice('');

    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

    setLoading(true);
    clearAuth(); // remove any stale/broken token before trying again

    const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
    const payload = isRegister
      ? { name: name.trim(), email: email.trim(), password }
      : { email: email.trim(), password };

    try {
      const res = await fetch(`${base}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || `Request failed (${res.status})`);

      // Register succeeded but the API returned no token -> ask user to sign in
      if (!data.token) {
        if (isRegister) {
          setIsRegister(false);
          setPassword('');
          const msg = 'Account created! Please sign in.';
          setNotice(msg);
          toast.success(msg, 'Registered');
          return;
        }
        throw new Error('Server did not return a token.');
      }

      localStorage.setItem('token', data.token);
      if (data.user) localStorage.setItem('user', JSON.stringify(data.user));

      const successMsg = isRegister
        ? `Account created! Welcome to AdiCinemas, ${data.user?.name || name.trim()}.`
        : `Login successful! Welcome back, ${data.user?.name || 'Member'}.`;
      queueToast(successMsg, 'success', isRegister ? 'Welcome!' : 'Signed In');
      toast.success(successMsg, isRegister ? 'Welcome!' : 'Signed In');

      // Replace /login in browser history so Back button does not bounce back to login
      window.location.replace(data.user?.role === 'admin' ? '/admin' : '/');
    } catch (err) {
      const msg = err.message || 'Something went wrong. Check your connection and try again.';
      setError(msg);
      toast.error(msg, isRegister ? 'Registration Failed' : 'Login Failed');
    } finally {
      setLoading(false);
    }
  };

  const tab = (active) =>
    `flex-1 rounded-lg py-2 text-sm font-medium transition-colors ${
      active ? 'bg-white text-zinc-900 shadow' : 'text-zinc-400 hover:text-white'
    }`;

  if (checkingSession) {
    return (
      <main className="min-h-screen bg-ink text-white flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-zinc-400">
          <Spinner />
          <span>Checking session...</span>
        </div>
      </main>
    );
  }

  return (
    <main className="relative grid min-h-screen bg-ink text-white xl:grid-cols-[1.1fr_1fr] overflow-hidden">
      {/* Small / <=1024px Cinematic Ambient Backdrop (hidden on xl desktop split view) */}
      <div className="pointer-events-none absolute inset-0 xl:hidden overflow-hidden" aria-hidden="true">
        <div className="reel-mask absolute -inset-12 grid -rotate-6 grid-cols-2 sm:grid-cols-3 gap-3 opacity-30 blur-[1px]">
          <PosterColumn items={POSTERS.slice(0, 4)} className="animate-reel-up" />
          <PosterColumn items={POSTERS.slice(4, 8)} className="animate-reel-down mt-8" />
          <PosterColumn items={[...POSTERS].reverse().slice(0, 4)} className="hidden sm:flex animate-reel-up" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-b from-ink/85 via-ink/75 to-ink" />
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[320px] rounded-full bg-red-600/20 blur-3xl" />
      </div>

      {/* Left: poster reel (xl desktop split view) */}
      <section className="relative hidden overflow-hidden border-r border-line bg-surface xl:block">
        <div className="reel-mask absolute inset-0 grid -rotate-6 scale-125 grid-cols-3 gap-4 px-8">
          <PosterColumn items={POSTERS.slice(0, 4)} className="animate-reel-up" />
          <PosterColumn items={POSTERS.slice(4, 8)} className="animate-reel-down mt-10" />
          <PosterColumn items={[...POSTERS].reverse().slice(0, 4)} className="animate-reel-up" />
        </div>

        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-ink/30" />
        <div className="absolute inset-x-0 bottom-0 p-12">
          <p className="max-w-sm text-balance text-3xl font-semibold leading-tight tracking-tight">
            Tell us the mood. We’ll pick tonight’s movie.
          </p>
          <p className="mt-3 max-w-sm text-sm text-zinc-400">
            Smart recommendations that learn from what you actually finish watching.
          </p>
        </div>
      </section>

      {/* Right (or Centered Glass Card on mobile / tablet / 1024px): auth form */}
      <section className="relative z-10 flex flex-col px-4 py-6 sm:px-8 lg:px-12">
        <header className="animate-rise flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push('/')}
            className="flex items-center gap-2 cursor-pointer group"
          >
            <span className="text-xl sm:text-2xl font-black tracking-tighter text-brand group-hover:brightness-110 transition">
              ADICINEMAS
            </span>
          </button>
          <button
            type="button"
            onClick={() => router.push('/')}
            className="rounded-full border border-white/15 bg-white/10 hover:bg-white/20 px-3 py-1 text-[11px] font-semibold text-zinc-200 transition cursor-pointer"
          >
            ← Back to Home
          </button>
        </header>

        {/* Compact Showcase Strip for <=1024px / mobile & tablet */}
        <div className="xl:hidden mt-6 mx-auto w-full max-w-md space-y-2 animate-rise">
          <p className="text-center text-xs font-semibold text-zinc-300">
            Tell us your mood. Stream across all your devices.
          </p>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {POSTERS.slice(0, 4).map((p) => (
              <div
                key={p.t}
                className={`rounded-xl bg-gradient-to-br ${p.c} border border-white/15 px-3 py-1.5 text-left shadow-lg`}
              >
                <p className="text-[9px] uppercase tracking-wider text-white/70">{p.g}</p>
                <p className="text-[11px] font-bold text-white leading-tight">{p.t}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-md xl:max-w-sm flex-1 flex-col justify-center py-6 sm:py-8">
          <div
            className="animate-rise rounded-3xl border border-white/15 bg-zinc-950/80 backdrop-blur-2xl p-6 sm:p-8 shadow-2xl xl:rounded-none xl:border-0 xl:bg-transparent xl:backdrop-blur-none xl:p-0 xl:shadow-none"
            style={{ animationDelay: '80ms' }}
          >
            <div className="mb-8 flex rounded-xl border border-line bg-surface p-1">
              <button type="button" aria-pressed={!isRegister} onClick={() => switchMode(false)} className={tab(!isRegister)}>
                Sign in
              </button>
              <button type="button" aria-pressed={isRegister} onClick={() => switchMode(true)} className={tab(isRegister)}>
                Create account
              </button>
            </div>

            <h1 className="text-3xl font-semibold tracking-tight">
              {isRegister ? 'Start watching smarter' : 'Welcome back'}
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              {isRegister
                ? 'Create a free account to get picks tailored to you.'
                : 'Sign in to pick up where you left off.'}
            </p>

            {notice && (
              <div role="status" className="animate-pop mt-6 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                {notice}
              </div>
            )}

            {error && (
              <div role="alert" className="animate-pop mt-6 flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                <svg viewBox="0 0 24 24" className="mt-0.5 h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M12 8v5M12 16h.01" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              {isRegister && (
                <div className="animate-pop">
                  <label htmlFor={`${uid}-name`} className="mb-1.5 block text-sm font-medium text-zinc-300">
                    Full name
                  </label>
                  <input
                    id={`${uid}-name`}
                    name="name"
                    type="text"
                    autoComplete="name"
                    placeholder="Aditya Pallikonda"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className="field"
                  />
                </div>
              )}

              <div>
                <label htmlFor={`${uid}-email`} className="mb-1.5 block text-sm font-medium text-zinc-300">
                  Email
                </label>
                <input
                  id={`${uid}-email`}
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="field"
                />
              </div>

              <div>
                <label htmlFor={`${uid}-pw`} className="mb-1.5 block text-sm font-medium text-zinc-300">
                  Password
                </label>
                <div className="relative">
                  <input
                    id={`${uid}-pw`}
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    placeholder={isRegister ? 'At least 8 characters' : 'Your password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={isRegister ? 8 : undefined}
                    className="field pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-zinc-400 transition-colors hover:text-white"
                  >
                    <EyeIcon off={showPassword} />
                  </button>
                </div>

                {isRegister && password && (
                  <div className="animate-pop mt-2.5" aria-live="polite">
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4].map((n) => (
                        <span
                          key={n}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            strength >= n ? STRENGTH_COLOR[strength] : 'bg-zinc-800'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="mt-1.5 text-xs text-zinc-400">Password strength: {STRENGTH_LABEL[strength]}</p>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand py-3.5 font-semibold text-white shadow-lg shadow-brand/25 transition hover:bg-brand-soft active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {loading && <Spinner />}
                {loading
                  ? isRegister ? 'Creating account…' : 'Signing in…'
                  : isRegister ? 'Create account' : 'Sign in'}
              </button>
            </form>

            <p className="mt-8 text-center text-sm text-zinc-400">
              {isRegister ? 'Already have an account?' : 'New to AdiCinemas?'}{' '}
              <button
                type="button"
                onClick={() => switchMode(!isRegister)}
                className="font-medium text-white underline decoration-white/30 underline-offset-4 transition hover:decoration-brand-soft"
              >
                {isRegister ? 'Sign in' : 'Create an account'}
              </button>
            </p>
          </div>

          <div className="xl:hidden mt-6 flex flex-wrap items-center justify-center gap-2 text-[11px] text-zinc-400">
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">✦ Smart Mood Picks</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Kids & Multi-Profile</span>
            <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Cross-Device Sync</span>
          </div>
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-ink text-white flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-white/15 border-t-red-600 animate-spin" />
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}