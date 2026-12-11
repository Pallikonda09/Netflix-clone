export default function GlobalLoading() {
  return (
    <div className="min-h-screen bg-ink text-white px-4 sm:px-8 lg:px-12 py-6 space-y-10">
      {/* Top Navbar Placeholder */}
      <div className="max-w-[1440px] mx-auto flex items-center justify-between h-12">
        <div className="flex items-center gap-3">
          <span className="text-xl sm:text-2xl font-black tracking-tighter bg-gradient-to-r from-red-600 via-red-500 to-rose-400 bg-clip-text text-transparent animate-pulse">
            ADICINEMAS
          </span>
          <span className="w-2 h-2 rounded-full bg-red-600 animate-ping" />
        </div>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl skeleton-shimmer" />
          <div className="w-24 h-9 rounded-xl skeleton-shimmer" />
        </div>
      </div>

      {/* Hero Billboard Skeleton */}
      <div className="max-w-[1440px] mx-auto space-y-10">
        <div className="h-[380px] sm:h-[440px] rounded-3xl skeleton-shimmer border border-white/10 p-8 sm:p-12 flex flex-col justify-end gap-4">
          <div className="w-28 h-5 rounded-full bg-white/10" />
          <div className="w-2/3 max-w-md h-10 rounded-xl bg-white/10" />
          <div className="w-full max-w-lg h-4 rounded-lg bg-white/10" />
          <div className="flex gap-3 pt-2">
            <div className="w-32 h-11 rounded-xl bg-red-600/40" />
            <div className="w-28 h-11 rounded-xl bg-white/10" />
          </div>
        </div>

        {/* Rows Skeleton */}
        {[1, 2].map((row) => (
          <div key={row} className="space-y-4">
            <div className="w-48 h-6 rounded-lg skeleton-shimmer" />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((card) => (
                <div
                  key={card}
                  className="aspect-video rounded-2xl skeleton-shimmer border border-white/5"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
