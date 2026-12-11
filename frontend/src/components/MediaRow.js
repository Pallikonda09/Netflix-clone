'use client';

import { useRef } from 'react';

export default function MediaRow({
  title,
  subtitle = '',
  badge = '',
  action = null,
  children,
}) {
  const scrollerRef = useRef(null);

  const scrollRow = (direction) => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(300, el.clientWidth * 0.8);
    el.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  return (
    <section className="space-y-3.5 group/row">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="text-lg sm:text-xl font-bold tracking-tight text-white truncate">
            {title}
          </h2>
          {badge && (
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-red-600/15 border border-red-500/30 text-red-400 shrink-0">
              {badge}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3">
          {subtitle && (
            <span className="text-xs text-zinc-500 hidden sm:inline">{subtitle}</span>
          )}
          {action}
        </div>
      </div>

      <div className="relative">
        {/* Left Arrow */}
        <button
          type="button"
          onClick={() => scrollRow('left')}
          aria-label={`Scroll ${title} left`}
          className="hidden md:flex items-center justify-center absolute left-0 top-1/2 -translate-y-1/2 z-20 w-10 h-20 rounded-r-2xl bg-black/75 hover:bg-black/95 border border-white/10 text-white opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer shadow-xl"
        >
          ‹
        </button>

        {/* Scroll Track */}
        <div
          ref={scrollerRef}
          className="flex gap-4 overflow-x-auto no-scrollbar scroll-smooth py-1.5"
        >
          {children}
        </div>

        {/* Right Arrow */}
        <button
          type="button"
          onClick={() => scrollRow('right')}
          aria-label={`Scroll ${title} right`}
          className="hidden md:flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 z-20 w-10 h-20 rounded-l-2xl bg-black/75 hover:bg-black/95 border border-white/10 text-white opacity-0 group-hover/row:opacity-100 transition-opacity cursor-pointer shadow-xl"
        >
          ›
        </button>
      </div>
    </section>
  );
}
