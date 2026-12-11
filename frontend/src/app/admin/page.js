'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import Navbar from '../../components/Navbar';
import { resolveMovieArtwork } from '../../lib/titleArtwork';
import ImageUploadButton from '../../components/admin/ImageUploadButton';
import AdminAnalyticsTab from '../../components/admin/AdminAnalyticsTab';
import AdminUsersBillingTab from '../../components/admin/AdminUsersBillingTab';
import AdminAuditTab from '../../components/admin/AdminAuditTab';
import { useToast } from '../../components/ui/ToastProvider';

const TABS = [
  { id: 'analytics', label: 'Analytics' },
  { id: 'movies', label: 'Movies & Uploads' },
  { id: 'users', label: 'Users & Sessions' },
  { id: 'billing', label: 'Billing & Plans' },
  { id: 'audit', label: 'Audit Logs' },
];

export default function AdminDashboardPage() {
  const router = useRouter();
  const { showToast: globalToast } = useToast();
  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

  const [token, setToken] = useState(null);
  const [activeTab, setActiveTab] = useState('analytics');
  const [movies, setMovies] = useState([]);
  const [localVideos, setLocalVideos] = useState([]);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });

  // Upload manager state
  const [uploading, setUploading] = useState(false);
  const [uploadPct, setUploadPct] = useState(0);

  // Movie Create / Edit form state
  const [editingMovieId, setEditingMovieId] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [genre, setGenre] = useState('Action');
  const [language, setLanguage] = useState('English');
  const [castText, setCastText] = useState('');
  const [releaseYear, setReleaseYear] = useState(2026);
  const [maturityRating, setMaturityRating] = useState('PG-13');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [videoFileName, setVideoFileName] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPublished, setIsPublished] = useState(true);

  // Movie Table filters, sort, pagination & bulk actions
  const [catalogFilter, setCatalogFilter] = useState('');
  const [sortBy, setSortBy] = useState('newest');
  const [moviePage, setMoviePage] = useState(1);
  const [selectedIds, setSelectedIds] = useState([]);
  const [confirmModal, setConfirmModal] = useState(null); // { title, message, onConfirm }

  const showToast = useCallback(
    (text, type = 'success') => {
      setStatusMsg({ type, text });
      if (text) {
        globalToast(text, type);
      }
    },
    [globalToast]
  );

  const loadData = useCallback(
    async (authToken) => {
      const [moviesRes, videosRes] = await Promise.all([
        fetch(`${API_URL}/api/movies?includeDrafts=true`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        fetch(`${API_URL}/api/series/local-videos`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
      ]);

      if (moviesRes.ok) {
        const mData = await moviesRes.json();
        setMovies(Array.isArray(mData) ? mData : mData.movies || []);
      }
      if (videosRes.ok) {
        const vData = await videosRes.json();
        const list = vData.videos || [];
        setLocalVideos(list);
        if (list.length > 0 && !videoFileName) {
          setVideoFileName(list[0]);
        }
      }
    },
    [API_URL, videoFileName]
  );

  useEffect(() => {
    const t = setTimeout(() => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');
      if (!storedToken) {
        router.replace('/login');
        return;
      }
      try {
        const parsed = storedUser ? JSON.parse(storedUser) : null;
        if (parsed?.role !== 'admin') {
          router.replace('/');
          return;
        }
      } catch {
        router.replace('/');
        return;
      }
      setReleaseYear(new Date().getFullYear());
      setToken(storedToken);
      loadData(storedToken);
    }, 0);
    return () => clearTimeout(t);
  }, [loadData, router]);

  const resetMovieForm = () => {
    setEditingMovieId(null);
    setTitle('');
    setDescription('');
    setGenre('Action');
    setLanguage('English');
    setCastText('');
    setThumbnailUrl('');
    setIsFeatured(false);
    setIsPublished(true);
  };

  // Real upload progress bar via XMLHttpRequest + validation
  const handleVideoUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;

    if (!/\.(mp4|webm|mkv)$/i.test(file.name)) {
      showToast('Invalid file type. Please choose an .mp4, .webm, or .mkv file.', 'error');
      e.target.value = '';
      return;
    }

    const maxBytes = 500 * 1024 * 1024;
    if (file.size > maxBytes) {
      showToast('File exceeds 500MB upload limit.', 'error');
      e.target.value = '';
      return;
    }

    setUploading(true);
    setUploadPct(0);
    showToast(`Uploading ${file.name}...`, 'info');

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
      setUploading(false);
      e.target.value = '';
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          await loadData(token);
          setVideoFileName(data.fileName);
          setUploadPct(100);
          showToast(`Uploaded "${data.fileName}" into backend/videos!`);
        } else {
          showToast(data.message || 'Upload failed', 'error');
        }
      } catch {
        showToast('Upload response error', 'error');
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      e.target.value = '';
      showToast('Network error during video upload', 'error');
    };

    xhr.send(file);
  };

  const handleSaveMovie = async (e) => {
    e.preventDefault();
    setStatusMsg({ type: '', text: '' });

    const payload = {
      title,
      description,
      genre,
      language,
      cast: castText
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean),
      releaseYear: Number(releaseYear),
      maturityRating,
      thumbnailUrl,
      videoFileName,
      isFeatured,
      isPublished,
    };

    const url = editingMovieId
      ? `${API_URL}/api/movies/${editingMovieId}`
      : `${API_URL}/api/movies`;
    const method = editingMovieId ? 'PUT' : 'POST';

    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (res.ok) {
      showToast(
        editingMovieId
          ? `Updated movie "${title}"!`
          : `Movie "${title}" published to catalog!`
      );
      resetMovieForm();
      loadData(token);
    } else {
      showToast(data.message || 'Failed to save movie', 'error');
    }
  };

  const startEditMovie = (m) => {
    setEditingMovieId(m._id);
    setTitle(m.title || '');
    setDescription(m.description || '');
    setGenre(m.genre || 'Action');
    setLanguage(m.language || 'English');
    setCastText(Array.isArray(m.cast) ? m.cast.join(', ') : '');
    setReleaseYear(m.releaseYear || 2026);
    setMaturityRating(m.maturityRating || 'PG-13');
    setThumbnailUrl(m.thumbnailUrl || '');
    setVideoFileName(m.videoFileName || '');
    setIsFeatured(Boolean(m.isFeatured));
    setIsPublished(m.isPublished !== false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDeleteMovie = async (movieId) => {
    const res = await fetch(`${API_URL}/api/movies/${movieId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    setConfirmModal(null);
    if (res.ok) {
      setSelectedIds((prev) => prev.filter((id) => id !== movieId));
      showToast('Movie removed from catalog.');
      loadData(token);
    } else {
      showToast('Failed to delete movie.', 'error');
    }
  };

  const handleBulkAction = async (action) => {
    if (selectedIds.length === 0) return;
    const res = await fetch(`${API_URL}/api/movies/bulk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ids: selectedIds, action }),
    });
    const data = await res.json();
    setConfirmModal(null);
    if (res.ok) {
      showToast(data.message);
      setSelectedIds([]);
      loadData(token);
    } else {
      showToast(data.message || 'Bulk action failed', 'error');
    }
  };

  const filteredMovies = useMemo(() => {
    const q = catalogFilter.trim().toLowerCase();
    const list = q
      ? movies.filter(
          (m) =>
            m.title?.toLowerCase().includes(q) ||
            m.genre?.toLowerCase().includes(q) ||
            m.maturityRating?.toLowerCase().includes(q)
        )
      : [...movies];

    if (sortBy === 'title') list.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
    else if (sortBy === 'year') list.sort((a, b) => (b.releaseYear || 0) - (a.releaseYear || 0));
    return list;
  }, [catalogFilter, movies, sortBy]);

  const pageSize = 8;
  const totalMoviePages = Math.max(1, Math.ceil(filteredMovies.length / pageSize));
  const pagedMovies = filteredMovies.slice((moviePage - 1) * pageSize, moviePage * pageSize);

  if (!token) return null;

  return (
    <div className="min-h-screen bg-ink text-white pb-20">
      <Navbar
        brandSubtitle="Admin Console"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/admin/series')}
              className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-semibold transition cursor-pointer"
            >
              TV Series Studio
            </button>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition cursor-pointer"
            >
              ← Back to Browse
            </button>
          </div>
        }
      />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              AdiCinemas Admin Dashboard
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Manage content, video uploads, users, active sessions, billing plans, analytics, and audit logs.
            </p>
          </div>
        </div>

        {/* Segmented Dashboard Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 border-b border-white/10">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-2.5 rounded-t-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border-b-2 ${
                  active
                    ? 'bg-white/10 border-red-500 text-white'
                    : 'border-transparent text-zinc-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {statusMsg.text && (
          <div
            className={`animate-pop p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
              statusMsg.type === 'error'
                ? 'bg-red-500/10 border-red-500/30 text-red-300'
                : statusMsg.type === 'info'
                  ? 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                  : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
            }`}
          >
            <span>{statusMsg.text}</span>
            <button
              type="button"
              onClick={() => setStatusMsg({ type: '', text: '' })}
              className="text-xs opacity-70 hover:opacity-100 cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}

        {activeTab === 'analytics' && (
          <AdminAnalyticsTab token={token} apiUrl={API_URL} onToast={showToast} />
        )}

        {activeTab === 'users' && (
          <AdminUsersBillingTab token={token} apiUrl={API_URL} mode="users" onToast={showToast} />
        )}

        {activeTab === 'billing' && (
          <AdminUsersBillingTab token={token} apiUrl={API_URL} mode="billing" onToast={showToast} />
        )}

        {activeTab === 'audit' && <AdminAuditTab token={token} apiUrl={API_URL} />}

        {activeTab === 'movies' && (
          <div className="space-y-8 animate-rise">
            {/* Upload MP4 with Progress Bar */}
            <div className="p-6 rounded-2xl bg-surface border border-white/10 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold">1. Video Upload Manager (.mp4 / .webm / .mkv)</h2>
                  <p className="text-xs text-zinc-400 mt-1">
                    Validated up to 500MB and stored directly in `backend/videos/`. ({localVideos.length} files available)
                  </p>
                </div>
                <label className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-bold cursor-pointer transition shrink-0 text-center">
                  {uploading ? `Uploading ${uploadPct}%...` : '+ Choose Video File'}
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/x-matroska"
                    onChange={handleVideoUpload}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
              </div>

              {(uploading || uploadPct > 0) && (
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

            {/* Create / Edit Movie Form */}
            <form
              onSubmit={handleSaveMovie}
              className="p-6 rounded-2xl bg-surface border border-white/10 space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">
                  {editingMovieId ? 'Edit Movie Metadata' : '2. Publish New Movie'}
                </h2>
                {editingMovieId && (
                  <button
                    type="button"
                    onClick={resetMovieForm}
                    className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-6">
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      required
                      placeholder="Movie Title"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="field text-sm"
                    />
                    <input
                      type="text"
                      required
                      placeholder="Genre (e.g., Action, Sci-Fi)"
                      value={genre}
                      onChange={(e) => setGenre(e.target.value)}
                      className="field text-sm"
                    />
                    <ImageUploadButton
                      label="Movie Thumbnail Image"
                      value={thumbnailUrl}
                      onChange={setThumbnailUrl}
                      token={token}
                      apiUrl={API_URL}
                      onStatus={showToast}
                    />
                    {localVideos.length > 0 ? (
                      <select
                        required
                        value={videoFileName}
                        onChange={(e) => setVideoFileName(e.target.value)}
                        className="field text-sm cursor-pointer"
                      >
                        <option value="">-- Choose Video File --</option>
                        {localVideos.map((vid) => (
                          <option key={vid} value={vid}>
                            {vid}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        required
                        placeholder="Video Filename (e.g., my-movie.mp4)"
                        value={videoFileName}
                        onChange={(e) => setVideoFileName(e.target.value)}
                        className="field text-sm"
                      />
                    )}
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
                    <input
                      type="text"
                      placeholder="Language (e.g., English)"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="field text-sm"
                    />
                    <input
                      type="text"
                      placeholder="Cast (comma-separated)"
                      value={castText}
                      onChange={(e) => setCastText(e.target.value)}
                      className="field text-sm"
                    />
                  </div>

                  <textarea
                    required
                    rows={3}
                    placeholder="Movie Synopsis..."
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="field text-sm"
                  />

                  <div className="flex flex-wrap gap-5 text-xs text-zinc-300">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isPublished}
                        onChange={(e) => setIsPublished(e.target.checked)}
                        className="w-4 h-4 accent-red-600"
                      />
                      Published (visible to users)
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isFeatured}
                        onChange={(e) => setIsFeatured(e.target.checked)}
                        className="w-4 h-4 accent-red-600"
                      />
                      Featured / Premium Title
                    </label>
                  </div>
                </div>

                {/* Live Card Preview */}
                <div className="rounded-2xl overflow-hidden bg-zinc-950 border border-white/10 flex flex-col justify-between">
                  <div className="aspect-video relative bg-gradient-to-br from-zinc-900 via-zinc-800 to-red-950/40 overflow-hidden">
                    <Image
                      src={resolveMovieArtwork(
                        { title: title || 'AdiCinemas', genre, releaseYear, thumbnailUrl },
                        API_URL,
                        'landscape',
                        false
                      )}
                      alt="Poster preview"
                      fill
                      unoptimized
                      sizes="240px"
                      className="object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-transparent to-transparent" />
                    <span className="absolute top-2 left-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-600 text-white">
                      {genre || 'Genre'}
                    </span>
                    <span className="absolute top-2 right-2 text-[10px] font-bold px-2 py-0.5 rounded bg-black/75 border border-white/15 text-zinc-200">
                      {maturityRating}
                    </span>
                  </div>
                  <div className="p-3.5 space-y-1">
                    <p className="text-sm font-bold text-white truncate">
                      {title || 'Untitled Movie'}
                    </p>
                    <p className="text-[11px] text-zinc-400 truncate">
                      {releaseYear} · {language} · {videoFileName || 'No file'}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-bold text-white shadow-lg shadow-red-600/20 transition cursor-pointer"
              >
                {editingMovieId ? 'Save Movie Changes' : '+ Publish Movie'}
              </button>
            </form>

            {/* Movies Data Table with Search, Sort, Pagination & Bulk Actions */}
            <div className="p-6 rounded-2xl bg-surface border border-white/10 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <h2 className="text-lg font-bold">Catalog Movies ({filteredMovies.length})</h2>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={catalogFilter}
                    onChange={(e) => {
                      setCatalogFilter(e.target.value);
                      setMoviePage(1);
                    }}
                    placeholder="Search title, genre, rating..."
                    className="px-3.5 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white"
                  />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-zinc-950 border border-white/10 text-xs text-white"
                  >
                    <option value="newest">Sort: Newest</option>
                    <option value="title">Sort: Title (A–Z)</option>
                    <option value="year">Sort: Release Year</option>
                  </select>
                </div>
              </div>

              {selectedIds.length > 0 && (
                <div className="p-3 rounded-xl bg-zinc-950 border border-red-500/30 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-white">
                    {selectedIds.length} movie(s) selected
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleBulkAction('publish')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600/20 text-emerald-300 font-semibold cursor-pointer"
                    >
                      Publish Selected
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkAction('unpublish')}
                      className="px-3 py-1.5 rounded-lg bg-amber-600/20 text-amber-300 font-semibold cursor-pointer"
                    >
                      Unpublish Selected
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmModal({
                          title: `Delete ${selectedIds.length} Movies?`,
                          message: 'This permanently deletes the selected movies from your catalog.',
                          onConfirm: () => handleBulkAction('delete'),
                        })
                      }
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                    >
                      Delete Selected
                    </button>
                  </div>
                </div>
              )}

              {pagedMovies.length === 0 ? (
                <p className="text-xs text-zinc-400 py-4">No matching movies in catalog.</p>
              ) : (
                <div className="divide-y divide-white/5">
                  {pagedMovies.map((m) => {
                    const checked = selectedIds.includes(m._id);
                    return (
                      <div
                        key={m._id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedIds((prev) =>
                                checked ? prev.filter((id) => id !== m._id) : [...prev, m._id]
                              )
                            }
                            className="w-4 h-4 accent-red-600 shrink-0 cursor-pointer"
                          />
                          <div className="relative w-20 aspect-video rounded-lg overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
                            <Image
                              src={resolveMovieArtwork(m, API_URL, 'landscape', false)}
                              alt={m.title}
                              fill
                              unoptimized
                              sizes="80px"
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-bold text-white truncate">{m.title}</p>
                              {m.isPublished === false && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">
                                  DRAFT
                                </span>
                              )}
                              {m.isFeatured && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-red-500/20 text-red-300 font-bold">
                                  FEATURED
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-zinc-400 truncate">
                              {m.genre} • {m.maturityRating || 'PG-13'} • {m.releaseYear} •{' '}
                              <span className="text-zinc-500">{m.videoFileName || m.videoUrl}</span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditMovie(m)}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmModal({
                                title: `Delete "${m.title}"?`,
                                message: 'This action cannot be undone.',
                                onConfirm: () => handleDeleteMovie(m._id),
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-red-600/15 hover:bg-red-600 text-xs font-semibold text-red-400 hover:text-white cursor-pointer transition"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between pt-2 text-xs text-zinc-400">
                <span>
                  Page {moviePage} of {totalMoviePages}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={moviePage <= 1}
                    onClick={() => setMoviePage((p) => p - 1)}
                    className="px-3 py-1 rounded-lg bg-white/5 disabled:opacity-40 cursor-pointer"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={moviePage >= totalMoviePages}
                    onClick={() => setMoviePage((p) => p + 1)}
                    className="px-3 py-1 rounded-lg bg-white/5 disabled:opacity-40 cursor-pointer"
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Confirmation Dialog for Destructive Operations */}
      {confirmModal && (
        <div
          onClick={() => setConfirmModal(null)}
          className="animate-backdrop-in fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-sheet w-full max-w-sm rounded-2xl bg-zinc-900 border border-white/15 p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">{confirmModal.title}</h3>
            <p className="text-xs text-zinc-400">{confirmModal.message}</p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModal(null)}
                className="px-4 py-2 rounded-xl bg-white/10 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmModal.onConfirm}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
