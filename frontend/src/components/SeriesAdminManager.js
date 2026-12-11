'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { resolveMovieArtwork } from '../lib/titleArtwork';
import ImageUploadButton from './admin/ImageUploadButton';
import { useToast } from './ui/ToastProvider';

export default function SeriesAdminManager({ token }) {
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';
  const { showToast } = useToast();

  const [seriesList, setSeriesList] = useState([]);
  const [selectedSeriesId, setSelectedSeriesId] = useState('');
  const [seasons, setSeasons] = useState([]);
  const [localVideos, setLocalVideos] = useState([]);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);
  const [statusMsg, setRawStatusMsg] = useState({ type: '', text: '' });

  const setStatusMsg = useCallback(
    (next) => {
      setRawStatusMsg(next);
      if (next?.text) {
        showToast(next.text, next.type || 'info');
      }
    },
    [showToast]
  );
  const [confirmDeleteSeriesId, setConfirmDeleteSeriesId] = useState(null);
  const [confirmDeleteSeasonId, setConfirmDeleteSeasonId] = useState(null);

  // Create Series Form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [genresText, setGenresText] = useState('Sci-Fi, Thriller');
  const [maturityRating, setMaturityRating] = useState('PG-13');
  const [releaseYear, setReleaseYear] = useState(2026);
  const [posterUrl, setPosterUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [castText, setCastText] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  // Edit Selected Series State
  const [editingSeries, setEditingSeries] = useState(false);
  const [editSeriesForm, setEditSeriesForm] = useState(null);

  // Create Season Form
  const [seasonNumber, setSeasonNumber] = useState(1);
  const [seasonTitle, setSeasonTitle] = useState('');

  // Create Episode Form
  const [targetSeasonId, setTargetSeasonId] = useState('');
  const [episodeNumber, setEpisodeNumber] = useState(1);
  const [episodeTitle, setEpisodeTitle] = useState('');
  const [episodeDesc, setEpisodeDesc] = useState('');
  const [duration, setDuration] = useState(120);
  const [introStart, setIntroStart] = useState(0);
  const [introEnd, setIntroEnd] = useState(15);
  const [videoFileName, setVideoFileName] = useState('');
  const [episodeThumb, setEpisodeThumb] = useState('');

  // Edit Episode State
  const [editingEpisode, setEditingEpisode] = useState(null);

  const selectedSeries = seriesList.find((s) => s._id === selectedSeriesId) || null;

  const fetchLocalVideos = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/api/series/local-videos`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const list = data.videos || [];
        setLocalVideos(list);
        if (list.length > 0 && !videoFileName) {
          setVideoFileName(list[0]);
        }
      }
    } catch {
      // Ignore if endpoint is initializing
    }
  }, [API_URL, token, videoFileName]);

  const fetchAllSeries = useCallback(async () => {
    const res = await fetch(`${API_URL}/api/series?includeDrafts=true`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      const list = data.series || [];
      setSeriesList(list);
      if (list.length > 0 && !selectedSeriesId) {
        setSelectedSeriesId(list[0]._id);
      }
    }
  }, [API_URL, selectedSeriesId, token]);

  const fetchSeasonsForSeries = useCallback(
    async (sId) => {
      if (!sId) {
        setSeasons([]);
        return;
      }
      const res = await fetch(`${API_URL}/api/series/${sId}?includeDrafts=true`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const loadedSeasons = data.seasons || [];
        setSeasons(loadedSeasons);
        if (loadedSeasons.length > 0) {
          setTargetSeasonId(loadedSeasons[0]._id);
          setSeasonNumber(loadedSeasons.length + 1);
        } else {
          setTargetSeasonId('');
          setSeasonNumber(1);
        }
      }
    },
    [API_URL, token]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      setReleaseYear(new Date().getFullYear());
      if (token) {
        fetchAllSeries();
        fetchLocalVideos();
      }
    }, 0);
    return () => clearTimeout(t);
  }, [fetchAllSeries, fetchLocalVideos, token]);

  useEffect(() => {
    if (!selectedSeriesId) return;
    const t = setTimeout(() => {
      fetchSeasonsForSeries(selectedSeriesId);
      setEditingSeries(false);
      setConfirmDeleteSeriesId(null);
      setConfirmDeleteSeasonId(null);
    }, 0);
    return () => clearTimeout(t);
  }, [selectedSeriesId, fetchSeasonsForSeries]);

  const handleVideoFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!/\.(mp4|webm|mkv)$/i.test(file.name)) {
      setStatusMsg({ type: 'error', text: 'Invalid file type. Choose .mp4, .webm, or .mkv.' });
      e.target.value = '';
      return;
    }

    setUploadingVideo(true);
    setUploadPct(0);
    setStatusMsg({ type: 'info', text: `Uploading ${file.name}...` });

    const xhr = new XMLHttpRequest();
    xhr.open(
      'POST',
      `${API_URL}/api/series/upload-video?fileName=${encodeURIComponent(file.name)}`
    );
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        setUploadPct(Math.round((ev.loaded / ev.total) * 100));
      }
    };

    xhr.onload = async () => {
      setUploadingVideo(false);
      e.target.value = '';
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          await fetchLocalVideos();
          setVideoFileName(data.fileName);
          setUploadPct(100);
          setStatusMsg({
            type: 'success',
            text: `Uploaded "${data.fileName}" — ready to attach to any episode!`,
          });
        } else {
          setStatusMsg({ type: 'error', text: data.message || 'Upload failed' });
        }
      } catch {
        setStatusMsg({ type: 'error', text: 'Upload response error' });
      }
    };

    xhr.onerror = () => {
      setUploadingVideo(false);
      e.target.value = '';
      setStatusMsg({ type: 'error', text: 'Network error during upload' });
    };

    xhr.send(file);
  };

  const handleCreateSeries = async (e) => {
    e.preventDefault();
    setStatusMsg({ type: '', text: '' });
    const res = await fetch(`${API_URL}/api/series`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title,
        description,
        genres: genresText.split(',').map((g) => g.trim()).filter(Boolean),
        cast: castText.split(',').map((c) => c.trim()).filter(Boolean),
        maturityRating,
        releaseYear: Number(releaseYear),
        posterUrl,
        bannerUrl: bannerUrl || posterUrl,
        isPublished,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setTitle('');
      setDescription('');
      setPosterUrl('');
      setBannerUrl('');
      setCastText('');
      setStatusMsg({
        type: 'success',
        text: `Series "${data.series.title}" created! Add Season 1 below.`,
      });
      await fetchAllSeries();
      setSelectedSeriesId(data.series._id);
    } else {
      setStatusMsg({ type: 'error', text: data.message || 'Error creating series' });
    }
  };

  const handleStartEditSeries = () => {
    if (!selectedSeries) return;
    setEditSeriesForm({
      title: selectedSeries.title || '',
      description: selectedSeries.description || '',
      genresText: (selectedSeries.genres || []).join(', '),
      castText: (selectedSeries.cast || []).join(', '),
      maturityRating: selectedSeries.maturityRating || 'PG-13',
      releaseYear: selectedSeries.releaseYear || 2026,
      posterUrl: selectedSeries.posterUrl || '',
      bannerUrl: selectedSeries.bannerUrl || '',
      isPublished: selectedSeries.isPublished !== false,
    });
    setEditingSeries(true);
  };

  const handleSaveEditSeries = async (e) => {
    e.preventDefault();
    if (!selectedSeriesId || !editSeriesForm) return;
    const res = await fetch(`${API_URL}/api/series/${selectedSeriesId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: editSeriesForm.title,
        description: editSeriesForm.description,
        genres: editSeriesForm.genresText.split(',').map((g) => g.trim()).filter(Boolean),
        cast: editSeriesForm.castText.split(',').map((c) => c.trim()).filter(Boolean),
        maturityRating: editSeriesForm.maturityRating,
        releaseYear: Number(editSeriesForm.releaseYear),
        posterUrl: editSeriesForm.posterUrl,
        bannerUrl: editSeriesForm.bannerUrl,
        isPublished: editSeriesForm.isPublished,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setEditingSeries(false);
      setStatusMsg({ type: 'success', text: `Updated "${data.series.title}"` });
      await fetchAllSeries();
    } else {
      setStatusMsg({ type: 'error', text: data.message || 'Failed to update series' });
    }
  };

  const handleToggleSeriesPublish = async () => {
    if (!selectedSeries) return;
    const nextState = selectedSeries.isPublished === false;
    const res = await fetch(`${API_URL}/api/series/${selectedSeries._id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isPublished: nextState }),
    });
    if (res.ok) {
      setStatusMsg({
        type: 'success',
        text: `${selectedSeries.title} is now ${nextState ? 'Published' : 'Draft'}`,
      });
      await fetchAllSeries();
    }
  };

  const handleCreateSeason = async (e) => {
    e.preventDefault();
    if (!selectedSeriesId) return;
    const res = await fetch(`${API_URL}/api/series/${selectedSeriesId}/seasons`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        seasonNumber: Number(seasonNumber),
        title: seasonTitle || `Season ${seasonNumber}`,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setSeasonTitle('');
      setStatusMsg({
        type: 'success',
        text: `Season ${data.season.seasonNumber} added! Now add episodes on the right.`,
      });
      await fetchSeasonsForSeries(selectedSeriesId);
    } else {
      setStatusMsg({ type: 'error', text: data.message || 'Error adding season' });
    }
  };

  const handleDeleteSeason = async (seasonId) => {
    const res = await fetch(`${API_URL}/api/series/${selectedSeriesId}/seasons/${seasonId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    setConfirmDeleteSeasonId(null);
    if (res.ok) {
      setStatusMsg({ type: 'success', text: 'Season and its episodes deleted.' });
      await fetchSeasonsForSeries(selectedSeriesId);
    }
  };

  const handleCreateEpisode = async (e) => {
    e.preventDefault();
    if (!selectedSeriesId || !targetSeasonId) return;
    const res = await fetch(
      `${API_URL}/api/series/${selectedSeriesId}/seasons/${targetSeasonId}/episodes`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          episodeNumber: Number(episodeNumber),
          title: episodeTitle,
          description: episodeDesc,
          duration: Number(duration),
          introStart: Number(introStart) || 0,
          introEnd: Number(introEnd) || 15,
          videoFileName,
          thumbnailUrl: episodeThumb,
        }),
      }
    );
    const data = await res.json();
    if (res.ok) {
      setEpisodeTitle('');
      setEpisodeDesc('');
      setEpisodeThumb('');
      setEpisodeNumber((prev) => Number(prev) + 1);
      setStatusMsg({ type: 'success', text: `Episode "${data.episode.title}" added!` });
      await fetchSeasonsForSeries(selectedSeriesId);
    } else {
      setStatusMsg({ type: 'error', text: data.message || 'Error adding episode' });
    }
  };

  const handleSaveEditEpisode = async (e) => {
    e.preventDefault();
    if (!editingEpisode || !selectedSeriesId) return;
    const res = await fetch(
      `${API_URL}/api/series/${selectedSeriesId}/episodes/${editingEpisode._id}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: editingEpisode.title,
          description: editingEpisode.description,
          duration: Number(editingEpisode.duration) || 0,
          introStart: Number(editingEpisode.introStart) || 0,
          introEnd: Number(editingEpisode.introEnd) || 15,
          videoFileName: editingEpisode.videoFileName,
          thumbnailUrl: editingEpisode.thumbnailUrl || '',
          isPublished: editingEpisode.isPublished !== false,
        }),
      }
    );
    const data = await res.json();
    if (res.ok) {
      setEditingEpisode(null);
      setStatusMsg({ type: 'success', text: `Updated episode "${data.episode.title}"` });
      await fetchSeasonsForSeries(selectedSeriesId);
    } else {
      setStatusMsg({ type: 'error', text: data.message || 'Failed to update episode' });
    }
  };

  const handleDeleteSeries = async (sId) => {
    const res = await fetch(`${API_URL}/api/series/${sId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    setConfirmDeleteSeriesId(null);
    if (res.ok) {
      setSelectedSeriesId('');
      setSeasons([]);
      setStatusMsg({ type: 'success', text: 'Series and all seasons/episodes deleted.' });
      await fetchAllSeries();
    }
  };

  const handleDeleteEpisode = async (epId) => {
    const res = await fetch(`${API_URL}/api/series/${selectedSeriesId}/episodes/${epId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setStatusMsg({ type: 'success', text: 'Episode deleted.' });
      await fetchSeasonsForSeries(selectedSeriesId);
    }
  };

  return (
    <div className="space-y-8">
      {statusMsg.text && (
        <div
          className={`animate-pop p-3.5 rounded-xl border text-xs font-semibold ${
            statusMsg.type === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-300'
              : statusMsg.type === 'info'
                ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Step 1: Upload MP4 */}
      <div className="p-6 rounded-2xl bg-surface border border-white/10 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-white">1. Upload Episode Video (.mp4)</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Pick an `.mp4`, `.webm`, or `.mkv` from your computer to save into `backend/videos/`.
            </p>
          </div>

          <label className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold text-white cursor-pointer transition shrink-0 text-center">
            {uploadingVideo ? `Uploading ${uploadPct}%...` : '+ Choose Video File'}
            <input
              type="file"
              accept="video/mp4,video/webm,video/x-matroska"
              onChange={handleVideoFileUpload}
              disabled={uploadingVideo}
              className="hidden"
            />
          </label>
        </div>

        {(uploadingVideo || uploadPct > 0) && (
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-zinc-950 overflow-hidden border border-white/10">
              <div
                className="h-full bg-red-600 transition-all duration-200"
                style={{ width: `${uploadPct}%` }}
              />
            </div>
            <p className="text-[11px] text-zinc-400 text-right">{uploadPct}% uploaded</p>
          </div>
        )}
      </div>

      {/* Step 2: Create New TV Series */}
      <form
        onSubmit={handleCreateSeries}
        className="p-6 rounded-2xl bg-surface border border-white/10 space-y-4"
      >
        <h2 className="text-lg font-bold text-white">2. Create New TV Series</h2>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_190px] gap-5">
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <input
                type="text"
                required
                placeholder="Series Title (e.g., 9th Gate)"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="field text-sm"
              />
              <input
                type="text"
                placeholder="Genres (comma-separated: Sci-Fi, Mystery)"
                value={genresText}
                onChange={(e) => setGenresText(e.target.value)}
                className="field text-sm"
              />
              <ImageUploadButton
                label="Series Poster Image"
                value={posterUrl}
                onChange={setPosterUrl}
                token={token}
                apiUrl={API_URL}
                onStatus={(text, type) => setStatusMsg({ type, text })}
              />
              <ImageUploadButton
                label="Wide Banner Image"
                value={bannerUrl}
                onChange={setBannerUrl}
                token={token}
                apiUrl={API_URL}
                onStatus={(text, type) => setStatusMsg({ type, text })}
              />
              <input
                type="text"
                placeholder="Cast (comma-separated: Ananya Rao, Vikram Dev)"
                value={castText}
                onChange={(e) => setCastText(e.target.value)}
                className="field text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={maturityRating}
                  onChange={(e) => setMaturityRating(e.target.value)}
                  className="field text-sm cursor-pointer"
                >
                  {['G', 'PG', 'PG-13', 'R', 'NC-17'].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  placeholder="Release Year"
                  value={releaseYear}
                  onChange={(e) => setReleaseYear(e.target.value)}
                  className="field text-sm"
                />
              </div>
            </div>

            <textarea
              required
              rows={2}
              placeholder="Series Synopsis / Description..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="field text-sm"
            />
          </div>

          {/* Live Poster Preview */}
          <div className="rounded-2xl overflow-hidden bg-zinc-950 border border-white/10 flex flex-col justify-between">
            <div className="aspect-[2/3] relative overflow-hidden">
              <Image
                src={resolveMovieArtwork(
                  {
                    title: title || 'New Series',
                    genres: genresText.split(',').map((g) => g.trim()).filter(Boolean),
                    releaseYear,
                    posterUrl,
                    bannerUrl,
                  },
                  API_URL,
                  'poster',
                  false
                )}
                alt="Series poster preview"
                fill
                unoptimized
                sizes="190px"
                className="object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent" />
              <div className="absolute bottom-2.5 left-2.5 right-2.5">
                <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-red-600 text-white">
                  SERIES · {maturityRating}
                </span>
                <p className="text-xs font-bold text-white truncate mt-1">
                  {title || 'Untitled Series'}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="w-4 h-4 accent-red-600"
            />
            Publish immediately (uncheck to save as Draft)
          </label>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-bold text-white transition cursor-pointer"
          >
            + Create Series
          </button>
        </div>
      </form>

      {/* Step 3: Manage Seasons & Episodes */}
      <div className="p-6 rounded-2xl bg-surface border border-white/10 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-white">3. Manage Series, Seasons & Episodes</h2>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedSeriesId}
              onChange={(e) => setSelectedSeriesId(e.target.value)}
              className="px-4 py-2 rounded-xl bg-zinc-950 border border-white/15 text-sm text-white cursor-pointer"
            >
              <option value="">-- Select Series --</option>
              {seriesList.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.title} ({s.maturityRating}){s.isPublished === false ? ' [DRAFT]' : ''}
                </option>
              ))}
            </select>

            {selectedSeries && (
              <>
                <button
                  type="button"
                  onClick={handleToggleSeriesPublish}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    selectedSeries.isPublished === false
                      ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                      : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                  }`}
                >
                  {selectedSeries.isPublished === false ? 'Draft (Click to Publish)' : 'Published'}
                </button>

                <button
                  type="button"
                  onClick={handleStartEditSeries}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                >
                  Edit Series
                </button>

                {confirmDeleteSeriesId === selectedSeries._id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleDeleteSeries(selectedSeries._id)}
                      className="px-3 py-2 rounded-xl bg-red-600 text-xs font-bold text-white cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSeriesId(null)}
                      className="px-3 py-2 rounded-xl bg-white/10 text-xs font-semibold text-zinc-300 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteSeriesId(selectedSeries._id)}
                    className="px-3 py-2 rounded-xl bg-red-600/20 hover:bg-red-600/40 text-red-300 text-xs font-semibold cursor-pointer"
                  >
                    Delete Series
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Inline Edit Series Panel */}
        {editingSeries && editSeriesForm && (
          <form
            onSubmit={handleSaveEditSeries}
            className="animate-pop p-4 rounded-xl bg-zinc-950 border border-red-500/30 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Edit Series Metadata</h3>
              <button
                type="button"
                onClick={() => setEditingSeries(false)}
                className="text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                ✕ Close
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={editSeriesForm.title}
                onChange={(e) => setEditSeriesForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Title"
                className="field text-xs"
              />
              <input
                type="text"
                value={editSeriesForm.genresText}
                onChange={(e) => setEditSeriesForm((p) => ({ ...p, genresText: e.target.value }))}
                placeholder="Genres (comma-separated)"
                className="field text-xs"
              />
              <input
                type="text"
                value={editSeriesForm.castText}
                onChange={(e) => setEditSeriesForm((p) => ({ ...p, castText: e.target.value }))}
                placeholder="Cast (comma-separated)"
                className="field text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={editSeriesForm.maturityRating}
                  onChange={(e) =>
                    setEditSeriesForm((p) => ({ ...p, maturityRating: e.target.value }))
                  }
                  className="field text-xs"
                >
                  {['G', 'PG', 'PG-13', 'R', 'NC-17'].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  value={editSeriesForm.releaseYear}
                  onChange={(e) =>
                    setEditSeriesForm((p) => ({ ...p, releaseYear: e.target.value }))
                  }
                  className="field text-xs"
                />
              </div>
              <ImageUploadButton
                label="Poster Image"
                value={editSeriesForm.posterUrl}
                onChange={(val) => setEditSeriesForm((p) => ({ ...p, posterUrl: val }))}
                token={token}
                apiUrl={API_URL}
                onStatus={(text, type) => setStatusMsg({ type, text })}
              />
              <ImageUploadButton
                label="Banner Image"
                value={editSeriesForm.bannerUrl}
                onChange={(val) => setEditSeriesForm((p) => ({ ...p, bannerUrl: val }))}
                token={token}
                apiUrl={API_URL}
                onStatus={(text, type) => setStatusMsg({ type, text })}
              />
            </div>
            {(editSeriesForm.posterUrl || editSeriesForm.bannerUrl) && (
              <div className="flex items-center gap-3">
                {editSeriesForm.posterUrl && (
                  <div className="relative w-16 aspect-[2/3] rounded-lg overflow-hidden border border-white/15">
                    <Image
                      src={resolveMovieArtwork(
                        { title: editSeriesForm.title, posterUrl: editSeriesForm.posterUrl },
                        API_URL,
                        'poster',
                        false
                      )}
                      alt="Edit poster preview"
                      fill
                      unoptimized
                      sizes="64px"
                      className="object-cover"
                    />
                  </div>
                )}
                {editSeriesForm.bannerUrl && (
                  <div className="relative h-24 aspect-video rounded-lg overflow-hidden border border-white/15">
                    <Image
                      src={resolveMovieArtwork(
                        { title: editSeriesForm.title, bannerUrl: editSeriesForm.bannerUrl },
                        API_URL,
                        'landscape',
                        false
                      )}
                      alt="Edit banner preview"
                      fill
                      unoptimized
                      sizes="170px"
                      className="object-cover"
                    />
                  </div>
                )}
              </div>
            )}
            <textarea
              rows={2}
              required
              value={editSeriesForm.description}
              onChange={(e) => setEditSeriesForm((p) => ({ ...p, description: e.target.value }))}
              className="field text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingSeries(false)}
                className="px-4 py-2 rounded-lg bg-white/10 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </form>
        )}

        {selectedSeriesId && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Add Season */}
            <form
              onSubmit={handleCreateSeason}
              className="p-4 rounded-xl bg-zinc-950/80 border border-white/10 space-y-3"
            >
              <h3 className="text-sm font-bold text-zinc-200">Add Season</h3>
              <input
                type="number"
                min={1}
                required
                placeholder="Season Number (e.g., 1)"
                value={seasonNumber}
                onChange={(e) => setSeasonNumber(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-sm text-white"
              />
              <input
                type="text"
                placeholder="Season Title (e.g., Season 1: Awakening)"
                value={seasonTitle}
                onChange={(e) => setSeasonTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-sm text-white"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white cursor-pointer"
              >
                + Add Season
              </button>
            </form>

            {/* Add Episode */}
            <form
              onSubmit={handleCreateEpisode}
              className="p-4 rounded-xl bg-zinc-950/80 border border-white/10 space-y-3"
            >
              <h3 className="text-sm font-bold text-zinc-200">Add Episode</h3>
              <select
                required
                value={targetSeasonId}
                onChange={(e) => setTargetSeasonId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-sm text-white"
              >
                <option value="">-- Select Season --</option>
                {seasons.map((sn) => (
                  <option key={sn._id} value={sn._id}>
                    Season {sn.seasonNumber}: {sn.title}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <input
                  type="number"
                  min={1}
                  required
                  placeholder="Ep #"
                  title="Episode Number"
                  value={episodeNumber}
                  onChange={(e) => setEpisodeNumber(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Duration (s)"
                  title="Duration in seconds"
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Intro Start (s)"
                  title="Skip Intro Start (seconds)"
                  value={introStart}
                  onChange={(e) => setIntroStart(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  placeholder="Intro End (s)"
                  title="Skip Intro End (seconds)"
                  value={introEnd}
                  onChange={(e) => setIntroEnd(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-xs text-white"
                />
              </div>

              <input
                type="text"
                required
                placeholder="Episode Title"
                value={episodeTitle}
                onChange={(e) => setEpisodeTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-sm text-white"
              />

              {localVideos.length > 0 && (
                <select
                  value={localVideos.includes(videoFileName) ? videoFileName : ''}
                  onChange={(e) => {
                    if (e.target.value) setVideoFileName(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-sm text-white"
                >
                  <option value="">-- Pick uploaded file (or type URL/filename below) --</option>
                  {localVideos.map((vid) => (
                    <option key={vid} value={vid}>
                      {vid}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="text"
                required
                placeholder="Video filename (e.g., ep1.mp4) or https://... MP4 URL"
                value={videoFileName}
                onChange={(e) => setVideoFileName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-sm text-white"
              />

              <ImageUploadButton
                label="Episode Thumbnail Image"
                value={episodeThumb}
                onChange={setEpisodeThumb}
                token={token}
                apiUrl={API_URL}
                onStatus={(text, type) => setStatusMsg({ type, text })}
              />

              <input
                type="text"
                placeholder="Episode Summary"
                value={episodeDesc}
                onChange={(e) => setEpisodeDesc(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-white/10 text-sm text-white"
              />

              <button
                type="submit"
                disabled={!targetSeasonId}
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
              >
                + Add Episode
              </button>
            </form>
          </div>
        )}

        {/* Inline Edit Episode Panel */}
        {editingEpisode && (
          <form
            onSubmit={handleSaveEditEpisode}
            className="animate-pop p-4 rounded-xl bg-zinc-950 border border-amber-500/30 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-amber-300">
                Edit S{editingEpisode.seasonNumber}:E{editingEpisode.episodeNumber}
              </h3>
              <button
                type="button"
                onClick={() => setEditingEpisode(null)}
                className="text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                ✕ Close
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={editingEpisode.title}
                onChange={(e) => setEditingEpisode((p) => ({ ...p, title: e.target.value }))}
                placeholder="Episode Title"
                className="field text-xs sm:col-span-2"
              />
              <input
                type="number"
                value={editingEpisode.duration || 0}
                onChange={(e) => setEditingEpisode((p) => ({ ...p, duration: e.target.value }))}
                placeholder="Duration (s)"
                className="field text-xs"
              />
              <input
                type="number"
                value={editingEpisode.introStart ?? 0}
                onChange={(e) => setEditingEpisode((p) => ({ ...p, introStart: e.target.value }))}
                placeholder="Intro Start (s)"
                className="field text-xs"
              />
              <input
                type="number"
                value={editingEpisode.introEnd ?? 15}
                onChange={(e) => setEditingEpisode((p) => ({ ...p, introEnd: e.target.value }))}
                placeholder="Intro End (s)"
                className="field text-xs"
              />
              <input
                type="text"
                value={editingEpisode.videoFileName || ''}
                onChange={(e) =>
                  setEditingEpisode((p) => ({ ...p, videoFileName: e.target.value }))
                }
                placeholder="Video File"
                className="field text-xs"
              />
            </div>
            <ImageUploadButton
              label="Episode Thumbnail Image"
              value={editingEpisode.thumbnailUrl || ''}
              onChange={(val) => setEditingEpisode((p) => ({ ...p, thumbnailUrl: val }))}
              token={token}
              apiUrl={API_URL}
              onStatus={(text, type) => setStatusMsg({ type, text })}
            />
            <input
              type="text"
              value={editingEpisode.description || ''}
              onChange={(e) => setEditingEpisode((p) => ({ ...p, description: e.target.value }))}
              placeholder="Episode Description"
              className="field text-xs"
            />
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editingEpisode.isPublished !== false}
                  onChange={(e) =>
                    setEditingEpisode((p) => ({ ...p, isPublished: e.target.checked }))
                  }
                  className="w-4 h-4 accent-red-600"
                />
                Published
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
              >
                Save Episode
              </button>
            </div>
          </form>
        )}

        {/* Existing Seasons & Episodes Overview */}
        {seasons.length > 0 && (
          <div className="space-y-4 pt-2">
            {seasons.map((sn) => (
              <div
                key={sn._id}
                className="p-4 rounded-xl bg-zinc-950/60 border border-white/10 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-bold text-red-400">
                    Season {sn.seasonNumber} — {sn.title}
                  </h4>

                  {confirmDeleteSeasonId === sn._id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteSeason(sn._id)}
                        className="px-2.5 py-1 rounded bg-red-600 text-[11px] font-bold text-white cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSeasonId(null)}
                        className="px-2.5 py-1 rounded bg-white/10 text-[11px] text-zinc-300 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSeasonId(sn._id)}
                      className="text-[11px] text-zinc-500 hover:text-red-400 cursor-pointer"
                    >
                      Delete Season
                    </button>
                  )}
                </div>

                {sn.episodes?.length === 0 ? (
                  <p className="text-xs text-zinc-500">No episodes in this season yet.</p>
                ) : (
                  <ul className="divide-y divide-white/5">
                    {sn.episodes.map((ep) => (
                      <li
                        key={ep._id}
                        className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-300"
                      >
                        <span>
                          <strong>E{ep.episodeNumber}:</strong> {ep.title}{' '}
                          <span className="text-zinc-500">
                            ({ep.videoFileName} • Intro {ep.introStart ?? 0}s–{ep.introEnd ?? 15}s)
                          </span>
                          {ep.isPublished === false && (
                            <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                              DRAFT
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setEditingEpisode({ ...ep })}
                            className="text-sky-400 hover:text-sky-300 cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteEpisode(ep._id)}
                            className="text-red-400 hover:text-red-300 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
