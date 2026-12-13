'use client';

import { useEffect, useState, useCallback } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import Navbar from '../../../components/Navbar';
import VideoPlayer from '../../../components/VideoPlayer';
import SubscriptionRequiredModal from '../../../components/SubscriptionRequiredModal';
import { resolveMovieArtwork } from '../../../lib/titleArtwork';
import { useToast } from '../../../components/ui/ToastProvider';

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return mins > 0 ? `${mins}m ${secs > 0 ? `${secs}s` : ''}` : `${secs}s`;
}

export default function SeriesDetailPage() {
  const { id: seriesId } = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [activeProfile, setActiveProfile] = useState(null);
  const [series, setSeries] = useState(null);
  const [seasons, setSeasons] = useState([]);
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [playerState, setPlayerState] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [billingPlans, setBillingPlans] = useState([]);
  const [subscriptionChecked, setSubscriptionChecked] = useState(false);
  const [paywallTitle, setPaywallTitle] = useState('');

  const fetchSeriesTree = useCallback(
    async (authToken, profileId) => {
      if (!authToken || !seriesId) return;
      setLoading(true);
      setError('');
      try {
        const query = profileId ? `?profileId=${profileId}` : '';
        const res = await fetch(`${API_URL}/api/series/${seriesId}${query}`, {
          headers: { Authorization: `Bearer ${authToken}` },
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
        toast.error(err.message, 'Series Load Failed');
      } finally {
        setLoading(false);
      }
    },
    [API_URL, seriesId, toast]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      const storedToken = localStorage.getItem('token');
      if (!storedToken) {
        router.replace('/login');
        return;
      }
      setToken(storedToken);

      const storedUser = localStorage.getItem('user');
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch {}
      }

      const init = async () => {
        try {
          const [pRes, bRes] = await Promise.all([
            fetch(`${API_URL}/api/profiles`, {
              headers: { Authorization: `Bearer ${storedToken}` },
            }),
            fetch(`${API_URL}/api/billing/status`, {
              headers: { Authorization: `Bearer ${storedToken}` },
            }),
          ]);
          if (pRes.status === 401) {
            localStorage.removeItem('token');
            router.replace('/login');
            return;
          }
          if (bRes.ok) {
            const bData = await bRes.json();
            setSubscription(bData.subscription || null);
            setBillingPlans(bData.plans || []);
          }
          setSubscriptionChecked(true);
          const pData = await pRes.json();
          const loadedProfiles = pData.profiles || [];
          setProfiles(loadedProfiles);

          const savedId = localStorage.getItem('activeProfileId');
          const chosen = loadedProfiles.find((p) => p._id === savedId) || loadedProfiles[0] || null;
          if (chosen) {
            setActiveProfile(chosen);
            localStorage.setItem('activeProfileId', chosen._id);
            await fetchSeriesTree(storedToken, chosen._id);
          } else {
            await fetchSeriesTree(storedToken, null);
          }
        } catch {
          await fetchSeriesTree(storedToken, null);
        }
      };

      init();
    }, 0);
    return () => clearTimeout(t);
  }, [API_URL, fetchSeriesTree, router]);

  const allEpisodes = seasons.flatMap((s) => s.episodes || []);
  const activeSeason =
    seasons.find((s) => s.seasonNumber === selectedSeasonNumber) || seasons[0] || null;
  const resumeCandidate =
    allEpisodes.find((ep) => ep.progress && !ep.progress.isCompleted && ep.progress.timestamp > 3) ||
    allEpisodes[0] ||
    null;

  const hasActiveSubscription =
    user?.role === 'admin' || subscription?.status === 'active';

  const launchEpisode = (episode) => {
    if (subscriptionChecked && !hasActiveSubscription) {
      toast.error(
        'Active subscription required to stream episodes. Choose a plan!',
        'Membership Required'
      );
      setPaywallTitle(series?.title || episode?.title || 'this series');
      return;
    }
    const idx = allEpisodes.findIndex((ep) => ep._id === episode._id);
    const nextEp = idx !== -1 && idx + 1 < allEpisodes.length ? allEpisodes[idx + 1] : null;
    setPlayerState({
      media: episode,
      contentType: 'episode',
      seriesId: series._id,
      seriesTitle: series.title,
      nextEpisode: nextEp,
      allEpisodes,
    });
  };

  const handlePlayNext = (nextEp) => {
    setPlayerState((prev) => {
      if (!prev) return null;
      const idx = allEpisodes.findIndex((ep) => ep._id === nextEp._id);
      const following = idx !== -1 && idx + 1 < allEpisodes.length ? allEpisodes[idx + 1] : null;
      return { ...prev, media: nextEp, nextEpisode: following };
    });
  };

  if (!token) return null;

  const heroImg = series ? resolveMovieArtwork(series, API_URL, 'landscape', false) : '';

  return (
    <div className="min-h-screen bg-ink text-white pb-20">
      <Navbar
        brandSubtitle="TV Series"
        activeProfile={activeProfile}
        profiles={profiles}
        user={user}
        onSwitchProfile={async (prof) => {
          setActiveProfile(prof);
          localStorage.setItem('activeProfileId', prof._id);
          toast.info(`Switched to ${prof.name}`);
          await fetchSeriesTree(token, prof._id);
        }}
        actions={
          <button
            type="button"
            onClick={() => router.push('/')}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition cursor-pointer"
          >
            ← Back to Browse
          </button>
        }
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-8 pt-6 space-y-8">
        {loading ? (
          <div className="space-y-6">
            <div className="h-[340px] rounded-3xl skeleton-shimmer" />
            <div className="h-32 rounded-2xl skeleton-shimmer" />
          </div>
        ) : error ? (
          <div className="rounded-3xl bg-surface border border-white/10 p-10 text-center space-y-4">
            <p className="text-sm text-red-400">{error}</p>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="px-5 py-2.5 rounded-xl bg-red-600 text-xs font-bold text-white cursor-pointer"
            >
              Return to Browse
            </button>
          </div>
        ) : (
          series && (
            <>
              <section className="relative rounded-3xl overflow-hidden border border-white/10 bg-surface min-h-[340px] flex items-end p-6 sm:p-10 shadow-2xl">
                {heroImg && (
                  <Image
                    src={heroImg}
                    alt={series.title}
                    fill
                    unoptimized
                    priority
                    sizes="(max-width: 1152px) 100vw, 1152px"
                    className="object-cover opacity-45"
                  />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/70 to-black/30" />

                <div className="relative z-10 max-w-2xl space-y-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                    <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white font-bold">
                      TV SERIES
                    </span>
                    <span>{series.releaseYear}</span>
                    <span>•</span>
                    <span className="px-2 py-0.5 rounded bg-black/60 border border-white/15 font-semibold">
                      {series.maturityRating}
                    </span>
                    <span>•</span>
                    <span>
                      {seasons.length} {seasons.length === 1 ? 'Season' : 'Seasons'} •{' '}
                      {allEpisodes.length} Episodes
                    </span>
                  </div>

                  <h1 className="text-3xl sm:text-5xl font-black tracking-tight">{series.title}</h1>
                  <p className="text-sm sm:text-base text-zinc-200 leading-relaxed">
                    {series.description}
                  </p>

                  {series.cast?.length > 0 && (
                    <p className="text-xs text-zinc-400">
                      <span className="text-zinc-500 font-semibold">Starring:</span>{' '}
                      {series.cast.join(', ')}
                    </p>
                  )}

                  {resumeCandidate && (
                    <div className="pt-2">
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
                    </div>
                  )}
                </div>
              </section>

              <section className="rounded-3xl bg-surface border border-white/10 p-6 sm:p-8 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-xl font-bold">Episodes</h2>
                  <div className="flex flex-wrap gap-2">
                    {seasons.map((season) => {
                      const active = season.seasonNumber === selectedSeasonNumber;
                      return (
                        <button
                          key={season._id}
                          type="button"
                          onClick={() => setSelectedSeasonNumber(season.seasonNumber)}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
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
                </div>

                {!activeSeason || !activeSeason.episodes?.length ? (
                  <p className="text-sm text-zinc-400">No episodes in this season yet.</p>
                ) : (
                  <div className="space-y-3.5">
                    {activeSeason.episodes.map((ep) => {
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
                          onClick={() => launchEpisode(ep)}
                          className="group p-3.5 rounded-2xl bg-zinc-950/85 hover:bg-zinc-950 border border-white/10 hover:border-red-500/40 transition cursor-pointer flex flex-col sm:flex-row sm:items-center gap-4"
                        >
                          <div className="relative w-full sm:w-48 aspect-video rounded-xl overflow-hidden bg-zinc-800 shrink-0">
                            {epThumb ? (
                              <Image
                                src={epThumb}
                                alt={ep.title}
                                fill
                                unoptimized
                                sizes="(max-width: 640px) 100vw, 192px"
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
                                <div className="h-full bg-red-600" style={{ width: `${pct}%` }} />
                              </div>
                            )}
                          </div>

                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-black text-red-400">
                                E{ep.episodeNumber}
                              </span>
                              <h3 className="text-sm sm:text-base font-bold text-white group-hover:text-red-400 transition truncate">
                                {ep.title}
                              </h3>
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
                              <p className="text-xs text-zinc-400 line-clamp-2">{ep.description}</p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )
        )}
      </main>

      <SubscriptionRequiredModal
        title={paywallTitle}
        plans={billingPlans}
        onClose={() => setPaywallTitle('')}
      />

      {playerState && activeProfile && (
        <VideoPlayer
          media={playerState.media}
          contentType="episode"
          seriesId={playerState.seriesId}
          seriesTitle={playerState.seriesTitle}
          nextEpisode={playerState.nextEpisode}
          allEpisodes={playerState.allEpisodes}
          onPlayNext={handlePlayNext}
          profileId={activeProfile._id}
          token={token}
          onClose={() => {
            setPlayerState(null);
            fetchSeriesTree(token, activeProfile._id);
          }}
        />
      )}
    </div>
  );
}
