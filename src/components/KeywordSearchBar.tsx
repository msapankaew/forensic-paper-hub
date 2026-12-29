import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { type KeyboardEvent, useMemo, useRef, useState } from 'react'
import {
  getSmartPairSuggestions,
  type KeywordBankGroup,
  searchDictionarySuggestions,
} from '../data/forensicDictionary'
import {
  addTagUnique,
  type KeywordTag,
  mergeTagsWithPendingInput,
  parseRawKeywordToken,
  type SearchOperator,
  splitPositiveAndExclude,
  togglePositiveTag,
} from '../utils/keywords'

interface KeywordSearchBarProps {
  tags: KeywordTag[]
  onTagsChange: (next: KeywordTag[]) => void
  inputValue: string
  onInputValueChange: (val: string) => void
  operator: SearchOperator
  onOperatorChange: (op: SearchOperator) => void
  onSearch: (effectiveTags: KeywordTag[]) => void
  onClear: () => void
  lang: 'en' | 'th'
  starterChips: string[]
  bankGroups: KeywordBankGroup[]
  placeholder: string
  heroMode?: boolean
  testIdPrefix: 'intl' | 'thai'
}

export function KeywordSearchBar({
  tags,
  onTagsChange,
  inputValue,
  onInputValueChange,
  operator,
  onOperatorChange,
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
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1)
  const [bankOpen, setBankOpen] = useState(false)

  const { positive: positiveTags, exclude: excludeTags } = useMemo(
    () => splitPositiveAndExclude(tags),
    [tags],
  )
  const allTagTexts = useMemo(() => tags.map((t) => t.text), [tags])
  const positiveLowerSet = useMemo(
    () => new Set(positiveTags.map((t) => t.toLowerCase())),
    [positiveTags],
  )

  const isTypingExclude = inputValue.trim().startsWith('-')

  const suggestions = useMemo(
    () =>
      searchDictionarySuggestions(
        inputValue,
        allTagTexts,
        lang === 'th' ? 'both' : 'en',
        6,
      ),
    [inputValue, allTagTexts, lang],
  )

  const smartPairs = useMemo(
    () => getSmartPairSuggestions(positiveTags, allTagTexts, lang, 4),
    [positiveTags, allTagTexts, lang],
  )

  const isExcludeOnly =
    positiveTags.length === 0 &&
    excludeTags.length > 0 &&
    inputValue.trim().length === 0

  const commitRawText = (raw: string): KeywordTag[] => {
    const merged = mergeTagsWithPendingInput(tags, raw)
    onTagsChange(merged)
    onInputValueChange('')
    setActiveSuggestionIdx(-1)
    setDropdownOpen(false)
    return merged
  }

  const selectSuggestion = (term: string) => {
    const tag: KeywordTag = { text: term, exclude: isTypingExclude }
    const next = addTagUnique(tags, tag)
    onTagsChange(next)
    onInputValueChange('')
    setActiveSuggestionIdx(-1)
    setDropdownOpen(false)
    inputRef.current?.focus()
  }

  const handleSubmit = () => {
    const effective = inputValue.trim() ? commitRawText(inputValue) : tags
    const { positive } = splitPositiveAndExclude(effective)
    if (positive.length === 0) {
      return
    }
    onSearch(effective)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    // Guard Thai/CJK mobile IME composition so vowels/tone marks are never split prematurely
    if (e.nativeEvent.isComposing || isComposingRef.current) {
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
    if (e.key === ',') {
      if (inputValue.trim()) {
        e.preventDefault()
        commitRawText(inputValue)
      }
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
      if (inputValue.trim()) {
        commitRawText(inputValue)
        return
      }
      handleSubmit()
      return
    }
    if (e.key === 'Backspace' && inputValue === '' && tags.length > 0) {
      onTagsChange(tags.slice(0, -1))
    }
  }

  const handleRemoveTag = (index: number) => {
    onTagsChange(tags.filter((_, i) => i !== index))
    inputRef.current?.focus()
  }

  const handleAppendChip = (term: string) => {
    const next = togglePositiveTag(tags, term)
    onTagsChange(next)
  }

  const handleAddSmartPair = (term: string) => {
    const parsed = parseRawKeywordToken(term)
    if (!parsed) {
      return
    }
    onTagsChange(addTagUnique(tags, { text: parsed.text, exclude: false }))
  }

  const hasContent = tags.length > 0 || inputValue.trim().length > 0

  return (
    <div className="space-y-3">
      {/* Main Tag-Input Box + Search Button */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start">
        <div className="relative flex-1 min-w-0">
          <div
            onClick={() => inputRef.current?.focus()}
            className={`flex min-h-[52px] w-full flex-wrap items-center gap-2 rounded-2xl border-2 bg-white px-3.5 py-2 transition focus-within:border-zinc-900 focus-within:ring-2 focus-within:ring-amber-400/70 ${
              heroMode ? 'border-zinc-300 shadow-xs' : 'border-zinc-300'
            }`}
          >
            <Search
              className="h-5 w-5 shrink-0 text-zinc-400"
              aria-hidden="true"
            />

            {tags.map((tag, idx) => (
              <span
                key={`${tag.exclude ? 'exc' : 'pos'}-${tag.text}`}
                data-testid={`${testIdPrefix}-keyword-tag`}
                data-exclude={tag.exclude ? 'true' : 'false'}
                className={`inline-flex min-h-[36px] max-w-full items-center gap-1.5 rounded-xl border px-3 py-1 text-sm font-semibold ${
                  tag.exclude
                    ? 'border-rose-300 bg-rose-50 text-rose-900'
                    : 'border-amber-400 bg-amber-100 text-zinc-950'
                }`}
              >
                <span className="break-words">
                  {tag.exclude ? `ไม่รวม: ${tag.text}` : tag.text}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleRemoveTag(idx)
                  }}
                  aria-label={`ลบคำค้น ${tag.text}`}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full transition hover:bg-black/10 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </span>
            ))}

            <input
              ref={inputRef}
              id={`${testIdPrefix}-keyword-input`}
              data-testid={`${testIdPrefix}-keyword-input`}
              type="text"
              value={inputValue}
              onChange={(e) => {
                onInputValueChange(e.target.value)
                setDropdownOpen(true)
                setActiveSuggestionIdx(-1)
              }}
              onCompositionStart={() => {
                isComposingRef.current = true
              }}
              onCompositionEnd={() => {
                isComposingRef.current = false
              }}
              onFocus={() => setDropdownOpen(true)}
              onBlur={() => {
                window.setTimeout(() => setDropdownOpen(false), 160)
              }}
              onKeyDown={handleKeyDown}
              placeholder={tags.length === 0 ? placeholder : 'เพิ่มคำค้น หรือ -ตัดคำ'}
              autoComplete="off"
              aria-autocomplete="list"
              aria-expanded={dropdownOpen && suggestions.length > 0}
              aria-controls={`${testIdPrefix}-autosuggest-list`}
              className="min-h-[38px] min-w-[140px] flex-1 bg-transparent py-1 text-base text-zinc-900 placeholder:text-zinc-500 focus:outline-none"
            />
          </div>

          {/* Offline Forensic Auto-Suggest Dropdown (inline on mobile, floating on sm+) */}
          {dropdownOpen && suggestions.length > 0 && (
            <ul
              id={`${testIdPrefix}-autosuggest-list`}
              data-testid={`${testIdPrefix}-autosuggest-list`}
              role="listbox"
              className="mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1.5 shadow-lg sm:absolute sm:left-0 sm:right-0 sm:z-30"
            >
              {suggestions.map((item, idx) => {
                const isHighlighted = idx === activeSuggestionIdx
                return (
                  <li key={item.term} role="option" aria-selected={isHighlighted}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault()
                        selectSuggestion(item.term)
                      }}
                      className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm sm:text-[15px] transition cursor-pointer ${
                        isHighlighted
                          ? 'bg-amber-100 text-zinc-950 font-semibold'
                          : 'text-zinc-800 hover:bg-stone-100'
                      }`}
                    >
                      <span className="min-w-0 break-words">
                        <span className="font-semibold">
                          {isTypingExclude ? `ไม่รวม: ${item.term}` : item.term}
                        </span>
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

        {/* Search & Clear Buttons */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid={`${testIdPrefix}-search-submit`}
            onClick={handleSubmit}
            className="inline-flex min-h-[52px] flex-1 sm:flex-none items-center justify-center gap-2 rounded-2xl bg-zinc-900 px-6 py-2.5 text-base font-semibold text-amber-300 shadow-xs transition hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-amber-500 cursor-pointer"
          >
            <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
            ค้นหา
          </button>

          {hasContent && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-clear-all`}
              onClick={onClear}
              className="inline-flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl border border-zinc-300 bg-white px-4 py-2.5 text-sm sm:text-[15px] font-semibold text-zinc-700 transition hover:bg-stone-100 cursor-pointer"
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ล้าง
            </button>
          )}
        </div>
      </div>

      {/* Exclude-only guard hint */}
      {isExcludeOnly && (
        <p
          data-testid="exclude-only-hint"
          role="status"
          className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-sm font-medium text-rose-900"
        >
          เพิ่มคำค้นหลักอย่างน้อย 1 คำก่อนใช้ -ตัดคำ
        </p>
      )}

      {/* Compact AND / OR Toggle + Collapsed Keyword Bank Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="รูปแบบการรวมคำค้น"
          className="inline-flex rounded-xl border border-zinc-200 bg-stone-100 p-1 gap-1"
        >
          <button
            type="button"
            data-testid={`${testIdPrefix}-op-and`}
            aria-pressed={operator === 'AND'}
            onClick={() => onOperatorChange('AND')}
            className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
              operator === 'AND'
                ? 'bg-zinc-900 text-amber-300 shadow-xs'
                : 'text-zinc-700 hover:bg-white'
            }`}
          >
            AND · ทุกคำ
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-op-or`}
            aria-pressed={operator === 'OR'}
            onClick={() => onOperatorChange('OR')}
            className={`min-h-[44px] rounded-lg px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
              operator === 'OR'
                ? 'bg-zinc-900 text-amber-300 shadow-xs'
                : 'text-zinc-700 hover:bg-white'
            }`}
          >
            OR · คำใดก็ได้
          </button>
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

      {/* Contextual Smart Pair Suggestions */}
      {smartPairs.length > 0 && (
        <div
          data-testid={`${testIdPrefix}-smart-pairs`}
          className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/80 bg-amber-50/70 px-3 py-2"
        >
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-800">
            <Sparkles className="h-4 w-4 text-amber-600 shrink-0" aria-hidden="true" />
            ค้นคู่กัน:
          </span>
          {smartPairs.map((pair) => (
            <button
              key={pair}
              type="button"
              onClick={() => handleAddSmartPair(pair)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-amber-400 bg-white px-3 py-1 text-sm font-medium text-zinc-900 transition hover:bg-amber-100 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
              {pair}
            </button>
          ))}
        </div>
      )}

      {/* 1 Short Row of Starter Keyword Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {starterChips.map((chip) => {
          const isAdded = positiveLowerSet.has(chip.toLowerCase())
          return (
            <button
              key={chip}
              type="button"
              data-testid={`${testIdPrefix}-starter-chip`}
              aria-pressed={isAdded}
              onClick={() => handleAppendChip(chip)}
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
                    const isAdded = positiveLowerSet.has(kw.toLowerCase())
                    return (
                      <button
                        key={kw}
                        type="button"
                        aria-pressed={isAdded}
                        onClick={() => handleAppendChip(kw)}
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
