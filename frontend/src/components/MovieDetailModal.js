'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import { resolveMovieArtwork } from '../lib/titleArtwork';

const FEEDBACK_BUTTONS = [
  { type: 'more_like_this', label: '👍 More Like This', activeCls: 'bg-emerald-500/20 border-emerald-400 text-emerald-200' },
  { type: 'already_watched', label: '✓ Already Watched', activeCls: 'bg-sky-500/20 border-sky-400 text-sky-200' },
  { type: 'not_interested', label: '✕ Not Interested', activeCls: 'bg-red-500/20 border-red-400 text-red-200' },
];

export default function MovieDetailModal({
  movie,
  apiUrl = '',
  relatedMovies = [],
  inMyList = false,
  activeFeedback = null,
  onClose,
  onPlay,
  onToggleMyList,
  onSubmitFeedback,
  onSelectRelated,
}) {
  useEffect(() => {
    if (!movie) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [movie, onClose]);

  if (!movie) return null;

  const backdropUrl = resolveMovieArtwork(movie, apiUrl, 'landscape', false);

  return (
    <div
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-40 bg-black/85 backdrop-blur-md overflow-y-auto p-4 sm:p-8 flex justify-center items-start"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-sheet relative w-full max-w-3xl rounded-3xl bg-zinc-900 border border-white/15 overflow-hidden shadow-2xl my-8"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close movie details"
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-black/75 hover:bg-red-600 text-white font-bold text-sm flex items-center justify-center transition cursor-pointer"
        >
          ✕
        </button>

        {/* Hero Backdrop */}
        <div className="relative min-h-[260px] sm:min-h-[320px] flex items-end p-6 sm:p-8 bg-gradient-to-br from-zinc-950 via-zinc-900 to-red-950/30">
          {backdropUrl && (
            <Image
              src={backdropUrl}
              alt={movie.title}
              fill
              unoptimized
              sizes="(max-width: 768px) 100vw, 768px"
              className="animate-hero-kenburns object-cover opacity-50"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/65 to-black/30" />

          <div className="relative z-10 space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-full bg-red-600 font-bold text-white">
                {movie.genre || 'MOVIE'}
              </span>
              {movie.releaseYear && (
                <span className="text-zinc-200 font-medium">{movie.releaseYear}</span>
              )}
              {movie.language && (
                <span className="text-zinc-300">• {movie.language}</span>
              )}
              {movie.maturityRating && (
                <span className="px-2 py-0.5 rounded bg-black/60 border border-white/15 text-zinc-200 font-semibold">
                  {movie.maturityRating}
                </span>
              )}
              {movie.matchReason && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-semibold">
                  ✦ {movie.matchReason}
                </span>
              )}
            </div>

            <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
              {movie.title}
            </h2>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose?.();
                  onPlay?.(movie);
                }}
                className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm shadow-lg shadow-red-600/30 transition cursor-pointer flex items-center gap-2"
              >
                <span>▶</span>
                <span>Play Now</span>
              </button>

              {onToggleMyList && (
                <button
                  type="button"
                  onClick={() => onToggleMyList(movie)}
                  className={`px-4 py-2.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                    inMyList
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                  }`}
                >
                  {inMyList ? '✓ In My List' : '+ My List'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Synopsis, Feedback & Related */}
        <div className="p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
              Synopsis
            </h3>
            <p className="text-sm text-zinc-200 leading-relaxed">
              {movie.description || 'No synopsis available for this title.'}
            </p>
            {movie.cast?.length > 0 && (
              <p className="text-xs text-zinc-400 pt-1">
                <span className="text-zinc-500 font-semibold">Cast:</span>{' '}
                {movie.cast.join(', ')}
              </p>
            )}
          </div>

          {/* Recommendation Feedback Controls */}
          {onSubmitFeedback && (
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-zinc-500">
                Tune Your AI Recommendations
              </p>
              <div className="flex flex-wrap gap-2">
                {FEEDBACK_BUTTONS.map((btn) => {
                  const isActive = activeFeedback === btn.type;
                  return (
                    <button
                      key={btn.type}
                      type="button"
                      onClick={() => onSubmitFeedback(movie, btn.type)}
                      className={`px-3.5 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                        isActive
                          ? btn.activeCls
                          : 'bg-zinc-950 border-white/10 text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {btn.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {relatedMovies.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-white/10">
              <h3 className="text-sm font-bold text-white">More Like This</h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {relatedMovies.slice(0, 3).map((rel) => {
                  const relImg = resolveMovieArtwork(rel, apiUrl, 'landscape', false);
                  return (
                    <button
                      key={rel._id}
                      type="button"
                      onClick={() => onSelectRelated?.(rel)}
                      className="group text-left rounded-xl overflow-hidden bg-zinc-950 border border-white/10 hover:border-red-500/40 transition cursor-pointer"
                    >
                      <div className="aspect-video relative bg-zinc-800 overflow-hidden">
                        {relImg && (
                          <Image
                            src={relImg}
                            alt={rel.title}
                            fill
                            unoptimized
                            sizes="(max-width: 640px) 100vw, 240px"
                            className="object-cover group-hover:scale-105 transition duration-300"
                          />
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                        <span className="absolute bottom-2 left-2.5 right-2.5 text-xs font-bold text-white truncate">
                          {rel.title}
                        </span>
                      </div>
                      <div className="p-2.5 flex items-center justify-between text-[11px] text-zinc-400">
                        <span>{rel.genre}</span>
                        <span>{rel.releaseYear}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
