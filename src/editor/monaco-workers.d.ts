declare module 'monaco-editor/esm/vs/editor/editor.worker' {
  export function initialize(factory: (ctx: any, createData: any) => unknown): void
}
declare module 'monaco-editor/esm/vs/language/typescript/ts.worker' {
  export const TypeScriptWorker: new (ctx: unknown, createData: unknown) => object
}
declare module 'monaco-editor/esm/vs/basic-languages/html/html' {
  import type { languages } from 'monaco-editor'
  export const conf: languages.LanguageConfiguration
  export const language: languages.IMonarchLanguage
}
