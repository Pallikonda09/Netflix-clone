'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';

function formatClock(seconds = 0) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export default function VideoPlayer(props) {
  const item = props.media || props.movie;
  if (!item) return null;
  return <VideoPlayerInner key={item._id} {...props} item={item} />;
}

function VideoPlayerInner({
  item,
  contentType = 'movie',
  seriesId = null,
  seriesTitle = '',
  nextEpisode = null,
  allEpisodes = [],
  onPlayNext,
  profileId,
  token,
  onClose,
}) {
  const router = useRouter();
  const itemId = item?._id;
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const containerRef = useRef(null);
  const videoRef = useRef(null);
  const progressBarRef = useRef(null);
  const lastSyncedRef = useRef(0);
  const hasRestoredPositionRef = useRef(false);
  const hideControlsTimerRef = useRef(null);
  const flashTimerRef = useRef(null);

  const [syncStatus, setSyncStatus] = useState('Synced');
  const [countdown, setCountdown] = useState(null);
  const [useLocalFallback, setUseLocalFallback] = useState(false);

  // Custom player UI state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [errorDetails, setErrorDetails] = useState({ code: '', message: '' });
  const [sessionExpired, setSessionExpired] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [showEpisodeDrawer, setShowEpisodeDrawer] = useState(false);
  const [hoverSeek, setHoverSeek] = useState(null); // { pct, time }
  const [flashBadge, setFlashBadge] = useState(null); // string like '▶', '⏸', '-10s', '+10s'

  const isEpisode = contentType === 'episode' || item?.contentType === 'episode';
  const resolvedSeriesId = seriesId || item?.seriesId || null;

  const directExternalUrl = [item?.videoUrl, item?.videoFileName, item?.fileName].find(
    (val) => typeof val === 'string' && /^https?:\/\//i.test(val.trim())
  );

  const backendStreamUrl = item?._id
    ? isEpisode
      ? `${API_URL}/api/series/episodes/${item._id}/stream?token=${token}${useLocalFallback ? '&fallback=true' : ''}`
      : `${API_URL}/api/video/${item._id}?token=${token}${useLocalFallback ? '&fallback=true' : ''}`
    : '';

  const streamUrl =
    !useLocalFallback && directExternalUrl ? directExternalUrl.trim() : backendStreamUrl;

  const displayTitle = isEpisode
    ? `${seriesTitle || item?.seriesTitle || 'Series'} • S${item?.seasonNumber}:E${item?.episodeNumber} — ${item?.episodeTitle || item?.title}`
    : item?.title;

  const triggerFlash = useCallback((label) => {
    setFlashBadge(label);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashBadge(null), 550);
  }, []);

  const revealControls = useCallback(() => {
    setShowControls(true);
    if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    hideControlsTimerRef.current = setTimeout(() => {
      const video = videoRef.current;
      if (video && !video.paused && !showEpisodeDrawer && !showSpeedMenu) {
        setShowControls(false);
      }
    }, 2800);
  }, [showEpisodeDrawer, showSpeedMenu]);

  // Save playback position to MongoDB (with offline localStorage fallback)
  const syncPlayback = useCallback(
    async (pos, totalDur, useKeepAlive = false) => {
      if (!profileId || !itemId || !token || !totalDur || totalDur <= 0) return;

      const payload = {
        profileId,
        videoId: itemId,
        contentType: isEpisode ? 'episode' : 'movie',
        seriesId: isEpisode ? resolvedSeriesId : null,
        timestamp: Math.floor(pos),
        duration: Math.floor(totalDur),
      };

      const offlineKey = `offline_progress_${profileId}_${itemId}`;

      try {
        setSyncStatus('Syncing...');
        const res = await fetch(`${API_URL}/api/progress/sync`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
          keepalive: useKeepAlive,
        });

        if (res.status === 401) {
          localStorage.setItem(offlineKey, JSON.stringify({ ...payload, savedAt: Date.now() }));
          setSessionExpired(true);
          setSyncStatus('Session expired');
          videoRef.current?.pause();
          return;
        }
        if (!res.ok) throw new Error('Sync failed');
        localStorage.removeItem(offlineKey);
        setSyncStatus('Saved');
      } catch {
        localStorage.setItem(offlineKey, JSON.stringify({ ...payload, savedAt: Date.now() }));
        setSyncStatus('Saved offline');
      }
    },
    [API_URL, isEpisode, itemId, profileId, resolvedSeriesId, token]
  );

  // Restore saved timestamp from MongoDB once metadata loads
  const handleLoadedMetadata = async () => {
    const video = videoRef.current;
    if (!video) return;
    setDuration(video.duration || 0);
    setIsBuffering(false);
    setHasError(false);
    video.volume = volume;
    video.muted = isMuted;
    video.playbackRate = playbackRate;

    if (hasRestoredPositionRef.current || !profileId || !item?._id) return;
    hasRestoredPositionRef.current = true;

    let resumeSeconds = 0;
    const offlineKey = `offline_progress_${profileId}_${item._id}`;

    try {
      const res = await fetch(`${API_URL}/api/progress/${profileId}/${item._id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setSessionExpired(true);
        setSyncStatus('Session expired');
        video.pause();
        return;
      }
      if (res.ok) {
        const data = await res.json();
        if (data?.progress && !data.progress.isCompleted) {
          resumeSeconds = Number(data.progress.timestamp) || 0;
        }
      }
    } catch {
      // Fall back to offline progress if network is unreachable
    }

    try {
      const offlineRaw = localStorage.getItem(offlineKey);
      if (offlineRaw) {
        const offlineData = JSON.parse(offlineRaw);
        if (offlineData.timestamp > resumeSeconds) {
          resumeSeconds = Number(offlineData.timestamp) || 0;
        }
      }
    } catch {
      // Ignore malformed localStorage entries
    }

    if (resumeSeconds > 3 && resumeSeconds < video.duration - 5) {
      video.currentTime = resumeSeconds;
      setCurrentTime(resumeSeconds);
      lastSyncedRef.current = resumeSeconds;
    }
  };

  const handleVideoError = async () => {
    setIsBuffering(false);
    if (!useLocalFallback && directExternalUrl) {
      setUseLocalFallback(true);
      setSyncStatus('Switched to local stream');
      return;
    }

    try {
      const probe = await fetch(backendStreamUrl, {
        headers: { Range: 'bytes=0-1' },
      });
      if (probe.status === 401) {
        setSessionExpired(true);
        setSyncStatus('Session expired');
        return;
      }
      if (!probe.ok) {
        const errData = await probe.json().catch(() => ({}));
        if (errData.code === 'SUBSCRIPTION_REQUIRED' || errData.code === 'DEVICE_LIMIT_REACHED') {
          setErrorDetails({ code: errData.code, message: errData.message });
        }
      }
    } catch {
      // Ignore probe failures
    }

    setHasError(true);
    setSyncStatus('Video unavailable');
  };

  const updateBuffered = () => {
    const video = videoRef.current;
    if (!video || !video.duration || video.buffered.length === 0) return;
    const end = video.buffered.end(video.buffered.length - 1);
    setBufferedPct(Math.min(100, (end / video.duration) * 100));
  };

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video) return;
    setCurrentTime(video.currentTime);
    updateBuffered();

    if (!video.paused && Math.abs(video.currentTime - lastSyncedRef.current) >= 12) {
      lastSyncedRef.current = video.currentTime;
      syncPlayback(video.currentTime, video.duration, false);
    }
  };

  const handlePause = () => {
    setIsPlaying(false);
    setShowControls(true);
    const video = videoRef.current;
    if (!video) return;
    lastSyncedRef.current = video.currentTime;
    syncPlayback(video.currentTime, video.duration, false);
  };

  const handlePlay = () => {
    setIsPlaying(true);
    setIsBuffering(false);
    revealControls();
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setShowControls(true);
    const video = videoRef.current;
    if (video) {
      syncPlayback(video.duration, video.duration, false);
    }
    if (nextEpisode && typeof onPlayNext === 'function') {
      setCountdown(5);
    }
  };

  const togglePlayPause = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().catch(() => {});
      triggerFlash('▶');
    } else {
      video.pause();
      triggerFlash('⏸');
    }
    revealControls();
  }, [revealControls, triggerFlash]);

  const seekBy = useCallback(
    (delta) => {
      const video = videoRef.current;
      if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
      try {
        const next = Math.max(0, Math.min(video.duration, video.currentTime + delta));
        video.currentTime = next;
        setCurrentTime(next);
        triggerFlash(delta > 0 ? `+${delta}s` : `${delta}s`);
        revealControls();
      } catch {
        setSyncStatus('Seek failed — buffering');
      }
    },
    [revealControls, triggerFlash]
  );

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !video.muted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && video.volume === 0) {
      video.volume = 0.7;
      setVolume(0.7);
    }
    revealControls();
  }, [revealControls]);

  const handleVolumeChange = (nextVal) => {
    const clamped = Math.max(0, Math.min(1, nextVal));
    const video = videoRef.current;
    if (video) {
      video.volume = clamped;
      video.muted = clamped === 0;
    }
    setVolume(clamped);
    setIsMuted(clamped === 0);
  };

  const changeSpeed = (rate) => {
    const video = videoRef.current;
    if (video) video.playbackRate = rate;
    setPlaybackRate(rate);
    setShowSpeedMenu(false);
    revealControls();
  };

  const toggleFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleClosePlayer = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen?.().catch(() => {});
    }
    const video = videoRef.current;
    if (video && video.currentTime > 1) {
      await syncPlayback(video.currentTime, video.duration, false);
    }
    onClose?.();
  }, [onClose, syncPlayback]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;

      switch (e.key.toLowerCase()) {
        case ' ':
        case 'k':
          e.preventDefault();
          togglePlayPause();
          break;
        case 'arrowleft':
        case 'j':
          e.preventDefault();
          seekBy(-10);
          break;
        case 'arrowright':
        case 'l':
          e.preventDefault();
          seekBy(10);
          break;
        case 'arrowup':
          e.preventDefault();
          handleVolumeChange((videoRef.current?.volume ?? volume) + 0.1);
          revealControls();
          break;
        case 'arrowdown':
          e.preventDefault();
          handleVolumeChange((videoRef.current?.volume ?? volume) - 0.1);
          revealControls();
          break;
        case 'm':
          e.preventDefault();
          toggleMute();
          break;
        case 'f':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'escape':
          e.preventDefault();
          if (showEpisodeDrawer) {
            setShowEpisodeDrawer(false);
          } else if (showSpeedMenu) {
            setShowSpeedMenu(false);
          } else if (!document.fullscreenElement) {
            handleClosePlayer();
          }
          break;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleClosePlayer,
    revealControls,
    seekBy,
    showEpisodeDrawer,
    showSpeedMenu,
    toggleFullscreen,
    toggleMute,
    togglePlayPause,
    volume,
  ]);

  // Auto-advance countdown
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      const doneTimer = setTimeout(() => {
        setCountdown(null);
        if (nextEpisode && typeof onPlayNext === 'function') {
          onPlayNext(nextEpisode);
        }
      }, 0);
      return () => clearTimeout(doneTimer);
    }

    const timer = setTimeout(() => {
      setCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);

    return () => clearTimeout(timer);
  }, [countdown, nextEpisode, onPlayNext]);

  // Flush progress on tab close
  useEffect(() => {
    const handleBeforeUnload = () => {
      const video = videoRef.current;
      if (video && video.currentTime > 1) {
        syncPlayback(video.currentTime, video.duration, true);
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [syncPlayback]);

  // Progress bar scrubbing
  const seekFromPointer = (clientX) => {
    const bar = progressBarRef.current;
    const video = videoRef.current;
    if (!bar || !video || !Number.isFinite(video.duration) || video.duration <= 0) return;
    try {
      const rect = bar.getBoundingClientRect();
      const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const targetTime = pct * video.duration;
      video.currentTime = targetTime;
      setCurrentTime(targetTime);
    } catch {
      setSyncStatus('Seek failed — buffering');
    }
  };

  const handleBarHover = (clientX) => {
    const bar = progressBarRef.current;
    if (!bar || !duration) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    setHoverSeek({ pct: pct * 100, time: pct * duration });
  };

  if (!item) return null;

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const introStart = Number.isFinite(Number(item?.introStart)) ? Math.max(0, Number(item.introStart)) : 0;
  const rawIntroEnd = Number(item?.introEnd);
  const introEnd =
    Number.isFinite(rawIntroEnd) && rawIntroEnd > introStart
      ? rawIntroEnd
      : Math.min(15, Math.floor((duration || 0) * 0.2));
  const showSkipIntro =
    isEpisode &&
    duration > 20 &&
    introEnd > introStart &&
    currentTime >= introStart &&
    currentTime < introEnd &&
    countdown === null &&
    !hasError &&
    !sessionExpired;

  const handleSkipIntro = (e) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video || !duration) return;
    const target = Math.min(duration - 1, introEnd);
    video.currentTime = target;
    setCurrentTime(target);
    triggerFlash('Skipped Intro');
    revealControls();
  };

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      onMouseLeave={() => isPlaying && setShowControls(false)}
      className={`animate-backdrop-in fixed inset-0 z-50 bg-black select-none flex flex-col justify-between overflow-hidden ${
        showControls ? 'cursor-default' : 'cursor-none'
      }`}
    >
      {/* Top Overlay Header */}
      <div
        className={`relative z-20 flex items-center justify-between px-4 sm:px-8 py-4 bg-gradient-to-b from-black/90 via-black/50 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleClosePlayer}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/10 text-xs font-bold text-white transition cursor-pointer shrink-0"
          >
            <span>←</span>
            <span>Back</span>
          </button>
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-white truncate">
              {displayTitle}
            </h2>
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    syncStatus === 'Video unavailable'
                      ? 'bg-red-500'
                      : syncStatus === 'Syncing...'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-emerald-400'
                  }`}
                />
                {syncStatus}
              </span>
              <span className="hidden sm:inline text-zinc-600">•</span>
              <span className="hidden sm:inline text-zinc-500">
                Space: Play/Pause · ←/→: 10s · F: Fullscreen
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {allEpisodes.length > 1 && typeof onPlayNext === 'function' && (
            <button
              type="button"
              onClick={() => setShowEpisodeDrawer((prev) => !prev)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-semibold text-white transition cursor-pointer"
            >
              Episodes ({allEpisodes.length})
            </button>
          )}

          {nextEpisode && typeof onPlayNext === 'function' && (
            <button
              type="button"
              onClick={() => {
                setCountdown(null);
                onPlayNext(nextEpisode);
              }}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white shadow-lg shadow-red-600/25 transition cursor-pointer"
            >
              Next (S{nextEpisode.seasonNumber}:E{nextEpisode.episodeNumber}) →
            </button>
          )}
        </div>
      </div>

      {/* Video Surface */}
      <div
        onClick={togglePlayPause}
        onDoubleClick={toggleFullscreen}
        className="absolute inset-0 flex items-center justify-center bg-black"
      >
        <video
          key={`${item._id}-${useLocalFallback ? 'local' : 'cloud'}`}
          ref={videoRef}
          src={streamUrl}
          autoPlay
          playsInline
          onLoadedMetadata={handleLoadedMetadata}
          onTimeUpdate={handleTimeUpdate}
          onProgress={updateBuffered}
          onWaiting={() => setIsBuffering(true)}
          onCanPlay={() => setIsBuffering(false)}
          onPlay={handlePlay}
          onPause={handlePause}
          onEnded={handleEnded}
          onError={handleVideoError}
          className="w-full h-full object-contain bg-black"
        />

        {/* Buffering Spinner */}
        {isBuffering && !hasError && !sessionExpired && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3">
            <div className="relative w-14 h-14">
              <div className="absolute inset-0 rounded-full border-4 border-white/10" />
              <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-red-600 animate-spin" />
              <div className="absolute inset-2 rounded-full border-2 border-transparent border-b-rose-400 animate-spin" style={{ animationDirection: 'reverse', animationDuration: '1s' }} />
            </div>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
              Buffering
            </span>
          </div>
        )}

        {/* Center Action Flash */}
        {flashBadge && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="animate-pop px-5 py-3 rounded-2xl bg-black/75 backdrop-blur-md border border-white/15 text-lg font-black text-white shadow-2xl">
              {flashBadge}
            </div>
          </div>
        )}

        {/* Session Expired Overlay */}
        {sessionExpired && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-30 max-w-md mx-4 rounded-2xl bg-zinc-900/95 border border-red-500/40 p-6 text-center space-y-4 shadow-2xl"
          >
            <p className="text-base font-bold text-white">Your session has expired</p>
            <p className="text-xs text-zinc-400">
              This device session was revoked or expired. Your current timestamp has been saved locally—sign in again to continue streaming.
            </p>
            <button
              type="button"
              onClick={() => {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
                localStorage.removeItem('activeProfileId');
                router.push('/login');
              }}
              className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
            >
              Sign In Again
            </button>
          </div>
        )}

        {/* Stream Error / Subscription Gate Overlay */}
        {hasError && !sessionExpired && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-20 max-w-md mx-4 rounded-2xl bg-zinc-900/95 border border-white/15 p-6 text-center space-y-4 shadow-2xl"
          >
            <p className="text-base font-bold text-white">
              {errorDetails.code === 'SUBSCRIPTION_REQUIRED'
                ? 'Subscription Required'
                : errorDetails.code === 'DEVICE_LIMIT_REACHED'
                  ? 'Simultaneous Device Limit Reached'
                  : 'Unable to play this video'}
            </p>
            <p className="text-xs text-zinc-400">
              {errorDetails.message ||
                'The stream could not be loaded. Make sure your backend server is running and the video file exists.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {(errorDetails.code === 'SUBSCRIPTION_REQUIRED' ||
                errorDetails.code === 'DEVICE_LIMIT_REACHED') && (
                <button
                  type="button"
                  onClick={() => router.push('/billing')}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
                >
                  Choose / Upgrade Plan →
                </button>
              )}
              {errorDetails.code === 'DEVICE_LIMIT_REACHED' && (
                <button
                  type="button"
                  onClick={() => router.push('/settings/sessions')}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                >
                  Manage Devices
                </button>
              )}
              {!errorDetails.code && (
                <button
                  type="button"
                  onClick={() => {
                    setHasError(false);
                    setIsBuffering(true);
                    videoRef.current?.load();
                  }}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
                >
                  Retry Stream
                </button>
              )}
              <button
                type="button"
                onClick={handleClosePlayer}
                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
              >
                Back to Browse
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Skip Intro Button (TV Episodes) */}
      {showSkipIntro && (
        <button
          type="button"
          onClick={handleSkipIntro}
          className="animate-pop absolute bottom-28 right-6 z-30 px-5 py-2.5 rounded-xl bg-zinc-900/90 hover:bg-white hover:text-zinc-950 border border-white/30 text-xs font-extrabold text-white shadow-2xl backdrop-blur-md transition cursor-pointer"
        >
          Skip Intro →
        </button>
      )}

      {/* End-of-Episode Countdown Card */}
      {countdown !== null && nextEpisode && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="animate-pop absolute bottom-28 right-6 z-30 max-w-sm rounded-2xl bg-zinc-900/95 backdrop-blur-xl border border-white/15 p-5 shadow-2xl space-y-3"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wider text-red-400">
              Up Next in {countdown}s
            </p>
            <span className="text-[11px] text-zinc-500">Auto-playing</span>
          </div>
          <div>
            <p className="text-sm font-bold text-white">
              S{nextEpisode.seasonNumber}:E{nextEpisode.episodeNumber} — {nextEpisode.title}
            </p>
            {nextEpisode.description && (
              <p className="text-xs text-zinc-400 line-clamp-2 mt-1">
                {nextEpisode.description}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setCountdown(null);
                onPlayNext(nextEpisode);
              }}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white transition cursor-pointer"
            >
              ▶ Play Now
            </button>
            <button
              type="button"
              onClick={() => setCountdown(null)}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-zinc-200 transition cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Episode Quick-Switch Drawer */}
      {showEpisodeDrawer && allEpisodes.length > 0 && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="animate-drawer-right absolute top-16 right-4 sm:right-8 bottom-24 z-30 w-80 max-w-[90vw] rounded-2xl bg-zinc-950/95 backdrop-blur-xl border border-white/15 shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-300">
              {seriesTitle || 'Episodes'}
            </h3>
            <button
              type="button"
              onClick={() => setShowEpisodeDrawer(false)}
              className="text-zinc-400 hover:text-white text-xs cursor-pointer"
            >
              ✕
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {allEpisodes.map((ep) => {
              const isCurrent = ep._id === item._id;
              return (
                <button
                  key={ep._id}
                  type="button"
                  onClick={() => {
                    setShowEpisodeDrawer(false);
                    onPlayNext?.(ep);
                  }}
                  className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                    isCurrent
                      ? 'bg-red-600/20 border-red-500/40 text-white'
                      : 'bg-white/5 hover:bg-white/10 border-transparent text-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-red-400">
                      S{ep.seasonNumber}:E{ep.episodeNumber}
                    </span>
                    {isCurrent && (
                      <span className="text-[10px] font-bold text-emerald-400">PLAYING</span>
                    )}
                  </div>
                  <p className="text-xs font-semibold truncate mt-0.5">{ep.title}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom Netflix-Style Control Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative z-20 px-4 sm:px-8 pb-5 pt-10 bg-gradient-to-t from-black/95 via-black/75 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Interactive Scrubber Bar */}
        <div
          ref={progressBarRef}
          onClick={(e) => seekFromPointer(e.clientX)}
          onMouseMove={(e) => handleBarHover(e.clientX)}
          onMouseLeave={() => setHoverSeek(null)}
          className="group relative h-5 flex items-center cursor-pointer mb-2"
        >
          {hoverSeek && (
            <div
              className="absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded bg-zinc-900 border border-white/15 text-[11px] font-mono text-white pointer-events-none shadow-lg"
              style={{ left: `${hoverSeek.pct}%` }}
            >
              {formatClock(hoverSeek.time)}
            </div>
          )}

          <div className="relative w-full h-1.5 group-hover:h-2.5 transition-all rounded-full bg-white/20 overflow-hidden">
            {/* Buffered */}
            <div
              className="absolute inset-y-0 left-0 bg-white/30 rounded-full"
              style={{ width: `${bufferedPct}%` }}
            />
            {/* Played */}
            <div
              className="absolute inset-y-0 left-0 bg-red-600 rounded-full"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div
            className="absolute w-3.5 h-3.5 rounded-full bg-red-500 shadow-lg ring-2 ring-white/80 opacity-0 group-hover:opacity-100 transition-opacity -translate-x-1/2 pointer-events-none"
            style={{ left: `${progressPct}%` }}
          />
        </div>

        {/* Bottom Buttons Row */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Play / Pause */}
            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition cursor-pointer"
            >
              {isPlaying ? (
                <svg className="w-5 h-5" viewBox="0 0 24 24" fill="currentColor">
                  <rect x="6" y="4" width="4" height="16" rx="1" />
                  <rect x="14" y="4" width="4" height="16" rx="1" />
                </svg>
              ) : (
                <svg className="w-5 h-5 ml-0.5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>

            {/* Rewind 10s */}
            <button
              type="button"
              onClick={() => seekBy(-10)}
              title="Rewind 10 seconds"
              className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/15 text-xs font-bold text-zinc-200 transition cursor-pointer"
            >
              ↺ 10s
            </button>

            {/* Forward 10s */}
            <button
              type="button"
              onClick={() => seekBy(10)}
              title="Forward 10 seconds"
              className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/15 text-xs font-bold text-zinc-200 transition cursor-pointer"
            >
              10s ↻
            </button>

            {/* Volume */}
            <div className="hidden sm:flex items-center gap-2 pl-1">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center text-zinc-200 transition cursor-pointer"
              >
                {isMuted || volume === 0 ? '🔇' : volume < 0.5 ? '🔉' : '🔊'}
              </button>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="w-20 accent-red-600 cursor-pointer"
                aria-label="Volume"
              />
            </div>

            {/* Timestamp */}
            <span className="text-xs font-mono text-zinc-300 pl-1">
              {formatClock(currentTime)} <span className="text-zinc-500">/</span>{' '}
              {formatClock(duration)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* Playback Speed */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSpeedMenu((prev) => !prev)}
                className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-zinc-200 transition cursor-pointer"
              >
                {playbackRate}x
              </button>

              {showSpeedMenu && (
                <div className="animate-pop absolute bottom-12 right-0 w-24 rounded-xl bg-zinc-900/95 border border-white/15 p-1.5 shadow-2xl space-y-0.5">
                  {SPEED_OPTIONS.map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => changeSpeed(rate)}
                      className={`w-full px-2.5 py-1.5 rounded-lg text-xs font-semibold text-left transition cursor-pointer ${
                        playbackRate === rate
                          ? 'bg-red-600 text-white'
                          : 'text-zinc-300 hover:bg-white/10'
                      }`}
                    >
                      {rate}x
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Fullscreen */}
            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition cursor-pointer"
            >
              {isFullscreen ? 'Exit FS' : '⛶ Fullscreen'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
