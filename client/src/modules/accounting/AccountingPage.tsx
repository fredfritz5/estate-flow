import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { accountingPageConfig } from './accounting.config'
import type { User } from '../../types'

export function AccountingPage({ user }: { user: User | null }) {
  return <ModuleWorkspacePage page={accountingPageConfig} user={user} />
}
