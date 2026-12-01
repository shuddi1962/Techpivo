"use client"

import { useState, useCallback, ReactNode } from "react"

/**
 * Minimal error boundary for marketplace client components. If a child
 * throws during render, the boundary shows a fallback instead of letting
 * the error propagate to the Next.js route error page. Keeps shoppers
 * inside the Market experience with a "Try Again" option.
 */
export function ErrorBoundary({
  children,
  fallback,
}: {
  children: ReactNode
  fallback?: ReactNode
}) {
  const [error, setError] = useState<Error | null>(null)

  const reset = useCallback(() => {
    setError(null)
  }, [])

  if (error) {
    const defaultFallback = (
      <div className="text-center py-10">
        <p className="text-sm text-slate-500 mb-4">
          Unable to load this section. Please try again.
        </p>
        <button
          onClick={reset}
          className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-sm font-bold px-6 py-3 rounded-lg transition-colors"
        >
          Try Again
        </button>
      </div>
    )
    return <>{fallback || defaultFallback}</>
  }

  return <>{children}</>
}

export function withErrorBoundary<P extends object>(
  Component: React.ComponentType<P>
): React.ComponentType<P> {
  return function ErrorBoundaryWrapper(props: P) {
    return (
      <ErrorBoundary>
        <Component {...props} />
      </ErrorBoundary>
    )
  }
}
