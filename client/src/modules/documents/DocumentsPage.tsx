import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { documentsPageConfig } from './documents.config'
import type { User } from '../../types'

export function DocumentsPage({ user }: { user: User | null }) {
  return <ModuleWorkspacePage page={documentsPageConfig} user={user} />
}
