'use client';

import React, { useState } from 'react';
import { ExternalLink, Film } from 'lucide-react';

interface CampaignVideoPlayerProps {
  url: string;
  poster?: string;
  title?: string;
  className?: string;
}

function getEmbedUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }

    if (host === 'youtube.com' || host === 'm.youtube.com') {
      if (parsed.pathname.startsWith('/embed/')) {
        return rawUrl;
      }
      if (parsed.pathname.startsWith('/shorts/')) {
        const id = parsed.pathname.split('/')[2];
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
      const v = parsed.searchParams.get('v');
      return v ? `https://www.youtube.com/embed/${v}` : null;
    }

    if (host === 'vimeo.com') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^\d+$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
  } catch {
    return null;
  }
  return null;
}

export const CampaignVideoPlayer: React.FC<CampaignVideoPlayerProps> = ({
  url,
  poster,
  title = 'Campaign Video',
  className = '',
}) => {
  const [videoError, setVideoError] = useState(false);

  if (!url) return null;

  const embedUrl = getEmbedUrl(url);

  if (embedUrl) {
    return (
      <div className={`relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800 ${className}`}>
        <iframe
          src={embedUrl}
          title={title}
          className="w-full h-full"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      </div>
    );
  }

  if (videoError) {
    return (
      <div className={`rounded-2xl bg-slate-950 border border-slate-800 p-6 text-center space-y-3 ${className}`}>
        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto">
          <Film className="w-6 h-6" />
        </div>
        <p className="text-xs text-slate-300 font-medium">
          Video preview could not be loaded inline.
        </p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Open Video Link</span>
        </a>
      </div>
    );
  }

  return (
    <div className={`relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800 ${className}`}>
      <video
        src={url}
        poster={poster || undefined}
        controls
        playsInline
        preload="metadata"
        onError={() => setVideoError(true)}
        className="w-full h-full object-contain"
      />
    </div>
  );
};
