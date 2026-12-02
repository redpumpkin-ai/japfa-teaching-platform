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
  /** Encrypted lesson solutions: see runtime/solutions.ts. */
  solutionsLocked: { salt: string; iv: string; iterations: number; data: string }
  collection: { item: PostmanItem[]; variable?: { key: string; value: string }[] }
}

export const workspace = workspaceJson as unknown as WorkspaceBundle

// Files shown in the file tree (everything the participant may read or edit).
export const workspacePaths = Object.keys(workspace.files)
  .filter((p) => !p.endsWith('package-lock.json'))
  .sort()

export const starterOf = (path: string) => workspace.files[path] ?? ''
