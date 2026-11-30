'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  getVideoUploads,
  createVideoUpload,
  updateVideoUpload,
  deleteVideoUpload,
  uploadVideoToCloudinary,
  normalizeAdminVideoRole,
} from '../../services/videoService';
import { User, UserRole, VideoUpload } from '../../types';
import { useLanguage } from '../../context/LanguageContext';
import {
  Video,
  PlusCircle,
  Play,
  Trash2,
  Edit2,
  Copy,
  Check,
  ExternalLink,
  Search,
  Filter,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Film,
  Sparkles,
  CloudUpload,
  FileVideo,
  Clock,
  Layers,
  X,
  Database,
  HelpCircle,
  FileCode,
} from 'lucide-react';

interface VideoUploadTabProps {
  activeUser: User;
  currentRole?: UserRole | string;
}

const CATEGORIES = [
  'General',
  'Awareness Campaign',
  'Welfare & Aid Distribution',
  'Medical & Emergency Relief',
  'Success Stories & Testimonials',
  'Annual & District Meetings',
  'Education & Youth',
  'Other',
];

export const VideoUploadTab: React.FC<VideoUploadTabProps> = ({
  activeUser,
  currentRole,
}) => {
  const { language } = useLanguage();

  const tr = (hi: string, ur: string, en: string) => {
    if (language === 'hi') return hi;
    if (language === 'ur') return ur;
    return en;
  };

  const rawRole = (currentRole as string) || activeUser.role || 'member';
  const normalizedRole = normalizeAdminVideoRole(rawRole) || 'member';

  const isSuperOrExecutive =
    normalizedRole === 'super_admin' || normalizedRole === 'executive_admin';

  // State
  const [videos, setVideos] = useState<VideoUpload[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [tableMissing, setTableMissing] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Modals
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState<VideoUpload | null>(null);
  const [playingVideo, setPlayingVideo] = useState<VideoUpload | null>(null);
  const [deleteConfirmVideo, setDeleteConfirmVideo] = useState<VideoUpload | null>(null);
  const [isSqlModalOpen, setIsSqlModalOpen] = useState(false);

  // Upload Form State
  const [uploadMode, setUploadMode] = useState<'file' | 'link'>('file');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState<string>('');
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [isUploading, setIsUploading] = useState(false);

  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState('General');
  const [formVideoUrl, setFormVideoUrl] = useState('');
  const [formExtraInfo, setFormExtraInfo] = useState('');

  // Toast
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchVideos = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await getVideoUploads();
      setVideos(res.videos || []);
      setTableMissing(Boolean(res.tableMissing));
    } catch (err: any) {
      showToast(err?.message || 'Failed to fetch videos', 'error');
    } finally {
      if (showSpinner) setLoading(false);
    }
  };

  useEffect(() => {
    fetchVideos();
  }, []);

  // Handle File Pick
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('video/')) {
        showToast(tr('कृपया एक मान्य वीडियो फ़ाइल चुनें', 'براہ کرم ایک درست ویڈیو فائل منتخب کریں', 'Please select a valid video file'), 'error');
        return;
      }
      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setFilePreviewUrl(url);
      if (!formTitle) {
        // Auto-fill title from filename
        const cleanName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
        setFormTitle(cleanName);
      }
    }
  };

  const handleCopyLink = (url: string, id: string) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    showToast(tr('वीडियो लिंक कॉपी हो गया', 'ویڈیو لنک کاپی ہو گیا', 'Video link copied to clipboard!'), 'success');
    setTimeout(() => setCopiedId(null), 2500);
  };

  const resetUploadForm = () => {
    setSelectedFile(null);
    setFilePreviewUrl('');
    setUploadProgress(0);
    setIsUploading(false);
    setFormTitle('');
    setFormCategory('General');
    setFormVideoUrl('');
    setFormExtraInfo('');
    setUploadMode('file');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Submit Video Upload
  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperOrExecutive) return;

    if (!formTitle.trim()) {
      showToast(tr('कृपया वीडियो का शीर्षक दर्ज करें', 'براہ کرم ویڈیو کا عنوان درج کریں', 'Please enter a video title'), 'error');
      return;
    }

    let finalVideoUrl = formVideoUrl.trim();
    let publicId = '';
    let duration = 0;
    let format = 'mp4';
    let bytes = 0;
    let thumbUrl = '';

    setIsUploading(true);

    try {
      if (uploadMode === 'file') {
        if (!selectedFile) {
          showToast(tr('कृपया अपलोड करने के लिए एक वीडियो फ़ाइल चुनें', 'براہ کرم اپ لوڈ کرنے کے لیے ایک ویڈیو فائل منتخب کریں', 'Please select a video file to upload'), 'error');
          setIsUploading(false);
          return;
        }

        setUploadProgress(5);
        // Upload to Cloudinary with real progress tracking
        const uploadRes = await uploadVideoToCloudinary(selectedFile, (pct) => {
          setUploadProgress(pct);
        });

        finalVideoUrl = uploadRes.url;
        publicId = uploadRes.publicId;
        duration = uploadRes.duration || 0;
        format = uploadRes.format || 'mp4';
        bytes = uploadRes.bytes || selectedFile.size;
        thumbUrl =
          uploadRes.thumbnailUrl ||
          (finalVideoUrl.includes('res.cloudinary.com') &&
          /\.(mp4|mov|webm|mkv|avi|m4v)(\?.*)?$/i.test(finalVideoUrl)
            ? finalVideoUrl.replace(/\.(mp4|mov|webm|mkv|avi|m4v)(\?.*)?$/i, '.jpg')
            : '');
      } else {
        if (!finalVideoUrl) {
          showToast(tr('कृपया वीडियो लिंक दर्ज करें', 'براہ کرم ویڈیو لنک درج کریں', 'Please enter the video URL'), 'error');
          setIsUploading(false);
          return;
        }
      }

      // Save metadata to Supabase
      await createVideoUpload({
        title: formTitle.trim(),
        video_url: finalVideoUrl,
        video_link: finalVideoUrl,
        public_id: publicId,
        cloudinary_public_id: publicId,
        description: formExtraInfo.trim(),
        extra_info: formExtraInfo.trim(),
        category: formCategory,
        thumbnail_url: thumbUrl,
        duration,
        format,
        bytes,
        uploaded_by: activeUser.id,
        uploaded_by_name: activeUser.name,
        uploaded_by_role: normalizedRole,
        status: 'active',
      });

      showToast(
        tr(
          'वीडियो सफलतापूर्वक अपलोड किया गया और क्लाउडिनरी और सुपरबेस में सहेजा गया!',
          'ویڈیو کامیابی کے ساتھ اپ لوڈ ہو گئی اور کلاؤڈینری اور سپابیس میں محفوظ ہو گئی!',
          'Video successfully uploaded to Cloudinary & saved to Supabase!'
        ),
        'success'
      );

      setIsUploadModalOpen(false);
      resetUploadForm();
      fetchVideos(false);
    } catch (err: any) {
      console.error('Upload error:', err);
      showToast(err?.message || 'Failed to complete video upload', 'error');
    } finally {
      setIsUploading(false);
    }
  };

  // Submit Edit
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVideo || !isSuperOrExecutive) return;

    try {
      await updateVideoUpload(editingVideo.id, {
        title: editingVideo.title,
        category: editingVideo.category,
        description: editingVideo.description,
        extra_info: editingVideo.extra_info,
        status: editingVideo.status,
      });

      showToast(tr('वीडियो विवरण अपडेट कर दिए गए', 'ویڈیو کی تفصیلات اپ ڈیٹ ہو گئیں', 'Video details updated successfully'), 'success');
      setIsEditModalOpen(false);
      setEditingVideo(null);
      fetchVideos(false);
    } catch (err: any) {
      showToast(err?.message || 'Failed to update video', 'error');
    }
  };

  // Confirm Delete
  const handleDeleteConfirm = async () => {
    if (!deleteConfirmVideo || !isSuperOrExecutive) return;

    try {
      await deleteVideoUpload(
        deleteConfirmVideo.id,
        deleteConfirmVideo.public_id || deleteConfirmVideo.cloudinary_public_id
      );
      showToast(tr('वीडियो सफलतापूर्वक हटा दिया गया', 'ویڈیو کامیابی سے حذف ہو گئی', 'Video deleted successfully'), 'success');
      setDeleteConfirmVideo(null);
      fetchVideos(false);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete video', 'error');
    }
  };

  // Filtered list
  const filteredVideos = useMemo(() => {
    return videos.filter((v) => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery =
        !q ||
        (v.title || '').toLowerCase().includes(q) ||
        (v.description || '').toLowerCase().includes(q) ||
        (v.category || '').toLowerCase().includes(q) ||
        (v.uploaded_by_name || '').toLowerCase().includes(q);

      const matchCategory =
        selectedCategory === 'all' || v.category === selectedCategory;

      return matchQuery && matchCategory;
    });
  }, [videos, searchQuery, selectedCategory]);

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDuration = (secs?: number) => {
    if (!secs) return '';
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl border text-sm font-semibold transition-all animate-in fade-in slide-in-from-top-4 duration-300 ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500 shadow-emerald-500/20'
              : 'bg-rose-600 text-white border-rose-500 shadow-rose-500/20'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            onClick={() => setToast(null)}
            className="ml-2 hover:opacity-80 p-0.5 rounded-full"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Banner / Header */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 text-white p-6 sm:p-8 shadow-xl">
        <div className="absolute right-0 top-0 translate-x-12 -translate-y-12 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-semibold mb-3">
              <Film className="w-3.5 h-3.5" />
              <span>
                {tr(
                  'सुपर एवं कार्यकारी व्यवस्थापक पोर्टल',
                  'سپر اور ایگزیکٹو ایڈمن پورٹل',
                  'Super & Executive Admin Dedicated'
                )}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white flex items-center gap-3">
              <Video className="w-8 h-8 text-amber-400" />
              <span>
                {tr('वीडियो अपलोड प्रबंधन', 'ویڈیو اپ لوڈ کا انتظام', 'Video Upload Management')}
              </span>
            </h1>
            <p className="mt-2 text-slate-300 text-sm max-w-2xl leading-relaxed">
              {tr(
                'क्लाउडिनरी (Cloudinary) पर वीडियो अपलोड करें और शीर्षक, वीडियो लिंक व अतिरिक्त विवरण को सुपरबेस (Supabase) में सुरक्षित रूप से संग्रहीत करें। अपलोड किए गए सक्रिय वीडियो होम स्क्रीन पर "हमारा उद्देश्य" अनुभाग के नीचे प्रदर्शित होते हैं।',
                'کلاؤڈینری پر ویڈیوز اپ لوڈ کریں اور عنوان، ویڈیو لنک اور اضافی تفصیلات کو سپابیس میں محفوظ کریں۔ اپ لوڈ کی گئی فعال ویڈیوز ہوم اسکرین پر "ہمارا مقصد" سیکشن کے نیچے دکھائی دیتی ہیں۔',
                'Upload videos securely to Cloudinary video hosting and save titles, stream links, and extra metadata into Supabase. Active uploaded videos are displayed on the Home screen below Our Mission.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={() => fetchVideos(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-xs font-bold transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>{tr('ताज़ा करें', 'تازہ کریں', 'Refresh')}</span>
            </button>

            {isSuperOrExecutive && (
              <button
                onClick={() => {
                  resetUploadForm();
                  setIsUploadModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/20 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
              >
                <CloudUpload className="w-4 h-4" />
                <span>{tr('नया वीडियो अपलोड करें', 'نئی ویڈیو اپ لوڈ کریں', 'Upload Video')}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Database Warning if table is missing */}
      {tableMissing && (
        <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-sm">
                {tr(
                  'सुपरबेस में "video_upload" टेबल अभी नहीं बनाई गई है',
                  'سپابیس میں "video_upload" ٹیبل ابھی نہیں بنی ہے',
                  'Supabase Table "video_upload" Not Yet Created'
                )}
              </p>
              <p className="text-xs text-amber-700 dark:text-amber-300 mt-1">
                {tr(
                  'डेटाबेस में टेबल बनाने के लिए प्रदान की गई SQL स्क्रिप्ट चलाएँ।',
                  'ڈیٹا بیس میں ٹیبل بنانے کے لیے فراہم کردہ SQL اسکرپٹ چلائیں۔',
                  'Run the generated SQL script in your Supabase SQL Editor to initialize the table and policies.'
                )}
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsSqlModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 text-slate-950 font-bold text-xs rounded-xl shadow-sm hover:bg-amber-400 shrink-0"
          >
            <FileCode className="w-4 h-4" />
            <span>{tr('SQL स्क्रिप्ट देखें', 'SQL اسکرپٹ دیکھیں', 'View SQL Script')}</span>
          </button>
        </div>
      )}

      {/* KPI Stats Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('कुल वीडियो', 'کل ویڈیوز', 'Total Videos')}
            </span>
            <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400">
              <Film className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900 dark:text-white">
            {videos.length}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {tr('सुपरबेस में दर्ज', 'سپابیس میں ریکارڈ شدہ', 'Stored in Supabase')}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('क्लाउडिनरी होस्टेड', 'کلاؤڈینری ہوسٹڈ', 'Cloudinary Hosted')}
            </span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400">
              <CloudUpload className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900 dark:text-white">
            {videos.filter((v) => (v.video_url || '').includes('cloudinary')).length}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {tr('क्लाउडिनरी CDN लिंक', 'کلاؤڈینری CDN لنکس', 'High-speed Cloud CDN')}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('श्रेणियाँ', 'اقسام', 'Categories')}
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-2xl font-black text-slate-900 dark:text-white">
            {new Set(videos.map((v) => v.category || 'General')).size}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {tr('सक्रिय विषय', 'فعال موضوعات', 'Active Subjects')}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {tr('प्रशासनिक पहुंच', 'انتظامی رسائی', 'Admin Access')}
            </span>
            <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400">
              <Sparkles className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 text-sm font-black text-slate-900 dark:text-white uppercase">
            {normalizedRole === 'super_admin'
              ? 'Super Admin'
              : normalizedRole === 'executive_admin'
                ? 'Executive Admin'
                : 'Restricted'}
          </div>
          <div
            className={`mt-1 text-xs font-semibold flex items-center gap-1 ${
              isSuperOrExecutive ? 'text-emerald-500' : 'text-slate-400'
            }`}
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {isSuperOrExecutive
                ? tr('पूर्ण अपलोड अधिकार', 'مکمل اپ لوڈ کے حقوق', 'Upload Authorized')
                : tr('केवल पठन पहुँच', 'صرف دیکھنے کی اجازت', 'View Only')}
            </span>
          </div>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr('शीर्षक या विवरण खोजें...', 'عنوان یا تفصیل تلاش کریں...', 'Search title, category, extra info...')}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
          <span className="text-xs font-bold text-slate-400 shrink-0 flex items-center gap-1">
            <Filter className="w-3.5 h-3.5" />
            {tr('श्रेणी:', 'قسم:', 'Category:')}
          </span>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            <option value="all">{tr('सभी श्रेणियाँ', 'تمام اقسام', 'All Categories')}</option>
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Videos List / Grid */}
      {loading ? (
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800">
          <RefreshCw className="w-8 h-8 text-indigo-500 animate-spin mx-auto mb-3" />
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
            {tr('वीडियो लोड हो रहे हैं...', 'ویڈیوز لوڈ ہو رہی ہیں...', 'Loading videos...')}
          </p>
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="p-12 text-center bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-500 flex items-center justify-center mx-auto">
            <Video className="w-8 h-8" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {tr('कोई वीडियो नहीं मिला', 'کوئی ویڈیو نہیں ملی', 'No Videos Found')}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              {searchQuery || selectedCategory !== 'all'
                ? tr('फ़िल्टर से मेल खाने वाला कोई वीडियो नहीं मिला।', 'فلٹر سے ملنے والی کوئی ویڈیو نہیں ملی۔', 'No videos match the search or filter criteria.')
                : tr('अभी तक कोई वीडियो अपलोड नहीं किया गया है। ऊपर दिए गए बटन पर क्लिक करके पहला वीडियो अपलोड करें।', 'ابھی تک کوئی ویڈیو اپ لوڈ نہیں کی گئی ہے۔ اوپر بٹن پر کلک کر کے پہلی ویڈیو اپ لوڈ کریں۔', 'No videos uploaded yet. Click "Upload Video" above to upload your first Cloudinary hosted video.')}
            </p>
          </div>
          {isSuperOrExecutive && !searchQuery && selectedCategory === 'all' && (
            <button
              onClick={() => {
                resetUploadForm();
                setIsUploadModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-2xl text-xs font-bold transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{tr('वीडियो अपलोड करें', 'ویڈیو اپ لوڈ کریں', 'Upload First Video')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredVideos.map((video) => {
            const videoUrl = video.video_url || video.video_link || '';
            const isCopied = copiedId === video.id;

            return (
              <div
                key={video.id}
                className="group bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl transition-all duration-300 flex flex-col overflow-hidden"
              >
                {/* Video Preview Container */}
                <div className="relative aspect-video bg-slate-950 overflow-hidden group">
                  {video.thumbnail_url ? (
                    <img
                      src={video.thumbnail_url}
                      alt={video.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                      onError={(e) => {
                        (e.target as HTMLElement).style.display = 'none';
                      }}
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-indigo-950 text-indigo-400">
                      <Film className="w-10 h-10 opacity-70 mb-2" />
                      <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                        {video.format || 'MP4 Video'}
                      </span>
                    </div>
                  )}

                  {/* Play Overlay */}
                  <div
                    onClick={() => setPlayingVideo(video)}
                    className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer backdrop-blur-[2px]"
                  >
                    <div className="w-14 h-14 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shadow-2xl transform group-hover:scale-110 transition-transform">
                      <Play className="w-6 h-6 ml-1 fill-current" />
                    </div>
                  </div>

                  {/* Badges on Video */}
                  <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                    <span className="px-2.5 py-1 rounded-lg bg-slate-950/70 backdrop-blur-md text-white text-[10px] font-bold uppercase tracking-wider border border-white/10">
                      {video.category || 'General'}
                    </span>
                  </div>

                  {/* Duration / Format badge */}
                  {(video.duration || video.bytes) && (
                    <div className="absolute bottom-3 right-3 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md text-white text-[10px] font-mono font-bold">
                      {video.duration ? formatDuration(video.duration) : ''}
                      {video.duration && video.bytes ? ' • ' : ''}
                      {video.bytes ? formatFileSize(video.bytes) : ''}
                    </div>
                  )}
                </div>

                {/* Video Info Body */}
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div>
                    <h3
                      className="font-bold text-base text-slate-900 dark:text-white line-clamp-2 leading-snug group-hover:text-indigo-600 dark:group-hover:text-amber-400 transition-colors"
                      title={video.title}
                    >
                      {video.title}
                    </h3>

                    {/* Extra Info / Description */}
                    {(video.description || video.extra_info) && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {typeof video.extra_info === 'string'
                          ? video.extra_info
                          : video.description || ''}
                      </p>
                    )}
                  </div>

                  {/* Uploader & Date */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[11px] text-slate-400">
                    <div className="flex items-center gap-1.5 font-medium">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      <span className="text-slate-700 dark:text-slate-300 font-bold truncate max-w-[130px]">
                        {video.uploaded_by_name || 'Admin'}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[9px] uppercase font-bold text-slate-500">
                        {(() => {
                          const r = normalizeAdminVideoRole(
                            video.uploaded_by_role || video.uploadedByRole
                          );
                          if (r === 'super_admin') return 'Super';
                          if (r === 'executive_admin') return 'Exec';
                          return video.uploaded_by_role || 'Admin';
                        })()}
                      </span>
                    </div>

                    {video.created_at && (
                      <span className="shrink-0">
                        {new Date(video.created_at).toLocaleDateString()}
                      </span>
                    )}
                  </div>

                  {/* Actions Toolbar */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      onClick={() => setPlayingVideo(video)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-600 dark:text-indigo-400 text-xs font-bold transition-all"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>{tr('प्ले करें', 'چلائیں', 'Watch')}</span>
                    </button>

                    <button
                      onClick={() => handleCopyLink(videoUrl, video.id)}
                      title={tr('लिंक कॉपी करें', 'لنک کاپی کریں', 'Copy Cloudinary Link')}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all shrink-0"
                    >
                      {isCopied ? (
                        <Check className="w-4 h-4 text-emerald-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </button>

                    <a
                      href={videoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={tr('सीधे खोलें', 'براہ راست کھولیں', 'Open directly in new tab')}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>

                    {isSuperOrExecutive && (
                      <>
                        <button
                          onClick={() => {
                            setEditingVideo({ ...video });
                            setIsEditModalOpen(true);
                          }}
                          title={tr('संपादित करें', 'ترمیم کریں', 'Edit Video Details')}
                          className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 transition-all shrink-0"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => setDeleteConfirmVideo(video)}
                          title={tr('हटाएं', 'حذف کریں', 'Delete Video')}
                          className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 transition-all shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: UPLOAD VIDEO MODAL */}
      {/* ========================================================================= */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-xl rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/40">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center font-bold">
                  <CloudUpload className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {tr('क्लाउडिनरी में वीडियो अपलोड करें', 'کلاؤڈینری میں ویڈیو اپ لوڈ کریں', 'Upload Video to Cloudinary')}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {tr(
                      'वीडियो क्लाउडिनरी पर होस्ट होगा और डेटा सुपरबेस में सहेजा जाएगा',
                      'ویڈیو کلاؤڈینری پر ہوسٹ ہوگی اور ڈیٹا سپابیس میں محفوظ ہوگا',
                      'Hosted on Cloudinary CDN and indexed in Supabase'
                    )}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  if (!isUploading) {
                    setIsUploadModalOpen(false);
                    resetUploadForm();
                  }
                }}
                disabled={isUploading}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleUploadSubmit} className="p-6 space-y-5 overflow-y-auto">
              {/* Upload Mode Selector */}
              <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl">
                <button
                  type="button"
                  onClick={() => setUploadMode('file')}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 ${
                    uploadMode === 'file'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <FileVideo className="w-4 h-4" />
                  <span>{tr('फ़ाइल अपलोड करें', 'فائل اپ لوڈ کریں', 'Upload File to Cloudinary')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode('link')}
                  className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 ${
                    uploadMode === 'link'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-700'
                  }`}
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{tr('मौजूदा वीडियो लिंक', 'موجودہ ویڈیو لنک', 'Direct Video URL')}</span>
                </button>
              </div>

              {/* Mode: File Dropzone */}
              {uploadMode === 'file' ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    {tr('वीडियो फ़ाइल चुनें (MP4, WebM, MOV)', 'ویڈیو فائل منتخب کریں', 'Choose Video File (MP4, WebM, MOV, MKV)')}
                  </label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all ${
                      selectedFile
                        ? 'border-emerald-500 bg-emerald-50/20 dark:bg-emerald-950/10'
                        : 'border-slate-300 dark:border-slate-700 hover:border-amber-500 bg-slate-50 dark:bg-slate-800/40'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/ogg,video/quicktime,video/x-matroska"
                      onChange={handleFileChange}
                      className="hidden"
                    />

                    {selectedFile ? (
                      <div className="space-y-2">
                        <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-sm mx-auto">
                          {selectedFile.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {formatFileSize(selectedFile.size)} • {tr('बदलने के लिए क्लिक करें', 'تبدیل کرنے کے لیے کلک کریں', 'Click to change file')}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 flex items-center justify-center mx-auto">
                          <CloudUpload className="w-6 h-6" />
                        </div>
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                          {tr('वीडियो फ़ाइल यहाँ खींचें या ब्राउज़ करें', 'ویڈیو فائل یہاں کھینچیں یا منتخب کریں', 'Click or drag video file here')}
                        </p>
                        <p className="text-xs text-slate-400">
                          {tr('अधिकतम फ़ाइल आकार: 150MB', 'زیادہ سے زیادہ سائز: 150MB', 'Supports MP4, MOV, WebM (up to 150MB)')}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Local Video Preview */}
                  {filePreviewUrl && (
                    <div className="mt-3 rounded-2xl overflow-hidden bg-black aspect-video relative">
                      <video
                        src={filePreviewUrl}
                        controls
                        className="w-full h-full object-contain"
                      />
                    </div>
                  )}
                </div>
              ) : (
                /* Mode: Direct Link */
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    {tr('क्लाउडिनरी या वीडियो URL', 'کلاؤڈینری یا ویڈیو URL', 'Cloudinary Video URL / Direct Stream Link *')}
                  </label>
                  <input
                    type="url"
                    value={formVideoUrl}
                    onChange={(e) => setFormVideoUrl(e.target.value)}
                    placeholder="https://res.cloudinary.com/demo/video/upload/sample.mp4"
                    className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    {tr('सीधे क्लाउडिनरी या किसी अन्य होस्टेड वीडियो का यूआरएल पेस्ट करें।', 'براہ راست کلاؤڈینری یا کسی دوسرے ہوسٹڈ ویڈیو کا لنک چسپاں کریں۔', 'Paste an existing Cloudinary CDN or hosted video URL.')}
                  </p>
                </div>
              )}

              {/* Title Field */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {tr('वीडियो शीर्षक *', 'ویڈیو کا عنوان *', 'Video Title *')}
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder={tr('जैसे: वार्षिक राहत वितरण अभियान 2026', 'جیسے: سالانہ ریلیف کیمپ 2026', 'e.g. Annual Relief Distribution & Medical Camp 2026')}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Category */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {tr('श्रेणी', 'قسم', 'Category')}
                </label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              {/* Extra Information / Description */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                  {tr('अतिरिक्त जानकारी / विवरण', 'اضافی معلومات / تفصیل', 'Extra Information / Description')}
                </label>
                <textarea
                  rows={3}
                  value={formExtraInfo}
                  onChange={(e) => setFormExtraInfo(e.target.value)}
                  placeholder={tr(
                    'स्थान, मुख्य उद्देश्य, लाभार्थी विवरण, या कोई अन्य महत्वपूर्ण जानकारी दर्ज करें...',
                    'مقام، مقاصد، مستحقین کی تفصیلات یا کوئی اور اہم معلومات درج کریں...',
                    'Add event location, project goals, key highlights, hashtags, or any extra details...'
                  )}
                  className="w-full px-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Upload Progress Bar */}
              {isUploading && (
                <div className="space-y-2 p-4 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-2xl border border-indigo-200 dark:border-indigo-900/50">
                  <div className="flex items-center justify-between text-xs font-bold text-indigo-900 dark:text-indigo-300">
                    <span className="flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      {tr('क्लाउडिनरी पर अपलोड हो रहा है...', 'کلاؤڈینری پر اپ لوڈ ہو رہا ہے...', 'Uploading to Cloudinary & saving metadata...')}
                    </span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-indigo-600 transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => {
                    setIsUploadModalOpen(false);
                    resetUploadForm();
                  }}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all disabled:opacity-50"
                >
                  {tr('रद्द करें', 'منسوخ کریں', 'Cancel')}
                </button>

                <button
                  type="submit"
                  disabled={isUploading}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/20 transition-all disabled:opacity-50"
                >
                  {isUploading ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>{tr('अपलोड हो रहा है...', 'اپ لوڈ ہو رہا ہے...', 'Uploading...')}</span>
                    </>
                  ) : (
                    <>
                      <CloudUpload className="w-4 h-4" />
                      <span>{tr('अपलोड करें एवं सहेजें', 'اپ لوڈ اور محفوظ کریں', 'Upload & Save to Supabase')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: PLAY VIDEO MODAL */}
      {/* ========================================================================= */}
      {playingVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
          <div className="bg-slate-900 w-full max-w-4xl rounded-3xl border border-slate-800 shadow-2xl overflow-hidden flex flex-col">
            {/* Header */}
            <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between text-white">
              <div className="flex items-center gap-3 truncate pr-4">
                <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 shrink-0">
                  <Play className="w-4 h-4 fill-current" />
                </div>
                <div className="truncate">
                  <h3 className="text-sm sm:text-base font-bold truncate">
                    {playingVideo.title}
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {playingVideo.category} • {playingVideo.uploaded_by_name || 'Admin'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setPlayingVideo(null)}
                className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-all shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Video Player Frame */}
            <div className="aspect-video bg-black flex items-center justify-center relative">
              <video
                src={playingVideo.video_url || playingVideo.video_link}
                controls
                autoPlay
                playsInline
                className="w-full h-full object-contain"
              />
            </div>

            {/* Video Metadata Footer */}
            <div className="p-5 bg-slate-900/90 text-slate-300 space-y-3">
              {(playingVideo.description || playingVideo.extra_info) && (
                <div>
                  <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                    {tr('अतिरिक्त विवरण', 'اضافی تفصیل', 'Extra Information')}
                  </h4>
                  <p className="text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {typeof playingVideo.extra_info === 'string'
                      ? playingVideo.extra_info
                      : playingVideo.description || ''}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800 text-xs">
                <div className="flex items-center gap-2 text-slate-400">
                  <span>URL:</span>
                  <span className="font-mono text-[11px] text-amber-400 truncate max-w-xs sm:max-w-md">
                    {playingVideo.video_url || playingVideo.video_link}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() =>
                      handleCopyLink(
                        playingVideo.video_url || playingVideo.video_link || '',
                        playingVideo.id
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{tr('लिंक कॉपी करें', 'لنک کاپی کریں', 'Copy URL')}</span>
                  </button>

                  <a
                    href={playingVideo.video_url || playingVideo.video_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{tr('ब्राउज़र में खोलें', 'براؤزر میں کھولیں', 'Open Direct')}</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: EDIT VIDEO MODAL */}
      {/* ========================================================================= */}
      {isEditModalOpen && editingVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Edit2 className="w-4 h-4 text-indigo-500" />
                <span>{tr('वीडियो संपादित करें', 'ویڈیو میں ترمیم کریں', 'Edit Video Details')}</span>
              </h3>
              <button
                onClick={() => {
                  setIsEditModalOpen(false);
                  setEditingVideo(null);
                }}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {tr('शीर्षक *', 'عنوان *', 'Title *')}
                </label>
                <input
                  type="text"
                  required
                  value={editingVideo.title}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, title: e.target.value })
                  }
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {tr('श्रेणी', 'قسم', 'Category')}
                </label>
                <select
                  value={editingVideo.category || 'General'}
                  onChange={(e) =>
                    setEditingVideo({ ...editingVideo, category: e.target.value })
                  }
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {tr('अतिरिक्त जानकारी / विवरण', 'اضافی معلومات', 'Extra Information / Description')}
                </label>
                <textarea
                  rows={4}
                  value={
                    typeof editingVideo.extra_info === 'string'
                      ? editingVideo.extra_info
                      : editingVideo.description || ''
                  }
                  onChange={(e) =>
                    setEditingVideo({
                      ...editingVideo,
                      extra_info: e.target.value,
                      description: e.target.value,
                    })
                  }
                  className="w-full px-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditModalOpen(false);
                    setEditingVideo(null);
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  {tr('रद्द करें', 'منسوخ کریں', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-bold shadow-md"
                >
                  {tr('परिवर्तन सहेजें', 'تبدیلیاں محفوظ کریں', 'Save Changes')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: DELETE CONFIRMATION MODAL */}
      {/* ========================================================================= */}
      {deleteConfirmVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-500 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {tr('वीडियो हटाना चाहते हैं?', 'کیا آپ ویڈیو حذف کرنا چاہتے ہیں؟', 'Delete this video?')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                {tr(
                  `क्या आप वाकई "${deleteConfirmVideo.title}" को हटाना चाहते हैं? यह क्रिया पूर्ववत नहीं की जा सकती।`,
                  `کیا آپ واقعی "${deleteConfirmVideo.title}" کو حذف کرنا چاہتے ہیں؟`,
                  `Are you sure you want to delete "${deleteConfirmVideo.title}"? This will remove the record from Supabase and Cloudinary.`
                )}
              </p>
            </div>
            <div className="pt-2 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirmVideo(null)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {tr('रद्द करें', 'منسوخ کریں', 'Cancel')}
              </button>
              <button
                type="button"
                onClick={handleDeleteConfirm}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shadow-md shadow-rose-600/20"
              >
                {tr('हाँ, हटाएं', 'ہاں، حذف کریں', 'Yes, Delete')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: SQL SCRIPT MODAL */}
      {/* ========================================================================= */}
      {isSqlModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-2xl flex flex-col max-h-[85vh]">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Database className="w-5 h-5 text-amber-500" />
                <h3 className="font-bold text-base text-slate-900 dark:text-white">
                  {tr('सुपरबेस SQL माइग्रेशन स्क्रिप्ट', 'سپابیس SQL اسکرپٹ', 'Supabase SQL Migration Script')}
                </h3>
              </div>
              <button
                onClick={() => setIsSqlModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="py-4 overflow-y-auto">
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
                {tr(
                  'इस स्क्रिप्ट को अपने Supabase डैशबोर्ड -> SQL Editor में चलाएँ ताकि "video_upload" टेबल और नीतियां बन जाएं:',
                  'اس اسکرپٹ کو اپنے Supabase ڈیش بورڈ -> SQL Editor میں چلائیں:',
                  'Run this in Supabase Dashboard -> SQL Editor -> Run to initialize the "video_upload" table:'
                )}
              </p>
              <pre className="p-4 bg-slate-950 text-amber-300 font-mono text-[11px] rounded-2xl overflow-x-auto leading-relaxed border border-slate-800">
{`CREATE TABLE IF NOT EXISTS public.video_upload (
  id TEXT PRIMARY KEY DEFAULT ('vid-' || floor(extract(epoch from now()) * 1000)::text),
  title TEXT NOT NULL,
  video_url TEXT NOT NULL,
  video_link TEXT,
  public_id TEXT DEFAULT '',
  cloudinary_public_id TEXT DEFAULT '',
  description TEXT DEFAULT '',
  extra_info TEXT DEFAULT '',
  category TEXT DEFAULT 'General',
  thumbnail_url TEXT DEFAULT '',
  duration NUMERIC DEFAULT 0,
  format TEXT DEFAULT 'mp4',
  bytes BIGINT DEFAULT 0,
  uploaded_by TEXT DEFAULT '',
  uploaded_by_name TEXT DEFAULT '',
  uploaded_by_role TEXT DEFAULT '',
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.video_upload ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read video_upload" ON public.video_upload FOR SELECT USING (true);
CREATE POLICY "Allow insert video_upload" ON public.video_upload FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update video_upload" ON public.video_upload FOR UPDATE USING (true);
CREATE POLICY "Allow delete video_upload" ON public.video_upload FOR DELETE USING (true);

CREATE TABLE IF NOT EXISTS public.video_uploads (LIKE public.video_upload INCLUDING ALL);
NOTIFY pgrst, 'reload schema';`}
              </pre>
            </div>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(`CREATE TABLE IF NOT EXISTS public.video_upload (
  id TEXT PRIMARY KEY DEFAULT ('vid-' || floor(extract(epoch from now()) * 1000)::text),
  title TEXT NOT NULL,
  video_url TEXT NOT NULL,
  video_link TEXT,
  public_id TEXT DEFAULT '',
  cloudinary_public_id TEXT DEFAULT '',
  description TEXT DEFAULT '',
  extra_info TEXT DEFAULT '',
  category TEXT DEFAULT 'General',
  thumbnail_url TEXT DEFAULT '',
  duration NUMERIC DEFAULT 0,
  format TEXT DEFAULT 'mp4',
  bytes BIGINT DEFAULT 0,
  uploaded_by TEXT DEFAULT '',
  uploaded_by_name TEXT DEFAULT '',
  uploaded_by_role TEXT DEFAULT '',
  status TEXT DEFAULT 'active',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.video_upload ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Allow public read video_upload" ON public.video_upload FOR SELECT USING (true);
CREATE POLICY "Allow insert video_upload" ON public.video_upload FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow update video_upload" ON public.video_upload FOR UPDATE USING (true);
CREATE POLICY "Allow delete video_upload" ON public.video_upload FOR DELETE USING (true);

CREATE TABLE IF NOT EXISTS public.video_uploads (LIKE public.video_upload INCLUDING ALL);
NOTIFY pgrst, 'reload schema';`);
                  showToast(tr('SQL कॉपी हो गया!', 'SQL کاپی ہو گیا!', 'SQL Script copied to clipboard!'), 'success');
                }}
                className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-md"
              >
                {tr('SQL कॉपी करें', 'SQL کاپی کریں', 'Copy SQL Script')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
