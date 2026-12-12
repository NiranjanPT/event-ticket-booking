import type { Category, EventFilters } from '../../api/types'
import { localDateToIso, rupeesToPaise } from '../../lib/form-values'

// The URL holds what people typed (dates as YYYY-MM-DD, prices in rupees), so a link shows the
// same form. Only toEventFilters converts to the API's values.
export const FILTER_KEYS = ['name', 'venue', 'category', 'from', 'to', 'minPrice', 'maxPrice'] as const
export type FilterKey = (typeof FILTER_KEYS)[number]
export type FilterValues = Record<FilterKey, string>

export const EMPTY_FILTERS: FilterValues = { name: '', venue: '', category: '', from: '', to: '', minPrice: '', maxPrice: '' }

export function filterValuesFrom(params: URLSearchParams): FilterValues {
  const values = { ...EMPTY_FILTERS }
  for (const key of FILTER_KEYS) values[key] = params.get(key) ?? ''
  return values
}

export function searchParamsFrom(values: FilterValues): URLSearchParams {
  const params = new URLSearchParams()
  for (const key of FILTER_KEYS) {
    if (values[key].trim() !== '') params.set(key, values[key])
  }
  return params
}

function textOrUndefined(text: string): string | undefined {
  const trimmed = text.trim()
  return trimmed === '' ? undefined : trimmed
}

export function toEventFilters(values: FilterValues): EventFilters {
  const filters: EventFilters = {
    name: textOrUndefined(values.name),
    venue: textOrUndefined(values.venue),
    // An unknown category from a hand-edited URL is sent as is: the API answers with details.category.
    category: textOrUndefined(values.category) as Category | undefined,
    from: values.from ? localDateToIso(values.from, 'start') : undefined,
    to: values.to ? localDateToIso(values.to, 'end') : undefined,
    minPrice: rupeesToPaise(values.minPrice),
    maxPrice: rupeesToPaise(values.maxPrice),
  }
  return Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined))
}
