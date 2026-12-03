// Alleen wat app.js importeert; esbuild laat de rest weg.
export { EditorState, StateField } from "@codemirror/state";
export { EditorView, Decoration, keymap, placeholder } from "@codemirror/view";
export { history, historyKeymap, standardKeymap, insertNewline } from "@codemirror/commands";
