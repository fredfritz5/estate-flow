import { useEffect, useMemo, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import './App.css'
import {
  ForgotPasswordPage,
  InviteAcceptPage,
  LoginPage,
  PlatformLoginPage,
  ProtectedRoute,
  ResetPasswordPage,
  SignupPage,
  WelcomePage,
  filterByPermission,
  hasPermission,
  useAuthSession,
} from './auth'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { navItems } from './config/moduleCatalog'
import { apiErrorMessage, optionLabel, uploadDocuments } from './api'
import { AccountingPage } from './modules/accounting'
import { DashboardPage } from './modules/dashboard'
import { DocumentsPage } from './modules/documents'
import { WorkspaceHubPage } from './modules/hub'
import { MaintenancePage } from './modules/maintenance'
import { VendorsPage } from './modules/vendors'
import { OwnersPage } from './modules/owners'
import { PaymentsPage } from './modules/payments'
import { PlatformConsolePage } from './modules/platform'
import { PropertiesPage, UnitDetailPage, UnitsPage } from './modules/properties'
import { decommissionProperty, propertiesApi, reactivateProperty } from './modules/properties'
import { ReportsPage } from './modules/reports'
import { SalesPage } from './modules/sales'
import { ImportPage } from './modules/import'
import { RentCollectionPage, SettingsPage } from './modules/settings'
import { TenantsPage } from './modules/tenants'
import type { FormValues, PropertyRecord } from './types'

function App() {
  return (
    <BrowserRouter>
      <Toaster richColors closeButton position="top-right" />
      <RazzoPropertyApp />
    </BrowserRouter>
  )
}

function RazzoPropertyApp() {
  const {
    acceptInvite,
    cancelWorkspaceSelection,
    clearError,
    error,
    forgotPassword,
    isLoading,
    login,
    logout,
    pendingSelection,
    platformLogin,
    resetPassword,
    selectWorkspace,
    signup,
    user,
  } = useAuthSession()
  const [properties, setProperties] = useState<PropertyRecord[]>([])
  const [selectedPropertyId, setSelectedPropertyId] = useState('')
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [isMobileViewport, setIsMobileViewport] = useState(() => window.innerWidth <= 820)
  const [propertyApiError, setPropertyApiError] = useState('')
  const visibleNavItems = useMemo(() => filterByPermission(user, navItems), [user])

  useEffect(() => {
    if (!isSidebarOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsSidebarOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [isSidebarOpen])

  useEffect(() => {
    const handleResize = () => {
      const isMobile = window.innerWidth <= 820
      setIsMobileViewport(isMobile)
      if (!isMobile) setIsSidebarOpen(false)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const [propertiesRefreshTick, setPropertiesRefreshTick] = useState(0)
  useEffect(() => {
    if (!user) return
    let active = true
    propertiesApi.list()
      .then(({ data }) => {
        if (active) {
          setProperties(data.data)
          setSelectedPropertyId((current) =>
            data.data.some((property) => property.id === current) ? current : data.data[0]?.id || '',
          )
          setPropertyApiError('')
        }
      })
      .catch(() => {
        if (active) {
          setPropertyApiError('The API could not load properties. Showing local fallback data.')
          toast.warning('Properties could not be loaded. Showing fallback data.')
        }
      })
    return () => {
      active = false
    }
  }, [user, propertiesRefreshTick])

  if (!user) {
    return (
      <Routes>
        <Route path="/welcome" element={<WelcomePage />} />
        <Route
          path="/login"
          element={
            <LoginPage
              error={error}
              isLoading={isLoading}
              onCancelWorkspaceSelection={cancelWorkspaceSelection}
              onClearError={clearError}
              onLogin={login}
              onSelectWorkspace={selectWorkspace}
              pendingSelection={pendingSelection}
            />
          }
        />
        <Route
          path="/signup"
          element={<SignupPage error={error} isLoading={isLoading} onClearError={clearError} onSignup={signup} />}
        />
        <Route
          path="/invite/:token"
          element={
            <InviteAcceptPage error={error} isLoading={isLoading} onAcceptInvite={acceptInvite} onClearError={clearError} />
          }
        />
        <Route
          path="/forgot-password"
          element={<ForgotPasswordPage isLoading={isLoading} onForgotPassword={forgotPassword} />}
        />
        <Route
          path="/reset-password/:token"
          element={
            <ResetPasswordPage error={error} isLoading={isLoading} onClearError={clearError} onResetPassword={resetPassword} />
          }
        />
        <Route
          path="/platform-login"
          element={
            <PlatformLoginPage
              error={error}
              isLoading={isLoading}
              onClearError={clearError}
              onPlatformLogin={platformLogin}
            />
          }
        />
        <Route path="*" element={<Navigate to="/welcome" replace />} />
      </Routes>
    )
  }

  if (user.isPlatformAdmin) {
    return <PlatformConsolePage onLogout={() => void logout()} user={user} />
  }

  const selectedProperty =
    properties.find((property) => property.id === selectedPropertyId) || properties[0]
  const canCreateProperty = hasPermission(user, 'property:create')
  const canUpdateProperty = hasPermission(user, 'property:update')
  const canDeleteProperty = hasPermission(user, 'data:delete')

  function handleMarkActive() {
    if (!canUpdateProperty || !selectedProperty) return

    setProperties((current) =>
      current.map((property) =>
        property.id === selectedProperty.id ? { ...property, status: 'Managed' } : property,
      ),
    )
  }

  function handleSaveProperty(values: FormValues, propertyId?: string) {
    const text = (name: string) => typeof values[name] === 'string' ? values[name] : ''
    const files = Array.isArray(values.images) ? values.images : []
    const documentFiles = Array.isArray(values.documents) ? values.documents : []
    const existing = properties.find((property) => property.id === propertyId)
    const record: PropertyRecord = {
      id: existing?.id || `property-${crypto.randomUUID()}`,
      title: text('name') || existing?.title || 'Untitled property',
      category: text('subType') || text('category') || existing?.category || 'Residential',
      location: [text('neighborhood'), text('city')].filter(Boolean).join(', ') || existing?.location || text('addressLine'),
      owner: optionLabel(text('ownerId')) || existing?.owner || 'Unassigned',
      price: text('askingPrice') ? `KES ${Number(text('askingPrice')).toLocaleString()}` : existing?.price || 'Price pending',
      status: text('status') || existing?.status || 'Draft',
      beds: existing?.beds || 0,
      baths: existing?.baths || 0,
      units: existing?.units || 0,
      documents: existing?.documents || 0,
      image: files[0] ? URL.createObjectURL(files[0]) : existing?.image || '',
      notes: text('description') || existing?.notes || 'New property record.',
      internetReady: text('internetReady') ? text('internetReady') === 'Yes' : existing?.internetReady || false,
      sewerType: text('sewerType') || existing?.sewerType || null,
      amenities: existing?.amenities || [],
      amenityIds: text('amenityIds').split(',').filter(Boolean).map(Number),
      utilityChargeTypes: text('utilityChargeTypes').split(',').filter(Boolean),
      utilityPrices: (() => {
        const checkedTypes = text('utilityChargeTypes').split(',').filter(Boolean)
        const priceByType: Record<string, string> = { Water: 'waterPrice', Garbage: 'garbagePrice', Security: 'securityPrice', Other: 'otherPrice' }
        const prices: Record<string, number> = {}
        checkedTypes.forEach((chargeType) => {
          const fieldName = priceByType[chargeType]
          const raw = fieldName ? text(fieldName) : ''
          if (raw && Number(raw) > 0) prices[chargeType] = Number(raw)
        })
        return prices
      })(),
      waterPricingMode: (text('waterPricingMode') || existing?.waterPricingMode || 'Flat') as 'Flat' | 'Metered',
    }

    const previousProperties = properties
    setProperties((current) =>
      existing
        ? current.map((property) => property.id === existing.id ? record : property)
        : [record, ...current],
    )
    setSelectedPropertyId(record.id)
    const request = existing
      ? propertiesApi.update(existing.id, record)
      : propertiesApi.create(record)
    request
      .then(async ({ data }) => {
        let savedProperty = data
        const linkedFiles = [...files, ...documentFiles]
        if (linkedFiles.length) {
          const uploadResponse = await uploadDocuments({ entityType: 'Property', entityId: data.id, files: linkedFiles })
          const primaryImage = uploadResponse.data.data.find((document) => document.mimeType?.startsWith('image/'))
          if (primaryImage?.publicUrl) {
            const updateResponse = await propertiesApi.update(data.id, {
              ...data,
              image: primaryImage.publicUrl,
              documents: Math.max(data.documents || 0, uploadResponse.data.total),
            })
            savedProperty = updateResponse.data
          }
          setProperties((current) => current.map((property) => property.id === record.id ? savedProperty : property))
          return uploadResponse
        }
        setProperties((current) => current.map((property) => property.id === record.id ? savedProperty : property))
        return null
      })
      .then((uploadResponse) => {
        setPropertyApiError('')
        toast.success(existing ? 'Property updated successfully.' : 'Property created successfully.')
        if (uploadResponse?.data.total) {
          toast.success(`${uploadResponse.data.total} property file${uploadResponse.data.total === 1 ? '' : 's'} uploaded.`)
        }
      })
      .catch(() => {
        setProperties(previousProperties)
        setSelectedPropertyId(existing?.id || previousProperties[0]?.id || '')
        setPropertyApiError('Property save failed. Your previous data was restored.')
        toast.error('Property save failed. Previous data was restored.')
      })
  }

  function handleDeleteProperty(propertyId: string) {
    if (!canDeleteProperty) return
    const previousProperties = properties
    setProperties((current) => current.filter((property) => property.id !== propertyId))
    setSelectedPropertyId((current) => current === propertyId ? '' : current)
    propertiesApi.remove(propertyId)
      .then(() => {
        setPropertyApiError('')
        toast.success('Property deleted.')
      })
      .catch((error) => {
        const message = apiErrorMessage(error, 'Property delete failed. Your previous data was restored.')
        setProperties(previousProperties)
        setPropertyApiError(message)
        toast.error(message)
      })
  }

  function handleDecommissionProperty(propertyId: string) {
    decommissionProperty(propertyId)
      .then(({ data }) => {
        setProperties((current) => current.map((property) => property.id === propertyId ? data : property))
        toast.success('Property decommissioned. It and its units no longer show as available.')
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Property could not be decommissioned.')))
  }

  function handleReactivateProperty(propertyId: string) {
    reactivateProperty(propertyId)
      .then(({ data }) => {
        setProperties((current) => current.map((property) => property.id === propertyId ? data : property))
        toast.success('Property reactivated. Review its units\' availability before listing it again.')
      })
      .catch((error) => toast.error(apiErrorMessage(error, 'Property could not be reactivated.')))
  }

  function toggleNavigation() {
    if (isMobileViewport) {
      setIsSidebarOpen((current) => !current)
    } else {
      setIsSidebarCollapsed((current) => !current)
    }
  }

  return (
    <div className={`app-shell ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      <Sidebar
        isCollapsed={isSidebarCollapsed}
        isOpen={isSidebarOpen}
        items={visibleNavItems}
        onClose={() => setIsSidebarOpen(false)}
      />

      <main className="workspace">
        <Topbar
          user={user}
          isNavigationExpanded={isMobileViewport ? isSidebarOpen : !isSidebarCollapsed}
          onLogout={() => void logout()}
          onMenuToggle={toggleNavigation}
        />

        {propertyApiError ? <p className="api-status api-error global-api-error">{propertyApiError}</p> : null}

        <Routes>
          <Route path="/" element={<WorkspaceHubPage items={visibleNavItems} user={user} />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute permission="dashboard:read" user={user}>
                <DashboardPage
                  properties={properties}
                  selectedProperty={selectedProperty}
                  selectedPropertyId={selectedPropertyId}
                  visibleModuleCount={visibleNavItems.length}
                  user={user}
                  canCreateProperty={canCreateProperty}
                  canUpdateProperty={canUpdateProperty}
                  onMarkActive={handleMarkActive}
                  onSelectProperty={setSelectedPropertyId}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/properties"
            element={
              <ProtectedRoute permission="property:read" user={user}>
                <PropertiesPage
                  canDeleteProperty={canDeleteProperty}
                  canUpdateProperty={canUpdateProperty}
                  properties={properties}
                  selectedProperty={selectedProperty}
                  onDecommissionProperty={handleDecommissionProperty}
                  onDeleteProperty={handleDeleteProperty}
                  onReactivateProperty={handleReactivateProperty}
                  onSelectProperty={setSelectedPropertyId}
                  onSaveProperty={handleSaveProperty}
                  onPropertiesImported={() => setPropertiesRefreshTick((current) => current + 1)}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/properties/:propertyId/units"
            element={
              <ProtectedRoute anyOf={['unit:read', 'vacancy:read']} user={user}>
                <UnitsPage user={user} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/properties/:propertyId/units/:unitId"
            element={
              <ProtectedRoute permission="unit:read" user={user}>
                <UnitDetailPage user={user} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/units/:unitId"
            element={
              <ProtectedRoute permission="unit:read" user={user}>
                <UnitDetailPage user={user} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/units"
            element={
              <ProtectedRoute anyOf={['unit:read', 'vacancy:read']} user={user}>
                <UnitsPage user={user} />
              </ProtectedRoute>
            }
          />
          <Route path="/tenants" element={<ProtectedRoute permission="tenant:read" user={user}><TenantsPage user={user} /></ProtectedRoute>} />
          <Route path="/owners" element={<ProtectedRoute permission="owner:manage" user={user}><OwnersPage user={user} /></ProtectedRoute>} />
          <Route path="/sales" element={<ProtectedRoute permission="sales:read" user={user}><SalesPage user={user} /></ProtectedRoute>} />
          <Route path="/payments" element={<ProtectedRoute permission="payment:read" user={user}><PaymentsPage currentUserName={user.name} user={user} /></ProtectedRoute>} />
          <Route path="/accounting" element={<ProtectedRoute permission="accounting:read" user={user}><AccountingPage user={user} /></ProtectedRoute>} />
          <Route path="/maintenance" element={<ProtectedRoute permission="maintenance:read" user={user}><MaintenancePage user={user} /></ProtectedRoute>} />
          <Route path="/vendors" element={<ProtectedRoute permission="maintenance:read" user={user}><VendorsPage user={user} /></ProtectedRoute>} />
          <Route path="/documents" element={<ProtectedRoute permission="document:read" user={user}><DocumentsPage user={user} /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute permission="report:read" user={user}><ReportsPage user={user} /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute permission="role:manage" user={user}><SettingsPage /></ProtectedRoute>} />
          <Route path="/settings/rent-collection" element={<ProtectedRoute permission="role:manage" user={user}><RentCollectionPage /></ProtectedRoute>} />
          <Route path="/settings/data-import" element={<ProtectedRoute permission="property:create" user={user}><ImportPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

export default App
