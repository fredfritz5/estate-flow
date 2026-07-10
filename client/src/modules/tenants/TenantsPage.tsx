import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { tenantsPageConfig } from './tenants.config'
import type { User } from '../../types'

export function TenantsPage({ user }: { user: User | null }) {
  return <ModuleWorkspacePage page={tenantsPageConfig} user={user} />
}
