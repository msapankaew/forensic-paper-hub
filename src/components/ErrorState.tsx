import { AlertTriangle, RotateCw } from 'lucide-react'

interface ErrorStateProps {
  message: string
  isRateLimit?: boolean
  onRetry: () => void
}

export function ErrorState({ message, isRateLimit, onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 bg-rose-50/70 p-5 sm:p-6 text-rose-950"
    >
      <div className="flex items-start gap-3">
        <AlertTriangle
          className="mt-0.5 h-5 w-5 shrink-0 text-rose-600"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 space-y-2">
          <h3 className="text-base font-semibold text-rose-900">
            {isRateLimit
              ? 'คำขอค้นหาเกินอัตราที่ฐานข้อมูลกำหนดชั่วคราว (HTTP 429)'
              : 'เกิดข้อผิดพลาดในการเชื่อมต่อฐานข้อมูล'}
          </h3>
          <p className="text-sm text-rose-800 leading-relaxed break-words">
            {message}
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white shadow-xs transition hover:bg-rose-800 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 cursor-pointer"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
              ลองใหม่อีกครั้ง
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
