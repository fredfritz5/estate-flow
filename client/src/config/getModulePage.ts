import { modulePages } from './moduleCatalog'

export function getModulePage(path: string) {
  const page = modulePages.find((candidate) => candidate.path === path)

  if (!page) throw new Error(`Missing module page configuration for ${path}`)
  return page
}
