import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { InternationalTab } from '../components/InternationalTab'
import { KeywordSearchBar } from '../components/KeywordSearchBar'
import { PaperCard } from '../components/PaperCard'
import { PrivacyBanner } from '../components/PrivacyBanner'
import { ThaiTab } from '../components/ThaiTab'
import {
  EN_KEYWORD_BANK_GROUPS,
  EN_STARTER_CHIPS,
  TH_KEYWORD_BANK_GROUPS,
  TH_STARTER_CHIPS,
} from '../data/forensicDictionary'
import { PRIVACY_BANNER_TEXT } from '../data/presets'
import { clearSessionCache } from '../services/cache'
import type { PaperItem } from '../types/paper'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

function setNativeInputValue(input: HTMLInputElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value',
  )
  descriptor?.set?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

beforeEach(() => {
  window.localStorage.clear()
  clearSessionCache()
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Minimalist Header, Branding, Footer Removal & Privacy Note', () => {
  it('renders crisp header with Fingerprint icon, Forensic Lab SUT, Forensic Paper Hub, crisp tab labels, and zero footer', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ source: 'Mock', updatedAt: '2026-12', journals: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await act(async () => {
      root.render(<App />)
    })

    const header = container.querySelector('header')
    expect(header).not.toBeNull()
    expect(header?.textContent).toContain('Forensic Lab, SUT')
    expect(header?.textContent).toContain('Forensic Paper Hub')
    expect(header?.textContent).not.toContain('ศูนย์ช่วย')
    expect(container.textContent).not.toContain('ศูนย์ช่วย')

    const fpIcon = container.querySelector('svg[data-testid="brand-fingerprint-icon"]')
    expect(fpIcon).not.toBeNull()

    const intlTab = container.querySelector('#tab-international')
    const thaiTab = container.querySelector('#tab-thai')
    expect(intlTab?.textContent?.trim()).toBe('เปเปอร์ต่างประเทศ')
    expect(thaiTab?.textContent?.trim()).toBe('เปเปอร์ไทย / วิทยานิพนธ์')

    // Zero footer elements exist on the page
    expect(container.querySelectorAll('footer')).toHaveLength(0)

    // No AND/OR toggle buttons or old keyword tag pills in Google-style free-text search bar
    expect(container.querySelector('[data-testid="intl-op-and"]')).toBeNull()
    expect(container.querySelector('[data-testid="intl-op-or"]')).toBeNull()
    expect(container.querySelector('[data-testid="intl-keyword-tag"]')).toBeNull()

    // Secondary tools start collapsed
    expect(container.querySelector('[data-testid="intl-keyword-bank-panel"]')).toBeNull()
    expect(container.querySelector('[data-testid="intl-filter-panel"]')).toBeNull()
    expect(container.querySelector('[data-testid="search-query-panel"]')).toBeNull()
  })

  it('renders PrivacyBanner as an ultra-short 1-line note', () => {
    act(() => {
      root.render(<PrivacyBanner />)
    })
    const note = container.querySelector('[data-testid="privacy-note"]')
    expect(note).not.toBeNull()
    expect(note?.textContent).toContain(PRIVACY_BANNER_TEXT)
    expect(note?.textContent).toContain('ค้นหาด้วยคำวิชาการทั่วไปเท่านั้น')
  })
})

describe('KeywordSearchBar Google-style free-text input, IME guard & PaperCard ThaiJO button', () => {
  it('ignores Enter while Thai IME is composing and submits directly once composition finishes', () => {
    const onChange = vi.fn()
    const onSearch = vi.fn()
    const onClear = vi.fn()

    act(() => {
      root.render(
        <KeywordSearchBar
          value="ดีเอ็นเอสัมผัส รอยลายนิ้วมือแฝง"
          onChange={onChange}
          onSearch={onSearch}
          onClear={onClear}
          lang="th"
          starterChips={TH_STARTER_CHIPS}
          bankGroups={TH_KEYWORD_BANK_GROUPS}
          placeholder="พิมพ์คำค้นไทย/อังกฤษ เว้นวรรค หรือประโยค..."
          testIdPrefix="thai"
        />,
      )
    })

    const input = container.querySelector(
      '[data-testid="thai-keyword-input"]',
    ) as HTMLInputElement
    expect(input).not.toBeNull()

    // Inline × clear button appears when non-empty
    expect(container.querySelector('[data-testid="thai-clear-input"]')).not.toBeNull()
    // No AND/OR buttons
    expect(container.querySelector('[data-testid="thai-op-and"]')).toBeNull()
    expect(container.querySelector('[data-testid="thai-op-or"]')).toBeNull()

    // Simulate active IME composition (isComposing = true) on Enter
    act(() => {
      const enterComposing = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        isComposing: true,
      })
      input.dispatchEvent(enterComposing)
    })

    expect(onSearch).not.toHaveBeenCalled()

    // Simulate Android IME keyCode 229 on Enter
    act(() => {
      const key229 = new KeyboardEvent('keydown', {
        key: 'Enter',
        keyCode: 229,
        bubbles: true,
        cancelable: true,
        isComposing: false,
      })
      input.dispatchEvent(key229)
    })

    expect(onSearch).not.toHaveBeenCalled()

    // Simulate normal Enter when composition is complete (isComposing = false)
    act(() => {
      const normalEnter = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        isComposing: false,
      })
      input.dispatchEvent(normalEnter)
    })

    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith('ดีเอ็นเอสัมผัส รอยลายนิ้วมือแฝง')
  })

  it('never gets stuck after missing compositionend and never blocks clicking ค้นหา', () => {
    const onSearch = vi.fn()

    function ControlledHarness() {
      const [val, setVal] = useState('')
      return (
        <KeywordSearchBar
          value={val}
          onChange={setVal}
          onSearch={onSearch}
          onClear={() => setVal('')}
          lang="th"
          starterChips={TH_STARTER_CHIPS}
          bankGroups={TH_KEYWORD_BANK_GROUPS}
          placeholder="พิมพ์คำค้นไทย/อังกฤษ เว้นวรรค หรือประโยค..."
          testIdPrefix="thai"
        />
      )
    }

    act(() => {
      root.render(<ControlledHarness />)
    })

    const input = container.querySelector(
      '[data-testid="thai-keyword-input"]',
    ) as HTMLInputElement
    const submitBtn = container.querySelector(
      '[data-testid="thai-search-submit"]',
    ) as HTMLButtonElement

    // Simulate Android IME compositionstart WITHOUT a matching compositionend
    act(() => {
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
      setNativeInputValue(input, 'การตรวจคราบเลือด')
    })

    // Clicking "ค้นหา" MUST still submit immediately (never blocked by isComposingRef)
    act(() => {
      submitBtn.click()
    })

    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith('การตรวจคราบเลือด')

    // Even after another compositionstart + blur (no compositionend), Enter MUST work once isComposing is false
    act(() => {
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }))
      input.dispatchEvent(new FocusEvent('blur', { bubbles: true }))
      setNativeInputValue(input, 'การตรวจสารเสพติดในเส้นผม')
      input.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
          isComposing: false,
        }),
      )
    })

    expect(onSearch).toHaveBeenCalledTimes(2)
    expect(onSearch).toHaveBeenLastCalledWith('การตรวจสารเสพติดในเส้นผม')
  })

  it('submits arbitrary custom EN/TH queries not in dictionary via button or Enter and renders dropdown BELOW form', () => {
    const onSearch = vi.fn()

    function ControlledEnHarness() {
      const [val, setVal] = useState('')
      return (
        <KeywordSearchBar
          value={val}
          onChange={setVal}
          onSearch={onSearch}
          onClear={() => setVal('')}
          lang="en"
          starterChips={EN_STARTER_CHIPS}
          bankGroups={EN_KEYWORD_BANK_GROUPS}
          placeholder="Search..."
          testIdPrefix="intl"
        />
      )
    }

    act(() => {
      root.render(<ControlledEnHarness />)
    })

    const input = container.querySelector(
      '[data-testid="intl-keyword-input"]',
    ) as HTMLInputElement
    const submitBtn = container.querySelector(
      '[data-testid="intl-search-submit"]',
    ) as HTMLButtonElement
    const form = submitBtn.closest('form')
    expect(form).not.toBeNull()

    // Focus and type a custom query whose trailing word triggers auto-suggest
    act(() => {
      input.focus()
      setNativeInputValue(input, 'custom test shedder')
    })

    const dropdown = container.querySelector('[data-testid="intl-autosuggest-list"]')
    expect(dropdown).not.toBeNull()
    // Dropdown MUST live AFTER the <form> (never between input and Search button)
    expect(form!.contains(dropdown)).toBe(false)
    expect(
      Boolean(form!.compareDocumentPosition(dropdown!) & Node.DOCUMENT_POSITION_FOLLOWING),
    ).toBe(true)

    // Clicking "ค้นหา" while dropdown is open closes dropdown and submits exact custom query immediately
    act(() => {
      submitBtn.click()
    })

    expect(onSearch).toHaveBeenCalledTimes(1)
    expect(onSearch).toHaveBeenCalledWith('custom test shedder')
    expect(container.querySelector('[data-testid="intl-autosuggest-list"]')).toBeNull()

    // Completely custom non-dictionary English sentence submits cleanly on Enter
    act(() => {
      setNativeInputValue(input, 'luminol chemiluminescence aging bloodstain')
      input.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Enter',
          bubbles: true,
          cancelable: true,
          isComposing: false,
        }),
      )
    })

    expect(onSearch).toHaveBeenCalledTimes(2)
    expect(onSearch).toHaveBeenLastCalledWith('luminol chemiluminescence aging bloodstain')
  })

  it('triggers real /api/openalex fetch on InternationalTab and ThaiTab even when localStorage contains legacy 21af8da objects', async () => {
    const legacyPayload = JSON.stringify([{ tags: ['shedder'], operator: 'AND' }])
    window.localStorage.setItem('fph_recent_searches_v1:en', legacyPayload)
    window.localStorage.setItem('fph_recent_searches_v2:en', legacyPayload)
    window.localStorage.setItem('fph_recent_searches_v3:en', legacyPayload)
    window.localStorage.setItem('fph_recent_searches_v1:th', legacyPayload)
    window.localStorage.setItem('fph_recent_searches_v2:th', legacyPayload)
    window.localStorage.setItem('fph_recent_searches_v3:th', legacyPayload)

    const requestedUrls: string[] = []
    const fetchMock = vi.fn().mockImplementation((inputUrl: RequestInfo | URL) => {
      requestedUrls.push(String(inputUrl))
      return Promise.resolve(
        new Response(
          JSON.stringify({
            meta: { count: 1, page: 1, per_page: 10 },
            results: [
              {
                id: 'https://openalex.org/W-CUSTOM-1',
                title: 'Custom Bloodstain Forensic Study',
                publication_year: 2026,
                cited_by_count: 2,
                type: 'article',
                authorships: [{ author: { display_name: 'Dr. Forensic' } }],
                primary_location: {
                  landing_page_url: 'https://example.org/paper/1',
                  source: { display_name: 'Forensic Journal', issn: ['1872-4973'] },
                },
              },
            ],
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    // 1. InternationalTab custom query submit
    await act(async () => {
      root.render(
        <InternationalTab
          scimagoDataset={null}
          scimagoIndex={new Map()}
          tciIndex={new Map()}
        />,
      )
    })

    const intlInput = container.querySelector(
      '[data-testid="intl-keyword-input"]',
    ) as HTMLInputElement
    const intlSubmit = container.querySelector(
      '[data-testid="intl-search-submit"]',
    ) as HTMLButtonElement

    await act(async () => {
      setNativeInputValue(intlInput, 'shedder custom test')
    })
    await act(async () => {
      intlSubmit.click()
    })

    expect(requestedUrls.length).toBeGreaterThanOrEqual(1)
    expect(requestedUrls[0]).toContain('/api/openalex?')
    expect(new URL(requestedUrls[0], 'http://localhost').searchParams.get('search')).toBe(
      'shedder custom test',
    )

    // 2. ThaiTab custom non-dictionary query submit
    requestedUrls.length = 0
    await act(async () => {
      root.render(<ThaiTab scimagoIndex={new Map()} tciIndex={new Map()} />)
    })

    const thaiInput = container.querySelector(
      '[data-testid="thai-keyword-input"]',
    ) as HTMLInputElement
    const thaiSubmit = container.querySelector(
      '[data-testid="thai-search-submit"]',
    ) as HTMLButtonElement

    await act(async () => {
      setNativeInputValue(thaiInput, 'การตรวจคราบเลือด')
    })
    await act(async () => {
      thaiSubmit.click()
    })

    expect(requestedUrls.length).toBeGreaterThanOrEqual(1)
    expect(requestedUrls[0]).toContain('/api/openalex?')
    const thaiParams = new URL(requestedUrls[0], 'http://localhost').searchParams
    expect(thaiParams.get('search')).toBe('การตรวจคราบเลือด')
    expect(thaiParams.get('filter')).toContain('primary_location.source.country_code:TH')
  })

  it('labels primary link as เปิดบทความ ThaiJO when PaperCard resolvedUrl is hosted on tci-thaijo.org', () => {
    const thaiJoPaper: PaperItem = {
      id: 'W-THAIJO-1',
      title: 'การตรวจดีเอ็นเอสัมผัสบนรอยลายนิ้วมือแฝง',
      authors: ['Somchai Forensic'],
      publicationYear: 2025,
      journalName: 'วารสารวิชาการอาชญาวิทยาและนิติวิทยาศาสตร์',
      issns: ['24081450'],
      issnL: '24081450',
      citedByCount: 3,
      isOpenAccess: true,
      doi: 'https://doi.org/10.14456/jcfs.2025.1',
      resolvedUrl: 'https://so02.tci-thaijo.org/index.php/forensic/article/view/265432',
      abstractText: 'การศึกษาดีเอ็นเอสัมผัสบนกระจก',
      scimagoMatch: null,
      tciMatch: {
        title: 'Journal of Criminology and Forensic Science',
        issns: ['24081450'],
        tier: 'TCI กลุ่ม 1',
      },
      type: 'article',
    }

    act(() => {
      root.render(
        <PaperCard paper={thaiJoPaper} highlightTerms={['ดีเอ็นเอสัมผัส']} />,
      )
    })

    const primaryLink = container.querySelector(
      '[data-testid="paper-primary-link"]',
    ) as HTMLAnchorElement
    expect(primaryLink).not.toBeNull()
    expect(primaryLink.textContent).toContain('เปิดบทความ ThaiJO')
    expect(primaryLink.getAttribute('href')).toBe(
      'https://so02.tci-thaijo.org/index.php/forensic/article/view/265432',
    )
    expect(primaryLink.getAttribute('rel')).toBe('noopener noreferrer')

    // Verify safe React <mark> highlighting rendered
    const marks = container.querySelectorAll('mark')
    expect(marks.length).toBeGreaterThan(0)
    expect(marks[0].textContent).toBe('ดีเอ็นเอสัมผัส')
  })
})
