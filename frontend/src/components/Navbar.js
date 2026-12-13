'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

const AVATAR_GRADIENTS = [
  'from-red-600 to-rose-700',
  'from-sky-500 to-indigo-700',
  'from-emerald-500 to-teal-700',
  'from-amber-500 to-orange-700',
  'from-fuchsia-500 to-purple-700',
];

export function getProfileGradient(index = 0) {
  return AVATAR_GRADIENTS[index % AVATAR_GRADIENTS.length];
}

export default function Navbar({
  brandSubtitle = '',
  activeTab = 'home',
  onSelectTab = null,
  activeProfile = null,
  profiles = [],
  onSwitchProfile = null,
  onOpenAddProfile = null,
  user = null,
  onLogout = null,
  searchValue = '',
  onSearchChange = null,
  onSearchSubmit = null,
  onClearSearch = null,
  searching = false,
  actions = null,
}) {
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Guard browser back/forward cache (bfcache) and cross-tab sign-out
  useEffect(() => {
    const verifyAuthPresent = () => {
      try {
        if (!localStorage.getItem('token')) {
          window.location.replace('/login');
        }
      } catch {}
    };
    window.addEventListener('pageshow', verifyAuthPresent);
    window.addEventListener('storage', verifyAuthPresent);
    return () => {
      window.removeEventListener('pageshow', verifyAuthPresent);
      window.removeEventListener('storage', verifyAuthPresent);
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Keyboard shortcut: "/" opens navbar search when on browse page
  useEffect(() => {
    if (!onSearchChange) return;
    const onKeyDown = (e) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setSearchOpen(true);
        setTimeout(() => searchInputRef.current?.focus(), 40);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onSearchChange]);

  const navItems = onSelectTab
    ? [
        { id: 'home', label: 'Home' },
        { id: 'movies', label: 'Movies' },
        { id: 'series', label: 'TV Series' },
        { id: 'mylist', label: 'My List' },
      ]
    : [];

  const activeProfileIdx = Math.max(
    0,
    profiles.findIndex((p) => p._id === activeProfile?._id)
  );

  return (
    <nav
      className={`sticky top-0 z-40 transition-all duration-300 ${
        scrolled
          ? 'bg-ink/90 backdrop-blur-xl border-b border-white/10 shadow-2xl shadow-black/50'
          : 'bg-gradient-to-b from-black/90 via-black/60 to-transparent border-b border-white/5'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand + Browse Tabs */}
        <div className="flex items-center gap-6 lg:gap-8 min-w-0">
          <button
            type="button"
            onClick={() => {
              if (onClearSearch) onClearSearch();
              if (onSelectTab) {
                onSelectTab('home');
              } else {
                router.push('/');
              }
            }}
            className="flex items-center gap-2 cursor-pointer group shrink-0"
          >
            <span className="text-xl sm:text-2xl font-black tracking-tighter bg-gradient-to-r from-red-600 via-red-500 to-rose-400 bg-clip-text text-transparent group-hover:brightness-110 transition">
              ADICINEMAS
            </span>
            {brandSubtitle ? (
              <span className="hidden sm:inline-block rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                {brandSubtitle}
              </span>
            ) : (
              <span>
                
              </span>
            )}
          </button>

          {navItems.length > 0 && (
            <div className="hidden md:flex items-center gap-1">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectTab(item.id)}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      isActive
                        ? 'text-white bg-white/10'
                        : 'text-zinc-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}

          {activeProfile?.isKidsProfile && (
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 shrink-0">
              KIDS (G / PG)
            </span>
          )}
        </div>

        {/* Right: Quick Search, Custom Actions, Profile Menu */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {/* Expandable AI Search Bar (Browse page) */}
          {onSearchChange && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSearchSubmit?.(e);
              }}
              className={`hidden sm:flex items-center transition-all duration-300 rounded-xl border ${
                searchOpen || searchValue
                  ? 'w-64 lg:w-80 bg-zinc-900/95 border-white/20 px-3 py-1.5'
                  : 'w-9 h-9 justify-center bg-white/5 border-white/10 hover:bg-white/10'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  setTimeout(() => searchInputRef.current?.focus(), 40);
                }}
                aria-label="Toggle search"
                className="text-zinc-300 hover:text-white transition cursor-pointer shrink-0"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="M21 21l-4.35-4.35" strokeLinecap="round" />
                </svg>
              </button>

              {(searchOpen || searchValue) && (
                <>
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchValue}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Search moods or titles... ( / )"
                    className="ml-2 w-full bg-transparent text-xs text-white placeholder:text-zinc-500 focus:outline-none"
                  />
                  {searching ? (
                    <span className="w-3.5 h-3.5 border-2 border-red-500 border-t-transparent rounded-full animate-spin shrink-0" />
                  ) : (
                    searchValue && (
                      <button
                        type="button"
                        onClick={() => {
                          onClearSearch?.();
                          setSearchOpen(false);
                        }}
                        className="text-zinc-400 hover:text-white text-xs px-1 cursor-pointer"
                        aria-label="Clear search"
                      >
                        ✕
                      </button>
                    )
                  )}
                </>
              )}
            </form>
          )}

          {/* Optional extra action buttons for Admin/Settings pages */}
          {actions}

          {/* Mobile Browse Tabs Toggle */}
          {navItems.length > 0 && (
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="md:hidden px-2.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-zinc-200 cursor-pointer"
              aria-label="Toggle browse categories"
            >
              {navItems.find((n) => n.id === activeTab)?.label || 'Menu'} ▾
            </button>
          )}

          {/* Profile Switcher + Account Menu */}
          {activeProfile && (
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setShowProfileMenu((prev) => !prev)}
                className="flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-white/10 text-xs font-semibold transition cursor-pointer"
              >
                <span
                  className={`w-6 h-6 rounded-lg bg-gradient-to-br ${getProfileGradient(
                    activeProfileIdx
                  )} flex items-center justify-center text-[11px] font-bold uppercase text-white shadow`}
                >
                  {activeProfile.name?.[0] || 'U'}
                </span>
                <span className="hidden sm:inline max-w-[90px] truncate">
                  {activeProfile.name}
                </span>
                <span className="text-zinc-400 text-[10px]">▾</span>
              </button>

              {showProfileMenu && (
                <div className="animate-pop absolute right-0 mt-2.5 w-64 rounded-2xl bg-zinc-900/95 backdrop-blur-xl border border-white/15 shadow-2xl p-2 z-50">
                  <div className="px-3 py-2 border-b border-white/10 mb-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">
                      Switch Profile
                    </p>
                  </div>

                  <div className="space-y-0.5 max-h-56 overflow-y-auto">
                    {profiles.map((prof, idx) => {
                      const isSelected = prof._id === activeProfile._id;
                      return (
                        <button
                          key={prof._id}
                          type="button"
                          onClick={() => {
                            setShowProfileMenu(false);
                            onSwitchProfile?.(prof);
                          }}
                          className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                            isSelected
                              ? 'bg-red-600/20 text-white border border-red-500/30'
                              : 'hover:bg-white/5 text-zinc-200 border border-transparent'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-md bg-gradient-to-br ${getProfileGradient(
                                idx
                              )} flex items-center justify-center text-[11px] font-bold uppercase text-white shrink-0`}
                            >
                              {prof.name?.[0] || 'U'}
                            </span>
                            <span className="truncate">{prof.name}</span>
                          </span>
                          {prof.isKidsProfile ? (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              KIDS
                            </span>
                          ) : (
                            isSelected && <span className="text-red-400 text-[10px]">●</span>
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {profiles.length < 5 && onOpenAddProfile && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        onOpenAddProfile();
                      }}
                      className="w-full mt-1.5 px-3 py-2 rounded-xl text-left text-xs font-semibold text-zinc-300 hover:text-white hover:bg-white/5 transition cursor-pointer flex items-center gap-2"
                    >
                      <span className="w-6 h-6 rounded-md border border-dashed border-zinc-600 flex items-center justify-center text-sm">
                        +
                      </span>
                      Add Profile
                    </button>
                  )}

                  <div className="mt-2 pt-2 border-t border-white/10 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        router.push('/billing');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5 transition cursor-pointer"
                    >
                      Subscription & Billing
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setShowProfileMenu(false);
                        router.push('/settings/sessions');
                      }}
                      className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5 transition cursor-pointer"
                    >
                      Devices & Security
                    </button>

                    {user?.role === 'admin' && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setShowProfileMenu(false);
                            router.push('/admin');
                          }}
                          className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5 transition cursor-pointer"
                        >
                          Movies Studio (Admin)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowProfileMenu(false);
                            router.push('/admin/series');
                          }}
                          className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-zinc-300 hover:text-white hover:bg-white/5 transition cursor-pointer"
                        >
                          TV Series Studio (Admin)
                        </button>
                      </>
                    )}

                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowProfileMenu(false);
                          onLogout();
                        }}
                        className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-red-400 hover:bg-red-600/15 transition cursor-pointer"
                      >
                        Sign out of AdiCinemas
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Categories Drawer */}
      {mobileNavOpen && navItems.length > 0 && (
        <div className="md:hidden border-t border-white/10 bg-zinc-950/95 px-4 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  isActive ? 'bg-red-600 text-white' : 'bg-white/5 text-zinc-300'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      )}
    </nav>
  );
}
