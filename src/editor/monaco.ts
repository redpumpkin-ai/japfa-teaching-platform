import * as monaco from 'monaco-editor'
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
