import React, { useState } from 'react';
import { Eye, Heart, Loader2, MessageSquare, Send } from 'lucide-react';
import { EngagementTargetType, usePlatform } from '../context/PlatformContext';

interface EngagementStatsStripProps {
  targetType: EngagementTargetType;
  itemId: string;
  baseViews?: number;
  onCommentClick?: () => void;
  compact?: boolean;
  tone?: 'light' | 'dark';
}

export function EngagementStatsStrip({
  targetType,
  itemId,
  baseViews = 0,
  onCommentClick,
  compact = false,
  tone = 'light',
}: EngagementStatsStripProps) {
  const { getEngagementStats, toggleLike } = usePlatform();
  const { views, likes, commentCount, liked } = getEngagementStats(itemId, baseViews);

  const isDark = tone === 'dark';

  const pillClass = isDark
    ? 'inline-flex items-center gap-1.5 text-xs text-[#DCE7F0]'
    : 'inline-flex items-center gap-1.5 text-xs text-[#45637A]';

  const likeBtnClass = liked
    ? isDark
      ? 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#D8C19B] text-[#163B59] text-xs font-semibold transition-colors shadow-xs'
      : 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#163B59] text-white text-xs font-semibold transition-colors shadow-xs'
    : isDark
      ? 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#D8C19B]/55 bg-white/10 text-[#FBF9F4] hover:bg-white/20 text-xs font-medium transition-colors'
      : 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#D8C19B] bg-[#FBF9F4] text-[#163B59] hover:border-[#163B59] hover:bg-[#E9E0CE]/60 text-xs font-medium transition-colors';

  const handleLikeClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    void toggleLike(targetType, itemId);
  };

  const handleCommentTrigger = (e: React.MouseEvent) => {
    if (!onCommentClick) return;
    e.preventDefault();
    e.stopPropagation();
    onCommentClick();
  };

  return (
    <div
      className={`flex flex-wrap items-center ${compact ? 'gap-2.5' : 'gap-3.5'}`}
      onClick={(e) => {
        // Prevent parent card clicks when interacting inside strip
        if ((e.target as HTMLElement).closest('button')) {
          e.stopPropagation();
        }
      }}
    >
      <span className={pillClass} title="Views">
        <Eye className="w-3.5 h-3.5 shrink-0 opacity-85" />
        <span className="tabular-nums font-medium">{views.toLocaleString()}</span>
        {!compact && <span className="hidden sm:inline">{views === 1 ? 'view' : 'views'}</span>}
      </span>

      {onCommentClick ? (
        <button
          type="button"
          onClick={handleCommentTrigger}
          className={`${pillClass} hover:underline underline-offset-4 cursor-pointer`}
          title="Comments"
        >
          <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-85" />
          <span className="tabular-nums font-medium">{commentCount}</span>
          {!compact && <span className="hidden sm:inline">{commentCount === 1 ? 'comment' : 'comments'}</span>}
        </button>
      ) : (
        <span className={pillClass} title="Comments">
          <MessageSquare className="w-3.5 h-3.5 shrink-0 opacity-85" />
          <span className="tabular-nums font-medium">{commentCount}</span>
          {!compact && <span className="hidden sm:inline">{commentCount === 1 ? 'comment' : 'comments'}</span>}
        </span>
      )}

      <button
        type="button"
        onClick={handleLikeClick}
        aria-pressed={liked}
        aria-label={liked ? 'Unlike' : 'Like'}
        className={likeBtnClass}
      >
        <Heart className={`w-3.5 h-3.5 shrink-0 ${liked ? 'fill-current' : ''}`} />
        <span className="tabular-nums">{likes}</span>
        {!compact && <span>{liked ? 'Liked' : 'Like'}</span>}
      </button>
    </div>
  );
}

interface ItemCommentsSectionProps {
  targetType: EngagementTargetType;
  itemId: string;
  itemTitle: string;
  baseViews?: number;
  heading?: string;
  placeholder?: string;
  tone?: 'light' | 'dark';
  compact?: boolean;
  hideStatsHeader?: boolean;
}

export function ItemCommentsSection({
  targetType,
  itemId,
  itemTitle,
  baseViews = 0,
  heading = 'Reader Comments',
  placeholder = 'Share a thoughtful reflection or comment...',
  tone = 'light',
  compact = false,
  hideStatsHeader = false,
}: ItemCommentsSectionProps) {
  const { getCommentsForItem, submitComment } = usePlatform();
  const [authorName, setAuthorName] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'sent' | 'error'>('idle');

  const itemComments = getCommentsForItem(itemId);
  const isDark = tone === 'dark';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorName.trim() || !commentBody.trim()) return;
    setStatus('submitting');
    try {
      await submitComment(itemId, itemTitle, authorName, commentBody);
      setAuthorName('');
      setCommentBody('');
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {!hideStatsHeader && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 ${
            isDark ? 'border-b border-white/15 pb-3' : 'border-b border-[#EDE4D3] pb-3'
          }`}
        >
          <h3 className={`font-serif font-semibold ${compact ? 'text-xl' : 'text-2xl sm:text-3xl'} ${isDark ? 'text-white' : 'text-[#163B59]'}`}>
            {heading} ({itemComments.length})
          </h3>
          <EngagementStatsStrip
            targetType={targetType}
            itemId={itemId}
            baseViews={baseViews}
            tone={tone}
          />
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className={`space-y-3 rounded-2xl ${
          compact ? 'p-4' : 'p-5 sm:p-6'
        } ${
          isDark
            ? 'bg-[#0F273B]/90 border border-[#B69A62]/40'
            : 'lk-folio-panel'
        }`}
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <input
            type="text"
            required
            value={authorName}
            onChange={(e) => setAuthorName(e.target.value)}
            placeholder="Your Name"
            aria-label="Your Name"
            className={`sm:col-span-4 px-3.5 py-2 text-sm rounded-xl border focus:outline-none ${
              isDark
                ? 'bg-[#163B59] border-[#B69A62]/45 text-white placeholder:text-[#A8C6DA] focus:border-[#D8C19B]'
                : 'bg-[#FBF9F4] border-[#D8C19B] text-[#163B59] focus:border-[#163B59]'
            }`}
          />
          <textarea
            rows={compact ? 2 : 3}
            required
            value={commentBody}
            onChange={(e) => setCommentBody(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            className={`sm:col-span-12 px-3.5 py-2 text-sm rounded-xl border focus:outline-none ${
              isDark
                ? 'bg-[#163B59] border-[#B69A62]/45 text-white placeholder:text-[#A8C6DA] focus:border-[#D8C19B]'
                : 'bg-[#FBF9F4] border-[#D8C19B] text-[#163B59] focus:border-[#163B59]'
            }`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className={`text-[11px] ${isDark ? 'text-[#A8C6DA]' : 'text-[#5E778B]'}`}>
            Approved reflections are visible to all readers.
          </span>
          <button
            type="submit"
            disabled={status === 'submitting'}
            className={`inline-flex items-center gap-2 px-5 py-2 rounded-full text-xs font-semibold uppercase tracking-[0.14em] transition-colors disabled:opacity-60 ${
              isDark
                ? 'bg-[#D8C19B] text-[#163B59] hover:bg-[#E9E0CE]'
                : 'bg-[#163B59] text-white hover:bg-[#1E4D73]'
            }`}
          >
            {status === 'submitting' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>{status === 'submitting' ? 'Saving...' : 'Post Comment'}</span>
          </button>
        </div>

        {status === 'sent' && (
          <p className={`text-xs font-medium ${isDark ? 'text-[#D8C19B]' : 'text-[#163B59]'}`}>
            Thank you — your comment has been posted.
          </p>
        )}
        {status === 'error' && (
          <p className="text-xs text-red-600 font-medium">
            Unable to submit comment right now. Please try again.
          </p>
        )}
      </form>

      {itemComments.length > 0 ? (
        <div className="space-y-3">
          {itemComments.map((c) => (
            <div
              key={c.id}
              className={`rounded-2xl p-4 space-y-1.5 ${
                isDark
                  ? 'bg-[#0F273B]/75 border border-white/10'
                  : 'lk-folio-panel'
              }`}
            >
              <div className={`text-xs flex flex-wrap items-center justify-between gap-2 ${isDark ? 'text-[#A8C6DA]' : 'text-[#5E778B]'}`}>
                <span className="flex items-center gap-2">
                  <span className={`font-semibold ${isDark ? 'text-white' : 'text-[#163B59]'}`}>
                    {c.authorName}
                  </span>
                  {c.status === 'pending' && (
                    <span className="px-2 py-0.5 rounded-full bg-[#E9E0CE] text-[#7A6238] text-[10px] font-medium">
                      Awaiting review
                    </span>
                  )}
                </span>
                <span className="tabular-nums">{c.createdAt.slice(0, 10)}</span>
              </div>
              <p className={`text-sm leading-relaxed ${isDark ? 'text-[#DCE7F0]' : 'text-[#2E4D66]'}`}>
                {c.body}
              </p>
            </div>
          ))}
        </div>
      ) : (
        <p className={`text-xs italic ${isDark ? 'text-[#A8C6DA]' : 'text-[#5E778B]'}`}>
          Be the first to share a comment below.
        </p>
      )}
    </div>
  );
}
