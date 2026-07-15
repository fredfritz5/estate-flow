import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'

type SearchableSelectProps = {
  label: string
  name: string
  options: string[]
  placeholder?: string
  required?: boolean
  invalid?: boolean
  value?: string
  onChange?: (value: string) => void
  readOnly?: boolean
}

function optionParts(option: string) {
  const separator = option.indexOf(' - ')
  return separator > -1
    ? { id: option.slice(0, separator), label: option.slice(separator + 3) }
    : { id: '', label: option }
}

export function SearchableSelect({
  label,
  name,
  options,
  placeholder = `Search ${label.toLowerCase()}`,
  required,
  invalid,
  value,
  onChange,
  readOnly,
}: SearchableSelectProps) {
  const listId = useId()
  const containerRef = useRef<HTMLDivElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState(value || '')
  const [selected, setSelected] = useState(value || '')
  const [activeIndex, setActiveIndex] = useState(-1)
  const matches = options.filter((option) => option.toLowerCase().includes(query.toLowerCase()))

  function closeMenu() {
    setIsOpen(false)
    setQuery(selected)
    setActiveIndex(-1)
  }

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false)
        setQuery(selected)
        setActiveIndex(-1)
      }
    }

    document.addEventListener('mousedown', closeOnOutsideClick)
    return () => document.removeEventListener('mousedown', closeOnOutsideClick)
  }, [selected])

  function choose(option: string) {
    setSelected(option)
    setQuery(option)
    setIsOpen(false)
    onChange?.(option)
  }

  function renderOption(option: string) {
    if (name !== 'propertyId') return <span>{option}</span>
    const parts = optionParts(option)
    return (
      <span className="property-option">
        <span className="property-option-id">{parts.id || option}</span>
        {parts.id ? <span className="property-option-name">{parts.label}</span> : null}
      </span>
    )
  }

  return (
    <div className="searchable-select" ref={containerRef}>
      <div className="searchable-select-input">
        <Search size={17} />
        <input
          aria-autocomplete="list"
          aria-controls={listId}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
          aria-label={label}
          autoComplete="off"
          readOnly={readOnly}
          onClick={() => {
            if (readOnly) return
            if (!isOpen) {
              setQuery('')
              setActiveIndex(-1)
              setIsOpen(true)
            }
          }}
          onChange={(event) => {
            if (readOnly) return
            setQuery(event.target.value)
            setSelected('')
            setActiveIndex(-1)
            setIsOpen(true)
          }}
          onBlur={() => {
            window.setTimeout(() => {
              if (!containerRef.current?.contains(document.activeElement)) closeMenu()
            }, 0)
          }}
          onFocus={() => {
            if (readOnly) return
            setQuery('')
            setActiveIndex(-1)
            setIsOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActiveIndex((index) => Math.min(index + 1, matches.length - 1))
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActiveIndex((index) => Math.max(index - 1, 0))
            }
            if (event.key === 'Enter' && isOpen && matches[activeIndex]) {
              event.preventDefault()
              choose(matches[activeIndex])
            }
            if (event.key === 'Escape') closeMenu()
          }}
          placeholder={placeholder}
          role="combobox"
          value={query}
        />
        <ChevronDown className={isOpen ? 'is-open' : ''} size={17} />
      </div>
      <input name={name} type="hidden" value={selected} />
      {required && invalid && !selected ? <span className="field-requirement">Select an option</span> : null}
      {isOpen ? (
        <div className="searchable-options" id={listId} role="listbox">
          {matches.length ? (
            matches.map((option, index) => (
              <button
                aria-selected={selected === option}
                className={`${index === activeIndex ? 'is-active' : ''} ${selected === option ? 'is-selected' : ''}`}
                key={option}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                role="option"
                type="button"
              >
                {renderOption(option)}
                {selected === option ? <Check size={16} /> : null}
              </button>
            ))
          ) : (
            <p>No matching options</p>
          )}
        </div>
      ) : null}
    </div>
  )
}
