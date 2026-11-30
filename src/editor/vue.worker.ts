// Vue language service (Volar) for .vue files: the same engine as the Vue extension in VS Code.
// Adapted from @vue/repl (the official Vue SFC Playground). Differences: TypeScript is bundled
// instead of loaded from a CDN, and the file system is the participant's own workspace plus the
// type definitions from their node_modules (sent by the page as createData).
import {
  type LanguageServiceEnvironment,
  type FileSystem,
  type Language,
  createTypeScriptWorkerLanguageService,
} from '@volar/monaco/worker'
import {
  type VueCompilerOptions,
  VueVirtualCode,
  createVueLanguagePlugin,
  getDefaultCompilerOptions,
  generateGlobalTypes,
  getGlobalTypesFileName,
} from '@vue/language-core'
import { type LanguageService, createVueLanguageServicePlugins } from '@vue/language-service'
import { initialize } from 'monaco-editor/esm/vs/editor/editor.worker'
import { create as createTypeScriptDirectiveCommentPlugin } from 'volar-service-typescript/lib/plugins/directiveComment'
import { create as createTypeScriptSemanticPlugin } from 'volar-service-typescript/lib/plugins/semantic'
import { URI } from 'vscode-uri'
import * as ts from 'typescript'

import { createVueLanguageServiceProxy } from '@vue/typescript-plugin/lib/common'
import { getComponentDirectives } from '@vue/typescript-plugin/lib/requests/getComponentDirectives'
import { getComponentEvents } from '@vue/typescript-plugin/lib/requests/getComponentEvents'
import { getComponentNames } from '@vue/typescript-plugin/lib/requests/getComponentNames'
import { getComponentProps } from '@vue/typescript-plugin/lib/requests/getComponentProps'
import { getComponentSlots } from '@vue/typescript-plugin/lib/requests/getComponentSlots'
import { getElementAttrs } from '@vue/typescript-plugin/lib/requests/getElementAttrs'
import { getElementNames } from '@vue/typescript-plugin/lib/requests/getElementNames'
import { isRefAtPosition } from '@vue/typescript-plugin/lib/requests/isRefAtPosition'

export type VueWorkerCreateData = {
  // path ("/frontend/src/App.vue", "/node_modules/vue/package.json") -> content
  files: Record<string, string>
  compilerOptions: Record<string, unknown>
}

// TypeScript's own lib.*.d.ts (es2022, dom, …), bundled from the same typescript package.
const tsLibs = import.meta.glob('/node_modules/typescript/lib/lib.*.d.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

const asFileName = (uri: URI) => uri.path
const asUri = (fileName: string): URI => URI.file(fileName)

/** Read-only in-memory file system. Open editor models take precedence over it (Volar syncs them). */
function createMemoryFileSystem(files: Record<string, string>): FileSystem {
  const dirs = new Map<string, Map<string, 1 | 2>>()
  const addEntry = (dir: string, name: string, type: 1 | 2) => {
    if (!dirs.has(dir)) dirs.set(dir, new Map())
    dirs.get(dir)!.set(name, type)
  }
  for (const path of Object.keys(files)) {
    const parts = path.split('/').filter(Boolean)
    for (let i = 0; i < parts.length; i++) {
      const dir = '/' + parts.slice(0, i).join('/')
      addEntry(dir === '/' ? '/' : dir, parts[i]!, i === parts.length - 1 ? 1 : 2)
    }
  }
  const norm = (p: string) => (p.length > 1 && p.endsWith('/') ? p.slice(0, -1) : p)
  const ctime = Date.now()
  return {
    async stat(uri) {
      const path = norm(uri.path)
      if (path in files) return { type: 1, ctime, mtime: ctime, size: files[path]!.length }
      if (dirs.has(path)) return { type: 2, ctime, mtime: ctime, size: 0 }
      return undefined
    },
    async readFile(uri) {
      return files[norm(uri.path)]
    },
    async readDirectory(uri) {
      return [...(dirs.get(norm(uri.path))?.entries() ?? [])]
    },
  }
}

// The Vue TypeScript plugin was written for tsserver, where files are identified by path. In this
// worker Volar identifies them by URI, so path lookups are converted on the way in.
function languageView(language: Language): Language {
  const scripts = new Proxy(language.scripts, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target)
      if (typeof value !== 'function') return value
      return (id: unknown, ...rest: unknown[]) =>
        value.call(target, typeof id === 'string' ? asUri(id) : id, ...rest)
    },
  })
  return new Proxy(language, {
    get: (target, prop) => (prop === 'scripts' ? scripts : Reflect.get(target, prop, target)),
  })
}

self.onmessage = () => {
  initialize((ctx: any, { files, compilerOptions: rawOptions }: VueWorkerCreateData) => {
    const env: LanguageServiceEnvironment = {
      workspaceFolders: [URI.file('/')],
      fs: createMemoryFileSystem({ ...tsLibs, ...files }),
    }
    const { options: compilerOptions } = ts.convertCompilerOptionsFromJson(rawOptions, '/')
    const vueCompilerOptions: VueCompilerOptions = getDefaultCompilerOptions()
    setupGlobalTypes(vueCompilerOptions, env)

    const workerService = createTypeScriptWorkerLanguageService({
      typescript: ts,
      compilerOptions,
      workerContext: ctx,
      env,
      uriConverter: { asFileName, asUri },
      languagePlugins: [createVueLanguagePlugin(ts, compilerOptions, vueCompilerOptions, asFileName)],
      languageServicePlugins: [...getTsLanguageServicePlugins(), ...getVueLanguageServicePlugins()],
    })
    return workerService

    function setupGlobalTypes(options: VueCompilerOptions, env: LanguageServiceEnvironment) {
      const globalTypes = generateGlobalTypes(options)
      const globalTypesPath = '/node_modules/' + getGlobalTypesFileName(options)
      options.globalTypesPath = () => globalTypesPath
      const { stat, readFile } = env.fs!
      const time = Date.now()
      env.fs!.stat = async (uri) =>
        uri.path === globalTypesPath
          ? { type: 1, ctime: time, mtime: time, size: globalTypes.length }
          : stat(uri)
      env.fs!.readFile = async (uri) => (uri.path === globalTypesPath ? globalTypes : readFile(uri))
    }

    function getTsLanguageServicePlugins() {
      const semanticPlugin = createTypeScriptSemanticPlugin(ts)
      const { create } = semanticPlugin
      semanticPlugin.create = (context) => {
        const created = create(context)
        const ls = (created.provide as any)['typescript/languageService']() as ts.LanguageService
        // The Vue proxy calls these methods on the service it wraps. Give it the originals:
        // overwriting them on `ls` itself would make the proxy call itself forever.
        const proxied = [
          'getCompletionsAtPosition',
          'getCompletionEntryDetails',
          'getCodeFixesAtPosition',
          'getDefinitionAndBoundSpan',
          'getQuickInfoAtPosition',
        ] as const
        const original = Object.create(ls) as ts.LanguageService
        for (const key of proxied) (original as any)[key] = (ls[key] as Function).bind(ls)
        const proxy = createVueLanguageServiceProxy(
          ts,
          languageView(context.language as Language),
          original,
          vueCompilerOptions,
          asUri,
        )
        for (const key of proxied) (ls as any)[key] = (proxy as any)[key]
        return created
      }
      return [semanticPlugin, createTypeScriptDirectiveCommentPlugin()]
    }

    function getVueLanguageServicePlugins() {
      const plugins = createVueLanguageServicePlugins(ts, {
        getComponentDirectives: (fileName) => getComponentDirectives(ts, getProgram(), fileName),
        getComponentEvents: (fileName, tag) => getComponentEvents(ts, getProgram(), fileName, tag),
        getComponentNames: (fileName) => getComponentNames(ts, getProgram(), fileName),
        getComponentProps: (fileName, tag) => getComponentProps(ts, getProgram(), fileName, tag),
        getComponentSlots(fileName) {
          return getComponentSlots(ts, getProgram(), getVirtualCode(fileName).virtualCode)
        },
        getElementAttrs: (fileName, tag) => getElementAttrs(ts, getProgram(), fileName, tag),
        getElementNames: (fileName) => getElementNames(ts, getProgram(), fileName),
        isRefAtPosition(fileName, position) {
          const { sourceScript, virtualCode } = getVirtualCode(fileName)
          return isRefAtPosition(
            ts,
            getLanguageService().context.language,
            getProgram(),
            sourceScript,
            virtualCode,
            position,
          )
        },
        async getQuickInfoAtPosition(fileName, position) {
          const uri = asUri(fileName)
          if (!getLanguageService().context.language.scripts.get(uri)) return
          const hover = await getLanguageService().getHover(uri, position)
          let text = ''
          if (typeof hover?.contents === 'string') text = hover.contents
          else if (Array.isArray(hover?.contents))
            text = hover.contents.map((c) => (typeof c === 'string' ? c : c.value)).join('\n')
          else if (hover) text = hover.contents.value
          return text
            .replace(/```typescript/g, '')
            .replace(/```/g, '')
            .replace(/---/g, '')
            .trim()
            .replace(/\n+/g, ' | ')
        },
        collectExtractProps() {
          throw new Error('Not implemented')
        },
        getImportPathForFile() {
          throw new Error('Not implemented')
        },
        getDocumentHighlights() {
          throw new Error('Not implemented')
        },
        getEncodedSemanticClassifications() {
          throw new Error('Not implemented')
        },
        getReactiveReferences() {
          throw new Error('Not implemented')
        },
      })
      const ignored = new Set([
        'vue-extract-file',
        'vue-document-drop',
        'vue-document-highlights',
        'typescript-semantic-tokens',
      ])
      return plugins.filter((plugin) => !ignored.has(plugin.name!))

      function getVirtualCode(fileName: string) {
        const sourceScript = getLanguageService().context.language.scripts.get(asUri(fileName))
        if (!sourceScript) throw new Error('No source script found for file: ' + fileName)
        const virtualCode = sourceScript.generated?.root
        if (!(virtualCode instanceof VueVirtualCode)) throw new Error('No virtual code for file: ' + fileName)
        return { sourceScript, virtualCode }
      }
      function getProgram() {
        const tsService: ts.LanguageService = getLanguageService().context.inject('typescript/languageService')
        return tsService.getProgram()!
      }
      function getLanguageService() {
        return (workerService as any).languageService as LanguageService
      }
    }
  })
}
