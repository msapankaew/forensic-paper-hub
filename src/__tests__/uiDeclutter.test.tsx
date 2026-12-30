import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { KeywordSearchBar } from '../components/KeywordSearchBar'
import { PaperCard } from '../components/PaperCard'
import { PrivacyBanner } from '../components/PrivacyBanner'
import { EN_KEYWORD_BANK_GROUPS, EN_STARTER_CHIPS } from '../data/forensicDictionary'
import { PRIVACY_BANNER_TEXT } from '../data/presets'
import type { PaperItem } from '../types/paper'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement
let root: Root

beforeEach(() => {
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
          starterChips={EN_STARTER_CHIPS}
          bankGroups={EN_KEYWORD_BANK_GROUPS}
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
