import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { reportsPageConfig } from './reports.config'
import type { User } from '../../types'

export function ReportsPage({ user }: { user: User | null }) {
  return <ModuleWorkspacePage page={reportsPageConfig} user={user} />
}
