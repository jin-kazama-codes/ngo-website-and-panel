'use client';

import React, { useState } from 'react';
import {
  Video,
  ShieldCheck,
  Clock,
  Calendar,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  UserCheck,
} from 'lucide-react';
import { VideoUpload } from '../types';
import { useLanguage, Language } from '../context/LanguageContext';
import { useDynamicTranslatedText } from '../lib/autoTranslate';
import { filterHomeVideos, normalizeAdminVideoRole } from '../services/videoService';
import { CampaignVideoPlayer } from './CampaignVideoPlayer';

interface HomeVideosSectionProps {
  videos: VideoUpload[];
}

const INITIAL_VISIBLE_COUNT = 6;

function formatDuration(secs?: number): string {
  if (!secs || secs <= 0) return '';
  const mins = Math.floor(secs / 60);
  const rem = Math.floor(secs % 60);
  return `${mins}:${rem < 10 ? '0' : ''}${rem}`;
}

function formatUploadDate(dateStr?: string): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function getSafePoster(video: VideoUpload): string | undefined {
  const thumb = (video.thumbnail_url || video.thumbnailUrl || '').trim();
  return /^https?:\/\//i.test(thumb) ? thumb : undefined;
}

function getVideoUrl(video: VideoUpload): string {
  return (video.video_url || video.video_link || video.videoUrl || video.videoLink || '').trim();
}

function getRawDescription(video: VideoUpload): string {
  if (typeof video.extra_info === 'string' && video.extra_info.trim()) {
    return video.extra_info.trim();
  }
  return (video.description || '').trim();
}

const HomeVideoCard: React.FC<{
  video: VideoUpload;
  language: Language;
  variant: 'spotlight' | 'card';
}> = ({ video, language, variant }) => {
  const tr = (hi: string, ur: string, en: string) => {
    if (language === 'hi') return hi;
    if (language === 'ur') return ur;
    return en;
  };

  const videoUrl = getVideoUrl(video);
  const posterUrl = getSafePoster(video);
  const rawDescription = getRawDescription(video);

  const displayTitle = useDynamicTranslatedText(video.title, language);
  const displayDescription = useDynamicTranslatedText(rawDescription, language);
  const displayCategory = useDynamicTranslatedText(video.category || 'General', language);

  const adminRole = normalizeAdminVideoRole(video.uploaded_by_role || video.uploadedByRole);
  const roleLabel =
    adminRole === 'super_admin'
      ? tr('सुपर एडमिन', 'سپر ایڈمن', 'Super Admin')
      : tr('कार्यकारी एडमिन', 'ایگزیکٹو ایڈمن', 'Executive Admin');

  const durationText = formatDuration(video.duration);
  const dateText = formatUploadDate(video.created_at || video.createdAt);
  const uploaderName = (video.uploaded_by_name || video.uploadedByName || '').trim();

  if (variant === 'spotlight') {
    return (
      <div
        className="rounded-3xl bg-white overflow-hidden shadow-lg transition-all duration-300"
        style={{
          border: '1.5px solid rgba(200, 168, 75, 0.35)',
          boxShadow: '0 10px 30px -5px rgba(26, 60, 44, 0.08)',
        }}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-3 sm:p-4 bg-[#0d2419] flex items-center justify-center">
            <CampaignVideoPlayer
              url={videoUrl}
              poster={posterUrl}
              title={displayTitle || video.title}
              className="rounded-2xl border-0 shadow-xl"
            />
          </div>

          <div className="lg:col-span-5 p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider"
                  style={{
                    background: 'rgba(200, 168, 75, 0.16)',
                    color: 'var(--mfct-dark-green)',
                    border: '1px solid rgba(200, 168, 75, 0.4)',
                  }}
                >
                  <Video className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold-dark)' }} />
                  <span>{displayCategory || video.category || 'General'}</span>
                </span>

                <span
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold"
                  style={{
                    background: 'rgba(26, 60, 44, 0.08)',
                    color: 'var(--mfct-dark-green)',
                  }}
                >
                  <ShieldCheck className="w-3.5 h-3.5" style={{ color: 'var(--mfct-mid-green)' }} />
                  <span>{roleLabel}</span>
                </span>
              </div>

              <h3
                className="text-xl sm:text-2xl font-extrabold leading-snug"
                style={{ color: 'var(--mfct-dark-green)' }}
              >
                {displayTitle || video.title}
              </h3>

              {rawDescription && (
                <p
                  className="text-xs sm:text-sm leading-relaxed whitespace-pre-line line-clamp-6"
                  style={{ color: 'var(--mfct-text-muted)' }}
                >
                  {displayDescription || rawDescription}
                </p>
              )}
            </div>

            <div
              className="pt-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              style={{ borderTop: '1px solid rgba(26, 60, 44, 0.1)' }}
            >
              <div className="flex flex-wrap items-center gap-3" style={{ color: 'var(--mfct-text-muted)' }}>
                {uploaderName && (
                  <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--mfct-dark-green)' }}>
                    <UserCheck className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold-dark)' }} />
                    {uploaderName}
                  </span>
                )}
                {dateText && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold-dark)' }} />
                    {dateText}
                  </span>
                )}
                {durationText && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Clock className="w-3.5 h-3.5" style={{ color: 'var(--mfct-gold-dark)' }} />
                    {durationText}
                  </span>
                )}
              </div>

              <a
                href={videoUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"
                style={{
                  background: 'rgba(26, 60, 44, 0.08)',
                  color: 'var(--mfct-dark-green)',
                }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{tr('सीधे खोलें', 'براہ راست کھولیں', 'Open Video')}</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="rounded-2xl bg-white overflow-hidden flex flex-col transition-all duration-300 hover:-translate-y-1 hover:shadow-xl"
      style={{
        border: '1px solid rgba(26, 60, 44, 0.12)',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
      }}
    >
      <div className="bg-[#0d2419] p-2">
        <CampaignVideoPlayer
          url={videoUrl}
          poster={posterUrl}
          title={displayTitle || video.title}
          className="rounded-xl border-0"
        />
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider"
              style={{
                background: 'rgba(200, 168, 75, 0.15)',
                color: 'var(--mfct-dark-green)',
                border: '1px solid rgba(200, 168, 75, 0.35)',
              }}
            >
              {displayCategory || video.category || 'General'}
            </span>

            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold"
              style={{
                background: 'rgba(26, 60, 44, 0.07)',
                color: 'var(--mfct-dark-green)',
              }}
            >
              <ShieldCheck className="w-3 h-3" style={{ color: 'var(--mfct-mid-green)' }} />
              {roleLabel}
            </span>
          </div>

          <h3
            className="text-base font-bold leading-snug line-clamp-2"
            style={{ color: 'var(--mfct-dark-green)' }}
            title={displayTitle || video.title}
          >
            {displayTitle || video.title}
          </h3>

          {rawDescription && (
            <p
              className="text-xs leading-relaxed line-clamp-3 whitespace-pre-line"
              style={{ color: 'var(--mfct-text-muted)' }}
            >
              {displayDescription || rawDescription}
            </p>
          )}
        </div>

        <div
          className="pt-3 flex items-center justify-between gap-2 text-[11px]"
          style={{
            borderTop: '1px solid rgba(26, 60, 44, 0.08)',
            color: 'var(--mfct-text-muted)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {uploaderName && (
              <span className="font-semibold truncate" style={{ color: 'var(--mfct-dark-green)' }}>
                {uploaderName}
              </span>
            )}
            {dateText && <span className="shrink-0">{dateText}</span>}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {durationText && (
              <span className="font-mono font-semibold">{durationText}</span>
            )}
            <a
              href={videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              title={tr('सीधे खोलें', 'براہ راست کھولیں', 'Open Video')}
              className="p-1.5 rounded-lg transition-colors hover:bg-slate-100"
              style={{ color: 'var(--mfct-dark-green)' }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export const HomeVideosSection: React.FC<HomeVideosSectionProps> = ({ videos }) => {
  const { language } = useLanguage();
  const [showAll, setShowAll] = useState(false);

  const visibleVideos = filterHomeVideos(videos);

  // Never render the section unless a Super Admin or Executive Admin has actually uploaded a video
  if (visibleVideos.length === 0) {
    return null;
  }

  const tr = (hi: string, ur: string, en: string) => {
    if (language === 'hi') return hi;
    if (language === 'ur') return ur;
    return en;
  };

  const displayedVideos = showAll
    ? visibleVideos
    : visibleVideos.slice(0, INITIAL_VISIBLE_COUNT);
  const hasMore = visibleVideos.length > INITIAL_VISIBLE_COUNT;

  return (
    <section
      aria-label={tr('प्रमुख वीडियो', 'نمایاں ویڈیوز', 'Featured Videos')}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2 pb-4"
    >
      {/* Section Header */}
      <div className="text-center max-w-2xl mx-auto space-y-2 mb-8">
        <span
          className="text-xs sm:text-sm font-black uppercase tracking-widest block"
          style={{ color: 'var(--mfct-gold-dark)' }}
        >
          {tr('वीडियो संदेश एवं झलकियाँ', 'ویڈیو پیغامات اور جھلکیاں', 'OFFICIAL VIDEO UPDATES')}
        </span>
        <h2
          className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight"
          style={{ color: 'var(--mfct-dark-green)' }}
        >
          {tr('हमारी प्रमुख वीडियो', 'ہماری نمایاں ویڈیوز', 'Featured Videos')}
        </h2>
        <div className="flex items-center justify-center gap-2 py-1">
          <span
            className="w-8 h-0.5 rounded-full"
            style={{ background: 'var(--mfct-gold)' }}
          />
          <Video className="w-4 h-4" style={{ color: 'var(--mfct-gold-dark)' }} />
          <span
            className="w-8 h-0.5 rounded-full"
            style={{ background: 'var(--mfct-gold)' }}
          />
        </div>
        <p
          className="text-sm sm:text-base font-medium leading-relaxed"
          style={{ color: 'var(--mfct-text-muted)' }}
        >
          {tr(
            'ट्रस्ट के सेवा कार्यों, अभियानों और महत्वपूर्ण संदेशों की आधिकारिक वीडियो झलकियाँ।',
            'ٹرسٹ کے فلاحی کاموں، مہمات اور اہم پیغامات کی سرکاری ویڈیوز۔',
            'Official field highlights, announcements, and community service updates from MFCT leadership.'
          )}
        </p>
      </div>

      {/* Video Layout: Spotlight for 1 video, Grid for 2+ videos */}
      {visibleVideos.length === 1 ? (
        <HomeVideoCard
          video={visibleVideos[0]}
          language={language}
          variant="spotlight"
        />
      ) : (
        <>
          <div
            className={
              displayedVideos.length === 2
                ? 'grid grid-cols-1 md:grid-cols-2 gap-6 max-w-5xl mx-auto'
                : 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6'
            }
          >
            {displayedVideos.map((video) => (
              <HomeVideoCard
                key={video.id}
                video={video}
                language={language}
                variant="card"
              />
            ))}
          </div>

          {hasMore && (
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => setShowAll((prev) => !prev)}
                className="mfct-btn-dark py-2.5 px-6 rounded-xl font-bold text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <span>
                  {showAll
                    ? tr('कम वीडियो दिखाएं', 'کم ویڈیوز دکھائیں', 'Show Fewer Videos')
                    : tr(
                        `सभी वीडियो देखें (${visibleVideos.length})`,
                        `تمام ویڈیوز دیکھیں (${visibleVideos.length})`,
                        `View All Videos (${visibleVideos.length})`
                      )}
                </span>
                {showAll ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
};
