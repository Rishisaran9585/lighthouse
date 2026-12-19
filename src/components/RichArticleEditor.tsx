import React, { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading2,
  Italic,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  RemoveFormatting,
  Underline,
} from 'lucide-react';
import {
  isRichHtmlContent,
  markdownBlocksToHtml,
  normalizeArticleHtml,
  plainTextToHtml,
  sanitizePastedHtml,
} from '../lib/articleContent';

interface RichArticleEditorProps {
  value: string;
  onChange: (nextHtml: string) => void;
}

export function RichArticleEditor({ value, onChange }: RichArticleEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const lastEmittedRef = useRef<string>('');

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === lastEmittedRef.current) return;
    const html = markdownBlocksToHtml(value);
    if (el.innerHTML !== html) {
      el.innerHTML = html;
    }
    lastEmittedRef.current = value;
  }, [value]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML;
    lastEmittedRef.current = html;
    onChange(html);
  };

  const runCommand = (command: string, commandValue?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    document.execCommand(command, false, commandValue);
    emitChange();
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const htmlData = e.clipboardData.getData('text/html');
    const plainData = e.clipboardData.getData('text/plain');
    if (!htmlData && !plainData) return;

    e.preventDefault();
    const el = editorRef.current;
    if (!el) return;
    el.focus();

    const cleanHtml = htmlData ? sanitizePastedHtml(htmlData) : plainTextToHtml(plainData);
    document.execCommand('insertHTML', false, cleanHtml);
    emitChange();
  };

  const toolBtn =
    'inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-[#163B59] hover:bg-[#E9E0CE] border border-transparent hover:border-[#D8C19B] transition-colors cursor-pointer';

  return (
    <div className="rounded-xl border border-[#D8C19B] bg-white overflow-hidden shadow-xs">
      {/* Word-Style Formatting Toolbar */}
      <div className="flex flex-wrap items-center gap-1 px-3 py-2 bg-[#FBF9F4] border-b border-[#DFD2BA]">
        <button
          type="button"
          title="Normal Paragraph"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('formatBlock', 'P');
          }}
          className={toolBtn}
        >
          <Pilcrow className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Normal</span>
        </button>
        <button
          type="button"
          title="Section Heading"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('formatBlock', 'H2');
          }}
          className={toolBtn}
        >
          <Heading2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Heading</span>
        </button>

        <span className="w-px h-5 bg-[#DFD2BA] mx-1" aria-hidden="true" />

        <button
          type="button"
          title="Bold"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('bold');
          }}
          className={toolBtn}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Italic"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('italic');
          }}
          className={toolBtn}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Underline"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('underline');
          }}
          className={toolBtn}
        >
          <Underline className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-[#DFD2BA] mx-1" aria-hidden="true" />

        <button
          type="button"
          title="Align Left"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('justifyLeft');
          }}
          className={toolBtn}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Align Center"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('justifyCenter');
          }}
          className={toolBtn}
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Align Right"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('justifyRight');
          }}
          className={toolBtn}
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>

        <span className="w-px h-5 bg-[#DFD2BA] mx-1" aria-hidden="true" />

        <button
          type="button"
          title="Bullet List"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('insertUnorderedList');
          }}
          className={toolBtn}
        >
          <List className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Bullets</span>
        </button>
        <button
          type="button"
          title="Numbered Points"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('insertOrderedList');
          }}
          className={toolBtn}
        >
          <ListOrdered className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Points</span>
        </button>
        <button
          type="button"
          title="Blockquote"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('formatBlock', 'BLOCKQUOTE');
          }}
          className={toolBtn}
        >
          <Quote className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Insert Divider"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('insertHorizontalRule');
          }}
          className={toolBtn}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Clear Formatting"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('removeFormat');
          }}
          className={toolBtn}
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Standardized Editorial Document Surface */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        onPaste={handlePaste}
        className="lk-article-body min-h-[340px] max-h-[620px] overflow-y-auto px-5 sm:px-7 py-5 focus:outline-none"
      />

      <div className="px-4 py-2 bg-[#FBF9F4] border-t border-[#EDE4D3] text-[11px] text-[#7A6238]">
        Paste text from Word, Google Docs, or the web — font, heading size, and paragraph spacing are automatically standardized to match all published articles.
      </div>
    </div>
  );
}

// Safe JSX Renderer (no raw dangerouslySetInnerHTML) for both live Reader & Admin Preview
function renderSafeNode(node: Node, key: React.Key): React.ReactNode {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((child, idx) => renderSafeNode(child, `${key}-${idx}`));

  const textAlign = el.style?.textAlign as React.CSSProperties['textAlign'] | undefined;
  const alignStyle: React.CSSProperties | undefined =
    textAlign && ['left', 'center', 'right', 'justify'].includes(textAlign)
      ? { textAlign }
      : undefined;

  switch (tag) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return (
        <h2 key={key} style={alignStyle}>
          {children}
        </h2>
      );
    case 'p':
    case 'div':
      return (
        <p key={key} style={alignStyle}>
          {children}
        </p>
      );
    case 'ul':
      return <ul key={key}>{children}</ul>;
    case 'ol':
      return <ol key={key}>{children}</ol>;
    case 'li':
      return (
        <li key={key} style={alignStyle}>
          {children}
        </li>
      );
    case 'blockquote':
      return (
        <blockquote key={key} style={alignStyle}>
          {children}
        </blockquote>
      );
    case 'strong':
    case 'b':
      return <strong key={key}>{children}</strong>;
    case 'em':
    case 'i':
      return <em key={key}>{children}</em>;
    case 'u':
      return (
        <u key={key} className="underline underline-offset-2">
          {children}
        </u>
      );
    case 's':
      return <s key={key}>{children}</s>;
    case 'br':
      return <br key={key} />;
    case 'hr':
      return <hr key={key} />;
    case 'a': {
      const href = (el.getAttribute('href') || '').trim();
      if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
        return (
          <a key={key} href={href} target="_blank" rel="noopener noreferrer">
            {children}
          </a>
        );
      }
      return <span key={key}>{children}</span>;
    }
    case 'span': {
      const spanStyle: React.CSSProperties = {};
      if (el.style?.fontWeight === 'bold' || Number(el.style?.fontWeight) >= 600) {
        spanStyle.fontWeight = 600;
      }
      if (el.style?.fontStyle === 'italic') spanStyle.fontStyle = 'italic';
      if (el.style?.textDecoration?.includes('underline')) spanStyle.textDecoration = 'underline';
      return (
        <span key={key} style={spanStyle}>
          {children}
        </span>
      );
    }
    default:
      return <React.Fragment key={key}>{children}</React.Fragment>;
  }
}

export function RichArticleContent({ content }: { content: string }) {
  if (!content) return null;

  if (!isRichHtmlContent(content)) {
    const blocks = content
      .replace(/\r\n/g, '\n')
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);
    return (
      <div className="lk-article-body">
        {blocks.map((block, idx) => {
          if (block.startsWith('## ') || block.startsWith('### ') || block.startsWith('# ')) {
            return <h2 key={idx}>{block.replace(/^#{1,6}\s+/, '')}</h2>;
          }
          return <p key={idx}>{block}</p>;
        })}
      </div>
    );
  }

  const normalized = normalizeArticleHtml(content);
  const parsed =
    typeof DOMParser !== 'undefined' ? new DOMParser().parseFromString(normalized, 'text/html') : null;

  if (!parsed) {
    return (
      <div className="lk-article-body">
        <p className="whitespace-pre-line">{content}</p>
      </div>
    );
  }

  const nodes = Array.from(parsed.body.childNodes).filter(
    (node) => !(node.nodeType === Node.TEXT_NODE && !node.textContent?.trim())
  );

  return (
    <div className="lk-article-body">
      {nodes.map((node, idx) => renderSafeNode(node, `node-${idx}`))}
    </div>
  );
}
