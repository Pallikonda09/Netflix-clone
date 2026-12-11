'use client';

export function HeroSkeleton() {
  return (
    <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-surface min-h-[380px] sm:min-h-[460px] flex items-end p-6 sm:p-10 lg:p-12 skeleton-shimmer">
      <div className="space-y-4 w-full max-w-xl">
        <div className="flex gap-2">
          <div className="w-28 h-5 rounded-full bg-white/10" />
          <div className="w-20 h-5 rounded-full bg-white/10" />
        </div>
        <div className="w-3/4 h-11 rounded-xl bg-white/10" />
        <div className="w-full h-4 rounded-lg bg-white/10" />
        <div className="w-4/5 h-4 rounded-lg bg-white/10" />
        <div className="flex gap-3 pt-2">
          <div className="w-32 h-11 rounded-xl bg-red-600/35" />
          <div className="w-28 h-11 rounded-xl bg-white/10" />
        </div>
      </div>
    </div>
  );
}

export function RowSkeleton({ count = 4, variant = 'landscape' }) {
  return (
    <div className="space-y-3.5">
      <div className="w-52 h-6 rounded-lg skeleton-shimmer" />
      <div className="flex gap-4 overflow-hidden">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            style={{ '--stagger': idx }}
            className={`stagger-item shrink-0 rounded-2xl skeleton-shimmer border border-white/5 ${
              variant === 'poster'
                ? 'w-[175px] sm:w-[205px] aspect-[2/3]'
                : 'w-[270px] sm:w-[300px] aspect-video'
            }`}
          />
        ))}
      </div>
    </div>
  );
}

export function GridSkeleton({ count = 8 }) {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          style={{ '--stagger': idx }}
          className="stagger-item aspect-video rounded-2xl skeleton-shimmer border border-white/5"
        />
      ))}
    </div>
  );
}
