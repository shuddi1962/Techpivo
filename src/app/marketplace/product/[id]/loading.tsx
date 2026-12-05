// Instant skeleton for product navigation — product cards across the store
// prefetch this lightweight boundary so a click always responds immediately.
export default function ProductLoading() {
  return (
    <div className="mx-auto w-full max-w-[1400px] px-3 sm:px-6 lg:px-10 pt-4 pb-10" aria-busy="true" aria-label="Loading product">
      <div className="h-4 w-64 rounded bg-slate-100 animate-pulse" />
      <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div className="aspect-square w-full rounded-2xl bg-slate-100 animate-pulse" />
        <div className="flex flex-col gap-3">
          <div className="h-8 w-3/4 rounded bg-slate-100 animate-pulse" />
          <div className="h-5 w-1/3 rounded bg-slate-100 animate-pulse" />
          <div className="h-24 w-full rounded bg-slate-100 animate-pulse" />
          <div className="h-12 w-full rounded-xl bg-slate-100 animate-pulse" />
        </div>
      </div>
    </div>
  )
}
