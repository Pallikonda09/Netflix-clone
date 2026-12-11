'use client';

import { useState } from 'react';
import Image from 'next/image';
import { resolveMovieArtwork, buildGeneratedPosterDataUri } from '../lib/titleArtwork';

export function formatTime(totalSeconds = 0) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function resolveImageUrl(rawUrl, apiUrl = '') {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  return `${apiUrl}${rawUrl}`;
}

export default function MediaCard({
  item,
  apiUrl = '',
  progressInfo = null,
  variant = 'landscape', // 'landscape' | 'poster'
  inMyList = false,
  index = 0,
  onPlay,
  onMoreInfo,
  onToggleMyList,
}) {
  const baseSrc = resolveMovieArtwork(item, apiUrl, variant, false);
  const [override, setOverride] = useState({ forBase: '', src: '' });
  const [loadedSrc, setLoadedSrc] = useState('');

  const imgSrc = override.forBase === baseSrc ? override.src : baseSrc;
  const imgLoaded = loadedSrc === imgSrc;

  const isSeries =
    item.contentType === 'series' ||
    Boolean(item.seasons) ||
    (!item.videoFileName && Boolean(item.posterUrl && !item.thumbnailUrl));

  const badgeLabel = isSeries
    ? 'TV SERIES'
    : item.genre || (Array.isArray(item.genres) ? item.genres[0] : 'Movie');

  return (
    <div
      onClick={() => onPlay?.(item)}
      style={{ '--stagger': Math.min(index, 12) }}
      className="stagger-item group relative rounded-2xl overflow-hidden bg-surface border border-white/10 cinema-card cursor-pointer shadow-lg flex-shrink-0 w-full"
    >
      <div
        className={`w-full relative overflow-hidden bg-gradient-to-br from-zinc-900 via-zinc-800 to-red-950/40 ${
          variant === 'poster' ? 'aspect-[2/3]' : 'aspect-video'
        }`}
      >
        {/* Shimmer placeholder while image loads */}
        {!imgLoaded && (
          <div className="absolute inset-0 skeleton-shimmer" />
        )}

        <Image
          src={imgSrc}
          alt={item.title}
          fill
          unoptimized
          sizes={variant === 'poster' ? '(max-width: 640px) 50vw, 220px' : '(max-width: 640px) 100vw, 320px'}
          onLoad={() => setLoadedSrc(imgSrc)}
          onError={() => {
            const fallback = resolveMovieArtwork(item, apiUrl, variant, true);
            if (imgSrc !== fallback) {
              setOverride({ forBase: baseSrc, src: fallback });
            } else {
              const svgFallback = buildGeneratedPosterDataUri(item, variant);
              setOverride({ forBase: baseSrc, src: svgFallback });
              setLoadedSrc(svgFallback);
            }
          }}
          className={`object-cover group-hover:scale-105 transition-all duration-500 ${
            imgLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/35 to-black/20 transition-opacity duration-300 group-hover:opacity-90" />

        {/* Subtle Top Sheen on Hover */}
        <div className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-gradient-to-tr from-transparent via-white/5 to-white/10" />

        {/* Top badges */}
        <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
          <span
            className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full backdrop-blur-md transition-transform duration-300 group-hover:scale-105 ${
              isSeries
                ? 'bg-red-600/90 text-white'
                : 'bg-black/65 border border-white/15 text-zinc-100'
            }`}
          >
            {badgeLabel}
          </span>
          {item.maturityRating && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-black/75 border border-white/15 text-zinc-300">
              {item.maturityRating}
            </span>
          )}
        </div>

        {/* Hover Quick Actions */}
        <div className="absolute inset-0 flex items-center justify-center gap-2.5 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] bg-black/30 backdrop-blur-[1px]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlay?.(item);
            }}
            aria-label={`Play ${item.title}`}
            className="btn-press w-11 h-11 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center shadow-xl shadow-red-600/40 cursor-pointer"
          >
            <svg className="w-5 h-5 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M8 5v14l11-7z" />
            </svg>
          </button>

          {onToggleMyList && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleMyList(item);
              }}
              title={inMyList ? 'Remove from My List' : 'Add to My List'}
              aria-label={inMyList ? 'Remove from My List' : 'Add to My List'}
              className={`btn-press w-9 h-9 rounded-full border flex items-center justify-center text-sm font-bold cursor-pointer backdrop-blur-md ${
                inMyList
                  ? 'bg-white text-zinc-950 border-white'
                  : 'bg-black/70 hover:bg-white/20 text-white border-white/25'
              }`}
            >
              {inMyList ? '✓' : '+'}
            </button>
          )}

          {onMoreInfo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onMoreInfo(item);
              }}
              title="More Info"
              aria-label={`More info about ${item.title}`}
              className="btn-press w-9 h-9 rounded-full bg-black/70 hover:bg-white/20 text-white border border-white/25 flex items-center justify-center text-xs font-bold cursor-pointer backdrop-blur-md"
            >
              ⓘ
            </button>
          )}
        </div>

        {/* Bottom Metadata */}
        <div className="absolute bottom-3 left-3.5 right-3.5 space-y-0.5 transition-transform duration-300 group-hover:translate-y-[-2px]">
          {item.matchReason && (
            <p className="text-[10px] font-bold text-emerald-400 truncate">
              ✦ {item.matchReason}
            </p>
          )}
          <h3 className="font-bold text-sm sm:text-base text-white truncate">
            {item.title}
          </h3>
          <p className="text-[11px] text-zinc-400 truncate">
            {progressInfo
              ? `Resume ${formatTime(progressInfo.timestamp)} • ${progressInfo.completionPercentage}%`
              : [item.releaseYear, isSeries ? 'Series' : item.genre].filter(Boolean).join(' • ')}
          </p>
        </div>

        {/* Synced Progress Bar */}
        {progressInfo && (
          <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
            <div
              className="h-full bg-red-600 transition-all duration-300"
              style={{
                width: `${Math.min(100, progressInfo.completionPercentage || 0)}%`,
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
