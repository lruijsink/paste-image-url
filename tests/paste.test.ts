import * as assert from "node:assert/strict";
import { test } from "node:test";
import { history, undo } from "@codemirror/commands";
import { EditorSelection, EditorState } from "@codemirror/state";
import type { TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { pasteAndConvert, restoreOriginalPaste } from "../src/paste";
import { rewritePastedText } from "../src/transform";

const original =
  "My house is https://upload.wikimedia.org/wikipedia/commons/6/6a/248_Ashley_Ave_-_2017.jpg on 5th street";

function mockView(initialState: EditorState): {
  view: EditorView;
  getState: () => EditorState;
} {
  let state = initialState;
  const view = {
    get state() {
      return state;
    },
    dispatch(spec: TransactionSpec) {
      state = state.update(spec).state;
    },
  } as unknown as EditorView;
  return { view, getState: () => state };
}

function undoOnce(state: EditorState): EditorState {
  let next = state;
  const didUndo = undo({
    state,
    dispatch: (transaction) => {
      next = transaction.state;
    },
  });
  assert.equal(didUndo, true);
  return next;
}

test("first undo restores the exact paste and second undo removes it", () => {
  const initial = EditorState.create({
    doc: "Before ",
    selection: { anchor: 7 },
    extensions: [history()],
  });
  const { view, getState } = mockView(initial);
  const rewritten = rewritePastedText(original);

  pasteAndConvert(view, original, rewritten);
  assert.equal(getState().doc.toString(), `Before ${rewritten}`);
  assert.equal(getState().selection.main.head, 7 + rewritten.length);

  const afterFirstUndo = undoOnce(getState());
  assert.equal(afterFirstUndo.doc.toString(), `Before ${original}`);
  assert.equal(afterFirstUndo.selection.main.head, 7 + original.length);

  const afterSecondUndo = undoOnce(afterFirstUndo);
  assert.equal(afterSecondUndo.doc.toString(), "Before ");
});

test("keeps separate cursor ranges for multiple selections", () => {
  const initial = EditorState.create({
    doc: "one two",
    selection: EditorSelection.create([
      EditorSelection.cursor(3),
      EditorSelection.cursor(7),
    ]),
    extensions: [history(), EditorState.allowMultipleSelections.of(true)],
  });
  const { view, getState } = mockView(initial);
  const pasted = " https://example.com/house.jpg";
  const rewritten = rewritePastedText(pasted);

  pasteAndConvert(view, pasted, rewritten);

  assert.equal(getState().selection.ranges.length, 2);
  assert.equal(
    getState().doc.toString(),
    `one${rewritten} two${rewritten}`,
  );
});

test("immediate delete restoration leaves the exact original paste", () => {
  const initial = EditorState.create({
    doc: "Before ",
    selection: { anchor: 7 },
    extensions: [history()],
  });
  const { view, getState } = mockView(initial);
  const rewritten = rewritePastedText(original);

  pasteAndConvert(view, original, rewritten);
  assert.equal(restoreOriginalPaste(view), true);
  assert.equal(getState().doc.toString(), `Before ${original}`);
  assert.equal(getState().selection.main.head, 7 + original.length);

  // A second delete is no longer specially handled.
  assert.equal(restoreOriginalPaste(view), false);
  assert.equal(getState().doc.toString(), `Before ${original}`);
});

test("delete restoration disarms after another edit", () => {
  const initial = EditorState.create({
    doc: "Before ",
    selection: { anchor: 7 },
    extensions: [history()],
  });
  const { view, getState } = mockView(initial);
  const rewritten = rewritePastedText(original);

  pasteAndConvert(view, original, rewritten);
  view.dispatch({
    changes: { from: getState().doc.length, to: getState().doc.length, insert: "x" },
    userEvent: "input.type",
  });

  assert.equal(restoreOriginalPaste(view), false);
  assert.equal(getState().doc.toString(), `Before ${rewritten}x`);
});
