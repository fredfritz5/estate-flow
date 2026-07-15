import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { maintenancePageConfig } from './maintenance.config'
import type { User } from '../../types'

export function MaintenancePage({ user }: { user: User | null }) {
  return <ModuleWorkspacePage page={maintenancePageConfig} user={user} />
}
