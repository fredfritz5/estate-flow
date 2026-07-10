import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { salesPageConfig } from './sales.config'
import type { User } from '../../types'

export function SalesPage({ user }: { user: User | null }) {
  return <ModuleWorkspacePage page={salesPageConfig} user={user} />
}
