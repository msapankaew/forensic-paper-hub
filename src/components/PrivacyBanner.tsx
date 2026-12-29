import { ShieldAlert } from 'lucide-react'
import { PRIVACY_BANNER_TEXT } from '../data/presets'

export function PrivacyBanner() {
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/90 px-4 py-3 text-sm sm:text-[15px] text-zinc-900 leading-relaxed"
    >
      <ShieldAlert
        className="mt-0.5 h-5 w-5 shrink-0 text-amber-700"
        aria-hidden="true"
      />
      <p className="min-w-0 break-words">{PRIVACY_BANNER_TEXT}</p>
    </div>
  )
}
