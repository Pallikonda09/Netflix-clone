'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Navbar from '../components/Navbar';
import MediaCard from '../components/MediaCard';
import { resolveMovieArtwork } from '../lib/titleArtwork';
import MediaRow from '../components/MediaRow';
import Reveal from '../components/ui/Reveal';
import { useToast, queueToast } from '../components/ui/ToastProvider';
import { HeroSkeleton, RowSkeleton, GridSkeleton } from '../components/ui/Skeletons';
import MovieDetailModal from '../components/MovieDetailModal';
import VideoPlayer from '../components/VideoPlayer';
import SeriesModal from '../components/SeriesModal.js';
import PublicHomeShowcase from '../components/PublicHomeShowcase';
import SubscriptionRequiredModal from '../components/SubscriptionRequiredModal';

const MATURITY_ORDER = ['G', 'PG', 'PG-13', 'R', 'NC-17'];

const MOOD_PRESETS = [
  'Mind-bending sci-fi',
  'Intense action thriller',
  'Feel-good family adventure',
  'Dark mystery',
  'Emotional drama',
];

function isSeriesItem(item, seriesIdsSet) {
  if (!item) return false;
  if (item.contentType === 'series') return true;
  if (item.contentType === 'movie') return false;
  if (seriesIdsSet?.has(item._id)) return true;
  return Boolean(item.seasons || (!item.videoFileName && item.posterUrl && !item.thumbnailUrl));
}

export default function BrowsePage() {
  const router = useRouter();
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [token, setToken] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState('home'); // 'home' | 'movies' | 'series' | 'mylist'
  const [selectedGenre, setSelectedGenre] = useState('All');
  const { showToast, toast: globalToast } = useToast();

  // Profiles & Playback Sync state
  const [profiles, setProfiles] = useState([]);
  const [activeProfile, setActiveProfile] = useState(null);
  const [showAddProfileModal, setShowAddProfileModal] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileKids, setNewProfileKids] = useState(false);
  const [newProfileLanguage, setNewProfileLanguage] = useState('English');
  const [newProfileGenres, setNewProfileGenres] = useState(['Sci-Fi', 'Action']);
  const [creatingProfile, setCreatingProfile] = useState(false);

  // Catalog, Continue Watching, AI For-You Picks, Feedback, & My List
  const [movies, setMovies] = useState([]);
  const [continueWatching, setContinueWatching] = useState([]);
  const [forYouPicks, setForYouPicks] = useState([]);
  const [forYouBasis, setForYouBasis] = useState([]);
  const [forYouPage, setForYouPage] = useState(1);
  const [forYouHasMore, setForYouHasMore] = useState(false);
  const [forYouLoading, setForYouLoading] = useState(false);
  const [forYouError, setForYouError] = useState('');
  const [feedbackMap, setFeedbackMap] = useState({});
  const [myListIds, setMyListIds] = useState([]);

  // TV Series & Modals/Player
  const [seriesList, setSeriesList] = useState([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState(null);
  const [detailMovie, setDetailMovie] = useState(null);
  const [seriesRefreshKey, setSeriesRefreshKey] = useState(0);
  const [seedingCatalog, setSeedingCatalog] = useState(false);
  const [playerState, setPlayerState] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [billingPlans, setBillingPlans] = useState([]);
  const [subscriptionChecked, setSubscriptionChecked] = useState(false);
  const [paywallTitle, setPaywallTitle] = useState('');

  // Hero Carousel
  const [heroIndex, setHeroIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);

  // Search / AI Mood Filter state
  const [moodQuery, setMoodQuery] = useState('');
  const [aiMatches, setAiMatches] = useState(null);
  const [searchingMood, setSearchingMood] = useState(false);

  const fetchProfileWatchlist = useCallback(
    async (authToken, profileId) => {
      if (!authToken || !profileId) return;
      try {
        const res = await fetch(`${API_URL}/api/movies/watchlist/${profileId}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          setMyListIds(data.itemIds || []);
          return;
        }
      } catch {
        // Fallback to localStorage below
      }
      try {
        const saved = localStorage.getItem(`mylist_${profileId}`);
        setMyListIds(saved ? JSON.parse(saved) : []);
      } catch {
        setMyListIds([]);
      }
    },
    [API_URL]
  );

  const fetchProfileFeedback = useCallback(
    async (authToken, profileId) => {
      if (!authToken || !profileId) return;
      try {
        const res = await fetch(`${API_URL}/api/movies/feedback/${profileId}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          setFeedbackMap(data.feedbackMap || {});
        }
      } catch {
        // Non-fatal
      }
    },
    [API_URL]
  );

  const activeProfileId = activeProfile?._id || null;

  const toggleMyList = useCallback(
    async (item) => {
      if (!activeProfileId || !item?._id) return;
      const itemType =
        item.contentType === 'series' || seriesList.some((s) => s._id === item._id)
          ? 'series'
          : 'movie';

      const existsLocally = myListIds.includes(item._id);
      const optimisticNext = existsLocally
        ? myListIds.filter((id) => id !== item._id)
        : [item._id, ...myListIds];
      setMyListIds(optimisticNext);

      try {
        const res = await fetch(`${API_URL}/api/movies/watchlist/toggle`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            profileId: activeProfileId,
            itemId: item._id,
            contentType: itemType,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          setMyListIds(data.itemIds || optimisticNext);
          showToast(
            data.added ? `Added "${item.title}" to My List` : `Removed "${item.title}" from My List`
          );
          return;
        }
      } catch {
        // Keep optimistic state + localStorage fallback
      }

      try {
        localStorage.setItem(`mylist_${activeProfileId}`, JSON.stringify(optimisticNext));
      } catch {}
      showToast(
        existsLocally ? `Removed "${item.title}" from My List` : `Added "${item.title}" to My List`
      );
    },
    [API_URL, activeProfileId, myListIds, seriesList, showToast, token]
  );

  const fetchContinueWatching = useCallback(
    async (authToken, profileId) => {
      if (!authToken || !profileId) return;
      try {
        const res = await fetch(`${API_URL}/api/progress/continue-watching/${profileId}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          setContinueWatching(data.continueWatching || []);
        }
      } catch (err) {
        console.error('Failed to load continue watching:', err);
      }
    },
    [API_URL]
  );

  const fetchForYouPicks = useCallback(
    async (authToken, profileId, page = 1, append = false) => {
      if (!authToken || !profileId) return;
      setForYouLoading(true);
      setForYouError('');
      try {
        const res = await fetch(
          `${API_URL}/api/movies/for-you/${profileId}?page=${page}&limit=8`,
          { headers: { Authorization: `Bearer ${authToken}` } }
        );
        if (!res.ok) throw new Error('Could not load personalized picks');
        const data = await res.json();
        const incoming = data.picks || [];
        setForYouPicks((prev) => {
          if (!append) return incoming;
          const seen = new Set(prev.map((p) => p._id));
          return [...prev, ...incoming.filter((p) => !seen.has(p._id))];
        });
        setForYouBasis(data.basisTitles || []);
        setForYouPage(data.page || page);
        setForYouHasMore(Boolean(data.hasMore));
      } catch (err) {
        const msg = err.message || 'Failed to load personalized picks';
        setForYouError(msg);
        globalToast.error(msg);
      } finally {
        setForYouLoading(false);
      }
    },
    [API_URL, globalToast]
  );

  const handleSubmitFeedback = useCallback(
    async (item, feedbackType) => {
      if (!token || !activeProfileId || !item?._id) return;
      const contentType =
        item.contentType === 'series' || seriesList.some((s) => s._id === item._id)
          ? 'series'
          : 'movie';

      try {
        const res = await fetch(`${API_URL}/api/movies/feedback`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            profileId: activeProfileId,
            itemId: item._id,
            contentType,
            feedbackType,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Could not save feedback');

        setFeedbackMap((prev) => {
          const next = { ...prev };
          if (data.feedbackType) next[item._id] = data.feedbackType;
          else delete next[item._id];
          return next;
        });

        showToast(data.message || 'Preferences updated');
        await fetchForYouPicks(token, activeProfileId, 1, false);
      } catch (err) {
        showToast(err.message, 'error');
      }
    },
    [API_URL, activeProfileId, fetchForYouPicks, seriesList, showToast, token]
  );

  const fetchSeries = useCallback(
    async (authToken = token, isKids = activeProfile?.isKidsProfile) => {
      if (!authToken) return;
      try {
        const kidsQuery = isKids ? '?kids=true' : '';
        const res = await fetch(`${API_URL}/api/series${kidsQuery}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (res.ok) {
          const data = await res.json();
          setSeriesList(data.series || []);
        }
      } catch (err) {
        console.error('Error fetching series:', err);
      }
    },
    [API_URL, activeProfile?.isKidsProfile, token]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      fetchSeries();
    }, 0);
    return () => clearTimeout(t);
  }, [fetchSeries]);

  const loadDashboard = useCallback(
    async (storedToken) => {
      setLoading(true);
      try {
        const [moviesRes, profilesRes, billingRes] = await Promise.all([
          fetch(`${API_URL}/api/movies`, {
            headers: { Authorization: `Bearer ${storedToken}` },
          }),
          fetch(`${API_URL}/api/profiles`, {
            headers: { Authorization: `Bearer ${storedToken}` },
          }),
          fetch(`${API_URL}/api/billing/status`, {
            headers: { Authorization: `Bearer ${storedToken}` },
          }),
        ]);

        if (moviesRes.status === 401 || profilesRes.status === 401) {
          localStorage.removeItem('token');
          router.replace('/login');
          return;
        }

        if (billingRes.ok) {
          const bData = await billingRes.json();
          setSubscription(bData.subscription || null);
          setBillingPlans(bData.plans || []);
        }
        setSubscriptionChecked(true);

        const moviesData = await moviesRes.json();
        const profilesData = await profilesRes.json();

        const loadedMovies = Array.isArray(moviesData) ? moviesData : moviesData.movies || [];
        const loadedProfiles = profilesData.profiles || [];

        setMovies(loadedMovies);
        setProfiles(loadedProfiles);

        const savedProfileId = localStorage.getItem('activeProfileId');
        const chosen =
          loadedProfiles.find((p) => p._id === savedProfileId) || loadedProfiles[0] || null;

        if (chosen) {
          setActiveProfile(chosen);
          localStorage.setItem('activeProfileId', chosen._id);
          await Promise.all([
            fetchContinueWatching(storedToken, chosen._id),
            fetchForYouPicks(storedToken, chosen._id, 1, false),
            fetchProfileWatchlist(storedToken, chosen._id),
            fetchProfileFeedback(storedToken, chosen._id),
            fetchSeries(storedToken, chosen.isKidsProfile),
          ]);
        }
      } catch (err) {
        console.error('Dashboard load failed:', err);
        globalToast.error('Could not connect to server. Please check backend connection.');
      } finally {
        setLoading(false);
      }
    },
    [
      API_URL,
      fetchContinueWatching,
      fetchForYouPicks,
      fetchProfileFeedback,
      fetchProfileWatchlist,
      fetchSeries,
      globalToast,
      router,
    ]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      if (!storedToken) {
        setAuthChecked(true);
        return;
      }

      setToken(storedToken);
      setAuthChecked(true);
      if (storedUser) {
        try {
          setUser(JSON.parse(storedUser));
        } catch {
          // Ignore malformed user JSON
        }
      }

      loadDashboard(storedToken);
    }, 0);
    return () => clearTimeout(t);
  }, [loadDashboard, router]);

  const handleSeedFullCatalog = async () => {
    if (!token) return;
    setSeedingCatalog(true);
    try {
      const res = await fetch(`${API_URL}/api/movies/seed-catalog`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        await loadDashboard(token);
        showToast(data.message || 'Sample catalog loaded!', 'success');
      } else {
        await fetch(`${API_URL}/api/series/seed`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
        await fetchSeries(token, activeProfile?.isKidsProfile);
      }
    } catch (err) {
      console.error('Seed catalog error:', err);
      showToast('Backend server is unreachable. Start the backend on port 5000 and retry.', 'error');
    } finally {
      setSeedingCatalog(false);
    }
  };

  const seriesIdsSet = useMemo(
    () => new Set(seriesList.map((s) => s._id)),
    [seriesList]
  );

  const hasActiveSubscription =
    user?.role === 'admin' || subscription?.status === 'active';

  const requireSubscriptionForTitle = useCallback(
    (titleText) => {
      if (!subscriptionChecked || hasActiveSubscription) return true;
      globalToast.error(
        'Active subscription required to stream. Choose a plan to watch!',
        'Membership Required'
      );
      setPaywallTitle(titleText || 'this title');
      return false;
    },
    [globalToast, hasActiveSubscription, subscriptionChecked]
  );

  const handlePlayMovie = useCallback(
    (movieObj) => {
      if (!requireSubscriptionForTitle(movieObj?.title)) return;
      setPlayerState({
        media: movieObj,
        contentType: 'movie',
        seriesId: null,
        seriesTitle: '',
        nextEpisode: null,
        allEpisodes: [],
      });
    },
    [requireSubscriptionForTitle]
  );

  const handleItemAction = useCallback(
    (item) => {
      if (isSeriesItem(item, seriesIdsSet)) {
        setSelectedSeriesId(item._id);
      } else {
        handlePlayMovie(item);
      }
    },
    [handlePlayMovie, seriesIdsSet]
  );

  const handleMoreInfo = useCallback(
    (item) => {
      if (isSeriesItem(item, seriesIdsSet)) {
        setSelectedSeriesId(item._id);
      } else {
        setDetailMovie(item);
      }
    },
    [seriesIdsSet]
  );

  const handlePlayEpisodeFromModal = ({ episode, series, nextEpisode, allEpisodes }) => {
    if (!requireSubscriptionForTitle(series?.title || episode?.title)) return;
    setPlayerState({
      media: episode,
      contentType: 'episode',
      seriesId: series._id,
      seriesTitle: series.title,
      nextEpisode,
      allEpisodes,
    });
  };

  const handlePlayNextEpisode = (nextEp) => {
    setPlayerState((prev) => {
      if (!prev) return null;
      const list = prev.allEpisodes || [];
      const idx = list.findIndex((ep) => ep._id === nextEp._id);
      const followingEp = idx !== -1 && idx + 1 < list.length ? list[idx + 1] : null;
      return {
        ...prev,
        media: nextEp,
        nextEpisode: followingEp,
      };
    });
  };

  const handleResumeContinueWatchingItem = async (item) => {
    if (!requireSubscriptionForTitle(item?.videoId?.title)) return;
    if (item.contentType === 'episode' && item.videoId?.seriesId) {
      try {
        const res = await fetch(
          `${API_URL}/api/series/${item.videoId.seriesId}?profileId=${activeProfile?._id}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        if (res.ok) {
          const data = await res.json();
          const allEpisodes = (data.seasons || []).flatMap((s) => s.episodes || []);
          const idx = allEpisodes.findIndex((ep) => ep._id === item.videoId._id);
          const currentEp = idx !== -1 ? allEpisodes[idx] : item.videoId;
          const nextEp = idx !== -1 && idx + 1 < allEpisodes.length ? allEpisodes[idx + 1] : null;

          setPlayerState({
            media: currentEp,
            contentType: 'episode',
            seriesId: data.series._id,
            seriesTitle: data.series.title,
            nextEpisode: nextEp,
            allEpisodes,
          });
          return;
        }
      } catch {
        // Fall through to direct playback if series tree fetch fails
      }

      setPlayerState({
        media: item.videoId,
        contentType: 'episode',
        seriesId: item.videoId.seriesId,
        seriesTitle: item.videoId.seriesTitle || '',
        nextEpisode: null,
        allEpisodes: [],
      });
    } else {
      handlePlayMovie(item.videoId);
    }
  };

  const handleSwitchProfile = async (profile) => {
    setActiveProfile(profile);
    localStorage.setItem('activeProfileId', profile._id);
    setAiMatches(null);
    setMoodQuery('');
    setSelectedGenre('All');
    showToast(`Switched to ${profile.name}`);
    await Promise.all([
      fetchContinueWatching(token, profile._id),
      fetchForYouPicks(token, profile._id, 1, false),
      fetchProfileWatchlist(token, profile._id),
      fetchProfileFeedback(token, profile._id),
      fetchSeries(token, profile.isKidsProfile),
    ]);
  };

  const handleCreateProfile = async (e) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    setCreatingProfile(true);

    try {
      const res = await fetch(`${API_URL}/api/profiles`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newProfileName.trim(),
          isKidsProfile: newProfileKids,
          preferredLanguage: newProfileLanguage,
          genrePreferences: newProfileGenres,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not create profile');

      const updatedList = [...profiles, data.profile];
      setProfiles(updatedList);
      setNewProfileName('');
      setNewProfileKids(false);
      setShowAddProfileModal(false);
      globalToast.success(`Profile "${data.profile.name}" created!`);
      await handleSwitchProfile(data.profile);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setCreatingProfile(false);
    }
  };

  const runMoodSearch = async (queryText) => {
    const q = (queryText ?? moodQuery).trim();
    if (!q) {
      setAiMatches(null);
      return;
    }

    setSearchingMood(true);
    try {
      const res = await fetch(`${API_URL}/api/movies/recommend`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mood: q, profileId: activeProfile?._id }),
      });

      if (res.ok) {
        const data = await res.json();
        const results = Array.isArray(data) ? data : data.recommendations || data.movies || [];
        setAiMatches(results);
      } else {
        throw new Error('Fallback search');
      }
    } catch {
      const lower = q.toLowerCase();
      const allCombined = [
        ...movies.map((m) => ({ ...m, contentType: 'movie' })),
        ...seriesList.map((s) => ({ ...s, contentType: 'series' })),
      ];
      setAiMatches(
        allCombined.filter(
          (m) =>
            m.title?.toLowerCase().includes(lower) ||
            m.genre?.toLowerCase().includes(lower) ||
            (m.genres || []).some((g) => g.toLowerCase().includes(lower)) ||
            m.description?.toLowerCase().includes(lower)
        )
      );
    } finally {
      setSearchingMood(false);
    }
  };

  const handleMoodSearch = async (e) => {
    e.preventDefault();
    await runMoodSearch(moodQuery);
  };

  const handleLogout = async () => {
    try {
      if (token) {
        await fetch(`${API_URL}/api/auth/logout`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        });
      }
    } catch {
      // Proceed with local cleanup even if offline
    }
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('activeProfileId');
    queueToast('Signed out successfully.', 'info', 'Signed Out');
    window.location.replace('/');
  };

  // Enforce profile maturity filter
  const maxAllowedIndex = activeProfile?.isKidsProfile
    ? MATURITY_ORDER.indexOf('PG')
    : MATURITY_ORDER.indexOf(activeProfile?.maturityLevel || 'NC-17');

  const isAllowedRating = useCallback(
    (item) => {
      if (!item?.maturityRating) return true;
      const idx = MATURITY_ORDER.indexOf(item.maturityRating);
      return idx === -1 || idx <= maxAllowedIndex;
    },
    [maxAllowedIndex]
  );

  const visibleMovies = useMemo(
    () => movies.filter(isAllowedRating),
    [movies, isAllowedRating]
  );

  const visibleSeries = useMemo(
    () => seriesList.filter(isAllowedRating),
    [seriesList, isAllowedRating]
  );

  const visibleAiMatches = useMemo(() => {
    if (aiMatches === null) return null;
    return aiMatches.filter(isAllowedRating);
  }, [aiMatches, isAllowedRating]);

  // Unique genres for pills & genre rows
  const genres = useMemo(() => {
    const set = new Set();
    visibleMovies.forEach((m) => {
      if (m.genre) set.add(m.genre.trim());
    });
    return ['All', ...Array.from(set)];
  }, [visibleMovies]);

  const filteredMoviesByGenre = useMemo(() => {
    if (selectedGenre === 'All') return visibleMovies;
    return visibleMovies.filter((m) => m.genre === selectedGenre);
  }, [selectedGenre, visibleMovies]);

  const genreGroups = useMemo(() => {
    const map = new Map();
    visibleMovies.forEach((m) => {
      const g = m.genre || 'Featured';
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(m);
    });
    return Array.from(map.entries()).filter(([, list]) => list.length >= 2);
  }, [visibleMovies]);

  // My List combined items
  const myListItems = useMemo(() => {
    const idSet = new Set(myListIds);
    const combined = [
      ...visibleSeries.map((s) => ({ ...s, contentType: 'series' })),
      ...visibleMovies.map((m) => ({ ...m, contentType: 'movie' })),
    ];
    return combined.filter((item) => idSet.has(item._id));
  }, [myListIds, visibleMovies, visibleSeries]);

  // Hero Billboard items (mix of featured series & top movies)
  const heroItems = useMemo(() => {
    const featuredSeries = visibleSeries
      .filter((s) => s.isFeatured || s.bannerUrl)
      .slice(0, 2)
      .map((s) => ({ ...s, contentType: 'series' }));
    const topMovies = visibleMovies
      .slice(0, 4)
      .map((m) => ({ ...m, contentType: 'movie' }));
    return [...featuredSeries, ...topMovies].slice(0, 5);
  }, [visibleMovies, visibleSeries]);

  const currentHero = heroItems[heroIndex % Math.max(1, heroItems.length)] || null;

  useEffect(() => {
    if (heroItems.length <= 1 || heroPaused || visibleAiMatches !== null || activeTab !== 'home') {
      return;
    }
    const interval = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % heroItems.length);
    }, 8000);
    return () => clearInterval(interval);
  }, [activeTab, heroItems.length, heroPaused, visibleAiMatches]);

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-ink text-white flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-white/15 border-t-red-600 animate-spin" />
      </div>
    );
  }

  if (!token) {
    return <PublicHomeShowcase />;
  }

  const isSearchMode = visibleAiMatches !== null;

  return (
    <div className="min-h-screen bg-ink text-white flex flex-col">
      <Navbar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setAiMatches(null);
          setMoodQuery('');
        }}
        activeProfile={activeProfile}
        profiles={profiles}
        onSwitchProfile={handleSwitchProfile}
        onOpenAddProfile={() => setShowAddProfileModal(true)}
        user={user}
        onLogout={handleLogout}
        searchValue={moodQuery}
        onSearchChange={(val) => {
          setMoodQuery(val);
          if (!val.trim()) setAiMatches(null);
        }}
        onSearchSubmit={handleMoodSearch}
        onClearSearch={() => {
          setAiMatches(null);
          setMoodQuery('');
        }}
        searching={searchingMood}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 pt-5 pb-16 space-y-10">
        {/* Subscription Required Banner for New / Unsubscribed Members */}
        {subscriptionChecked && !hasActiveSubscription && (
          <div className="animate-rise rounded-2xl border border-amber-500/35 bg-gradient-to-r from-red-600/20 via-amber-500/15 to-zinc-950 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-lg">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Subscription Required
                </span>
                <span className="text-xs font-bold text-white">
                  Unlock Streaming on AdiCinemas
                </span>
              </div>
              <p className="text-xs text-zinc-300">
                Browse the catalog freely, then activate a Basic (₹199/mo), Standard (₹499/mo), or Premium (₹649/mo) plan to play movies & TV episodes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push('/billing')}
              className="btn-press self-start sm:self-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 text-xs font-extrabold text-white shadow-lg shadow-red-600/25 cursor-pointer shrink-0"
            >
              Choose a Plan →
            </button>
          </div>
        )}

        {/* Cinematic Hero Billboard (Home tab when not searching) */}
        {activeTab === 'home' && !isSearchMode && currentHero && (
          <section
            onMouseEnter={() => setHeroPaused(true)}
            onMouseLeave={() => setHeroPaused(false)}
            className="relative rounded-3xl overflow-hidden border border-white/10 bg-surface min-h-[380px] sm:min-h-[460px] flex items-end p-6 sm:p-10 lg:p-12 shadow-2xl"
          >
            <Image
              key={currentHero._id}
              src={resolveMovieArtwork(currentHero, API_URL, 'landscape', false)}
              alt={currentHero.title}
              fill
              unoptimized
              priority
              sizes="(max-width: 1440px) 100vw, 1440px"
              className="animate-hero-kenburns object-cover opacity-55 transition-opacity duration-700"
            />

            {/* Multi-layer Netflix Vignette */}
            <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/55 to-black/25" />
            <div className="absolute inset-0 bg-gradient-to-r from-ink/90 via-ink/40 to-transparent" />

            <div className="relative z-10 max-w-2xl space-y-4 animate-rise">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-0.5 rounded-full bg-red-600 font-extrabold tracking-wider text-white">
                  {currentHero.contentType === 'series' ? 'FEATURED SERIES' : 'FEATURED FILM'}
                </span>
                {(currentHero.genre || currentHero.genres?.[0]) && (
                  <span className="text-zinc-200 font-medium">
                    {currentHero.genre || currentHero.genres?.slice(0, 2).join(' • ')}
                  </span>
                )}
                {currentHero.releaseYear && (
                  <>
                    <span className="text-zinc-500">•</span>
                    <span className="text-zinc-200">{currentHero.releaseYear}</span>
                  </>
                )}
                {currentHero.maturityRating && (
                  <span className="px-2 py-0.5 rounded bg-black/65 border border-white/15 text-zinc-200 font-semibold">
                    {currentHero.maturityRating}
                  </span>
                )}
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.05]">
                {currentHero.title}
              </h1>

              <p className="text-sm sm:text-base text-zinc-200/90 line-clamp-3 max-w-xl leading-relaxed">
                {currentHero.description}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleItemAction(currentHero)}
                  className="btn-press animate-pulse-glow px-6 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold text-sm shadow-lg shadow-red-600/35 cursor-pointer flex items-center gap-2"
                >
                  <span>▶</span>
                  <span>
                    {currentHero.contentType === 'series' ? 'View Episodes' : 'Play Now'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleMoreInfo(currentHero)}
                  className="btn-press px-5 py-3 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md border border-white/15 text-white font-semibold text-sm cursor-pointer"
                >
                  ⓘ More Info
                </button>

                <button
                  type="button"
                  onClick={() => toggleMyList(currentHero)}
                  className={`btn-press px-4 py-3 rounded-xl border text-sm font-semibold cursor-pointer ${
                    myListIds.includes(currentHero._id)
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-black/50 hover:bg-white/15 text-white border-white/20'
                  }`}
                >
                  {myListIds.includes(currentHero._id) ? '✓ My List' : '+ My List'}
                </button>
              </div>
            </div>

            {/* Carousel Controls */}
            {heroItems.length > 1 && (
              <div className="absolute bottom-6 right-6 z-10 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setHeroIndex((prev) => (prev - 1 + heroItems.length) % heroItems.length)
                  }
                  aria-label="Previous featured title"
                  className="w-8 h-8 rounded-full bg-black/60 hover:bg-white/20 border border-white/15 text-white text-sm flex items-center justify-center transition cursor-pointer"
                >
                  ‹
                </button>
                <div className="flex items-center gap-1.5 px-2">
                  {heroItems.map((h, idx) => (
                    <button
                      key={h._id}
                      type="button"
                      onClick={() => setHeroIndex(idx)}
                      aria-label={`Show featured ${h.title}`}
                      className={`h-1.5 rounded-full transition-all cursor-pointer ${
                        idx === heroIndex % heroItems.length
                          ? 'w-6 bg-red-600'
                          : 'w-2 bg-white/30 hover:bg-white/60'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setHeroIndex((prev) => (prev + 1) % heroItems.length)}
                  aria-label="Next featured title"
                  className="w-8 h-8 rounded-full bg-black/60 hover:bg-white/20 border border-white/15 text-white text-sm flex items-center justify-center transition cursor-pointer"
                >
                  ›
                </button>
              </div>
            )}
          </section>
        )}

        {/* AI Mood Search Bar + Quick Mood Presets */}
        <section className="rounded-2xl glass-panel p-4 sm:p-5 space-y-3">
          <form onSubmit={handleMoodSearch} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-red-400 text-sm">
                ✦
              </span>
              <input
                type="text"
                value={moodQuery}
                onChange={(e) => {
                  setMoodQuery(e.target.value);
                  if (!e.target.value.trim()) setAiMatches(null);
                }}
                placeholder="Tell AdiCinemas your mood (e.g., mind-bending space thriller, cozy family movie)..."
                className="w-full pl-9 pr-4 py-3 rounded-xl bg-zinc-950/90 border border-white/10 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-red-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={searchingMood}
                className="flex-1 sm:flex-initial px-6 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-bold text-white shadow-lg shadow-red-600/20 transition cursor-pointer disabled:opacity-50"
              >
                {searchingMood ? 'Finding Picks...' : 'Mood Search'}
              </button>

              {isSearchMode && (
                <button
                  type="button"
                  onClick={() => {
                    setAiMatches(null);
                    setMoodQuery('');
                  }}
                  className="px-4 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer transition"
                >
                  Clear
                </button>
              )}
            </div>
          </form>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5">
            <span className="text-[11px] font-semibold text-zinc-500 shrink-0">Try mood:</span>
            {MOOD_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setMoodQuery(preset);
                  runMoodSearch(preset);
                }}
                className="px-3 py-1 rounded-full bg-white/5 hover:bg-red-600/20 border border-white/10 hover:border-red-500/40 text-[11px] font-medium text-zinc-300 hover:text-white whitespace-nowrap transition cursor-pointer"
              >
                {preset}
              </button>
            ))}
          </div>
        </section>

        {/* Empty Catalog Helper */}
        {!loading && movies.length === 0 && seriesList.length === 0 && (
          <section className="rounded-3xl bg-surface border border-white/10 p-8 sm:p-10 text-center space-y-4">
            <h2 className="text-xl font-bold">Your streaming catalog is empty</h2>
            <p className="text-sm text-zinc-400 max-w-md mx-auto">
              Load the built-in sample movies and multi-season TV series to preview playback, mood search, and Continue Watching.
            </p>
            <button
              type="button"
              onClick={handleSeedFullCatalog}
              disabled={seedingCatalog}
              className="px-6 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-bold text-white transition cursor-pointer disabled:opacity-50"
            >
              {seedingCatalog ? 'Loading Sample Catalog...' : '+ Load Sample Movies & Series'}
            </button>
          </section>
        )}

        {/* AI Search Results View */}
        {isSearchMode ? (
          <section className="space-y-4 animate-rise">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold">
                  Recommended for You ({visibleAiMatches.length})
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Matched across movies & TV series for &ldquo;{moodQuery}&rdquo;
                </p>
              </div>
            </div>

            {visibleAiMatches.length === 0 ? (
              <div className="rounded-2xl bg-surface border border-white/10 p-10 text-center space-y-3">
                <p className="text-sm text-zinc-400">
                  No titles matched your mood query for this profile.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAiMatches(null);
                    setMoodQuery('');
                  }}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                >
                  Back to Browse
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {visibleAiMatches.map((item, idx) => (
                  <MediaCard
                    key={`${item.contentType || 'm'}-${item._id}`}
                    item={item}
                    index={idx}
                    apiUrl={API_URL}
                    inMyList={myListIds.includes(item._id)}
                    onPlay={handleItemAction}
                    onMoreInfo={handleMoreInfo}
                    onToggleMyList={toggleMyList}
                  />
                ))}
              </div>
            )}
          </section>
        ) : loading ? (
          /* Cinematic Skeleton Shimmer Loader */
          <div className="space-y-10">
            <HeroSkeleton />
            <RowSkeleton count={4} variant="landscape" />
            <RowSkeleton count={5} variant="poster" />
            <GridSkeleton count={4} />
          </div>
        ) : activeTab === 'mylist' ? (
          /* My List Tab */
          <section className="space-y-5 animate-rise">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-black tracking-tight">
                  My List ({myListItems.length})
                </h1>
                <p className="text-xs text-zinc-400 mt-1">
                  Saved titles for {activeProfile?.name}
                </p>
              </div>
            </div>

            {myListItems.length === 0 ? (
              <div className="rounded-2xl bg-surface border border-white/10 p-12 text-center space-y-3">
                <p className="text-sm text-zinc-400">
                  Your list is empty. Click <strong>+ My List</strong> on any movie or series to save it here.
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
                >
                  Explore Catalog
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {myListItems.map((item, idx) => (
                  <MediaCard
                    key={item._id}
                    item={item}
                    index={idx}
                    apiUrl={API_URL}
                    inMyList
                    onPlay={handleItemAction}
                    onMoreInfo={handleMoreInfo}
                    onToggleMyList={toggleMyList}
                  />
                ))}
              </div>
            )}
          </section>
        ) : activeTab === 'series' ? (
          /* TV Series Tab */
          <section className="space-y-5 animate-rise">
            <div className="flex items-center justify-between">
              <h1 className="text-2xl font-black tracking-tight">
                {activeProfile?.isKidsProfile ? 'Kids TV Series' : 'TV Series'} (
                {visibleSeries.length})
              </h1>
            </div>

            {visibleSeries.length === 0 ? (
              <div className="rounded-2xl bg-surface border border-white/10 p-10 text-center text-sm text-zinc-400">
                No TV series available for this profile.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {visibleSeries.map((show, idx) => (
                  <MediaCard
                    key={show._id}
                    item={{ ...show, contentType: 'series' }}
                    index={idx}
                    apiUrl={API_URL}
                    variant="poster"
                    inMyList={myListIds.includes(show._id)}
                    onPlay={() => setSelectedSeriesId(show._id)}
                    onMoreInfo={() => setSelectedSeriesId(show._id)}
                    onToggleMyList={toggleMyList}
                  />
                ))}
              </div>
            )}
          </section>
        ) : activeTab === 'movies' ? (
          /* Movies Tab with Genre Filter Pills */
          <section className="space-y-6 animate-rise">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <h1 className="text-2xl font-black tracking-tight">
                {activeProfile?.isKidsProfile ? 'Kids Movies' : 'Movies'} (
                {filteredMoviesByGenre.length})
              </h1>

              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {genres.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setSelectedGenre(g)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer border ${
                      selectedGenre === g
                        ? 'bg-red-600 border-red-500 text-white'
                        : 'bg-surface border-white/10 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {filteredMoviesByGenre.length === 0 ? (
              <div className="rounded-2xl bg-surface border border-white/10 p-10 text-center text-sm text-zinc-400">
                No movies match the selected genre or profile filter.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {filteredMoviesByGenre.map((movie, idx) => (
                  <MediaCard
                    key={movie._id}
                    item={movie}
                    index={idx}
                    apiUrl={API_URL}
                    inMyList={myListIds.includes(movie._id)}
                    onPlay={handlePlayMovie}
                    onMoreInfo={handleMoreInfo}
                    onToggleMyList={toggleMyList}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          /* Home Tab: Netflix Rows Experience */
          <div className="space-y-11">
            {/* 1. Continue Watching Row */}
            {continueWatching.length > 0 && (
              <Reveal>
                <MediaRow
                  title={`Continue Watching for ${activeProfile?.name}`}
                  subtitle="Synced across devices"
                >
                  {continueWatching.map((item, idx) => {
                    if (!item?.videoId) return null;
                    return (
                      <div key={item._id} className="w-[270px] sm:w-[300px] shrink-0">
                        <MediaCard
                          item={item.videoId}
                          index={idx}
                          apiUrl={API_URL}
                          progressInfo={item}
                          inMyList={myListIds.includes(item.videoId._id)}
                          onPlay={() => handleResumeContinueWatchingItem(item)}
                          onMoreInfo={() => handleMoreInfo(item.videoId)}
                          onToggleMyList={toggleMyList}
                        />
                      </div>
                    );
                  })}
                </MediaRow>
              </Reveal>
            )}

            {/* 2. Personalized AI "For You" Row */}
            {(forYouPicks.length > 0 || forYouLoading || forYouError) && (
              <Reveal delay={40}>
                <MediaRow
                  title={
                    forYouBasis.length > 0
                      ? `Because You Watched ${forYouBasis[0]}`
                      : `Top Picks for ${activeProfile?.name}`
                  }
                  badge="Curated"
                  action={
                    forYouHasMore ? (
                      <button
                        type="button"
                        disabled={forYouLoading}
                        onClick={() =>
                          fetchForYouPicks(token, activeProfile._id, forYouPage + 1, true)
                        }
                        className="text-xs font-semibold text-red-400 hover:text-red-300 cursor-pointer disabled:opacity-50"
                      >
                        {forYouLoading ? 'Loading...' : 'Load more →'}
                      </button>
                    ) : null
                  }
                >
                  {forYouError ? (
                    <div className="w-full p-5 rounded-2xl bg-surface border border-red-500/30 flex items-center justify-between gap-4">
                      <p className="text-xs text-red-300">{forYouError}</p>
                      <button
                        type="button"
                        onClick={() => fetchForYouPicks(token, activeProfile._id, 1, false)}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-xs font-bold text-white cursor-pointer"
                      >
                        Retry
                      </button>
                    </div>
                  ) : forYouLoading && forYouPicks.length === 0 ? (
                    [1, 2, 3, 4].map((n) => (
                      <div
                        key={n}
                        className="w-[270px] sm:w-[300px] shrink-0 aspect-video rounded-2xl skeleton-shimmer"
                      />
                    ))
                  ) : (
                    forYouPicks.map((pick, idx) => (
                      <div
                        key={`${pick.contentType || 'm'}-${pick._id}`}
                        className="w-[270px] sm:w-[300px] shrink-0"
                      >
                        <MediaCard
                          item={pick}
                          index={idx}
                          apiUrl={API_URL}
                          inMyList={myListIds.includes(pick._id)}
                          onPlay={handleItemAction}
                          onMoreInfo={handleMoreInfo}
                          onToggleMyList={toggleMyList}
                        />
                      </div>
                    ))
                  )}
                </MediaRow>
              </Reveal>
            )}

            {/* 3. My List Row (if user saved items) */}
            {myListItems.length > 0 && (
              <Reveal delay={60}>
                <MediaRow
                  title="My List"
                  action={
                    <button
                      type="button"
                      onClick={() => setActiveTab('mylist')}
                      className="text-xs font-semibold text-red-400 hover:text-red-300 cursor-pointer"
                    >
                      See all →
                    </button>
                  }
                >
                  {myListItems.map((item, idx) => (
                    <div key={item._id} className="w-[270px] sm:w-[300px] shrink-0">
                      <MediaCard
                        item={item}
                        index={idx}
                        apiUrl={API_URL}
                        inMyList
                        onPlay={handleItemAction}
                        onMoreInfo={handleMoreInfo}
                        onToggleMyList={toggleMyList}
                      />
                    </div>
                  ))}
                </MediaRow>
              </Reveal>
            )}

            {/* 4. TV Series Poster Row */}
            <Reveal delay={80}>
              <MediaRow
                title={activeProfile?.isKidsProfile ? 'Kids TV Series' : 'TV Series'}
                action={
                  visibleSeries.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => setActiveTab('series')}
                      className="text-xs font-semibold text-red-400 hover:text-red-300 cursor-pointer"
                    >
                      See all →
                    </button>
                  ) : null
                }
              >
                {visibleSeries.length === 0 ? (
                  <div className="w-full p-6 rounded-2xl bg-surface border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-xs text-zinc-400">
                      No TV series loaded yet. Seed the sample multi-season catalog to test series playback.
                    </p>
                    <button
                      type="button"
                      onClick={handleSeedFullCatalog}
                      disabled={seedingCatalog}
                      className="btn-press px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {seedingCatalog ? 'Seeding...' : '+ Seed Sample Catalog'}
                    </button>
                  </div>
                ) : (
                  visibleSeries.map((show, idx) => (
                    <div key={show._id} className="w-[175px] sm:w-[205px] shrink-0">
                      <MediaCard
                        item={{ ...show, contentType: 'series' }}
                        index={idx}
                        apiUrl={API_URL}
                        variant="poster"
                        inMyList={myListIds.includes(show._id)}
                        onPlay={() => setSelectedSeriesId(show._id)}
                        onMoreInfo={() => setSelectedSeriesId(show._id)}
                        onToggleMyList={toggleMyList}
                      />
                    </div>
                  ))
                )}
              </MediaRow>
            </Reveal>

            {/* 5. Genre-Grouped Rows */}
            {genreGroups.map(([genreName, list]) => (
              <Reveal key={genreName}>
                <MediaRow title={`${genreName} Hits`}>
                  {list.map((movie, idx) => (
                    <div key={movie._id} className="w-[270px] sm:w-[300px] shrink-0">
                      <MediaCard
                        item={movie}
                        index={idx}
                        apiUrl={API_URL}
                        inMyList={myListIds.includes(movie._id)}
                        onPlay={handlePlayMovie}
                        onMoreInfo={handleMoreInfo}
                        onToggleMyList={toggleMyList}
                      />
                    </div>
                  ))}
                </MediaRow>
              </Reveal>
            ))}

            {/* 6. Full Browse Catalog Grid with Genre Filter */}
            <Reveal>
              <section className="space-y-5 pt-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <h2 className="text-xl font-bold">
                    {activeProfile?.isKidsProfile ? 'Kids Movies & Family Picks' : 'Explore All Movies'}
                  </h2>

                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    {genres.map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setSelectedGenre(g)}
                        className={`btn-press px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap cursor-pointer border ${
                          selectedGenre === g
                            ? 'bg-red-600 border-red-500 text-white'
                            : 'bg-surface border-white/10 text-zinc-300 hover:border-white/25'
                        }`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredMoviesByGenre.length === 0 ? (
                  <div className="rounded-2xl bg-surface border border-white/10 p-10 text-center text-sm text-zinc-400">
                    No movies match this profile or genre filter yet.
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {filteredMoviesByGenre.map((movie, idx) => (
                      <MediaCard
                        key={movie._id}
                        item={movie}
                        index={idx}
                        apiUrl={API_URL}
                        inMyList={myListIds.includes(movie._id)}
                        onPlay={handlePlayMovie}
                        onMoreInfo={handleMoreInfo}
                        onToggleMyList={toggleMyList}
                      />
                    ))}
                  </div>
                )}
              </section>
            </Reveal>
          </div>
        )}
      </main>

      {/* Footer Section */}
      <footer className="border-t border-white/10 bg-zinc-950/80 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 lg:px-12 py-10 sm:py-12 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-[1.4fr_1fr_1fr_1fr] gap-8">
            {/* Brand Summary */}
            <div className="space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="text-xl font-black tracking-tighter bg-gradient-to-r from-red-600 via-red-500 to-rose-400 bg-clip-text text-transparent">
                  ADICINEMAS
                </span>
                <span className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Streaming
                </span>
              </div>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-sm">
                Personalized curated cinema, multi-season TV series, cross-device playback sync,
                and multi-profile streaming built for every screen.
              </p>
              {activeProfile && (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-white/10 text-[11px] text-zinc-300">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      activeProfile.isKidsProfile ? 'bg-amber-400' : 'bg-emerald-400'
                    }`}
                  />
                  <span>
                    Active Profile: <strong className="text-white">{activeProfile.name}</strong>
                    {activeProfile.isKidsProfile ? ' (Kids G/PG)' : ''}
                  </span>
                </div>
              )}
            </div>

            {/* Browse Links */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                Explore
              </h3>
              <ul className="space-y-2 text-xs text-zinc-400">
                {[
                  { id: 'home', label: 'Home' },
                  { id: 'movies', label: 'Movies' },
                  { id: 'series', label: 'TV Series' },
                  { id: 'mylist', label: 'My List' },
                ].map((nav) => (
                  <li key={nav.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setAiMatches(null);
                        setMoodQuery('');
                        setActiveTab(nav.id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="hover:text-white transition cursor-pointer"
                    >
                      {nav.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            {/* Account & Security Links */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                Account & Plans
              </h3>
              <ul className="space-y-2 text-xs text-zinc-400">
                <li>
                  <button
                    type="button"
                    onClick={() => router.push('/billing')}
                    className="hover:text-white transition cursor-pointer"
                  >
                    Subscription & Billing
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => router.push('/settings/sessions')}
                    className="hover:text-white transition cursor-pointer"
                  >
                    Manage Devices & Sessions
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => setShowAddProfileModal(true)}
                    className="hover:text-white transition cursor-pointer"
                  >
                    Add New Profile
                  </button>
                </li>
                {user?.role === 'admin' && (
                  <>
                    <li>
                      <button
                        type="button"
                        onClick={() => router.push('/admin')}
                        className="text-red-400 hover:text-red-300 font-semibold transition cursor-pointer"
                      >
                        Admin Console
                      </button>
                    </li>
                    <li>
                      <button
                        type="button"
                        onClick={() => router.push('/admin/series')}
                        className="text-amber-300 hover:text-amber-200 font-semibold transition cursor-pointer"
                      >
                        TV Series Studio
                      </button>
                    </li>
                  </>
                )}
              </ul>
            </div>

            {/* Quick Moods */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                Quick Moods
              </h3>
              <ul className="space-y-2 text-xs text-zinc-400">
                {MOOD_PRESETS.slice(0, 4).map((preset) => (
                  <li key={preset}>
                    <button
                      type="button"
                      onClick={() => {
                        setMoodQuery(preset);
                        runMoodSearch(preset);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="hover:text-white transition cursor-pointer text-left"
                    >
                      ✦ {preset}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-[11px] text-zinc-500">
            <p>© AdiCinemas Streaming Platform. Built with Next.js, Express & MongoDB.</p>
            <div className="flex flex-wrap items-center gap-3">
              <span>HTTP 206 Range Streaming</span>
              <span>•</span>
              <span>HMAC Verified Billing</span>
              <span>•</span>
              <span>Device Session Protection</span>
            </div>
          </div>
        </div>
      </footer>

      {/* Add Profile Modal */}
      {showAddProfileModal && (
        <div
          onClick={() => setShowAddProfileModal(false)}
          className="animate-backdrop-in fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateProfile}
            className="animate-modal-sheet w-full max-w-md rounded-2xl bg-zinc-900 border border-white/15 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-lg font-bold">Create New Profile</h3>

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Profile Name</label>
              <input
                type="text"
                required
                maxLength={30}
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="e.g., Kids or Guest"
                className="field text-sm"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Preferred Language</label>
              <select
                value={newProfileLanguage}
                onChange={(e) => setNewProfileLanguage(e.target.value)}
                className="field text-sm cursor-pointer"
              >
                {['English', 'Hindi', 'Spanish', 'Korean', 'Japanese', 'French'].map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Favorite Genres</label>
              <div className="flex flex-wrap gap-1.5">
                {['Action', 'Sci-Fi', 'Thriller', 'Drama', 'Comedy', 'Animation', 'Adventure'].map(
                  (g) => {
                    const active = newProfileGenres.includes(g);
                    return (
                      <button
                        key={g}
                        type="button"
                        onClick={() =>
                          setNewProfileGenres((prev) =>
                            active ? prev.filter((x) => x !== g) : [...prev, g]
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border cursor-pointer transition ${
                          active
                            ? 'bg-red-600 border-red-500 text-white'
                            : 'bg-zinc-950 border-white/10 text-zinc-400'
                        }`}
                      >
                        {g}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <label className="flex items-center gap-3 p-3.5 rounded-xl bg-zinc-950 border border-white/10 cursor-pointer hover:border-white/20 transition">
              <input
                type="checkbox"
                checked={newProfileKids}
                onChange={(e) => setNewProfileKids(e.target.checked)}
                className="w-4 h-4 accent-red-600"
              />
              <div>
                <p className="text-xs font-semibold">Kids Profile</p>
                <p className="text-[11px] text-zinc-400">
                  Restricts playback and Continue Watching to G & PG titles only
                </p>
              </div>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddProfileModal(false)}
                className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold cursor-pointer transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingProfile}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold cursor-pointer disabled:opacity-50 transition"
              >
                {creatingProfile ? 'Saving...' : 'Create Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Movie Detail Modal */}
      {detailMovie && (
        <MovieDetailModal
          movie={detailMovie}
          apiUrl={API_URL}
          inMyList={myListIds.includes(detailMovie._id)}
          activeFeedback={feedbackMap[detailMovie._id] || null}
          relatedMovies={visibleMovies.filter(
            (m) => m._id !== detailMovie._id && m.genre === detailMovie.genre
          )}
          onClose={() => setDetailMovie(null)}
          onPlay={handlePlayMovie}
          onToggleMyList={toggleMyList}
          onSubmitFeedback={handleSubmitFeedback}
          onSelectRelated={(rel) => setDetailMovie(rel)}
        />
      )}

      {/* Season & Episode Selector Modal */}
      {selectedSeriesId && (
        <SeriesModal
          seriesId={selectedSeriesId}
          profileId={activeProfile?._id}
          token={token}
          refreshTrigger={seriesRefreshKey}
          inMyList={myListIds.includes(selectedSeriesId)}
          activeFeedback={feedbackMap[selectedSeriesId] || null}
          onToggleMyList={toggleMyList}
          onSubmitFeedback={handleSubmitFeedback}
          onClose={() => setSelectedSeriesId(null)}
          onPlayEpisode={handlePlayEpisodeFromModal}
        />
      )}

      {/* Subscription Required Paywall Modal */}
      <SubscriptionRequiredModal
        title={paywallTitle}
        plans={billingPlans}
        onClose={() => setPaywallTitle('')}
      />

      {/* Unified Movie & Episode Video Player */}
      {playerState && activeProfile && (
        <VideoPlayer
          media={playerState.media}
          contentType={playerState.contentType}
          seriesId={playerState.seriesId}
          seriesTitle={playerState.seriesTitle}
          nextEpisode={playerState.nextEpisode}
          allEpisodes={playerState.allEpisodes}
          onPlayNext={handlePlayNextEpisode}
          profileId={activeProfile._id}
          token={token}
          onClose={() => {
            setPlayerState(null);
            setSeriesRefreshKey((k) => k + 1);
            fetchContinueWatching(token, activeProfile._id);
            fetchForYouPicks(token, activeProfile._id);
          }}
        />
      )}
    </div>
  );
}
