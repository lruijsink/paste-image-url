import { Plugin } from "obsidian";
import {
  findEditorView,
  pasteAndConvert,
  pasteEventHandlers,
  pasteTracker,
} from "./paste";
import { rewritePastedText } from "./transform";

export default class PasteImageUrlPlugin extends Plugin {
  onload(): void {
    this.registerEditorExtension([pasteTracker, pasteEventHandlers]);

    this.registerEvent(
      this.app.workspace.on("editor-paste", (event, editor) => {
        if (event.defaultPrevented) {
          return;
        }

        const clipboardText = event.clipboardData?.getData("text/plain") ?? "";
        if (!clipboardText) {
          return;
        }

        // CodeMirror normalizes line endings when inserting text. Normalize
        // before calculating the ranges used by the two history transactions.
        const pastedText = clipboardText.replace(/\r\n?/g, "\n");
        const rewritten = rewritePastedText(pastedText);
        if (rewritten === pastedText) {
          // Let Obsidian handle ordinary text and non-image links normally.
          return;
        }

        event.preventDefault();
        const view = findEditorView(event);
        if (view) {
          pasteAndConvert(view, pastedText, (range) =>
            rewritePastedText(
              pastedText,
              view.state.doc.sliceString(0, range.from),
            ),
          );
        } else {
          // Keep pasting functional in embeds without an accessible EditorView.
          const cursor = editor.getCursor("from");
          const precedingText = editor.getRange({ line: 0, ch: 0 }, cursor);
          editor.replaceSelection(
            rewritePastedText(pastedText, precedingText),
            "paste",
          );
        }
      }),
    );
  }
}
