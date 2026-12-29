export function LoadingSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="กำลังโหลดรายการบทความ">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-2xl border border-zinc-200 bg-white p-5 shadow-xs"
        >
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="h-6 w-20 rounded-md bg-zinc-200" />
            <div className="h-6 w-28 rounded-md bg-amber-100/80" />
            <div className="h-6 w-24 rounded-md bg-stone-100" />
          </div>
          <div className="mb-2 h-6 w-11/12 rounded bg-zinc-200" />
          <div className="mb-3 h-6 w-2/3 rounded bg-zinc-200" />
          <div className="mb-4 h-4 w-1/2 rounded bg-stone-100" />
          <div className="flex flex-wrap gap-2">
            <div className="h-11 w-40 rounded-xl bg-zinc-200" />
            <div className="h-11 w-36 rounded-xl bg-stone-100" />
          </div>
        </div>
      ))}
    </div>
  )
}
