import { useState } from 'react'
import { Search } from 'lucide-react'
import { optionId, optionLabel } from '../api/lookups'

export function CheckboxGroupField({
  name,
  onChange,
  options,
  selected,
}: {
  name: string
  onChange?: (value: string) => void
  options: string[]
  selected: string
}) {
  const [query, setQuery] = useState('')
  const selectedIds = new Set(selected.split(',').filter(Boolean))
  const matches = options.filter((option) =>
    optionLabel(option).toLowerCase().includes(query.toLowerCase()),
  )

  function toggle(id: string, checked: boolean) {
    const next = new Set(selectedIds)
    if (checked) next.add(id)
    else next.delete(id)
    onChange?.(Array.from(next).join(','))
  }

  return (
    <div className="checkbox-group-field">
      <div className="checkbox-group-search">
        <Search size={16} />
        <input
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Search ${name}`}
          type="text"
          value={query}
        />
      </div>
      <div className="checkbox-group-options">
        {matches.length ? (
          matches.map((option) => {
            const id = optionId(option)
            return (
              <label className="checkbox-group-option" key={option}>
                <input
                  checked={selectedIds.has(id)}
                  name={name}
                  onChange={(event) => toggle(id, event.target.checked)}
                  type="checkbox"
                  value={id}
                />
                {optionLabel(option)}
              </label>
            )
          })
        ) : (
          <p className="checkbox-group-empty">No matching options</p>
        )}
      </div>
    </div>
  )
}
