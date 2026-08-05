import { useState } from 'react'
import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { MaintenanceRequestDetail } from './MaintenanceRequestDetail'
import { maintenancePageConfig } from './maintenance.config'
import type { DataTableRow, User } from '../../types'

export function MaintenancePage({ user }: { user: User | null }) {
  const [detailRow, setDetailRow] = useState<DataTableRow | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  return (
    <>
      <ModuleWorkspacePage key={refreshKey} page={maintenancePageConfig} onRowClick={setDetailRow} user={user} />
      <MaintenanceRequestDetail
        row={detailRow}
        onClose={() => setDetailRow(null)}
        onUpdated={(updated) => {
          setDetailRow(updated)
          // The list underneath is a separate component instance with its own local state -
          // resolving from inside the detail view needs to be reflected there too.
          setRefreshKey((current) => current + 1)
        }}
        user={user}
      />
    </>
  )
}
