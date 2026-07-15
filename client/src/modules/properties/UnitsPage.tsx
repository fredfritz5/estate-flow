import { useNavigate, useParams } from 'react-router-dom'
import { ModuleWorkspacePage } from '../../components/ModuleWorkspacePage'
import { hasPermission } from '../../auth/permissions'
import { unitsPageConfig } from './properties.config'
import { VacantUnitsView } from './VacantUnitsView'
import type { User } from '../../types'

export function UnitsPage({ user }: { user: User | null }) {
  const { propertyId } = useParams<{ propertyId?: string }>()
  const navigate = useNavigate()

  if (!hasPermission(user, 'unit:read')) {
    return <VacantUnitsView propertyId={propertyId} user={user} />
  }

  return (
    <ModuleWorkspacePage
      page={unitsPageConfig}
      filters={propertyId ? { propertyId } : undefined}
      onRowClick={(row) => {
        if (!row.id) return
        navigate(propertyId ? `/properties/${propertyId}/units/${row.id}` : `/units/${row.id}`)
      }}
      user={user}
    />
  )
}
