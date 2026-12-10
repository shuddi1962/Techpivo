export default function Loading() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="h-10 w-2/3 animate-pulse rounded-xl bg-slate-100" />
      <div className="mt-4 h-12 w-full animate-pulse rounded-2xl bg-slate-100" />
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 10 }).map((_, i) => (
          <div key={i} className="rounded-2xl border border-[#E2E8F0] bg-white p-2.5">
            <div className="aspect-square animate-pulse rounded-xl bg-slate-100" />
            <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-slate-100" />
            <div className="mt-1.5 h-3 w-2/5 animate-pulse rounded bg-slate-100" />
          </div>
        ))}
      </div>
    </div>
  )
}
