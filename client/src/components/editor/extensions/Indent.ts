import { Extension } from '@tiptap/core';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    indent: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
    };
  }
}

const INDENT_TYPES = ['paragraph', 'heading'];
const INDENT_STEP = 24; // px per level
const MAX_INDENT = 8;

export const Indent = Extension.create({
  name: 'indent',
  // Lower priority than the default (100) so ListItem/TaskItem Tab handlers
  // run first and return true when inside a list, preventing us from running.
  priority: 50,

  addGlobalAttributes() {
    return [
      {
        types: INDENT_TYPES,
        attributes: {
          indent: {
            default: 0,
            renderHTML(attrs) {
              if (!attrs.indent) return {};
              return { style: `margin-left: ${(attrs.indent as number) * INDENT_STEP}px` };
            },
            parseHTML(element) {
              const ml = element.style.marginLeft;
              if (!ml) return 0;
              return Math.round(parseInt(ml) / INDENT_STEP) || 0;
            },
          },
        },
      },
    ];
  },

  addCommands() {
    return {
      indent:
        () =>
        ({ tr, state, dispatch }) => {
          const { from, to } = state.selection;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (INDENT_TYPES.includes(node.type.name)) {
              const next = Math.min((node.attrs.indent as number) + 1, MAX_INDENT);
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
            }
          });
          if (dispatch) dispatch(tr);
          return true;
        },

      outdent:
        () =>
        ({ tr, state, dispatch }) => {
          const { from, to } = state.selection;
          let changed = false;
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (INDENT_TYPES.includes(node.type.name)) {
              const current = node.attrs.indent as number;
              if (current > 0) {
                tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: current - 1 });
                changed = true;
              }
            }
          });
          if (dispatch) dispatch(tr);
          // Return true even when nothing changed so Shift+Tab doesn't shift browser focus.
          return true;
        },
    };
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        const { $from } = this.editor.state.selection;
        // Yield to list and code-block handlers.
        if (['listItem', 'taskItem', 'codeBlock'].includes($from.parent.type.name)) {
          return false;
        }
        return this.editor.commands.indent();
      },
      'Shift-Tab': () => {
        const { $from } = this.editor.state.selection;
        if (['listItem', 'taskItem', 'codeBlock'].includes($from.parent.type.name)) {
          return false;
        }
        return this.editor.commands.outdent();
      },
    };
  },
});
