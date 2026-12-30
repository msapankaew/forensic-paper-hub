import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  getSmartPairSuggestions,
  type KeywordBankGroup,
  searchDictionarySuggestions,
} from '../data/forensicDictionary'
import {
  appendFreeTextTerm,
  applySuggestionToQuery,
  isTermPresentInQuery,
  toggleFreeTextTerm,
} from '../utils/keywords'
import { normalizeFreeTextQuery } from '../utils/queryBuilder'

interface KeywordSearchBarProps {
  value: string
  onChange: (next: string) => void
  onSearch: (query: string) => void
  onClear: () => void
  lang: 'en' | 'th'
  starterChips: string[]
  bankGroups: KeywordBankGroup[]
  placeholder: string
  heroMode?: boolean
  testIdPrefix: 'intl' | 'thai'
}

export function KeywordSearchBar({
  value,
  onChange,
  onSearch,
  onClear,
  lang,
  starterChips,
  bankGroups,
  placeholder,
  heroMode = false,
  testIdPrefix,
}: KeywordSearchBarProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const isComposingRef = useRef(false)
  const blurTimerRef = useRef<number | null>(null)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1)
  const [bankOpen, setBankOpen] = useState(false)

  useEffect(() => {
    return () => {
      if (blurTimerRef.current !== null) {
        window.clearTimeout(blurTimerRef.current)
        blurTimerRef.current = null
      }
    }
  }, [])

  const clearPendingBlurTimer = () => {
    if (blurTimerRef.current !== null) {
      window.clearTimeout(blurTimerRef.current)
      blurTimerRef.current = null
    }
  }

  const suggestions = useMemo(
    () =>
      searchDictionarySuggestions(
        value,
        lang === 'th' ? 'both' : 'en',
        6,
      ),
    [value, lang],
  )

  const smartPairs = useMemo(
    () => getSmartPairSuggestions(value, lang, 4),
    [value, lang],
  )

  const selectSuggestion = (term: string) => {
    clearPendingBlurTimer()
    const liveValue = inputRef.current?.value ?? value
    const next = applySuggestionToQuery(liveValue, term)
    onChange(next)
    setActiveSuggestionIdx(-1)
    setDropdownOpen(false)
    inputRef.current?.focus()
  }

  const handleSubmit = () => {
    clearPendingBlurTimer()
    isComposingRef.current = false
    setDropdownOpen(false)
    setActiveSuggestionIdx(-1)

    const liveValue = inputRef.current?.value ?? value
    const normalized = normalizeFreeTextQuery(liveValue)
    if (!normalized) {
      return
    }
    if (liveValue !== value) {
      onChange(liveValue)
    }
    onSearch(normalized)
  }

  const handleFormSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    // Never block explicit <form onSubmit> or "ค้นหา" button clicks with isComposingRef
    handleSubmit()
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Only skip Enter when the browser reports active IME composition (isComposing / keyCode 229).
    // Never let a stale isComposingRef permanently block submission on Android browsers.
    const isImeComposing = e.nativeEvent.isComposing === true || e.keyCode === 229
    if (isImeComposing) {
      return
    }

    if (e.key === 'ArrowDown' && suggestions.length > 0) {
      e.preventDefault()
      setDropdownOpen(true)
      setActiveSuggestionIdx((prev) => (prev + 1) % suggestions.length)
      return
    }
    if (e.key === 'ArrowUp' && suggestions.length > 0) {
      e.preventDefault()
      setDropdownOpen(true)
      setActiveSuggestionIdx((prev) =>
        prev <= 0 ? suggestions.length - 1 : prev - 1,
      )
      return
    }
    if (e.key === 'Escape') {
      setDropdownOpen(false)
      setActiveSuggestionIdx(-1)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (
        dropdownOpen &&
        activeSuggestionIdx >= 0 &&
        activeSuggestionIdx < suggestions.length
      ) {
        selectSuggestion(suggestions[activeSuggestionIdx].term)
        return
      }
      handleSubmit()
    }
  }

  const handleToggleChip = (term: string) => {
    const next = toggleFreeTextTerm(value, term)
    onChange(next)
    setDropdownOpen(false)
    setActiveSuggestionIdx(-1)
  }

  const handleAppendSmartPair = (term: string) => {
    const next = appendFreeTextTerm(value, term)
    onChange(next)
    setDropdownOpen(false)
    setActiveSuggestionIdx(-1)
    inputRef.current?.focus()
  }

  const handleClearInput = () => {
    clearPendingBlurTimer()
    isComposingRef.current = false
    setDropdownOpen(false)
    setActiveSuggestionIdx(-1)
    onClear()
    inputRef.current?.focus()
  }

  const hasContent = value.length > 0

  return (
    <div className="space-y-3">
      {/* Google-Style Single Clean Free-Text Search Form + Auto-Suggest Strictly Below */}
      <div className="relative">
        <form
          onSubmit={handleFormSubmit}
          className="flex flex-col gap-2.5 sm:flex-row sm:items-stretch"
        >
          <div className="min-w-0 flex-1">
            <div
              onClick={() => inputRef.current?.focus()}
              className={`flex min-h-[52px] w-full items-center gap-2 rounded-2xl border-2 bg-white pl-3.5 pr-2 py-1.5 transition focus-within:border-zinc-900 focus-within:ring-2 focus-within:ring-amber-400/70 ${
                heroMode ? 'border-zinc-300 shadow-xs' : 'border-zinc-300'
              }`}
            >
              <Search
                className="h-5 w-5 shrink-0 text-zinc-400"
                aria-hidden="true"
              />

              <input
                ref={inputRef}
                id={`${testIdPrefix}-keyword-input`}
                data-testid={`${testIdPrefix}-keyword-input`}
                type="text"
                enterKeyHint="search"
                value={value}
                onChange={(e) => {
                  onChange(e.target.value)
                  setDropdownOpen(true)
                  setActiveSuggestionIdx(-1)
                }}
                onCompositionStart={() => {
                  isComposingRef.current = true
                }}
                onCompositionEnd={() => {
                  isComposingRef.current = false
                }}
                onFocus={() => {
                  clearPendingBlurTimer()
                  setDropdownOpen(true)
                }}
                onBlur={() => {
                  isComposingRef.current = false
                  clearPendingBlurTimer()
                  blurTimerRef.current = window.setTimeout(() => {
                    blurTimerRef.current = null
                    setDropdownOpen(false)
                  }, 180)
                }}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                autoComplete="off"
                aria-autocomplete="list"
                aria-expanded={dropdownOpen && suggestions.length > 0}
                aria-controls={`${testIdPrefix}-autosuggest-list`}
                className="min-h-[40px] min-w-0 flex-1 bg-transparent py-1 text-base text-zinc-900 placeholder:text-zinc-500 focus:outline-none"
              />

              {hasContent && (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-clear-input`}
                  onClick={(e) => {
                    e.stopPropagation()
                    handleClearInput()
                  }}
                  aria-label="ล้างคำค้น"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-500 transition hover:bg-stone-100 hover:text-zinc-900 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {/* Primary Search Button — always attached to the input row, never below auto-suggest */}
          <div className="flex items-center shrink-0">
            <button
              type="submit"
              data-testid={`${testIdPrefix}-search-submit`}
              className="inline-flex min-h-[52px] w-full sm:w-auto items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-6 py-2.5 text-base font-semibold text-amber-300 shadow-xs transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
            >
              <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
              ค้นหา
            </button>
          </div>
        </form>

        {/* Offline Forensic Auto-Suggest Dropdown — rendered BELOW the input + Search button row */}
        {dropdownOpen && suggestions.length > 0 && (
          <ul
            id={`${testIdPrefix}-autosuggest-list`}
            data-testid={`${testIdPrefix}-autosuggest-list`}
            role="listbox"
            className="mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg sm:absolute sm:left-0 sm:right-0 sm:top-full sm:z-30"
          >
            {suggestions.map((item, idx) => {
              const isHighlighted = idx === activeSuggestionIdx
              return (
                <li key={item.term} role="option" aria-selected={isHighlighted}>
                  <button
                    type="button"
                    onPointerDown={(e) => {
                      if (e.pointerType !== 'touch') {
                        e.preventDefault()
                      }
                    }}
                    onMouseDown={(e) => {
                      e.preventDefault()
                    }}
                    onClick={() => {
                      selectSuggestion(item.term)
                    }}
                    className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm sm:text-[15px] transition cursor-pointer ${
                      isHighlighted
                        ? 'bg-amber-100 text-zinc-950 font-semibold'
                        : 'text-zinc-800 hover:bg-stone-100'
                    }`}
                  >
                    <span className="min-w-0 break-words">
                      <span className="font-semibold">{item.term}</span>
                      {item.bilingualHint && (
                        <span className="ml-2 text-sm text-zinc-500">
                          {item.bilingualHint}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 rounded-md bg-stone-100 px-2 py-0.5 text-sm text-zinc-600">
                      {item.category}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {/* Contextual Smart Pair Suggestions ("ค้นเพิ่ม:") */}
      {smartPairs.length > 0 && (
        <div
          data-testid={`${testIdPrefix}-smart-pairs`}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50/70 px-3 py-2"
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-800">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
            ค้นเพิ่ม:
          </span>
          {smartPairs.map((pair) => (
            <button
              key={pair}
              type="button"
              onClick={() => handleAppendSmartPair(pair)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-amber-400 bg-white px-3 py-1 text-sm font-medium text-zinc-900 transition hover:bg-amber-100 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
              {pair}
            </button>
          ))}
        </div>
      )}

      {/* Starter Keyword Chips + Collapsed Keyword Bank Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {starterChips.map((chip) => {
            const isAdded = isTermPresentInQuery(value, chip)
            return (
              <button
                key={chip}
                type="button"
                data-testid={`${testIdPrefix}-starter-chip`}
                aria-pressed={isAdded}
                onClick={() => handleToggleChip(chip)}
                className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border px-3.5 py-1.5 text-sm font-medium transition cursor-pointer ${
                  isAdded
                    ? 'border-zinc-900 bg-zinc-900 text-amber-300 font-semibold'
                    : 'border-zinc-300 bg-[#FAFAF8] text-zinc-800 hover:border-amber-400 hover:bg-amber-50'
                }`}
              >
                {!isAdded && <Plus className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />}
                {chip}
              </button>
            )
          })}
        </div>

        <button
          type="button"
          data-testid={`${testIdPrefix}-keyword-bank-toggle`}
          aria-expanded={bankOpen}
          onClick={() => setBankOpen((prev) => !prev)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-zinc-800 transition hover:border-amber-400 hover:bg-amber-50 cursor-pointer"
        >
          <BookOpen className="h-4 w-4 text-amber-700 shrink-0" aria-hidden="true" />
          คลังคำค้น
          {bankOpen ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Collapsible Keyword Bank */}
      {bankOpen && (
        <div
          data-testid={`${testIdPrefix}-keyword-bank-panel`}
          className="rounded-2xl border border-zinc-200 bg-[#FAFAF8] p-3.5 sm:p-4"
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {bankGroups.map((group) => (
              <div
                key={group.id}
                className="rounded-xl border border-zinc-200 bg-white p-3 space-y-2"
              >
                <h3 className="text-sm font-bold text-zinc-900">{group.title}</h3>
                <div className="flex flex-wrap gap-1.5">
                  {group.keywords.map((kw) => {
                    const isAdded = isTermPresentInQuery(value, kw)
                    return (
                      <button
                        key={kw}
                        type="button"
                        aria-pressed={isAdded}
                        onClick={() => handleToggleChip(kw)}
                        className={`inline-flex min-h-[44px] items-center gap-1 rounded-full border px-3 py-1 text-sm font-medium transition cursor-pointer ${
                          isAdded
                            ? 'border-zinc-900 bg-zinc-900 text-amber-300 font-semibold'
                            : 'border-zinc-200 bg-[#FAFAF8] text-zinc-800 hover:border-amber-400 hover:bg-amber-50'
                        }`}
                      >
                        {!isAdded && <Plus className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />}
                        {kw}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
