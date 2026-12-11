export default function Loading() {
  return (
    <div className="mx-auto w-full max-w-[1440px] px-3 py-6 sm:px-6 lg:px-10" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-56 animate-pulse rounded-lg bg-slate-200/80" />
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl border border-[#E2E8F0] bg-white lg:col-span-4" />
      </div>
    </div>
  )
}