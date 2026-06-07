import { Node, mergeAttributes, Editor } from '@tiptap/core';
import Suggestion, { SuggestionProps, SuggestionKeyDownProps } from '@tiptap/suggestion';
import { ReactRenderer } from '@tiptap/react';
import tippy, { Instance as TippyInstance } from 'tippy.js';
import { forwardRef, useEffect, useImperativeHandle, useState, createElement } from 'react';

export interface PageLinkItem {
  id: string;
  title: string;
  sectionTitle: string;
  sectionId: string;
  parentTitle?: string; // set only for subpages
}

const PageLinkList = forwardRef<
  { onKeyDown: (p: SuggestionKeyDownProps) => boolean },
  SuggestionProps<PageLinkItem>
>((props, ref) => {
  const [selected, setSelected] = useState(0);
  const items = props.items;

  useImperativeHandle(ref, () => ({
    onKeyDown({ event }: SuggestionKeyDownProps) {
      if (event.key === 'ArrowUp') {
        setSelected((s) => (s + items.length - 1) % Math.max(items.length, 1));
        return true;
      }
      if (event.key === 'ArrowDown') {
        setSelected((s) => (s + 1) % Math.max(items.length, 1));
        return true;
      }
      if (event.key === 'Enter') {
        if (items[selected]) props.command(items[selected]);
        return true;
      }
      return false;
    },
  }));

  useEffect(() => setSelected(0), [items]);

  if (!items.length) {
    return createElement(
      'div',
      { className: 'page-link-dropdown' },
      createElement('div', { className: 'page-link-empty' }, 'No pages found')
    );
  }

  return createElement(
    'div',
    { className: 'page-link-dropdown' },
    ...items.map((item, i) =>
      createElement(
        'button',
        {
          key: item.id,
          className: `page-link-item${i === selected ? ' selected' : ''}`,
          onClick: () => props.command(item),
          onMouseEnter: () => setSelected(i),
        },
        createElement('span', { className: 'page-link-title' }, item.title),
        createElement(
          'span',
          { className: 'page-link-section' },
          item.parentTitle ? `${item.sectionTitle} › ${item.parentTitle}` : item.sectionTitle
        )
      )
    )
  );
});
PageLinkList.displayName = 'PageLinkList';

export function createPageLinkExtension(getPages: () => PageLinkItem[]) {
  return Node.create({
    name: 'pageLink',
    group: 'inline',
    inline: true,
    selectable: false,
    atom: true,

    addAttributes() {
      return {
        id: { default: null },
        title: { default: null },
      };
    },

    parseHTML() {
      return [{ tag: 'span[data-page-link]' }];
    },

    renderHTML({ node, HTMLAttributes }) {
      return [
        'span',
        mergeAttributes(HTMLAttributes, {
          'data-page-link': node.attrs.id,
          class: 'page-link',
        }),
        `[[${node.attrs.title}]]`,
      ];
    },

    addProseMirrorPlugins() {
      const editor = this.editor as Editor;
      return [
        Suggestion<PageLinkItem>({
          editor,
          char: '[[',
          allowSpaces: true,
          items: ({ query }) =>
            getPages()
              .filter((p) => p.title.toLowerCase().includes(query.toLowerCase()))
              .slice(0, 8),
          command: ({ editor: ed, range, props }) => {
            ed.chain()
              .focus()
              .deleteRange(range)
              .insertContentAt(range.from, [
                { type: 'pageLink', attrs: { id: props.id, title: props.title } },
                { type: 'text', text: ' ' },
              ])
              .run();
          },
          render: () => {
            let renderer: ReactRenderer<{ onKeyDown: (p: SuggestionKeyDownProps) => boolean }>;
            let popup: TippyInstance[];

            return {
              onStart(p: SuggestionProps<PageLinkItem>) {
                renderer = new ReactRenderer(PageLinkList, { props: p, editor: p.editor });
                popup = tippy('body', {
                  getReferenceClientRect: p.clientRect as () => DOMRect,
                  appendTo: () => document.body,
                  content: renderer.element,
                  showOnCreate: true,
                  interactive: true,
                  trigger: 'manual',
                  placement: 'bottom-start',
                });
              },
              onUpdate(p: SuggestionProps<PageLinkItem>) {
                renderer.updateProps(p);
                popup[0].setProps({ getReferenceClientRect: p.clientRect as () => DOMRect });
              },
              onKeyDown(p: SuggestionKeyDownProps) {
                if (p.event.key === 'Escape') { popup[0].hide(); return true; }
                return renderer.ref?.onKeyDown(p) ?? false;
              },
              onExit() {
                popup[0].destroy();
                renderer.destroy();
              },
            };
          },
        }),
      ];
    },
  });
}
