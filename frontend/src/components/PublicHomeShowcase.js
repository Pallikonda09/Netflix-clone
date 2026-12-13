'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';

const HERO_SLIDES = [
  {
    id: 'orbit-zero',
    title: 'Orbit Zero',
    type: 'FEATURED SCI-FI',
    genre: 'Sci-Fi • Survival',
    year: 2026,
    rating: 'PG-13',
    accent: 'from-rose-600/35 via-fuchsia-600/15 to-transparent',
    badgeCls: 'bg-gradient-to-r from-red-600 to-rose-500 text-white',
    description:
      'When a solar flare severs communications with Earth, a lone orbital repair engineer must dock a damaged shuttle before oxygen runs out.',
    image:
      'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: '9th-gate',
    title: '9th Gate',
    type: 'ORIGINAL SERIES',
    genre: 'Mystery • Sci-Fi • Thriller',
    year: 2026,
    rating: 'PG-13',
    accent: 'from-cyan-500/30 via-indigo-600/15 to-transparent',
    badgeCls: 'bg-gradient-to-r from-cyan-500 to-blue-600 text-white',
    description:
      'Beneath an abandoned radio observatory, quantum physicists uncover a resonance frequency opening windows into parallel timelines.',
    image:
      'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'realm-of-dragons',
    title: 'Realm of Dragons',
    type: 'EPIC FANTASY SERIES',
    genre: 'Fantasy • Adventure',
    year: 2025,
    rating: 'PG-13',
    accent: 'from-amber-500/30 via-orange-600/15 to-transparent',
    badgeCls: 'bg-gradient-to-r from-amber-500 to-orange-600 text-zinc-950',
    description:
      'Across ancient citadels and frozen mountain passes, rival dragon-riders unite before an obsidian storm consumes the realm.',
    image:
      'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=85',
  },
  {
    id: 'saffron-road',
    title: 'Saffron Road',
    type: 'ADVENTURE FILM',
    genre: 'Adventure • Drama',
    year: 2026,
    rating: 'PG',
    accent: 'from-emerald-500/30 via-teal-600/15 to-transparent',
    badgeCls: 'bg-gradient-to-r from-emerald-500 to-teal-500 text-zinc-950',
    description:
      'Two estranged siblings set out on a cross-country motorcycle expedition from Mumbai to Ladakh following their grandfather’s map.',
    image:
      'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1400&q=85',
  },
];

const SHOWCASE_MOVIES = [
  {
    title: 'Tears of Steel',
    genre: 'Sci-Fi',
    year: 2025,
    rating: 'PG-13',
    glow: 'hover:border-cyan-400/60',
    tagColor: 'from-cyan-500 to-blue-600',
    image:
      'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Apex Velocity',
    genre: 'Action',
    year: 2026,
    rating: 'PG-13',
    glow: 'hover:border-amber-400/60',
    tagColor: 'from-amber-500 to-red-600',
    image:
      'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Neon Harbour',
    genre: 'Sci-Fi • Cyberpunk',
    year: 2025,
    rating: 'R',
    glow: 'hover:border-fuchsia-400/60',
    tagColor: 'from-fuchsia-500 to-purple-600',
    image:
      'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Glass Ocean',
    genre: 'Mystery',
    year: 2025,
    rating: 'PG-13',
    glow: 'hover:border-sky-400/60',
    tagColor: 'from-sky-500 to-indigo-600',
    image:
      'https://images.unsplash.com/photo-1505118380757-91f5f5632de0?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Wilderness Ridge',
    genre: 'Thriller',
    year: 2026,
    rating: 'PG-13',
    glow: 'hover:border-emerald-400/60',
    tagColor: 'from-emerald-500 to-teal-600',
    image:
      'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Last Train Home',
    genre: 'Romance',
    year: 2026,
    rating: 'PG',
    glow: 'hover:border-rose-400/60',
    tagColor: 'from-rose-500 to-pink-600',
    image:
      'https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Inferno Line',
    genre: 'Drama',
    year: 2025,
    rating: 'R',
    glow: 'hover:border-orange-400/60',
    tagColor: 'from-orange-500 to-red-600',
    image:
      'https://images.unsplash.com/photo-1486915309851-b0cc1f8a0084?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Sunday Carnival',
    genre: 'Family',
    year: 2026,
    rating: 'G',
    glow: 'hover:border-violet-400/60',
    tagColor: 'from-violet-500 to-fuchsia-600',
    image:
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=900&q=85',
  },
];

const SHOWCASE_SERIES = [
  {
    title: '9th Gate',
    seasons: '2 Seasons • 5 Episodes',
    genre: 'Mystery • Sci-Fi',
    rating: 'PG-13',
    gradient: 'from-indigo-600/35 to-cyan-500/20',
    image:
      'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Cyber Drift 2045',
    seasons: '1 Season • Ghost Firmware',
    genre: 'Sci-Fi • Action',
    rating: 'PG-13',
    gradient: 'from-fuchsia-600/35 to-rose-500/20',
    image:
      'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Meadow Tales',
    seasons: '1 Season • Kids Favorite',
    genre: 'Animation • Family',
    rating: 'G',
    gradient: 'from-emerald-500/35 to-lime-500/20',
    image:
      'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Redline Syndicate',
    seasons: '1 Season • Night Circuit',
    genre: 'Action • Crime',
    rating: 'R',
    gradient: 'from-red-600/35 to-amber-500/20',
    image:
      'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=900&q=85',
  },
];

const FEATURE_CARDS = [
  {
    title: 'Smart Mood Recommendations',
    desc: 'Type how you feel ("dark space mystery") and discover movies & series matched to your taste.',
    border: 'border-rose-500/30',
    bg: 'from-rose-600/20 via-zinc-900 to-zinc-950',
    iconBg: 'bg-rose-500/20 text-rose-300',
    icon: '✦',
  },
  {
    title: 'Cross-Device Playback Sync',
    desc: 'HTTP range streaming remembers every second you watched across phone, tablet, and desktop.',
    border: 'border-cyan-500/30',
    bg: 'from-cyan-600/20 via-zinc-900 to-zinc-950',
    iconBg: 'bg-cyan-500/20 text-cyan-300',
    icon: '▶',
  },
  {
    title: 'Kids & Multi-Profile Safety',
    desc: 'Up to 5 profiles per account with dedicated Kids mode filtering titles strictly to G & PG.',
    border: 'border-emerald-500/30',
    bg: 'from-emerald-600/20 via-zinc-900 to-zinc-950',
    iconBg: 'bg-emerald-500/20 text-emerald-300',
    icon: '★',
  },
  {
    title: 'Sessions & Razorpay Test Billing',
    desc: 'Manage logged-in devices remotely, receive security alerts, and switch 720p/1080p/4K plans.',
    border: 'border-amber-500/30',
    bg: 'from-amber-600/20 via-zinc-900 to-zinc-950',
    iconBg: 'bg-amber-500/20 text-amber-300',
    icon: '◈',
  },
];

const PLAN_PREVIEWS = [
  {
    name: 'Basic',
    price: '₹199',
    quality: '720p HD',
    screens: '1 Screen',
    accent: 'border-sky-500/35 from-sky-600/15 to-zinc-950',
  },
  {
    name: 'Standard',
    price: '₹499',
    quality: '1080p Full HD',
    screens: '2 Screens',
    popular: true,
    accent: 'border-red-500/55 from-red-600/25 via-rose-950/20 to-zinc-950',
  },
  {
    name: 'Premium',
    price: '₹649',
    quality: '4K Ultra HD',
    screens: '4 Screens',
    accent: 'border-amber-500/35 from-amber-600/15 to-zinc-950',
  },
];

export default function PublicHomeShowcase() {
  const router = useRouter();
  const [heroIdx, setHeroIdx] = useState(0);
  const [activeGenre, setActiveGenre] = useState('All');

  useEffect(() => {
    const timer = setInterval(() => {
      setHeroIdx((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, []);

  const hero = HERO_SLIDES[heroIdx];
  const genres = ['All', 'Sci-Fi', 'Action', 'Thriller', 'Mystery', 'Romance', 'Drama', 'Family'];
  const visibleMovies =
    activeGenre === 'All'
      ? SHOWCASE_MOVIES
      : SHOWCASE_MOVIES.filter((m) =>
          m.genre.toLowerCase().includes(activeGenre.toLowerCase())
        );
  const goToJoin = () => router.push('/login?mode=register');
  const goToSignIn = () => router.push('/login');

  return (
    <div className="min-h-screen bg-ink text-white flex flex-col relative overflow-x-hidden">
      {/* Ambient Colorful Background Glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-32 -left-24 w-[420px] h-[420px] rounded-full bg-red-600/15 blur-3xl" />
        <div className="absolute top-1/3 -right-28 w-[420px] h-[420px] rounded-full bg-indigo-600/15 blur-3xl" />
        <div className="absolute bottom-0 left-1/3 w-[380px] h-[380px] rounded-full bg-amber-500/10 blur-3xl" />
      </div>

      {/* Public Sticky Navbar */}
      <header className="sticky top-0 z-40 bg-ink/85 backdrop-blur-xl border-b border-white/10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="flex items-center gap-2 cursor-pointer"
            >
              <span className="text-xl sm:text-2xl font-black tracking-tighter bg-gradient-to-r from-red-500 via-rose-400 to-amber-400 bg-clip-text text-transparent">
                ADICINEMAS
              </span>
            </button>

            <nav className="hidden md:flex items-center gap-5 text-xs font-semibold text-zinc-300">
              <a href="#movies-showcase" className="hover:text-white transition">
                Movies
              </a>
              <a href="#series-showcase" className="hover:text-white transition">
                TV Series
              </a>
              <a href="#features-showcase" className="hover:text-white transition">
                Features
              </a>
              <a href="#plans-showcase" className="hover:text-white transition">
                Plans
              </a>
            </nav>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={goToSignIn}
              className="px-3.5 sm:px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={goToJoin}
              className="btn-press px-4 sm:px-5 py-2 rounded-xl bg-gradient-to-r from-red-600 via-rose-600 to-amber-500 hover:brightness-110 text-xs font-extrabold text-white shadow-lg shadow-red-600/30 cursor-pointer"
            >
              Join AdiCinemas
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-6 pb-16 space-y-14">
        {/* 1. Colorful Hero Billboard */}
        <section className="relative rounded-3xl overflow-hidden border border-white/15 bg-surface min-h-[420px] sm:min-h-[500px] flex items-end p-6 sm:p-10 lg:p-12 shadow-2xl">
          <Image
            key={hero.id}
            src={hero.image}
            alt={hero.title}
            fill
            unoptimized
            priority
            sizes="(max-width: 1440px) 100vw, 1440px"
            className="animate-hero-kenburns object-cover opacity-65 transition-opacity duration-700"
          />

          <div className={`absolute inset-0 bg-gradient-to-tr ${hero.accent}`} />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-black/25" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink/90 via-ink/45 to-transparent" />

          <div className="relative z-10 max-w-2xl space-y-4 animate-rise">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`px-3 py-1 rounded-full font-extrabold tracking-wider ${hero.badgeCls}`}>
                {hero.type}
              </span>
              <span className="text-zinc-100 font-semibold">{hero.genre}</span>
              <span className="text-zinc-400">•</span>
              <span className="text-zinc-200">{hero.year}</span>
              <span className="px-2 py-0.5 rounded bg-black/65 border border-white/15 text-zinc-200 font-bold">
                {hero.rating}
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.05]">
              {hero.title}
            </h1>

            <p className="text-sm sm:text-base text-zinc-200 leading-relaxed max-w-xl">
              {hero.description}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={goToJoin}
                className="btn-press animate-pulse-glow px-6 py-3.5 rounded-xl bg-gradient-to-r from-red-600 via-rose-500 to-amber-500 hover:brightness-110 text-white font-extrabold text-sm shadow-xl shadow-red-600/35 cursor-pointer flex items-center gap-2"
              >
                <span>▶</span>
                <span>Join AdiCinemas — Watch Now</span>
              </button>

              <button
                type="button"
                onClick={goToSignIn}
                className="btn-press px-5 py-3.5 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/20 text-white font-bold text-sm cursor-pointer"
              >
                Already a Member? Sign In
              </button>
            </div>

            <div className="flex items-center gap-2 pt-3">
              {HERO_SLIDES.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setHeroIdx(idx)}
                  aria-label={`Preview ${slide.title}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === heroIdx
                      ? 'w-10 bg-gradient-to-r from-red-500 to-amber-400'
                      : 'w-2.5 bg-white/30 hover:bg-white/60'
                  }`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* 2. Colorful Movies Poster Showcase */}
        <section id="movies-showcase" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-rose-400">
                20+ Curated Titles
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                Popular Movies on AdiCinemas
              </h2>
            </div>
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {genres.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setActiveGenre(g)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition cursor-pointer ${
                    activeGenre === g
                      ? 'bg-gradient-to-r from-red-600 to-rose-500 border-red-400 text-white shadow-md shadow-red-600/30'
                      : 'bg-surface border-white/10 text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {visibleMovies.map((movie, idx) => (
              <div
                key={movie.title}
                onClick={goToJoin}
                style={{ '--stagger': idx }}
                className={`stagger-item group relative rounded-2xl overflow-hidden bg-surface border border-white/10 ${movie.glow} cinema-card cursor-pointer shadow-xl`}
              >
                <div className="aspect-video relative overflow-hidden">
                  <Image
                    src={movie.image}
                    alt={movie.title}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 100vw, 320px"
                    className="object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/35 to-transparent" />

                  <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between">
                    <span
                      className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-gradient-to-r ${movie.tagColor} text-white shadow`}
                    >
                      {movie.genre}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/75 border border-white/15 text-zinc-200">
                      {movie.rating}
                    </span>
                  </div>

                  <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition duration-300 bg-black/30">
                    <span className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-extrabold shadow-xl">
                      ▶ Join to Watch
                    </span>
                  </div>

                  <div className="absolute bottom-3 left-3.5 right-3.5">
                    <h3 className="text-sm font-bold text-white truncate">{movie.title}</h3>
                    <p className="text-[11px] text-zinc-300">{movie.year} • HD Stream</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 3. Colorful TV Series Vertical Poster Row */}
        <section id="series-showcase" className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-cyan-400">
                Binge-Worthy Originals
              </span>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
                Featured TV Series & Seasons
              </h2>
            </div>
            <button
              type="button"
              onClick={goToJoin}
              className="self-start sm:self-auto text-xs font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer"
            >
              Create free account →
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            {SHOWCASE_SERIES.map((show, idx) => (
              <div
                key={show.title}
                onClick={goToJoin}
                style={{ '--stagger': idx }}
                className="stagger-item group relative rounded-2xl overflow-hidden bg-surface border border-white/10 hover:border-cyan-400/50 cinema-card cursor-pointer shadow-xl"
              >
                <div className="aspect-[2/3] relative overflow-hidden">
                  <Image
                    src={show.image}
                    alt={show.title}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 50vw, 280px"
                    className="object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className={`absolute inset-0 bg-gradient-to-tr ${show.gradient}`} />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/35 to-transparent" />

                  <div className="absolute top-3 left-3 right-3 flex items-center justify-between">
                    <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-red-600/90 text-white">
                      TOP #{idx + 1} SERIES
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/75 border border-white/15 text-zinc-200">
                      {show.rating}
                    </span>
                  </div>

                  <div className="absolute bottom-3.5 left-3.5 right-3.5 space-y-1">
                    <p className="text-[11px] font-semibold text-cyan-300">{show.genre}</p>
                    <h3 className="text-base sm:text-lg font-black text-white leading-tight">
                      {show.title}
                    </h3>
                    <p className="text-[11px] text-zinc-300">{show.seasons}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 4. Colorful Feature Highlights */}
        <section id="features-showcase" className="space-y-5">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-emerald-400">
              Built for Modern Streaming
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Everything Inside AdiCinemas
            </h2>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FEATURE_CARDS.map((feat) => (
              <div
                key={feat.title}
                className={`rounded-2xl border ${feat.border} bg-gradient-to-br ${feat.bg} p-5 space-y-3 shadow-lg`}
              >
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center text-base font-black ${feat.iconBg}`}
                >
                  {feat.icon}
                </span>
                <h3 className="text-sm font-bold text-white">{feat.title}</h3>
                <p className="text-xs text-zinc-300 leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* 5. Plans Preview + Join CTA Banner */}
        <section id="plans-showcase" className="space-y-6">
          <div className="text-center max-w-xl mx-auto space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-amber-400">
              Flexible Memberships
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Pick a Plan That Fits Your Screen
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              Join free in seconds and test upgrades, UPI/Card checkout, and GST receipts in Test Mode.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-5">
            {PLAN_PREVIEWS.map((plan) => (
              <div
                key={plan.name}
                className={`rounded-3xl border bg-gradient-to-br ${plan.accent} p-6 flex flex-col justify-between space-y-5`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-black text-white">{plan.name}</h3>
                    {plan.popular && (
                      <span className="text-[10px] font-extrabold px-2.5 py-0.5 rounded-full bg-red-600 text-white">
                        MOST POPULAR
                      </span>
                    )}
                  </div>
                  <p className="text-3xl font-black text-white">
                    {plan.price}
                    <span className="text-xs font-medium text-zinc-400"> / month</span>
                  </p>
                  <p className="text-xs text-zinc-300">
                    {plan.quality} • {plan.screens}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={goToJoin}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    plan.popular
                      ? 'bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-600/25'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  Join AdiCinemas
                </button>
              </div>
            ))}
          </div>

          {/* Final Vibrant CTA Strip */}
          <div className="rounded-3xl border border-white/15 bg-gradient-to-r from-red-600/25 via-fuchsia-600/20 to-amber-500/20 p-6 sm:p-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1.5">
              <h3 className="text-xl sm:text-2xl font-black text-white">
                Ready to start streaming smarter?
              </h3>
              <p className="text-xs sm:text-sm text-zinc-200">
                Create your account or sign in to unlock all 20+ movies, TV series, and personalized picks.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={goToSignIn}
                className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white cursor-pointer transition"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={goToJoin}
                className="btn-press px-6 py-3 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 text-xs font-extrabold text-white shadow-xl shadow-red-600/30 cursor-pointer"
              >
                Join AdiCinemas Free →
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Public Home Footer */}
      <footer className="relative z-10 border-t border-white/10 bg-zinc-950/85 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-zinc-400">
          <div className="flex items-center gap-2.5">
            <span className="text-base font-black tracking-tighter bg-gradient-to-r from-red-500 to-amber-400 bg-clip-text text-transparent">
              ADICINEMAS
            </span>
            <span>•</span>
            <span>Streaming Platform</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={goToSignIn} className="hover:text-white cursor-pointer">
              Sign In
            </button>
            <button type="button" onClick={goToJoin} className="hover:text-white cursor-pointer">
              Join AdiCinemas
            </button>
            <a href="#movies-showcase" className="hover:text-white">
              Movies
            </a>
            <a href="#series-showcase" className="hover:text-white">
              Series
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
