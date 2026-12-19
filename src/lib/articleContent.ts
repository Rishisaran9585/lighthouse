export function isRichHtmlContent(content: string): boolean {
  return /<(p|h[1-6]|div|ul|ol|li|blockquote|strong|b|em|i|u|br|hr|span|font|section|article|a)\b/i.test(content);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const INVISIBLE_CHARS_RE = /[\u00A0\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g;

function isBlankText(text: string | null | undefined): boolean {
  return !(text || '').replace(INVISIBLE_CHARS_RE, ' ').trim();
}

function normalizeInlineText(text: string): string {
  return text
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF\u00AD]/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/[ \t]+/g, ' ');
}

export function markdownBlocksToHtml(content: string): string {
  const trimmed = content.trim();
  if (!trimmed) return '<p></p>';
  if (isRichHtmlContent(trimmed)) {
    return sanitizePastedHtml(trimmed);
  }
  const blocks = trimmed.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const clean = block.trim();
      if (!clean) return '';
      if (/^#{1,6}\s+/.test(clean)) {
        return `<h2>${escapeHtml(clean.replace(/^#{1,6}\s+/, ''))}</h2>`;
      }
      const lines = clean.split('\n').map((l) => escapeHtml(l));
      return `<p>${lines.join('<br>')}</p>`;
    })
    .filter(Boolean)
    .join('');
}

export function extractPlainTextFromContent(content: string): string {
  if (!content) return '';
  if (!isRichHtmlContent(content)) {
    return content.replace(/^#+\s+/gm, '').replace(/\s+/g, ' ').trim();
  }
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(content, 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  return content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function extractSubheadingsFromContent(content: string): string[] {
  if (!content) return [];
  if (!isRichHtmlContent(content)) {
    return content
      .split('\n')
      .filter((l) => l.startsWith('## ') || l.startsWith('### '))
      .map((l) => l.replace(/^#{2,3}\s+/, '').trim())
      .filter(Boolean)
      .slice(0, 25);
  }
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(content, 'text/html');
    const headings = Array.from(doc.body.querySelectorAll('h1, h2, h3'))
      .map((el) => (el.textContent || '').trim())
      .filter(Boolean);
    return headings.slice(0, 25);
  }
  return [];
}

const ALLOWED_TAGS = new Set([
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'div',
  'br',
  'ul',
  'ol',
  'li',
  'blockquote',
  'strong',
  'b',
  'em',
  'i',
  'u',
  's',
  'span',
  'a',
  'hr',
]);

const SKIP_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'meta',
  'link',
  'title',
  'head',
  'xml',
  'svg',
  'noscript',
]);

function extractSafeTextAlign(el: HTMLElement): string | null {
  const inlineAlign = el.style?.textAlign?.toLowerCase() || '';
  const attrAlign = (el.getAttribute('align') || '').toLowerCase();
  const candidate = inlineAlign || attrAlign;
  if (candidate === 'center' || candidate === 'right' || candidate === 'left' || candidate === 'justify') {
    return candidate;
  }
  return null;
}

function isWordBulletClass(el: HTMLElement): boolean {
  const cls = (el.getAttribute('class') || '').toLowerCase();
  const styleAttr = (el.getAttribute('style') || '').toLowerCase();
  return cls.includes('msolistparagraph') || styleAttr.includes('mso-list:');
}

function sanitizeChildNodes(parent: Node, doc: Document): Node[] {
  const result: Node[] = [];
  parent.childNodes.forEach((child) => {
    if (child.nodeType === Node.TEXT_NODE) {
      const cleanedText = normalizeInlineText(child.textContent || '');
      if (cleanedText) {
        result.push(doc.createTextNode(cleanedText));
      }
      return;
    }
    if (child.nodeType !== Node.ELEMENT_NODE) {
      return;
    }

    const el = child as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (SKIP_TAGS.has(tag)) {
      return;
    }

    // Remove MS Office list bullet prefix spans (`mso-list:Ignore`)
    const styleLower = (el.getAttribute('style') || '').toLowerCase();
    if (styleLower.includes('mso-list:ignore')) {
      return;
    }

    // Convert Word MsoListParagraph paragraphs into clean list items
    if (tag === 'p' && isWordBulletClass(el)) {
      const li = doc.createElement('li');
      const align = extractSafeTextAlign(el);
      if (align) li.style.textAlign = align;
      sanitizeChildNodes(el, doc).forEach((n) => li.appendChild(n));
      li.setAttribute('data-word-li', 'ul');
      result.push(li);
      return;
    }

    if (!ALLOWED_TAGS.has(tag)) {
      sanitizeChildNodes(el, doc).forEach((n) => result.push(n));
      return;
    }

    // Standardize all section headings (h1-h6) to h2 and div wrappers to p
    const cleanTag = /^h[1-6]$/.test(tag) ? 'h2' : tag === 'div' ? 'p' : tag;
    const cleanEl = doc.createElement(cleanTag);

    if (cleanTag === 'a') {
      const href = (el.getAttribute('href') || '').trim();
      if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
        cleanEl.setAttribute('href', href);
        cleanEl.setAttribute('target', '_blank');
        cleanEl.setAttribute('rel', 'noopener noreferrer');
      }
    }

    const align = extractSafeTextAlign(el);
    if (align && ['h2', 'p', 'blockquote', 'li'].includes(cleanTag)) {
      cleanEl.style.textAlign = align;
    }

    // Always unwrap span wrappers so zero pasted font, weight, italic, or color styles survive
    if (cleanTag === 'span') {
      sanitizeChildNodes(el, doc).forEach((n) => result.push(n));
      return;
    }

    if (cleanTag !== 'br' && cleanTag !== 'hr') {
      sanitizeChildNodes(el, doc).forEach((n) => cleanEl.appendChild(n));
    }

    result.push(cleanEl);
  });

  // Group consecutive Word list items (`data-word-li="ul"`) inside a <ul>
  const grouped: Node[] = [];
  let activeUl: HTMLUListElement | null = null;
  for (const node of result) {
    if (
      node.nodeType === Node.ELEMENT_NODE &&
      (node as HTMLElement).getAttribute('data-word-li') === 'ul'
    ) {
      const liEl = node as HTMLElement;
      liEl.removeAttribute('data-word-li');
      if (!activeUl) {
        activeUl = doc.createElement('ul');
        grouped.push(activeUl);
      }
      activeUl.appendChild(liEl);
    } else {
      activeUl = null;
      grouped.push(node);
    }
  }
  return grouped;
}

function isEffectivelyEmptyNode(node: Node): boolean {
  if (node.nodeType === Node.TEXT_NODE) {
    return isBlankText(node.textContent);
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return true;
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'hr') return false;
  if (tag === 'br') return true;
  return Array.from(el.childNodes).every(isEffectivelyEmptyNode);
}

function trimEdgeBreaks(el: HTMLElement): void {
  while (el.firstChild) {
    const first = el.firstChild;
    if (isEffectivelyEmptyNode(first)) {
      el.removeChild(first);
    } else {
      break;
    }
  }
  while (el.lastChild) {
    const last = el.lastChild;
    if (isEffectivelyEmptyNode(last)) {
      el.removeChild(last);
    } else {
      break;
    }
  }
}

function splitParagraphOnDoubleBreaks(pEl: HTMLElement, doc: Document): HTMLElement[] {
  const groups: Node[][] = [[]];
  let brRun = 0;

  Array.from(pEl.childNodes).forEach((child) => {
    const isBr =
      child.nodeType === Node.ELEMENT_NODE && (child as HTMLElement).tagName.toLowerCase() === 'br';
    if (isBr) {
      brRun += 1;
      if (brRun >= 2) {
        if (groups[groups.length - 1].length > 0) {
          groups.push([]);
        }
        return;
      }
      groups[groups.length - 1].push(child);
      return;
    }
    if (child.nodeType === Node.TEXT_NODE && isBlankText(child.textContent) && brRun > 0) {
      return;
    }
    brRun = 0;
    groups[groups.length - 1].push(child);
  });

  const align = pEl.style?.textAlign || '';
  const paragraphs: HTMLElement[] = [];
  for (const nodes of groups) {
    const nextP = doc.createElement('p');
    if (align) nextP.style.textAlign = align;
    nodes.forEach((n) => nextP.appendChild(n));
    trimEdgeBreaks(nextP);
    if (!isEffectivelyEmptyNode(nextP)) {
      paragraphs.push(nextP);
    }
  }
  return paragraphs;
}

function normalizeBlockChildren(root: HTMLElement, doc: Document): Node[] {
  const out: Node[] = [];
  let inlineBuffer: Node[] = [];

  const flushInlineBuffer = () => {
    if (inlineBuffer.length === 0) return;
    const p = doc.createElement('p');
    inlineBuffer.forEach((n) => p.appendChild(n));
    inlineBuffer = [];
    trimEdgeBreaks(p);
    if (!isEffectivelyEmptyNode(p)) {
      out.push(...splitParagraphOnDoubleBreaks(p, doc));
    }
  };

  Array.from(root.childNodes).forEach((node) => {
    if (node.nodeType !== Node.ELEMENT_NODE) {
      if (!isEffectivelyEmptyNode(node)) {
        inlineBuffer.push(node);
      }
      return;
    }
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const isBlock = ['p', 'h2', 'ul', 'ol', 'blockquote', 'hr'].includes(tag);

    if (!isBlock) {
      if (tag === 'br') {
        if (inlineBuffer.length > 0) inlineBuffer.push(el);
      } else {
        inlineBuffer.push(el);
      }
      return;
    }

    flushInlineBuffer();

    if (tag === 'p') {
      // Unwrap nested block elements inside a <p> if Word/Docs pasted nested wrappers
      const hasNestedBlock = Array.from(el.children).some((c) =>
        ['p', 'h2', 'ul', 'ol', 'blockquote', 'hr'].includes(c.tagName.toLowerCase())
      );
      if (hasNestedBlock) {
        out.push(...normalizeBlockChildren(el, doc));
      } else {
        trimEdgeBreaks(el);
        if (!isEffectivelyEmptyNode(el)) {
          const splitParas = splitParagraphOnDoubleBreaks(el, doc);
          for (const para of splitParas) {
            // If a single formatting wrapper (e.g. <em>, <i>, <strong>, <b>) wraps the entire paragraph, unwrap it
            while (
              para.childNodes.length === 1 &&
              para.firstChild?.nodeType === Node.ELEMENT_NODE &&
              ['em', 'i', 'strong', 'b', 'u', 's', 'span'].includes(
                (para.firstChild as HTMLElement).tagName.toLowerCase()
              )
            ) {
              const wrapper = para.firstChild as HTMLElement;
              const frag = doc.createDocumentFragment();
              while (wrapper.firstChild) frag.appendChild(wrapper.firstChild);
              wrapper.replaceWith(frag);
            }
            out.push(para);
          }
        }
      }
      return;
    }

    if (tag === 'h2' || tag === 'blockquote') {
      trimEdgeBreaks(el);
      if (!isEffectivelyEmptyNode(el)) {
        // Unwrap unnecessary <p> inside <h2> or <blockquote> to prevent double gaps
        Array.from(el.querySelectorAll('p')).forEach((innerP) => {
          const frag = doc.createDocumentFragment();
          while (innerP.firstChild) frag.appendChild(innerP.firstChild);
          if (innerP.nextSibling) frag.appendChild(doc.createElement('br'));
          innerP.replaceWith(frag);
        });
        if (tag === 'h2') {
          // Ensure every section heading renders in the exact same weight, color, and upright style
          Array.from(el.querySelectorAll('strong, b, em, i, u, s, span')).forEach((fmt) => {
            const frag = doc.createDocumentFragment();
            while (fmt.firstChild) frag.appendChild(fmt.firstChild);
            fmt.replaceWith(frag);
          });
        }
        trimEdgeBreaks(el);
        if (!isEffectivelyEmptyNode(el)) {
          out.push(el);
        }
      }
      return;
    }

    if (tag === 'ul' || tag === 'ol') {
      Array.from(el.children).forEach((child) => {
        if (child.tagName.toLowerCase() !== 'li') {
          child.remove();
          return;
        }
        const li = child as HTMLElement;
        Array.from(li.querySelectorAll('p')).forEach((innerP) => {
          const frag = doc.createDocumentFragment();
          while (innerP.firstChild) frag.appendChild(innerP.firstChild);
          innerP.replaceWith(frag);
        });
        trimEdgeBreaks(li);
        if (isEffectivelyEmptyNode(li)) {
          li.remove();
        }
      });
      if (el.children.length > 0) {
        out.push(el);
      }
      return;
    }

    if (tag === 'hr') {
      const prev = out[out.length - 1];
      if (
        prev &&
        !(
          prev.nodeType === Node.ELEMENT_NODE &&
          (prev as HTMLElement).tagName.toLowerCase() === 'hr'
        )
      ) {
        out.push(el);
      }
    }
  });

  flushInlineBuffer();

  while (out.length > 0) {
    const last = out[out.length - 1];
    if (
      last.nodeType === Node.ELEMENT_NODE &&
      (last as HTMLElement).tagName.toLowerCase() === 'hr'
    ) {
      out.pop();
    } else {
      break;
    }
  }

  return out;
}

export function sanitizePastedHtml(rawHtml: string): string {
  if (typeof DOMParser === 'undefined') {
    return escapeHtml(rawHtml);
  }
  const parsed = new DOMParser().parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const cleanNodes = sanitizeChildNodes(parsed.body, outDoc);
  cleanNodes.forEach((n) => outDoc.body.appendChild(n));

  const normalizedDoc = document.implementation.createHTMLDocument('');
  const normalizedBlocks = normalizeBlockChildren(outDoc.body, normalizedDoc);
  normalizedBlocks.forEach((n) => normalizedDoc.body.appendChild(n));
  return normalizedDoc.body.innerHTML;
}

export function normalizeArticleHtml(rawContent: string): string {
  const html = markdownBlocksToHtml(rawContent);
  return sanitizePastedHtml(html);
}

export function plainTextToHtml(plainText: string): string {
  const normalized = plainText.replace(/\r\n/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const lines = block.split('\n');
      const isBulletBlock = lines.every((l) => /^\s*([•\-*·])\s+/.test(l) || !l.trim());
      if (isBulletBlock && lines.some((l) => l.trim())) {
        const items = lines
          .filter((l) => l.trim())
          .map((l) => `<li>${escapeHtml(l.replace(/^\s*([•\-*·])\s+/, ''))}</li>`)
          .join('');
        return `<ul>${items}</ul>`;
      }
      const isNumberedBlock = lines.every((l) => /^\s*\d+[.)]\s+/.test(l) || !l.trim());
      if (isNumberedBlock && lines.some((l) => l.trim())) {
        const items = lines
          .filter((l) => l.trim())
          .map((l) => `<li>${escapeHtml(l.replace(/^\s*\d+[.)]\s+/, ''))}</li>`)
          .join('');
        return `<ol>${items}</ol>`;
      }
      return `<p>${lines.map((l) => escapeHtml(l)).join('<br>')}</p>`;
    })
    .join('');
}
