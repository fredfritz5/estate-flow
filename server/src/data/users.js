import { getPermissionsForRole } from '../security/permissions.js'
export { findUserByEmail, findUserById } from '../repositories/user.repository.js'

export function toSafeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    organizationId: user.organizationId,
    organizationName: user.organizationName,
    isPlatformAdmin: user.isPlatformAdmin,
    permissions: getPermissionsForRole(user.role),
  }
}

export const demoCredentials = {
  password: 'Password123!',
  organizationSlug: 'razzo-africa',
  emails: [
    'admin@estateflow.test', 'manager@estateflow.test', 'accountant@estateflow.test',
    'sales@estateflow.test', 'maintenance@estateflow.test', 'owner@estateflow.test',
    'tenant@estateflow.test',
  ],
}
