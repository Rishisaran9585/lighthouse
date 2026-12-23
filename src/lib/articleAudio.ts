export const AUDIO_RATE_OPTIONS = [0.85, 1, 1.25, 1.5] as const;
export const AUDIO_RATE_STORAGE_KEY = 'lh_audio_rate';
export const AUDIO_VOICE_STORAGE_KEY = 'lh_audio_voice_uri';
const MAX_CHUNK_CHARS = 175;

const BLOCK_TAGS = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'br',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'summary',
  'table',
  'tbody',
  'td',
  'tfoot',
  'th',
  'thead',
  'tr',
  'ul',
]);

const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'svg', 'iframe', 'object', 'embed', 'canvas']);

function normalizeText(value: string): string {
  return value.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
}

function ensureSentenceEnd(text: string): string {
  const clean = normalizeText(text);
  if (!clean) return '';
  if (/[.!?:;…"'”’)\]]$/.test(clean)) return clean;
  return `${clean}.`;
}

function splitLongText(text: string, maxLen = MAX_CHUNK_CHARS): string[] {
  const cleaned = normalizeText(text);
  if (!cleaned) return [];
  if (cleaned.length <= maxLen) return [cleaned];

  // Split by sentence terminators first so voice cadence stays natural
  const sentences = cleaned.match(/[^.!?…]+[.!?…]+["'”’)\]]*(?:\s+|$)|[^.!?…]+$/g) ?? [cleaned];
  const chunks: string[] = [];
  let current = '';

  const pushOversizedSegment = (segment: string) => {
    // Try splitting on natural clause pauses (semicolon, em-dash, comma) before hard word wrap
    const clauses = segment.match(/[^,;—–]+[,;—–]+\s*|[^,;—–]+$/g) ?? [segment];
    let clauseBuf = '';

    for (const rawClause of clauses) {
      const clause = normalizeText(rawClause);
      if (!clause) continue;

      if (clause.length > maxLen) {
        if (clauseBuf) {
          chunks.push(clauseBuf);
          clauseBuf = '';
        }
        const words = clause.split(/\s+/);
        let wordBuf = '';
        for (const word of words) {
          if (wordBuf && wordBuf.length + 1 + word.length > maxLen) {
            chunks.push(wordBuf);
            wordBuf = word;
          } else {
            wordBuf = wordBuf ? `${wordBuf} ${word}` : word;
          }
        }
        if (wordBuf) chunks.push(wordBuf);
      } else if (clauseBuf && clauseBuf.length + 1 + clause.length > maxLen) {
        chunks.push(clauseBuf);
        clauseBuf = clause;
      } else {
        clauseBuf = clauseBuf ? `${clauseBuf} ${clause}` : clause;
      }
    }

    if (clauseBuf) chunks.push(clauseBuf);
  };

  for (const rawSentence of sentences) {
    const sentence = normalizeText(rawSentence);
    if (!sentence) continue;

    if (sentence.length > maxLen) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      pushOversizedSegment(sentence);
    } else if (current && current.length + 1 + sentence.length > maxLen) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}

/**
 * Recursively collects every visible text node from HTML in document order,
 * breaking paragraphs cleanly on block tags and <br> elements so no content
 * (including bare text nodes, nested lists, or <h2> blocks separated by <br><br>)
 * is ever dropped.
 */
function extractParagraphsFromHtml(html: string): string[] {
  if (typeof DOMParser === 'undefined') {
    return html
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h[1-6]|li|blockquote|section|article|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
      .split(/\n+/)
      .map(normalizeText)
      .filter(Boolean);
  }

  const doc = new DOMParser().parseFromString(html, 'text/html');
  const paragraphs: string[] = [];
  let buffer = '';

  const flush = (asHeading = false) => {
    const clean = normalizeText(buffer);
    buffer = '';
    if (!clean) return;
    paragraphs.push(asHeading ? ensureSentenceEnd(clean) : clean);
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent || '';
      if (value) {
        buffer += value;
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as Element;
    const tag = el.tagName.toLowerCase();

    if (SKIP_TAGS.has(tag)) return;

    if (tag === 'br' || tag === 'hr') {
      flush(false);
      return;
    }

    const isBlock = BLOCK_TAGS.has(tag);
    const isHeading = /^h[1-6]$/.test(tag);

    if (isBlock) {
      flush(false);
    }

    const children = el.childNodes;
    for (let i = 0; i < children.length; i++) {
      walk(children[i]);
    }

    if (isBlock) {
      flush(isHeading);
    } else if (tag === 'a' || tag === 'span' || tag === 'strong' || tag === 'em' || tag === 'b' || tag === 'i') {
      // Ensure adjacent inline elements don't glue words together if whitespace is absent
      if (buffer && !/\s$/.test(buffer)) {
        buffer += ' ';
      }
    }
  };

  walk(doc.body);
  flush(false);

  return paragraphs;
}

export function extractArticleSpeechChunks(
  title: string,
  author: string | undefined,
  content: string,
  excerpt?: string
): string[] {
  const chunks: string[] = [];
  const cleanTitle = normalizeText(title);
  const cleanAuthor = normalizeText(author || '');

  if (cleanTitle) {
    chunks.push(
      cleanAuthor
        ? `${ensureSentenceEnd(cleanTitle)} By ${ensureSentenceEnd(cleanAuthor)}`
        : ensureSentenceEnd(cleanTitle)
    );
  }

  const rawContent = (content || '').trim();
  const paragraphs = rawContent
    ? /<[a-z][\s\S]*>/i.test(rawContent)
      ? extractParagraphsFromHtml(rawContent)
      : rawContent
          .replace(/[#*_`>~]+/g, '')
          .split(/\r?\n+/)
          .map(normalizeText)
          .filter(Boolean)
    : [];

  // Only prepend excerpt if it introduces text not already present at the start of the article body
  const cleanExcerpt = normalizeText(excerpt || '');
  if (cleanExcerpt && paragraphs.length > 0) {
    const bodyHead = paragraphs.join(' ').toLowerCase().slice(0, Math.max(80, cleanExcerpt.length));
    const excerptProbe = cleanExcerpt.toLowerCase().slice(0, 60);
    if (!bodyHead.includes(excerptProbe)) {
      chunks.push(...splitLongText(cleanExcerpt));
    }
  } else if (cleanExcerpt && paragraphs.length === 0) {
    chunks.push(...splitLongText(cleanExcerpt));
  }

  for (const paragraph of paragraphs) {
    chunks.push(...splitLongText(paragraph));
  }

  return chunks;
}

export function countWords(chunks: string[]): { counts: number[]; total: number } {
  const counts = chunks.map((chunk) => chunk.split(/\s+/).filter(Boolean).length);
  const total = counts.reduce((sum, count) => sum + count, 0);
  return { counts, total };
}

export function estimateSpeechSeconds(wordCount: number, rate = 1): number {
  if (wordCount <= 0) return 0;
  const wordsPerSecond = (155 / 60) * Math.max(0.5, rate);
  return wordCount / wordsPerSecond;
}

export function formatAudioDuration(seconds: number): string {
  if (seconds <= 0) return '0s';
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))}s`;
  const totalMins = Math.floor(seconds / 60);
  const remSecs = Math.round(seconds % 60);
  if (remSecs >= 50) return `~${totalMins + 1} min`;
  if (totalMins >= 60) {
    const hours = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `~${hours}h ${mins}m`;
  }
  return `~${totalMins} min`;
}

export function scoreVoice(voice: SpeechSynthesisVoice): number {
  let score = 0;
  const lang = voice.lang.toLowerCase();
  const name = voice.name.toLowerCase();

  if (lang === 'en-us' || lang === 'en-gb') score += 40;
  else if (lang.startsWith('en')) score += 25;

  if (name.includes('natural') || name.includes('enhanced') || name.includes('premium')) score += 30;
  if (name.includes('google')) score += 20;
  if (
    name.includes('samantha') ||
    name.includes('daniel') ||
    name.includes('karen') ||
    name.includes('moira') ||
    name.includes('arthur')
  ) {
    score += 18;
  }
  if (voice.localService) score += 5;
  if (voice.default) score += 3;

  return score;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}
