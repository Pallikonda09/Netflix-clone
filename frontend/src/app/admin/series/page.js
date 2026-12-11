'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Navbar from '../../../components/Navbar';
import SeriesAdminManager from '../../../components/SeriesAdminManager';

export default function AdminSeriesPage() {
  const router = useRouter();
  const [token, setToken] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => {
      const storedToken = localStorage.getItem('token');
      const storedUser = localStorage.getItem('user');

      if (!storedToken) {
        router.replace('/login');
        return;
      }

      try {
        const parsedUser = storedUser ? JSON.parse(storedUser) : null;
        if (parsedUser?.role !== 'admin') {
          router.replace('/');
          return;
        }
      } catch {
        router.replace('/');
        return;
      }

      setToken(storedToken);
    }, 0);
    return () => clearTimeout(t);
  }, [router]);

  if (!token) return null;

  return (
    <div className="min-h-screen bg-ink text-white pb-20">
      <Navbar
        brandSubtitle="Series Studio"
        actions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => router.push('/admin')}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold transition cursor-pointer"
            >
              Movies Studio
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

      <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            TV Series & Episode Studio
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Create series, organize seasons, and link `.mp4` episodes for streaming.
          </p>
        </div>

        <SeriesAdminManager token={token} />
      </main>
    </div>
  );
}
