import workspaceJson from '../generated/workspace.json'

export type PostmanItem = {
  name: string
  item?: PostmanItem[]
  request?: {
    method: string
    url: { raw: string } | string
    header?: { key: string; value: string }[]
    body?: { raw?: string }
  }
}

type WorkspaceBundle = {
  builtAt: string
  files: Record<string, string>
  solutions: Record<string, string>
  collection: { item: PostmanItem[]; variable?: { key: string; value: string }[] }
}

export const workspace = workspaceJson as unknown as WorkspaceBundle

// Files shown in the file tree (everything the participant may read or edit).
export const workspacePaths = Object.keys(workspace.files)
  .filter((p) => !p.endsWith('package-lock.json'))
  .sort()

export const starterOf = (path: string) => workspace.files[path] ?? ''
export const solutionOf = (path: string) => workspace.solutions[path]
