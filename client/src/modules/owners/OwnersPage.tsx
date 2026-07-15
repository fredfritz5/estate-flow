import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { ownersPageConfig } from './owners.config'
import type { User } from '../../types'

export function OwnersPage({ user }: { user: User | null }) {
  return <ModuleWorkspacePage page={ownersPageConfig} user={user} />
}
