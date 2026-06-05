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

  const html = clipboardData.getData('text/html');

  // --- 1. Pure image paste (screenshot, copy-image from Finder/Explorer) ----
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

  // --- 2. HTML paste with base64-embedded images ---------------------------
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

/** Mutates body in-place: removes file:// images, trailing <br>s, leading
 *  empty blocks, consecutive empty blocks, and MSO artefacts. */
function cleanBody(body: HTMLElement, doc: Document, originalHtml: string): void {
  // Remove inaccessible file:// images.
  body.querySelectorAll('img[src^="file://"], img[src^="File://"]').forEach((el) => el.remove());

  // Remove trailing <br> at the end of block elements.
  // Many sources append <br> before </p> / </div>. The block boundary already
  // provides a line break, so keeping these causes double-spacing.
  body.querySelectorAll('p, div, h1, h2, h3, h4, h5, h6').forEach((block) => {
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

  // Remove bare <br> elements that are direct body children.
  // Body-level <br>s are always spacers; ProseMirror converts each to an
  // empty paragraph, producing spurious blank lines.
  Array.from(body.childNodes).forEach((node) => {
    if (node.nodeType === Node.ELEMENT_NODE && (node as Element).tagName === 'BR') {
      body.removeChild(node);
    }
  });

  // Strip all leading empty block elements (blank lines before the first
  // real content — almost always a source artefact, not intentional).
  let first: Element | null = body.firstElementChild;
  while (first && isEmptyNode(first)) {
    const next = first.nextElementSibling;
    first.remove();
    first = next;
  }

  // Collapse runs of consecutive empty block children into a single one.
  // Sources often emit 2–3 spacer paragraphs between sections; we keep at
  // most one so the result reads like a single blank line.
  let prevEmpty = false;
  Array.from(body.children).forEach((el) => {
    const empty = isEmptyNode(el);
    if (empty && prevEmpty) el.remove();
    prevEmpty = empty;
  });

  // MSO list conversion (Word, OneNote).
  if (/class="?Mso|mso-list|urn:schemas-microsoft-com|<o:p/i.test(originalHtml)) {
    convertMsoLists(body, doc);
    body
      .querySelectorAll('[style*="mso-list:Ignore"], [style*="mso-list: Ignore"]')
      .forEach((el) => el.remove());
    body.querySelectorAll('o\\:p').forEach((el) => {
      if (isEmptyNode(el)) el.remove();
    });
  }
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
