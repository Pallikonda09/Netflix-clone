'use client';

import { useEffect, useState, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { resolveMovieArtwork } from '../lib/titleArtwork';

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return mins > 0 ? `${mins}m ${secs > 0 ? `${secs}s` : ''}` : `${secs}s`;
}

export default function SeriesModal({
  seriesId,
  profileId,
  token,
  onClose,
  onPlayEpisode,
  inMyList = false,
  onToggleMyList = null,
  activeFeedback = null,
  onSubmitFeedback = null,
  refreshTrigger = 0,
}) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [series, setSeries] = useState(null);
  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!seriesId) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [seriesId, onClose]);

  const fetchSeriesDetails = useCallback(async () => {
    if (!seriesId || !token) return;
    setLoading(true);
    setError('');

    try {
      const query = profileId ? `?profileId=${profileId}` : '';
      const res = await fetch(`${API_URL}/api/series/${seriesId}${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to load series');

      setSeries(data.series);
      const loadedSeasons = data.seasons || [];
      setSeasons(loadedSeasons);

      if (loadedSeasons.length > 0) {
        setSelectedSeasonNumber((prev) =>
          loadedSeasons.some((s) => s.seasonNumber === prev)
            ? prev
            : loadedSeasons[0].seasonNumber
        );
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [API_URL, profileId, seriesId, token]);

  useEffect(() => {
    const t = setTimeout(() => {
      fetchSeriesDetails();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchSeriesDetails, refreshTrigger]);

  const allEpisodes = seasons.flatMap((s) => s.episodes || []);

  const launchEpisode = (episode) => {
    const idx = allEpisodes.findIndex((ep) => ep._id === episode._id);
    const nextEp = idx !== -1 && idx + 1 < allEpisodes.length ? allEpisodes[idx + 1] : null;

    onPlayEpisode({
      episode,
      series,
      nextEpisode: nextEp,
      allEpisodes,
    });
  };

  const resumeCandidate =
    allEpisodes.find((ep) => ep.progress && !ep.progress.isCompleted && ep.progress.timestamp > 3) ||
    allEpisodes[0] ||
    null;

  const activeSeason =
    seasons.find((s) => s.seasonNumber === selectedSeasonNumber) || seasons[0] || null;

  if (!seriesId) return null;

  const heroImage = series ? resolveMovieArtwork(series, API_URL, 'landscape', false) : '';

  return (
    <div
      onClick={onClose}
      className="animate-backdrop-in fixed inset-0 z-40 bg-black/85 backdrop-blur-md overflow-y-auto p-4 sm:p-8 flex justify-center items-start"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-sheet relative w-full max-w-4xl rounded-3xl bg-zinc-900 border border-white/15 overflow-hidden shadow-2xl my-6"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-black/75 hover:bg-red-600 text-white font-bold text-sm flex items-center justify-center transition cursor-pointer"
          aria-label="Close series details"
        >
          ✕
        </button>

        {loading ? (
          <div className="p-8 space-y-4">
            <div className="h-52 rounded-2xl skeleton-shimmer" />
            <div className="h-8 w-1/2 rounded-xl skeleton-shimmer" />
            <div className="h-24 rounded-xl skeleton-shimmer" />
            <div className="h-24 rounded-xl skeleton-shimmer" />
          </div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm text-red-400">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          series && (
            <>
              {/* Series Hero Banner */}
              <div className="relative bg-gradient-to-br from-zinc-950 via-zinc-900 to-red-950/30 p-6 sm:p-8 border-b border-white/10 overflow-hidden">
                {heroImage && (
                  <Image
                    src={heroImage}
                    alt={series.title}
                    fill
                    unoptimized
                    sizes="(max-width: 896px) 100vw, 896px"
                    className="animate-hero-kenburns object-cover opacity-40"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-900 via-zinc-900/75 to-black/40" />

                <div className="relative z-10">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white font-bold">
                      TV SERIES
                    </span>
                    <span>{series.releaseYear}</span>
                    <span>•</span>
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-white/15 text-zinc-200 font-semibold">
                      {series.maturityRating}
                    </span>
                    <span>•</span>
                    <span>
                      {seasons.length} {seasons.length === 1 ? 'Season' : 'Seasons'}
                    </span>
                    <span>•</span>
                    <span>{allEpisodes.length} Episodes</span>
                  </div>

                  <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
                    {series.title}
                  </h2>

                  <p className="text-sm text-zinc-200 mt-3 max-w-2xl leading-relaxed">
                    {series.description}
                  </p>

                  {series.cast?.length > 0 && (
                    <p className="text-xs text-zinc-400 mt-2.5">
                      <span className="text-zinc-500 font-semibold">Starring:</span>{' '}
                      {series.cast.join(', ')}
                    </p>
                  )}

                  {series.genres?.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-4">
                      {series.genres.map((genre) => (
                        <span
                          key={genre}
                          className="text-[11px] px-2.5 py-1 rounded-full bg-black/50 border border-white/15 text-zinc-200"
                        >
                          {genre}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    {resumeCandidate && (
                      <button
                        type="button"
                        onClick={() => launchEpisode(resumeCandidate)}
                        className="px-6 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-bold text-white shadow-lg shadow-red-600/30 transition cursor-pointer"
                      >
                        ▶{' '}
                        {resumeCandidate.progress && !resumeCandidate.progress.isCompleted
                          ? `Resume S${resumeCandidate.seasonNumber}:E${resumeCandidate.episodeNumber}`
                          : `Play S${resumeCandidate.seasonNumber}:E${resumeCandidate.episodeNumber}`}
                      </button>
                    )}

                    {onToggleMyList && (
                      <button
                        type="button"
                        onClick={() => onToggleMyList({ ...series, contentType: 'series' })}
                        className={`px-4 py-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                          inMyList
                            ? 'bg-white text-zinc-950 border-white'
                            : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                        }`}
                      >
                        {inMyList ? '✓ In My List' : '+ My List'}
                      </button>
                    )}

                    <Link
                      href={`/series/${series._id}`}
                      onClick={onClose}
                      className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-semibold text-zinc-200 transition"
                    >
                      Open Full Page ↗
                    </Link>

                    {onSubmitFeedback && (
                      <div className="flex flex-wrap gap-2">
                        {[
                          { type: 'more_like_this', label: '👍 More Like This' },
                          { type: 'already_watched', label: '✓ Watched' },
                          { type: 'not_interested', label: '✕ Not Interested' },
                        ].map((fb) => {
                          const isAct = activeFeedback === fb.type;
                          return (
                            <button
                              key={fb.type}
                              type="button"
                              onClick={() =>
                                onSubmitFeedback({ ...series, contentType: 'series' }, fb.type)
                              }
                              className={`px-3 py-2.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                                isAct
                                  ? 'bg-red-600/30 border-red-400 text-white'
                                  : 'bg-black/50 hover:bg-white/15 text-zinc-200 border-white/15'
                              }`}
                            >
                              {fb.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Season Selector & Episode List */}
              <div className="p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h3 className="text-lg font-bold text-white">Episodes</h3>

                  {seasons.length > 0 && seasons.length <= 4 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {seasons.map((season) => {
                        const active = season.seasonNumber === selectedSeasonNumber;
                        return (
                          <button
                            key={season._id}
                            type="button"
                            onClick={() => setSelectedSeasonNumber(season.seasonNumber)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                              active
                                ? 'bg-red-600 border-red-500 text-white'
                                : 'bg-zinc-950 border-white/10 text-zinc-300 hover:border-white/25'
                            }`}
                          >
                            {season.title || `Season ${season.seasonNumber}`} (
                            {season.episodes?.length || 0})
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    seasons.length > 0 && (
                      <select
                        value={selectedSeasonNumber}
                        onChange={(e) => setSelectedSeasonNumber(Number(e.target.value))}
                        className="px-4 py-2 rounded-xl bg-zinc-950 border border-white/15 text-sm font-semibold text-white focus:outline-none focus:border-red-500 cursor-pointer"
                      >
                        {seasons.map((season) => (
                          <option key={season._id} value={season.seasonNumber}>
                            {season.title || `Season ${season.seasonNumber}`} (
                            {season.episodes?.length || 0} Episodes)
                          </option>
                        ))}
                      </select>
                    )
                  )}
                </div>

                {!activeSeason || !activeSeason.episodes?.length ? (
                  <p className="text-sm text-zinc-400">No episodes added to this season yet.</p>
                ) : (
                  <div className="space-y-3.5">
                    {activeSeason.episodes.map((ep, idx) => {
                      const pct = ep.progress?.completionPercentage || 0;
                      const isWatched = ep.progress?.isCompleted;
                      const epThumb = resolveMovieArtwork(
                        {
                          ...ep,
                          title: ep.title || series.title,
                          genres: series.genres,
                          thumbnailUrl: ep.thumbnailUrl || series.bannerUrl || series.posterUrl,
                        },
                        API_URL,
                        'landscape',
                        false
                      );

                      return (
                        <div
                          key={ep._id}
                          style={{ '--stagger': Math.min(idx, 10) }}
                          onClick={() => launchEpisode(ep)}
                          className="stagger-item group p-3.5 rounded-2xl bg-zinc-950/85 hover:bg-zinc-950 border border-white/10 hover:border-red-500/40 transition-all duration-300 cursor-pointer flex flex-col sm:flex-row sm:items-center gap-4"
                        >
                          <div className="relative w-full sm:w-44 aspect-video rounded-xl overflow-hidden bg-zinc-800 shrink-0">
                            {epThumb ? (
                              <Image
                                src={epThumb}
                                alt={ep.title}
                                fill
                                unoptimized
                                sizes="(max-width: 640px) 100vw, 176px"
                                className="object-cover group-hover:scale-105 transition duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-xs font-bold text-zinc-500">
                                E{ep.episodeNumber}
                              </div>
                            )}
                            <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition flex items-center justify-center">
                              <span className="w-9 h-9 rounded-full bg-red-600/90 text-white text-xs flex items-center justify-center shadow-lg">
                                ▶
                              </span>
                            </div>
                            {pct > 0 && !isWatched && (
                              <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/25">
                                <div
                                  className="h-full bg-red-600"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            )}
                          </div>

                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-black text-red-400">
                                E{ep.episodeNumber}
                              </span>
                              <h4 className="text-sm sm:text-base font-bold text-white group-hover:text-red-400 transition truncate">
                                {ep.title}
                              </h4>
                              {ep.duration > 0 && (
                                <span className="text-xs text-zinc-500">
                                  • {formatDuration(ep.duration)}
                                </span>
                              )}
                              {isWatched && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                                  WATCHED
                                </span>
                              )}
                            </div>

                            {ep.description && (
                              <p className="text-xs text-zinc-400 line-clamp-2">
                                {ep.description}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
