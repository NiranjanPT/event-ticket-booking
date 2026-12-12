import { type FormEvent, useId, useState } from 'react'
import { CATEGORIES } from '../../api/types'
import { SearchIcon } from '../../components/ui/icons'
import { SelectField } from '../../components/ui/select-field'
import { TextField } from '../../components/ui/text-field'
import { CATEGORY_LABELS } from '../../lib/categories'
import type { FieldErrors } from '../../lib/form-errors'
import type { FilterKey, FilterValues } from './event-filters'

const CATEGORY_OPTIONS = [{ value: '', label: 'All categories' }, ...CATEGORIES.map((value) => ({ value, label: CATEGORY_LABELS[value] }))]

interface FilterBarProps {
  // What the URL holds. The form edits a draft and writes it back only on Search.
  initial: FilterValues
  errors: FieldErrors
  onSearch: (values: FilterValues) => void
  onClear: () => void
}

export function FilterBar({ initial, errors, onSearch, onClear }: FilterBarProps) {
  const [values, setValues] = useState(initial)
  const [showMore, setShowMore] = useState(false)
  const moreId = useId()

  function field(key: FilterKey) {
    return { value: values[key], onChange: (value: string) => setValues({ ...values, [key]: value }), error: errors[key] }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    onSearch(values)
  }

  return (
    <form
      role="search"
      aria-label="Filter events"
      onSubmit={handleSubmit}
      noValidate
      className="mt-6 rounded-2xl bg-white p-4 text-slate-900 shadow-xl ring-1 ring-black/5 sm:p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Below md, name and category stay in view and the rest fold away. The md:order classes keep the desktop
            order (name, venue, category, prices, dates) while the DOM groups the foldable fields under one id. */}
        <div className="md:order-1">
          <TextField label="Event name" placeholder="e.g. Jazz" {...field('name')} />
        </div>
        <div className="md:order-3">
          <SelectField label="Category" options={CATEGORY_OPTIONS} {...field('category')} />
        </div>
        <button
          type="button"
          aria-expanded={showMore}
          aria-controls={moreId}
          onClick={() => setShowMore(!showMore)}
          className="text-left text-sm font-semibold text-indigo-700 hover:text-indigo-900 sm:col-span-2 md:hidden"
        >
          More filters
        </button>
        <div id={moreId} className={showMore ? 'contents' : 'hidden md:contents'}>
          <div className="md:order-2">
            <TextField label="Venue" placeholder="e.g. Mumbai" {...field('venue')} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:order-4">
            <TextField label="Min price (₹)" inputMode="decimal" placeholder="0" {...field('minPrice')} />
            <TextField label="Max price (₹)" inputMode="decimal" placeholder="Any" {...field('maxPrice')} />
          </div>
          <div className="md:order-5">
            <TextField label="From" type="date" {...field('from')} />
          </div>
          <div className="md:order-6">
            <TextField label="To" type="date" {...field('to')} />
          </div>
        </div>
        <div className="flex items-end gap-3 sm:col-span-2 md:order-7">
          <button
            type="submit"
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            <SearchIcon />
            Search
          </button>
          <button
            type="button"
            onClick={onClear}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-medium text-slate-700 hover:bg-slate-50"
          >
            Clear filters
          </button>
        </div>
      </div>
    </form>
  )
}
