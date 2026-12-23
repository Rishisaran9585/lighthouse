import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Image as ImageIcon,
  Link2,
  Loader2,
  Lock,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppRoute, MediaRecord } from '../data/lighthouseData';
import { usePlatform } from '../context/PlatformContext';
import { readCompressedImageDataUrl } from '../lib/imageUtils';
import { isDirectVideoFileUrl } from '../lib/videoUtils';

interface GalleryPageProps {
  onNavigate: (route: AppRoute, param?: string) => void;
}

export function GalleryPage({ onNavigate }: GalleryPageProps) {
  const { media, isAdminSession, isFirebaseAdmin, addMediaAsset, deleteMediaAsset, ensureMediaLoaded } = usePlatform();

  useEffect(() => {
    void ensureMediaLoaded();
  }, [ensureMediaLoaded]);

  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [activePhoto, setActivePhoto] = useState<MediaRecord | null>(null);

  const galleryItems = useMemo(() => {
    return media
      .filter((m) => m.folder === 'Gallery' && !isDirectVideoFileUrl(m.url))
      .slice()
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [media]);

  useEffect(() => {
    return () => {
      if (filePreviewUrl) {
        URL.revokeObjectURL(filePreviewUrl);
      }
    };
  }, [filePreviewUrl]);

  useEffect(() => {
    if (!activePhoto) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePhoto(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePhoto]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(''), 3500);
  };

  const resetForm = () => {
    setTitle('');
    setImageUrl('');
    setSelectedFile(null);
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
      setFilePreviewUrl('');
    }
    setErrorMsg('');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please choose a valid image file (JPG, PNG, WebP, etc.).');
      return;
    }
    setErrorMsg('');
    if (filePreviewUrl) {
      URL.revokeObjectURL(filePreviewUrl);
    }
    setSelectedFile(file);
    setFilePreviewUrl(URL.createObjectURL(file));
    setImageUrl('');
    if (!title.trim()) {
      const cleanedName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      setTitle(cleanedName);
    }
  };

  const handleAddGalleryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const cleanLink = imageUrl.trim();
    if (!cleanTitle) {
      setErrorMsg('Please enter a title for the picture.');
      return;
    }
    if (!selectedFile && !cleanLink) {
      setErrorMsg('Please upload an image file or paste an image link.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');
    try {
      const mediaId = `media-gallery-${Date.now()}`;
      const finalUrl = selectedFile ? await readCompressedImageDataUrl(selectedFile) : cleanLink;
      await addMediaAsset({
        id: mediaId,
        title: cleanTitle.slice(0, 140),
        altText: cleanTitle.slice(0, 300),
        folder: 'Gallery',
        url: finalUrl,
        source: selectedFile ? 'uploaded' : isFirebaseAdmin ? 'editorial' : 'editorial',
        createdAt: new Date().toISOString(),
      });
      resetForm();
      setShowAddForm(false);
      showToast('Picture added to the gallery.');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add picture right now.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeletePhoto = async (item: MediaRecord) => {
    try {
      await deleteMediaAsset(item.id);
      if (activePhoto?.id === item.id) {
        setActivePhoto(null);
      }
      showToast('Picture removed from the gallery.');
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Unable to remove picture.');
    }
  };

  const previewSrc = filePreviewUrl || imageUrl.trim();

  return (
    <section className="w-full min-h-[70vh] lk-aura-surface px-5 sm:px-8 md:px-10 lg:px-14 xl:px-20 py-14 lg:py-20">
      <div className="max-w-7xl mx-auto space-y-10">
        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#B69A62]/45">
          <div className="space-y-3 max-w-2xl">
            <p className="font-engraved text-[11px] uppercase tracking-[0.22em] text-[#7A6238] font-semibold">
              Visual Reflections &amp; Keepsakes
            </p>
            <h1 className="font-serif text-[clamp(2.4rem,4.5vw,3.75rem)] leading-[1.08] font-medium text-[#163B59]">
              Gallery
            </h1>
            <p className="text-sm sm:text-base text-[#35556E] leading-relaxed">
              A curated collection of photography and artwork shared alongside our reflections, each paired with its title.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {isAdminSession ? (
              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setShowAddForm((prev) => !prev);
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-semibold tracking-wide hover:bg-[#1E4D73] ring-1 ring-inset ring-white/15 transition-colors shadow-sm"
              >
                {showAddForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{showAddForm ? 'Close Form' : 'Add Picture'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full border border-[#B69A62] bg-[#E9E0CE]/75 text-[#163B59] text-xs font-semibold hover:bg-[#E9E0CE] transition-colors"
              >
                <Lock className="w-3.5 h-3.5 text-[#7A6238]" />
                <span>Admin Sign In to Upload</span>
              </button>
            )}
          </div>
        </div>

        {/* Toast Notification */}
        {toastMsg && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-[#163B59] text-white text-xs font-medium shadow-md max-w-md">
            <CheckCircle2 className="w-4 h-4 text-[#D8C19B] shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Admin Inline Add Picture Form */}
        {isAdminSession && showAddForm && (
          <form
            onSubmit={handleAddGalleryItem}
            className="lk-folio-panel rounded-2xl p-6 sm:p-8 space-y-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-engraved text-[10px] uppercase tracking-[0.2em] text-[#7A6238] font-semibold">
                  Gallery Publisher
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl text-[#163B59]">Add a Picture</h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowAddForm(false);
                }}
                className="p-2 rounded-full text-[#45637A] hover:bg-[#E9E0CE]/70 transition-colors"
                aria-label="Close add picture form"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-4">
                <div>
                  <label
                    htmlFor="gallery-photo-title"
                    className="block text-[11px] uppercase tracking-[0.16em] text-[#45637A] font-semibold mb-1.5"
                  >
                    Picture Title
                  </label>
                  <input
                    id="gallery-photo-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g., Lighthouse Under the Milky Way"
                    className="w-full px-4 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-lg text-[#163B59] placeholder:text-[#7B8FA0] focus:outline-none focus:ring-2 focus:ring-[#B69A62]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] uppercase tracking-[0.16em] text-[#45637A] font-semibold">
                      Upload Image File
                    </span>
                    <label className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-lg border border-dashed border-[#B69A62] bg-[#E9E0CE]/45 hover:bg-[#E9E0CE]/75 text-xs font-semibold text-[#163B59] cursor-pointer transition-colors">
                      <Upload className="w-4 h-4 text-[#7A6238]" />
                      <span className="truncate">
                        {selectedFile ? selectedFile.name : 'Choose Picture from Device'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="gallery-photo-url"
                      className="block text-[11px] uppercase tracking-[0.16em] text-[#45637A] font-semibold"
                    >
                      Or Paste Image Link
                    </label>
                    <div className="relative">
                      <Link2 className="w-4 h-4 text-[#7A6238] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="gallery-photo-url"
                        type="url"
                        value={imageUrl}
                        onChange={(e) => {
                          setImageUrl(e.target.value);
                          if (selectedFile) {
                            setSelectedFile(null);
                            if (filePreviewUrl) {
                              URL.revokeObjectURL(filePreviewUrl);
                              setFilePreviewUrl('');
                            }
                          }
                        }}
                        placeholder="https://example.com/image.jpg"
                        className="w-full pl-9 pr-3 py-2.5 text-sm bg-[#FBF9F4] border border-[#D8C19B] rounded-lg text-[#163B59] placeholder:text-[#7B8FA0] focus:outline-none focus:ring-2 focus:ring-[#B69A62]"
                      />
                    </div>
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-red-700 font-medium">{errorMsg}</p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#163B59] text-white text-xs font-semibold tracking-wide hover:bg-[#1E4D73] disabled:opacity-60 transition-colors"
                  >
                    {submitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>{submitting ? 'Saving Picture...' : 'Publish to Gallery'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={submitting}
                    className="px-4 py-2.5 rounded-full text-xs font-medium text-[#45637A] hover:text-[#163B59] hover:bg-[#E9E0CE]/60 transition-colors"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-[#DFD2BA] bg-[#E9E0CE]/45 flex flex-col items-center justify-center text-[#7A6238]">
                  {previewSrc ? (
                    <img
                      src={previewSrc}
                      alt={title || 'Gallery preview'}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="text-center space-y-2 px-6">
                      <ImageIcon className="w-7 h-7 mx-auto opacity-70" />
                      <p className="text-xs">Image preview will appear here</p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Gallery Grid */}
        {galleryItems.length === 0 ? (
          <div className="lk-folio-panel rounded-2xl p-12 text-center space-y-3">
            <ImageIcon className="w-9 h-9 mx-auto text-[#B69A62]" />
            <h2 className="font-serif text-2xl text-[#163B59]">No pictures yet</h2>
            <p className="text-sm text-[#45637A]">
              {isAdminSession
                ? 'Click “Add Picture” above to upload your first photo with a title.'
                : 'Pictures shared by the LighthouseKeyes team will appear here soon.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {galleryItems.map((item) => (
              <figure
                key={item.id}
                className="group lk-vintage-card rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/10] w-full bg-[#162738] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setActivePhoto(item)}
                    className="block w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D8C19B]"
                    aria-label={`View ${item.title}`}
                  >
                    <img
                      src={item.url}
                      alt={item.altText || item.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </button>
                  {isAdminSession && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePhoto(item)}
                      className="absolute top-3 right-3 p-2 rounded-full bg-[#0F2438]/85 text-white hover:bg-red-700 border border-white/25 transition-colors shadow-sm"
                      aria-label={`Delete ${item.title}`}
                      title="Delete picture"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <figcaption className="px-5 py-4 flex items-center justify-between gap-3 border-t border-[#EDE4D3] flex-1">
                  <h2 className="font-serif text-xl sm:text-[22px] leading-snug text-[#163B59]">
                    {item.title}
                  </h2>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </div>

      {/* Full-Size Lightbox Modal */}
      {activePhoto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activePhoto.title}
          onClick={() => setActivePhoto(null)}
          className="fixed inset-0 z-50 bg-[#0A1724]/90 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl w-full bg-[#FBF9F4] rounded-2xl overflow-hidden shadow-2xl border border-[#B69A62]/60"
          >
            <button
              type="button"
              onClick={() => setActivePhoto(null)}
              className="absolute top-3 right-3 z-10 p-2 rounded-full bg-[#0F2438]/85 text-white hover:bg-[#163B59] border border-white/30 transition-colors"
              aria-label="Close picture viewer"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="bg-[#0E1E2E] flex items-center justify-center max-h-[75vh] overflow-hidden">
              <img
                src={activePhoto.url}
                alt={activePhoto.altText || activePhoto.title}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto max-w-full object-contain"
              />
            </div>
            <div className="px-6 py-4 flex items-center justify-between gap-4 border-t border-[#DFD2BA]">
              <h3 className="font-serif text-2xl text-[#163B59]">{activePhoto.title}</h3>
              {isAdminSession && (
                <button
                  type="button"
                  onClick={() => void handleDeletePhoto(activePhoto)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-red-200 text-red-700 text-xs font-medium hover:bg-red-50 transition-colors shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
