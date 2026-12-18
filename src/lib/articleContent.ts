export function isRichHtmlContent(content: string): boolean {
  return /<(p|h[1-6]|div|ul|ol|li|blockquote|strong|b|em|i|u|br|hr|span)\b/i.test(content);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function markdownBlocksToHtml(content: string): string {
  const trimmed = content.trim();
  if (!trimmed) return '<p></p>';
  if (isRichHtmlContent(trimmed)) {
    return trimmed;
  }
  const blocks = trimmed.split(/\n{2,}/);
  return blocks
    .map((block) => {
      const clean = block.trim();
      if (!clean) return '';
      if (clean.startsWith('## ')) {
        return `<h2>${escapeHtml(clean.replace(/^##\s+/, ''))}</h2>`;
      }
      if (clean.startsWith('### ')) {
        return `<h3>${escapeHtml(clean.replace(/^###\s+/, ''))}</h3>`;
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
      result.push(doc.createTextNode(child.textContent || ''));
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

    const cleanTag = tag === 'div' ? 'p' : tag;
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
    if (align && ['h1', 'h2', 'h3', 'h4', 'p', 'blockquote', 'li'].includes(cleanTag)) {
      cleanEl.style.textAlign = align;
    }

    if (cleanTag === 'span') {
      const fw = el.style?.fontWeight?.toLowerCase() || '';
      const fs = el.style?.fontStyle?.toLowerCase() || '';
      const td = el.style?.textDecoration?.toLowerCase() || el.style?.textDecorationLine?.toLowerCase() || '';
      if (fw === 'bold' || Number(fw) >= 600) cleanEl.style.fontWeight = 'bold';
      if (fs === 'italic') cleanEl.style.fontStyle = 'italic';
      if (td.includes('underline')) cleanEl.style.textDecoration = 'underline';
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
    if (node instanceof HTMLElement && node.getAttribute('data-word-li') === 'ul') {
      node.removeAttribute('data-word-li');
      if (!activeUl) {
        activeUl = doc.createElement('ul');
        grouped.push(activeUl);
      }
      activeUl.appendChild(node);
    } else {
      activeUl = null;
      grouped.push(node);
    }
  }
  return grouped;
}

export function sanitizePastedHtml(rawHtml: string): string {
  if (typeof DOMParser === 'undefined') {
    return escapeHtml(rawHtml);
  }
  const parsed = new DOMParser().parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const cleanNodes = sanitizeChildNodes(parsed.body, outDoc);
  cleanNodes.forEach((n) => outDoc.body.appendChild(n));
  return outDoc.body.innerHTML;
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
