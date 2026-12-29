import { ShieldAlert } from 'lucide-react'
import { PRIVACY_BANNER_TEXT } from '../data/presets'

export function PrivacyBanner() {
  return (
    <p
      role="note"
      data-testid="privacy-note"
      className="flex items-center gap-1.5 text-sm text-zinc-600 leading-snug"
    >
      <ShieldAlert
        className="h-4 w-4 shrink-0 text-amber-600"
        aria-hidden="true"
      />
      <span className="min-w-0 break-words">{PRIVACY_BANNER_TEXT}</span>
    </p>
  )
}
