import { getPermissionsForRole } from '../security/permissions.js'
export { findUserByEmail, findUserById, findUsersByEmail, setUserPassword } from '../repositories/user.repository.js'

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
    'admin@razzoproperty.test', 'manager@razzoproperty.test', 'accountant@razzoproperty.test',
    'sales@razzoproperty.test', 'maintenance@razzoproperty.test', 'owner@razzoproperty.test',
    'tenant@razzoproperty.test',
  ],
}
