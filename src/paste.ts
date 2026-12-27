import { Annotation, EditorSelection, Prec } from "@codemirror/state";
import type { ChangeSpec, SelectionRange } from "@codemirror/state";
import { EditorView, ViewPlugin } from "@codemirror/view";
import type { ViewUpdate } from "@codemirror/view";

interface PasteSegment {
  from: number;
  to: number;
}

interface PasteRecord {
  original: string;
  rewritten: string[];
  segments: PasteSegment[];
  document: string;
  selection: EditorSelection;
}

const pasteRecords = new WeakMap<EditorView, PasteRecord>();
const ownPasteTransaction = Annotation.define<boolean>();

/**
 * Insert the original paste first, then apply the URL rewrite as a separate
 * paste history event. This makes undo restore the clipboard text first.
 */
export function pasteAndConvert(
  view: EditorView,
  pastedText: string,
  rewritten: string | ((range: SelectionRange) => string),
): void {
  pasteRecords.delete(view);

  const ranges = view.state.selection.ranges;
  const rewrittenTexts = ranges.map((range) =>
    typeof rewritten === "function" ? rewritten(range) : rewritten,
  );
  const pasteChanges: ChangeSpec[] = [];
  const pasteSelection: SelectionRange[] = [];
  const segments: PasteSegment[] = [];
  let delta = 0;

  for (const range of ranges) {
    pasteChanges.push({ from: range.from, to: range.to, insert: pastedText });

    const start = range.from + delta;
    const end = start + pastedText.length;
    segments.push({ from: start, to: end });
    pasteSelection.push(EditorSelection.cursor(end));
    delta += pastedText.length - (range.to - range.from);
  }

  view.dispatch({
    changes: pasteChanges,
    selection: EditorSelection.create(pasteSelection),
    userEvent: "input.paste",
    annotations: ownPasteTransaction.of(true),
    scrollIntoView: true,
  });

  const conversionChanges: ChangeSpec[] = [];
  const conversionSelection: SelectionRange[] = [];
  const rewrittenSegments: PasteSegment[] = [];
  let conversionDelta = 0;

  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const segmentRewritten = rewrittenTexts[index];
    conversionChanges.push({
      from: segment.from,
      to: segment.to,
      insert: segmentRewritten,
    });

    const start = segment.from + conversionDelta;
    const end = start + segmentRewritten.length;
    rewrittenSegments.push({ from: start, to: end });
    conversionSelection.push(EditorSelection.cursor(end));
    conversionDelta += segmentRewritten.length - pastedText.length;
  }

  view.dispatch({
    changes: conversionChanges,
    selection: EditorSelection.create(conversionSelection),
    userEvent: "input.paste",
    annotations: ownPasteTransaction.of(true),
    scrollIntoView: true,
  });

  pasteRecords.set(view, {
    original: pastedText,
    rewritten: rewrittenTexts,
    segments: rewrittenSegments,
    document: view.state.doc.toString(),
    selection: view.state.selection,
  });
}

/**
 * Restore the original paste when Backspace/Delete is the next editor action.
 * Returns false when the editor has moved on, allowing the delete to proceed.
 */
export function restoreOriginalPaste(view: EditorView): boolean {
  const record = pasteRecords.get(view);
  if (!record) {
    return false;
  }

  if (
    view.state.doc.toString() !== record.document ||
    !view.state.selection.eq(record.selection)
  ) {
    pasteRecords.delete(view);
    return false;
  }

  const changes: ChangeSpec[] = [];
  const selection: SelectionRange[] = [];
  let delta = 0;

  for (let index = 0; index < record.segments.length; index += 1) {
    const segment = record.segments[index];
    changes.push({
      from: segment.from,
      to: segment.to,
      insert: record.original,
    });

    const start = segment.from + delta;
    const end = start + record.original.length;
    selection.push(EditorSelection.cursor(end));
    delta += record.original.length - record.rewritten[index].length;
  }

  pasteRecords.delete(view);
  view.dispatch({
    changes,
    selection: EditorSelection.create(selection),
    userEvent: "input.paste",
    annotations: ownPasteTransaction.of(true),
    scrollIntoView: true,
  });
  return true;
}

function isDeleteEvent(event: Event): boolean {
  if (event.type === "keydown") {
    const key = (event as KeyboardEvent).key;
    return key === "Backspace" || key === "Delete";
  }
  return (event as InputEvent).inputType?.startsWith("delete") ?? false;
}

function handleDeleteEvent(event: Event, view: EditorView): void {
  if (!isDeleteEvent(event) || !restoreOriginalPaste(view)) {
    return;
  }

  event.preventDefault();
  event.stopImmediatePropagation();
}

export const pasteEventHandlers = Prec.highest(
  EditorView.domEventHandlers({
    keydown(event, view) {
      handleDeleteEvent(event, view);
    },
    beforeinput(event, view) {
      handleDeleteEvent(event, view);
    },
  }),
);

class PasteTracker {
  constructor(_view: EditorView) {}

  update(update: ViewUpdate): void {
    const record = pasteRecords.get(update.view);
    if (!record) {
      return;
    }

    const ownTransaction = update.transactions.some((transaction) =>
      transaction.annotation(ownPasteTransaction),
    );
    if (ownTransaction) {
      return;
    }

    if (
      update.docChanged ||
      update.state.doc.toString() !== record.document ||
      !update.state.selection.eq(record.selection)
    ) {
      pasteRecords.delete(update.view);
    }
  }
}

export const pasteTracker = ViewPlugin.fromClass(PasteTracker);

export function findEditorView(event: ClipboardEvent): EditorView | null {
  const target = event.target as HTMLElement | null;
  if (target?.nodeType === 1) {
    const view = EditorView.findFromDOM(target);
    if (view) {
      return view;
    }
  }

  const activeElement = (target?.ownerDocument?.activeElement ??
    (typeof document !== "undefined" ? document.activeElement : null)) as HTMLElement | null;
  return activeElement?.nodeType === 1 ? EditorView.findFromDOM(activeElement) : null;
}
