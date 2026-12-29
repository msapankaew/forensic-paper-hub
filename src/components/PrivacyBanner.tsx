import { ShieldAlert } from 'lucide-react'
import { PRIVACY_BANNER_TEXT } from '../data/presets'

export function PrivacyBanner() {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs sm:text-sm text-amber-950 leading-relaxed"
    >
      <ShieldAlert
        className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
        aria-hidden="true"
      />
      <p className="min-w-0 break-words">{PRIVACY_BANNER_TEXT}</p>
    </div>
  )
}
