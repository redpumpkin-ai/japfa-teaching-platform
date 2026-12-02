import * as monaco from 'monaco-editor'
import { watch } from 'vue'
import { isDark } from '../theme'
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker'
import TsWorker from './ts.worker?worker'
import VueWorker from './vue.worker?worker'
import JsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker'
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker'
import CssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker'

self.MonacoEnvironment = {
  getWorker(_id, label) {
    if (label === 'vue') return new VueWorker()
    if (label === 'typescript' || label === 'javascript') return new TsWorker()
    if (label === 'json') return new JsonWorker()
    if (label === 'html') return new HtmlWorker()
    if (label === 'css') return new CssWorker()
    return new EditorWorker()
  },
}

// TypeScript compiler options, project models and type libraries live in ./intellisense.ts.
monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
  noSemanticValidation: true,
  noSyntaxValidation: false,
})

export function languageOf(path: string) {
  if (path.endsWith('.ts') || path.endsWith('.mts')) return 'typescript'
  if (path.endsWith('.js') || path.endsWith('.mjs') || path.endsWith('.cjs')) return 'javascript'
  if (path.endsWith('.json')) return 'json'
  if (path.endsWith('.vue')) return 'vue'
  if (path.endsWith('.html')) return 'html'
  if (path.endsWith('.css')) return 'css'
  if (path.endsWith('.sql')) return 'sql'
  if (path.endsWith('.md')) return 'markdown'
  return 'plaintext'
}

const models = new Map<string, monaco.editor.ITextModel>()
export function modelFor(path: string, content: string) {
  let model = models.get(path)
  if (!model) {
    model = monaco.editor.createModel(content, languageOf(path), monaco.Uri.file('/' + path))
    models.set(path, model)
  } else if (model.getValue() !== content) {
    // Keep the undo stack, so "apply solution" / "reset" can be undone with Ctrl+Z.
    model.pushEditOperations([], [{ range: model.getFullModelRange(), text: content }], () => null)
  }
  return model
}

export { monaco }

// Dev-only handle for the e2e smoke test.
if (import.meta.env.DEV) (window as unknown as { monaco: typeof monaco }).monaco = monaco

// ---------------------------------------------------------------------------------------------
// Editor colours for the two app themes (dark follows the StockFlow Lab dark palette).
monaco.editor.defineTheme('stockflow-dark', {
  base: 'vs-dark',
  inherit: true,
  rules: [
    { token: '', foreground: 'e5e5e5' },
    { token: 'keyword', foreground: 'c792ea' },
    { token: 'string', foreground: 'a3e635' },
    { token: 'string.escape', foreground: 'bef264' },
    { token: 'comment', foreground: '6b6b6b' },
    { token: 'number', foreground: 'fbbf24' },
    { token: 'regexp', foreground: 'f87171' },
    { token: 'type', foreground: '7dd3fc' },
    { token: 'type.identifier', foreground: '7dd3fc' },
    { token: 'identifier', foreground: 'e5e5e5' },
    { token: 'delimiter', foreground: 'a3a3a3' },
    { token: 'tag', foreground: '7dd3fc' },
    { token: 'metatag', foreground: '7dd3fc' },
    { token: 'attribute.name', foreground: 'c792ea' },
    { token: 'attribute.value', foreground: 'a3e635' },
    { token: 'key', foreground: '7dd3fc' },
  ],
  colors: {
    'editor.background': '#111111',
    'editor.foreground': '#e5e5e5',
    'editor.lineHighlightBackground': '#1a1a1a',
    'editor.lineHighlightBorder': '#1a1a1a',
    'editor.selectionBackground': '#a3e63533',
    'editor.inactiveSelectionBackground': '#a3e6331a',
    'editorCursor.foreground': '#a3e635',
    'editorLineNumber.foreground': '#4a4a4a',
    'editorLineNumber.activeForeground': '#ededed',
    'editorIndentGuide.background1': '#222222',
    'editorIndentGuide.activeBackground1': '#3a3a3a',
    'editorBracketMatch.border': '#a3e63566',
    'editorBracketMatch.background': '#00000000',
    'editorWidget.background': '#161616',
    'editorWidget.border': '#2e2e2e',
    'editorSuggestWidget.background': '#161616',
    'editorSuggestWidget.border': '#2e2e2e',
    'editorSuggestWidget.foreground': '#d4d4d4',
    'editorSuggestWidget.selectedBackground': '#a3e63526',
    'editorSuggestWidget.highlightForeground': '#a3e635',
    'editorHoverWidget.background': '#161616',
    'editorHoverWidget.border': '#2e2e2e',
    'editorGutter.background': '#111111',
    'editorError.foreground': '#f87171',
    'editorWarning.foreground': '#fbbf24',
    'editorOverviewRuler.border': '#00000000',
    'scrollbarSlider.background': '#ffffff14',
    'scrollbarSlider.hoverBackground': '#ffffff24',
    'scrollbarSlider.activeBackground': '#ffffff33',
    'diffEditor.insertedTextBackground': '#a3e63526',
    'diffEditor.removedTextBackground': '#f8717126',
    'diffEditor.insertedLineBackground': '#a3e63514',
    'diffEditor.removedLineBackground': '#f8717114',
    'peekViewEditor.background': '#161616',
    'peekViewResult.background': '#111111',
    'peekViewTitle.background': '#161616',
    'peekView.border': '#a3e635',
    focusBorder: '#a3e63566',
  },
})
monaco.editor.defineTheme('stockflow-light', {
  base: 'vs',
  inherit: true,
  rules: [],
  colors: {
    'editor.background': '#ffffff',
    'editor.lineHighlightBackground': '#f4f6f8',
    'editor.lineHighlightBorder': '#f4f6f8',
    'editorLineNumber.foreground': '#a3adb7',
    'editorLineNumber.activeForeground': '#17212b',
  },
})
watch(isDark, (dark) => monaco.editor.setTheme(dark ? 'stockflow-dark' : 'stockflow-light'), {
  immediate: true,
})
