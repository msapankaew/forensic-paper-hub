export function LoadingSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="กำลังโหลดรายการบทความ">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs"
        >
          <div className="flex flex-wrap gap-2 mb-3">
            <div className="h-5 w-14 rounded-full bg-slate-200" />
            <div className="h-5 w-24 rounded-full bg-slate-100" />
            <div className="h-5 w-20 rounded-full bg-slate-100" />
          </div>
          <div className="h-5 w-11/12 rounded bg-slate-200 mb-2" />
          <div className="h-5 w-2/3 rounded bg-slate-200 mb-3" />
          <div className="h-4 w-1/2 rounded bg-slate-100 mb-4" />
          <div className="flex flex-wrap gap-2">
            <div className="h-10 w-36 rounded-lg bg-slate-200" />
            <div className="h-10 w-32 rounded-lg bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  )
}
