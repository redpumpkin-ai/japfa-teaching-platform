// Monaco's TypeScript worker, extended with what VS Code adds on top of the same language
// service: auto-import completions and import-aware quick fixes.
// (Importing ts.worker also installs its own onmessage handler; ours replaces it below.)
import { initialize } from 'monaco-editor/esm/vs/editor/editor.worker'
import { TypeScriptWorker } from 'monaco-editor/esm/vs/language/typescript/ts.worker'

type Prefs = Record<string, unknown>
type TextChange = { span: { start: number; length: number }; newText: string }
type LanguageService = {
  getCompletionsAtPosition(f: string, p: number, prefs: Prefs): any
  getCompletionEntryDetails(f: string, p: number, n: string, fmt: object, s?: string, prefs?: Prefs, data?: unknown): any
  getCodeFixesAtPosition(f: string, s: number, e: number, codes: number[], fmt: object, prefs: Prefs): any[]
  getDefinitionAndBoundSpan(f: string, p: number): any
}

// Project files are named file:///backend/...; show them as backend/... in hovers.
const tidy = (text: string) => text.replace(/file:\/\/\//g, '')

// The bundled TypeScript is 5.4: typesVersions folders like @types/node/ts5.6 are the right entry.
const TYPES_ENTRY = /\/node_modules\/@types\/([^/]+)\/(ts5\.6\/)?index\.d\.ts$/

class CourseTypeScriptWorker extends (TypeScriptWorker as any) {
  declare _languageService: LanguageService
  declare _extraLibs: Record<string, { content: string; version: number }>

  // Roots = project files + one entry per @types package + vite/client (like tsc's automatic
  // type inclusion). Every other library file is reached through normal module resolution.
  getScriptFileNames(): string[] {
    const libs = Object.keys(this._extraLibs)
    const versioned = new Set(
      libs.filter((f) => f.endsWith('/ts5.6/index.d.ts')).map((f) => f.replace('/ts5.6/index.d.ts', '')),
    )
    const roots = libs.filter((f) => {
      const m = f.match(TYPES_ENTRY)
      if (m) return m[2] ? true : !versioned.has(f.replace('/index.d.ts', ''))
      return f.endsWith('/node_modules/vite/client.d.ts')
    })
    const models = (super.getScriptFileNames() as string[]).filter(
      // project files, plus unnamed models such as the solution diff view
      (f) => !f.includes('/node_modules/') && (/\.(m|c)?tsx?$/.test(f) || f.startsWith('inmemory:')),
    )
    return [...models, ...roots]
  }

  prefs(fileName: string): Prefs {
    const backend = fileName.includes('/backend/')
    return {
      includeCompletionsForModuleExports: true,
      includeCompletionsWithInsertText: true,
      includeCompletionsForImportStatements: true,
      includeCompletionsWithSnippetText: false,
      // Backend is Node ESM: relative imports end in .js. Frontend uses the '@/' alias.
      importModuleSpecifierEnding: backend ? 'js' : 'minimal',
      importModuleSpecifierPreference: backend ? 'relative' : 'non-relative',
      quotePreference: 'single',
    }
  }

  async getAutoImportCompletions(fileName: string, position: number) {
    const info = this._languageService.getCompletionsAtPosition(fileName, position, this.prefs(fileName))
    if (!info) return null
    const entries = (info.entries as any[])
      .filter((e) => e.hasAction && e.source && e.data)
      .slice(0, 400)
      .map((e) => ({
        name: e.name,
        kind: e.kind,
        sortText: e.sortText,
        source: e.source,
        moduleSpecifier: e.data?.moduleSpecifier ?? e.source,
        data: e.data,
      }))
    return { isIncomplete: !!info.isIncomplete, entries }
  }

  async getAutoImportEdits(fileName: string, position: number, name: string, source: string, data: unknown) {
    const details = this._languageService.getCompletionEntryDetails(
      fileName,
      position,
      name,
      { insertSpaceAfterOpeningAndBeforeClosingNonemptyBraces: true, semicolons: 'remove' },
      source,
      this.prefs(fileName),
      data,
    )
    if (!details) return null
    const changes: TextChange[] = (details.codeActions ?? []).flatMap((a: any) =>
      a.changes.filter((c: any) => c.fileName === fileName).flatMap((c: any) => c.textChanges),
    )
    const text = (parts?: { text: string }[]) => tidy((parts ?? []).map((p) => p.text).join(''))
    return {
      detail: text(details.displayParts),
      documentation: text(details.documentation),
      actions: (details.codeActions ?? []).map((a: any) => a.description as string),
      changes,
    }
  }

  // Go to Definition with the span the link covers (a whole import path, not one word).
  async getDefinitionAndBoundSpan(fileName: string, position: number) {
    const r = this._languageService.getDefinitionAndBoundSpan(fileName, position)
    if (!r?.definitions?.length) return null
    return {
      textSpan: r.textSpan as { start: number; length: number },
      definitions: (r.definitions as any[]).map((d) => ({ fileName: d.fileName as string, textSpan: d.textSpan })),
    }
  }

  async getQuickInfoAtPosition(fileName: string, position: number) {
    const info = await (super.getQuickInfoAtPosition as any).call(this, fileName, position)
    if (info?.displayParts) info.displayParts = info.displayParts.map((p: any) => ({ ...p, text: tidy(p.text) }))
    return info
  }

  // Quick fixes (Ctrl+.) such as "Add import from …" get the same preferences.
  async getCodeFixesAtPosition(
    fileName: string,
    start: number,
    end: number,
    errorCodes: number[],
    formatOptions: object,
  ) {
    try {
      return this._languageService.getCodeFixesAtPosition(
        fileName,
        start,
        end,
        errorCodes,
        { ...formatOptions, semicolons: 'remove' },
        this.prefs(fileName),
      )
    } catch {
      return []
    }
  }
}

self.onmessage = () => {
  initialize((ctx: unknown, createData: unknown) => new (CourseTypeScriptWorker as any)(ctx, createData))
}
