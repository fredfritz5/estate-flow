import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { hasPermission } from '../../auth/permissions'
import { BillingLedgerPanel } from './BillingLedgerPanel'
import { CollectionSummaryStrip } from './CollectionSummaryStrip'
import { CollectionsByProperty } from './CollectionsByProperty'
import { CollectionsStatusPanel } from './CollectionsStatusPanel'
import { OwnerPayoutSnapshot } from './OwnerPayoutSnapshot'
import { paymentsPageConfig } from './payments.config'
import type { User } from '../../types'

export function PaymentsPage({ currentUserName, user }: { currentUserName?: string; user: User | null }) {
  // Owner payouts reveal management fees and other owners' financial internals - the
  // Payments page is also visible to Tenants (they need it to see their own payment
  // history), so this panel is gated separately and only shown to roles that can already
  // see owner financials elsewhere (Super Admin, Property Manager, Accountant, Owner).
  const canViewOwnerPayouts = hasPermission(user, 'owner:read')

  return (
    <>
      <ModuleWorkspacePage currentUserName={currentUserName} page={paymentsPageConfig} user={user} />
      <section className="page-section">
        <CollectionSummaryStrip />
      </section>
      <section className="module-page-grid page-section">
        <CollectionsByProperty />
      </section>
      <section className="module-page-grid page-section">
        <CollectionsStatusPanel />
      </section>
      <section className="module-page-grid page-section">
        <BillingLedgerPanel />
      </section>
      {canViewOwnerPayouts ? (
        <section className="module-page-grid page-section">
          <OwnerPayoutSnapshot />
        </section>
      ) : null}
    </>
  )
}
