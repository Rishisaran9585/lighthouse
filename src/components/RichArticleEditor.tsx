import React, { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Heading1,
  Heading2,
  Heading3,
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
          title="Heading 1"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('formatBlock', 'H1');
          }}
          className={toolBtn}
        >
          <Heading1 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Heading 2"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('formatBlock', 'H2');
          }}
          className={toolBtn}
        >
          <Heading2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          title="Heading 3"
          onMouseDown={(e) => {
            e.preventDefault();
            runCommand('formatBlock', 'H3');
          }}
          className={toolBtn}
        >
          <Heading3 className="w-3.5 h-3.5" />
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

      {/* Word Document Surface */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        onPaste={handlePaste}
        className="min-h-[340px] max-h-[620px] overflow-y-auto px-5 sm:px-7 py-5 text-[15.5px] leading-[1.78] text-[#1C384E] focus:outline-none [&_h1]:font-serif [&_h1]:text-3xl [&_h1]:font-semibold [&_h1]:text-[#163B59] [&_h1]:mt-5 [&_h1]:mb-2.5 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-medium [&_h2]:text-[#163B59] [&_h2]:mt-5 [&_h2]:mb-2 [&_h2]:pb-1 [&_h2]:border-b [&_h2]:border-[#EDE4D3] [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-medium [&_h3]:text-[#163B59] [&_h3]:mt-4 [&_h3]:mb-1.5 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3 [&_li]:mb-1 [&_blockquote]:border-l-4 [&_blockquote]:border-[#B69A62] [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-[#2E4D66] [&_blockquote]:my-3 [&_a]:text-[#163B59] [&_a]:underline [&_hr]:my-5 [&_hr]:border-[#DFD2BA]"
      />

      <div className="px-4 py-2 bg-[#FBF9F4] border-t border-[#EDE4D3] text-[11px] text-[#7A6238]">
        Paste formatted text directly from Microsoft Word, Google Docs, or web articles — headings, alignment, bullets, and numbered points are preserved.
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
      return (
        <h1 key={key} style={alignStyle} className="font-serif font-semibold text-3xl sm:text-4xl text-[#163B59] pt-5 pb-1">
          {children}
        </h1>
      );
    case 'h2':
      return (
        <h2
          key={key}
          style={alignStyle}
          className="font-serif font-medium text-3xl text-[#163B59] pt-6 pb-1 border-b border-[#EDE4D3]"
        >
          {children}
        </h2>
      );
    case 'h3':
    case 'h4':
      return (
        <h3 key={key} style={alignStyle} className="font-serif font-medium text-2xl text-[#163B59] pt-4">
          {children}
        </h3>
      );
    case 'p':
    case 'div':
      return (
        <p key={key} style={alignStyle} className="leading-[1.85]">
          {children}
        </p>
      );
    case 'ul':
      return (
        <ul key={key} className="list-disc pl-6 space-y-1.5">
          {children}
        </ul>
      );
    case 'ol':
      return (
        <ol key={key} className="list-decimal pl-6 space-y-1.5">
          {children}
        </ol>
      );
    case 'li':
      return (
        <li key={key} style={alignStyle} className="leading-[1.75]">
          {children}
        </li>
      );
    case 'blockquote':
      return (
        <blockquote
          key={key}
          style={alignStyle}
          className="border-l-4 border-[#B69A62] pl-5 py-1 italic font-serif text-xl text-[#2E4D66]"
        >
          {children}
        </blockquote>
      );
    case 'strong':
    case 'b':
      return (
        <strong key={key} className="font-semibold text-[#163B59]">
          {children}
        </strong>
      );
    case 'em':
    case 'i':
      return (
        <em key={key} className="italic">
          {children}
        </em>
      );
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
      return <hr key={key} className="border-[#DFD2BA] my-6" />;
    case 'a': {
      const href = (el.getAttribute('href') || '').trim();
      if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
        return (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#163B59] underline underline-offset-4 hover:text-[#7A6238]"
          >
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
    const blocks = content.split('\n\n');
    return (
      <div className="space-y-6 text-[17.5px] leading-[1.85] text-[#1C384E]">
        {blocks.map((block, idx) => {
          if (block.startsWith('## ')) {
            return (
              <h2
                key={idx}
                className="font-serif font-medium text-3xl text-[#163B59] pt-6 pb-1 border-b border-[#EDE4D3]"
              >
                {block.replace(/^##\s+/, '')}
              </h2>
            );
          }
          return (
            <p
              key={idx}
              className={
                idx === 1
                  ? 'first-letter:text-5xl first-letter:font-serif first-letter:font-semibold first-letter:float-left first-letter:mr-3 first-letter:leading-none first-letter:text-[#163B59]'
                  : ''
              }
            >
              {block}
            </p>
          );
        })}
      </div>
    );
  }

  const sanitized = sanitizePastedHtml(content);
  const parsed =
    typeof DOMParser !== 'undefined' ? new DOMParser().parseFromString(sanitized, 'text/html') : null;

  if (!parsed) {
    return <p className="text-[17.5px] leading-[1.85] text-[#1C384E] whitespace-pre-line">{content}</p>;
  }

  return (
    <div className="space-y-4 text-[17.5px] leading-[1.85] text-[#1C384E]">
      {Array.from(parsed.body.childNodes).map((node, idx) => renderSafeNode(node, `node-${idx}`))}
    </div>
  );
}
