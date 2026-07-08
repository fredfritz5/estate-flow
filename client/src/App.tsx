import { useEffect, useMemo, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster, toast } from 'sonner'
import './App.css'
import { LoginPage, ProtectedRoute, filterByPermission, hasPermission, useAuthSession } from './auth'
import { Sidebar } from './components/Sidebar'
import { Topbar } from './components/Topbar'
import { initialProperties, navItems } from './config/moduleCatalog'
import { optionLabel, uploadDocuments } from './api'
import { AccountingPage } from './modules/accounting'
import { DashboardPage } from './modules/dashboard'
import { DocumentsPage } from './modules/documents'
import { LeasesPage } from './modules/leases'
import { MaintenancePage } from './modules/maintenance'
import { OwnersPage } from './modules/owners'
import { InvoicesPage, PaymentsPage } from './modules/payments'
import { PropertiesPage, UnitsPage, VacanciesPage } from './modules/properties'
import { propertiesApi } from './modules/properties'
import { ReportsPage } from './modules/reports'
import { SalesPage } from './modules/sales'
import { SettingsPage } from './modules/settings'
import { TenantsPage } from './modules/tenants'
import type { FormValues, PropertyRecord } from './types'

function App() {
  return (
    <BrowserRouter>
      <Toaster richColors closeButton position="top-right" />
      <EstateFlowApp />
    </BrowserRouter>
  )
}

function EstateFlowApp() {
  const { error, isLoading, login, logout, user } = useAuthSession()
  const [properties, setProperties] = useState(initialProperties)
  const [selectedPropertyId, setSelectedPropertyId] = useState(initialProperties[0].id)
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

  useEffect(() => {
    if (!user) return
    let active = true
    propertiesApi.list()
      .then(({ data }) => {
        if (active && data.data.length) {
          setProperties(data.data)
          setSelectedPropertyId((current) =>
            data.data.some((property) => property.id === current) ? current : data.data[0].id,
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
  }, [user])

  if (!user) {
    return <LoginPage error={error} isLoading={isLoading} onLogin={login} />
  }

  const selectedProperty =
    properties.find((property) => property.id === selectedPropertyId) || properties[0]
  const canCreateProperty = hasPermission(user, 'property:create')
  const canUpdateProperty = hasPermission(user, 'property:update')

  function handleMarkActive() {
    if (!canUpdateProperty) return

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
      image: files[0] ? URL.createObjectURL(files[0]) : existing?.image || initialProperties[0].image,
      notes: text('description') || existing?.notes || 'New property record.',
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
          <Route
            path="/"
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
                  properties={properties}
                  selectedProperty={selectedProperty}
                  onSelectProperty={setSelectedPropertyId}
                  onSaveProperty={handleSaveProperty}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/properties/:propertyId/units"
            element={
              <ProtectedRoute permission="unit:read" user={user}>
                <UnitsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/units"
            element={
              <ProtectedRoute permission="unit:read" user={user}>
                <UnitsPage />
              </ProtectedRoute>
            }
          />
          <Route path="/vacancies" element={<ProtectedRoute permission="vacancy:read" user={user}><VacanciesPage user={user} /></ProtectedRoute>} />
          <Route path="/tenants" element={<ProtectedRoute permission="tenant:read" user={user}><TenantsPage /></ProtectedRoute>} />
          <Route path="/owners" element={<ProtectedRoute permission="owner:read" user={user}><OwnersPage /></ProtectedRoute>} />
          <Route path="/leases" element={<ProtectedRoute permission="lease:read" user={user}><LeasesPage /></ProtectedRoute>} />
          <Route path="/sales" element={<ProtectedRoute permission="sales:read" user={user}><SalesPage /></ProtectedRoute>} />
          <Route path="/rent" element={<ProtectedRoute permission="rent:read" user={user}><InvoicesPage /></ProtectedRoute>} />
          <Route path="/invoices" element={<ProtectedRoute permission="rent:read" user={user}><InvoicesPage /></ProtectedRoute>} />
          <Route path="/payments" element={<ProtectedRoute permission="payment:read" user={user}><PaymentsPage currentUserName={user.name} /></ProtectedRoute>} />
          <Route path="/accounting" element={<ProtectedRoute permission="accounting:read" user={user}><AccountingPage /></ProtectedRoute>} />
          <Route path="/maintenance" element={<ProtectedRoute permission="maintenance:read" user={user}><MaintenancePage /></ProtectedRoute>} />
          <Route path="/documents" element={<ProtectedRoute permission="document:read" user={user}><DocumentsPage /></ProtectedRoute>} />
          <Route path="/reports" element={<ProtectedRoute permission="report:read" user={user}><ReportsPage /></ProtectedRoute>} />
          <Route path="/settings" element={<ProtectedRoute permission="role:manage" user={user}><SettingsPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  )
}

export default App
