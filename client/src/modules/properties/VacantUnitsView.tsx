import { useEffect, useMemo, useState } from 'react'
import { Bath, BedDouble, Building2, MapPin, Search } from 'lucide-react'
import { toast } from 'sonner'
import type { User } from '../../types'
import { vacanciesApi, type VacancyRecord, type VacancyResponse } from './vacancies.api'

const emptyResponse: VacancyResponse = {
  data: [],
  total: 0,
  scope: { type: 'portfolio', label: 'Available rental inventory', city: null },
}

function money(value: number) {
  return `KES ${new Intl.NumberFormat('en-KE').format(value)}`
}

export function VacantUnitsView({ propertyId, user }: { propertyId?: string; user: User | null }) {
  const [result, setResult] = useState<VacancyResponse>(emptyResponse)
  const [search, setSearch] = useState('')
  const [city, setCity] = useState('All locations')
  const [maxRent, setMaxRent] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    vacanciesApi.list(propertyId ? { propertyId } : undefined)
      .then(({ data }) => {
        if (active) setResult(data)
      })
      .catch(() => toast.error('Vacant units could not be loaded.'))
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [propertyId])

  const cities = useMemo(
    () => [...new Set(result.data.map((vacancy) => vacancy.city).filter(Boolean) as string[])].sort(),
    [result.data],
  )
  const visibleVacancies = useMemo(() => {
    const term = search.trim().toLowerCase()
    const rentLimit = Number(maxRent)
    return result.data.filter((vacancy) => {
      const matchesSearch = !term || [vacancy.property, vacancy.unitNumber, vacancy.unitType, vacancy.location]
        .some((value) => value?.toLowerCase().includes(term))
      const matchesCity = city === 'All locations' || vacancy.city === city
      const matchesRent = !maxRent || !Number.isFinite(rentLimit) || vacancy.rentAmount <= rentLimit
      return matchesSearch && matchesCity && matchesRent
    })
  }, [city, maxRent, result.data, search])

  const isTenantScope = result.scope.type === 'tenant'

  return (
    <>
      <section className="vacancy-scope page-section">
        <div><MapPin size={19} /><span>Viewing scope</span><strong>{result.scope.label}</strong></div>
        <span>{user?.role}</span>
      </section>

      <section className="vacancy-toolbar page-section" aria-label="Vacancy filters">
        <label className="vacancy-search">
          <Search size={18} />
          <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search property, unit, or area" />
        </label>
        {!isTenantScope ? (
          <label>
            <span>Location</span>
            <select value={city} onChange={(event) => setCity(event.target.value)}>
              <option>All locations</option>
              {cities.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
        ) : null}
        <label>
          <span>Maximum monthly rent</span>
          <input min="0" type="number" value={maxRent} onChange={(event) => setMaxRent(event.target.value)} placeholder="No limit" />
        </label>
        <div className="vacancy-result-count"><strong>{visibleVacancies.length}</strong><span>vacant units</span></div>
      </section>

      {loading ? <p className="api-status page-section">Loading vacant units...</p> : null}
      {!loading && !visibleVacancies.length ? (
        <section className="vacancy-empty page-section">
          <Building2 size={30} />
          <h2>No vacant units found</h2>
          <p>{result.scope.city ? `There are currently no active vacancies in ${result.scope.city}.` : 'No units match the selected filters.'}</p>
        </section>
      ) : null}

      <section className="vacancy-grid page-section" aria-label="Vacant units">
        {visibleVacancies.map((vacancy: VacancyRecord) => (
          <article className="vacancy-card" key={vacancy.id}>
            <div className="vacancy-image">
              {vacancy.imageUrl ? <img src={vacancy.imageUrl} alt={vacancy.property} /> : <Building2 size={34} />}
              <span>{vacancy.availabilityStatus}</span>
            </div>
            <div className="vacancy-card-body">
              <div>
                <p>{vacancy.unitType} · {vacancy.listingType === 'ForSale' ? 'For sale' : 'For rent'}</p>
                <h2>{vacancy.property} · {vacancy.unitNumber}</h2>
              </div>
              <p className="vacancy-location"><MapPin size={15} />{vacancy.location}</p>
              <div className="vacancy-features">
                <span><BedDouble size={16} />{vacancy.bedrooms} bedrooms</span>
                <span><Bath size={16} />{vacancy.bathrooms} bathrooms</span>
              </div>
              <div className="vacancy-price">
                <span>{vacancy.listingType === 'ForSale' ? 'Sale price' : 'Monthly rent'}</span>
                <strong>{money(vacancy.listingType === 'ForSale' ? (vacancy.salePrice || 0) : vacancy.rentAmount)}</strong>
              </div>
            </div>
          </article>
        ))}
      </section>
    </>
  )
}
