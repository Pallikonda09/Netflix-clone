'use client';

import { useState } from 'react';

export default function ImageUploadButton({
  label = 'Thumbnail Image',
  value = '',
  onChange,
  token,
  apiUrl,
  onStatus = null,
}) {
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !token) return;

    if (!/\.(jpg|jpeg|png|webp|gif|avif)$/i.test(file.name)) {
      onStatus?.('Invalid image type. Please choose .jpg, .png, .webp, or .gif.', 'error');
      e.target.value = '';
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      onStatus?.('Image exceeds 10MB limit.', 'error');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const res = await fetch(
        `${apiUrl}/api/series/upload-poster?fileName=${encodeURIComponent(file.name)}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': file.type || 'image/jpeg',
          },
          body: file,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Image upload failed');

      onChange?.(data.url);
      onStatus?.(`Uploaded "${data.fileName}"`, 'success');
    } catch (err) {
      onStatus?.(err.message, 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const displayName = value ? value.split('/').pop() : 'Auto-matched by title';

  return (
    <div className="field flex items-center justify-between gap-3 py-2.5 px-3.5">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">{label}</p>
        <p className="text-xs text-zinc-200 truncate">
          {value ? `✓ ${displayName}` : displayName}
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {value && (
          <button
            type="button"
            onClick={() => onChange?.('')}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-[11px] text-zinc-400 hover:text-white cursor-pointer"
          >
            Clear
          </button>
        )}
        <label className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-semibold text-white cursor-pointer transition">
          {uploading ? 'Uploading...' : '+ Choose Image'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            onChange={handleFileChange}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );
}
