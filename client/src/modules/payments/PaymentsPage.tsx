import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { paymentsPageConfig } from './payments.config'

export function PaymentsPage({ currentUserName }: { currentUserName?: string }) {
  return <ModuleWorkspacePage currentUserName={currentUserName} page={paymentsPageConfig} />
}
