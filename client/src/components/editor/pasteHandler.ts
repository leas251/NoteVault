import { uploadImage } from '../../api/client';
import type { Editor } from '@tiptap/react';

/**
 * Custom TipTap paste handler.
 *
 * Fixes OneNote / Office paste problems:
 *  1. Pure-image paste (screenshot, copy-image from Finder) → uploaded to server.
 *  2. Rich paste containing images — browsers add an image/png "thumbnail"
 *     alongside the HTML; we now ignore it and use the HTML path instead so
 *     text + images are preserved correctly.
 *  3. Base64-embedded images in HTML (data: src) → uploaded to server, src replaced.
 *  4. Spacer paragraphs → stripped.
 *  5. MSO lists (Word/OneNote) → converted to <ul>/<li>.
 *  6. file:// images → removed (inaccessible in browser context).
 */
export function handleEditorPaste(event: ClipboardEvent, editor: Editor): boolean {
  const { clipboardData } = event;
  if (!clipboardData) return false;

  // --- 1. YouTube URL → thumbnail with play button -------------------------
  const plainText = clipboardData.getData('text/plain').trim();
  const ytId = extractYouTubeId(plainText);
  if (ytId) {
    event.preventDefault();
    const watchUrl = `https://www.youtube.com/watch?v=${ytId}`;
    editor.commands.insertContent([
      {
        type: 'image',
        attrs: {
          src: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
          alt: 'YouTube video',
          href: watchUrl,
          sizePreset: '50',
        },
      },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            marks: [{ type: 'link', attrs: { href: watchUrl, target: '_blank' } }],
            text: watchUrl,
          },
        ],
      },
    ]);
    return true;
  }

  const html = clipboardData.getData('text/html');

  // --- 3. Pure image paste (screenshot, copy-image from Finder/Explorer) ----
  // Only enter this path when there is NO HTML. Browsers always attach an
  // image/png thumbnail alongside rich HTML copies, so checking image items
  // before HTML would swallow the whole rich paste as a single image.
  if (!html) {
    const imageFiles = Array.from(clipboardData.items)
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => f !== null);

    if (imageFiles.length > 0) {
      event.preventDefault();
      for (const file of imageFiles) {
        void uploadImage(file)
          .then((url) => {
            editor.commands.insertContent({ type: 'image', attrs: { src: url } });
          })
          .catch((err: unknown) => console.error('Image upload failed:', err));
      }
      return true;
    }

    return false;
  }

  // --- 4. HTML paste with base64-embedded images ---------------------------
  // Upload each data: image to the server, replace the src, then insert.
  if (/<img[^>]+src="data:image\//i.test(html)) {
    event.preventDefault();
    void uploadBase64ImagesAndInsert(html, editor);
    return true;
  }

  // --- 3. Plain HTML paste (MSO / spacer cleanup only) ---------------------
  const cleaned = cleanPastedHtml(html);
  if (cleaned === null) return false; // nothing to fix — let TipTap handle normally

  event.preventDefault();
  editor.commands.insertContent(cleaned);
  return true;
}

// ─── YouTube helpers ──────────────────────────────────────────────────────────

/**
 * Returns the 11-character YouTube video ID if `text` is a bare YouTube URL,
 * or null for anything else (multi-word text, non-YouTube URLs, etc.).
 */
function extractYouTubeId(text: string): string | null {
  if (!text.startsWith('http') || /\s/.test(text)) return null;
  try {
    const url = new URL(text);
    if (url.hostname === 'youtu.be') {
      const id = url.pathname.slice(1, 12);
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (url.hostname.endsWith('youtube.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const m = url.pathname.match(/\/(?:embed|shorts|live)\/([A-Za-z0-9_-]{11})/);
      if (m) return m[1];
    }
  } catch { /* invalid URL */ }
  return null;
}

// ─── Base64 image uploader ────────────────────────────────────────────────────

async function uploadBase64ImagesAndInsert(html: string, editor: Editor): Promise<void> {
  const doc = new window.DOMParser().parseFromString(html, 'text/html');
  const body = doc.body;

  const imgs = Array.from(body.querySelectorAll<HTMLImageElement>('img[src^="data:image/"]'));
  await Promise.all(
    imgs.map(async (img) => {
      const src = img.getAttribute('src') ?? '';
      try {
        const url = await uploadImage(dataUrlToFile(src));
        img.setAttribute('src', url);
      } catch (err: unknown) {
        console.error('Base64 image upload failed:', err);
        img.remove();
      }
    })
  );

  cleanBody(body, doc, html);
  editor.commands.insertContent(body.innerHTML);
}

function dataUrlToFile(dataUrl: string): File {
  const [header, base64] = dataUrl.split(',');
  const mime = header.match(/data:([^;]+)/)?.[1] ?? 'image/png';
  const ext  = mime.split('/')[1] ?? 'png';
  const bytes = atob(base64);
  const arr   = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) arr[i] = bytes.charCodeAt(i);
  return new File([arr], `pasted.${ext}`, { type: mime });
}

// ─── HTML cleanup helpers ─────────────────────────────────────────────────────

/**
 * Visually empty = no printable text and no images.
 * String.trim() misses U+00A0 (&nbsp;) so we check charCodes directly.
 */
function isEmptyNode(el: Element): boolean {
  if (el.querySelector('img')) return false;
  const text = el.textContent ?? '';
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code > 32 && code !== 160) return false;
  }
  return true;
}

/** Mutates body in-place. */
function cleanBody(body: HTMLElement, doc: Document, originalHtml: string): void {
  // 1. Remove inaccessible file:// images.
  body.querySelectorAll('img[src^="file://"], img[src^="File://"]').forEach((el) => el.remove());

  // 2. MSO cleanup runs FIRST — critical ordering.
  //    <p><o:p>&nbsp;</o:p></p> must have its <o:p> stripped before we check
  //    whether the <p> is empty; otherwise it looks non-empty and survives.
  if (/class="?Mso|mso-list|urn:schemas-microsoft-com|<o:p/i.test(originalHtml)) {
    convertMsoLists(body, doc);
    body
      .querySelectorAll('[style*="mso-list:Ignore"], [style*="mso-list: Ignore"]')
      .forEach((el) => el.remove());
    // Remove all Office namespace elements (o:p, w:*, v:*, etc.)
    body.querySelectorAll('o\\:p, w\\:sdt, w\\:sdtContent, v\\:group, v\\:shape')
      .forEach((el) => el.remove());
  }

  // 3. Flatten <div> wrappers — process deepest first so nested divs unwrap cleanly.
  //    OneNote wraps all content in one or more <div> containers (e.g. WordSection1).
  //    Leaving them in causes TipTap to treat each <div> as an extra block level,
  //    which inserts additional line breaks. Skip divs inside <table> to preserve
  //    table cell structure.
  Array.from(body.querySelectorAll('div')).reverse().forEach((div) => {
    if (div.closest('table')) return;
    const parent = div.parentNode;
    if (!parent) return;
    while (div.firstChild) parent.insertBefore(div.firstChild, div);
    parent.removeChild(div);
  });

  // 4. Remove trailing <br> at the end of block elements.
  //    Many sources append <br> before </p>. The block boundary already provides
  //    a line break, so keeping these causes double-spacing.
  body.querySelectorAll('p, h1, h2, h3, h4, h5, h6').forEach((block) => {
    let node: ChildNode | null = block.lastChild;
    while (node) {
      if (node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) {
        node = node.previousSibling;
        continue;
      }
      if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'BR') {
        const rem = node;
        node = node.previousSibling;
        rem.parentNode?.removeChild(rem);
        continue;
      }
      break;
    }
  });

  // 5. Remove <br> elements that sit between block-level siblings.
  //    OneNote and Word insert bare <br> separators between paragraphs; after
  //    div-flattening these surface at various levels. A <br> adjacent to a
  //    block element is redundant — the block boundary already creates a break.
  body.querySelectorAll('br').forEach((br) => {
    const prev = br.previousElementSibling;
    const next = br.nextElementSibling;
    if (isBlockTag(prev) || isBlockTag(next)) br.remove();
  });

  // 6. Recursively strip all empty block elements.
  stripEmptyBlocks(body);
}

const BLOCK_TAGS = new Set([
  'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'UL', 'OL', 'LI', 'BLOCKQUOTE', 'TABLE', 'PRE',
]);

function isBlockTag(el: Element | null): boolean {
  return el !== null && BLOCK_TAGS.has(el.tagName);
}

/**
 * Removes all empty block elements, recursively applying the same cleanup
 * inside block containers (blockquote, li, td, th).
 *
 * OneNote/Word use spacer paragraphs (<p>&nbsp;</p>) to create visual spacing
 * that works in their tight-margin layout. In TipTap every paragraph already
 * has margin-bottom, so those spacers produce a double-gap. Stripping them all
 * gives the cleanest result — users can add spacing in the editor as needed.
 */
function stripEmptyBlocks(parent: Element): void {
  // Recurse into non-empty block containers first so inner content is clean.
  Array.from(parent.children).forEach((el) => {
    if (!isEmptyNode(el) && ['BLOCKQUOTE', 'LI', 'TD', 'TH'].includes(el.tagName)) {
      stripEmptyBlocks(el);
    }
  });

  // Remove every empty child element at this level.
  Array.from(parent.children).forEach((el) => {
    if (isEmptyNode(el)) el.remove();
  });
}

/**
 * Always cleans pasted HTML rather than guessing whether cleanup is needed.
 * Returns null only for ProseMirror-originated content (identified by the
 * data-pm-slice marker) so that TipTap→TipTap copy-paste keeps full fidelity.
 */
function cleanPastedHtml(html: string): string | null {
  if (/data-pm-slice/.test(html)) return null;

  const doc = new window.DOMParser().parseFromString(html, 'text/html');
  cleanBody(doc.body, doc, html);
  return doc.body.innerHTML;
}

/**
 * Converts MSO paragraph-based lists to proper <ul>/<li> or <ol>/<li>.
 *
 * Word/OneNote represent lists as consecutive <p class="MsoListParagraph">
 * with style="mso-list:l0 level1 lfo1" rather than <ul>/<li>. Each paragraph
 * also has a hidden <span style="mso-list:Ignore"> with the bullet glyph,
 * stripped separately after this function runs.
 */
function convertMsoLists(body: HTMLElement, doc: Document): void {
  const items = Array.from(
    body.querySelectorAll('[class*="MsoList"], [style*="mso-list:l"], [style*="mso-list: l"]')
  );
  if (items.length === 0) return;

  const startsNewGroup = new Set<Element>();
  for (let i = 0; i < items.length; i++) {
    if (i === 0 || items[i - 1].nextElementSibling !== items[i]) {
      startsNewGroup.add(items[i]);
    }
  }

  let currentList: HTMLElement | null = null;

  for (const el of items) {
    if (startsNewGroup.has(el) || !currentList) {
      const isOrdered = /^\s*\d+[.)]\s/.test(el.textContent ?? '');
      currentList = doc.createElement(isOrdered ? 'ol' : 'ul');
      el.parentElement?.insertBefore(currentList, el);
    }
    const li = doc.createElement('li');
    li.innerHTML = el.innerHTML
      .replace(/<span[^>]*mso-list:\s*Ignore[^>]*>[\s\S]*?<\/span>/gi, '')
      .trim();
    currentList.appendChild(li);
    el.parentElement?.removeChild(el);
  }
}
