import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from '../App'
import { KeywordSearchBar } from '../components/KeywordSearchBar'
import { PrivacyBanner } from '../components/PrivacyBanner'
import { EN_KEYWORD_BANK_GROUPS, EN_STARTER_CHIPS } from '../data/forensicDictionary'
import { PRIVACY_BANNER_TEXT } from '../data/presets'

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

describe('KeywordSearchBar Thai IME isComposing guard & collapsed Keyword Bank', () => {
  it('ignores Enter and comma while IME is composing and commits cleanly once composition finishes', () => {
    const onTagsChange = vi.fn()
    const onInputValueChange = vi.fn()
    const onOperatorChange = vi.fn()
    const onSearch = vi.fn()
    const onClear = vi.fn()

    act(() => {
      root.render(
        <KeywordSearchBar
          tags={[]}
          onTagsChange={onTagsChange}
          inputValue="ดีเอ็นเอ"
          onInputValueChange={onInputValueChange}
          operator="AND"
          onOperatorChange={onOperatorChange}
          onSearch={onSearch}
          onClear={onClear}
          lang="th"
          starterChips={EN_STARTER_CHIPS}
          bankGroups={EN_KEYWORD_BANK_GROUPS}
          placeholder="ค้นหา..."
          testIdPrefix="thai"
        />,
      )
    })

    const input = container.querySelector(
      '[data-testid="thai-keyword-input"]',
    ) as HTMLInputElement
    expect(input).not.toBeNull()

    // Simulate active IME composition (isComposing = true) on Enter and Comma
    act(() => {
      const enterComposing = new KeyboardEvent('keydown', {
        key: 'Enter',
        bubbles: true,
        cancelable: true,
        isComposing: true,
      })
      input.dispatchEvent(enterComposing)

      const commaComposing = new KeyboardEvent('keydown', {
        key: ',',
        bubbles: true,
        cancelable: true,
        isComposing: true,
      })
      input.dispatchEvent(commaComposing)
    })

    expect(onTagsChange).not.toHaveBeenCalled()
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

    expect(onTagsChange).toHaveBeenCalledTimes(1)
    expect(onTagsChange).toHaveBeenCalledWith([{ text: 'ดีเอ็นเอ', exclude: false }])
  })
})
