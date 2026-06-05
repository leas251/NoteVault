import { TableCell } from '@tiptap/extension-table-cell';
import { TableHeader } from '@tiptap/extension-table-header';

const verticalAlignAttr = {
  verticalAlign: {
    default: null as string | null,
    renderHTML: (attrs: Record<string, unknown>) =>
      attrs.verticalAlign ? { style: `vertical-align: ${attrs.verticalAlign as string}` } : {},
    parseHTML: (el: HTMLElement) => el.style.verticalAlign || null,
  },
};

export const CustomTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...verticalAlignAttr };
  },
});

export const CustomTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...verticalAlignAttr };
  },
});
