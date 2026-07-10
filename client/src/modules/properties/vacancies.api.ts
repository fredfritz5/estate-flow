import { apiAssetUrl, apiClient } from '../../api/http'

export type VacancyRecord = {
  id: number
  unitNumber: string
  unitType: string
  listingType: string
  bedrooms: number
  bathrooms: number
  rentAmount: number
  salePrice: number | null
  availabilityStatus: string
  propertyId: string
  property: string
  location: string
  city: string | null
  owner: string
  imageUrl: string | null
}

export type VacancyResponse = {
  data: VacancyRecord[]
  total: number
  scope: { type: 'portfolio' | 'owner' | 'tenant'; label: string; city: string | null }
}

export const vacanciesApi = {
  list: async (filters?: { propertyId?: string }) => {
    const response = await apiClient.get<VacancyResponse>('/rentals/vacancies', { params: filters })
    return {
      ...response,
      data: {
        ...response.data,
        data: response.data.data.map((vacancy) => ({
          ...vacancy,
          imageUrl: vacancy.imageUrl ? apiAssetUrl(vacancy.imageUrl) : null,
        })),
      },
    }
  },
}
