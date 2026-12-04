"use client"

import { Component, type ReactNode } from "react"

/**
 * Real error boundary for marketplace client components (React error
 * boundaries MUST be class components - a function component can never
 * catch child render errors, which is why crashes used to escape to the
 * route error page). If a child throws during render, the boundary shows
 * a fallback instead of letting the error propagate, keeping shoppers
 * inside the Market experience with a "Try Again" option.
 */
export class ErrorBoundary extends Component<
  { children: ReactNode; fallback?: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error) {
    // Surface the crash for debugging without breaking the shopper flow.
    try {
      fetch("/api/debug/client-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: typeof window !== "undefined" ? window.location.href : "",
          error_message: `marketplace-section-boundary: ${error.message || String(error)}`,
          error_stack: error.stack || null,
        }),
      }).catch(() => {})
    } catch {
      // telemetry is best-effort only
    }
  }

  reset = () => {
    this.setState({ error: null })
  }

  render() {
    if (this.state.error) {
      const defaultFallback = (
        <div className="text-center py-10">
          <p className="text-sm text-slate-500 mb-4">
            Unable to load this section. Please try again.
          </p>
          <button
            onClick={this.reset}
            className="bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A] text-sm font-bold px-6 py-3 rounded-lg transition-colors"
          >
            Try Again
          </button>
        </div>
      )
      return <>{this.props.fallback || defaultFallback}</>
    }

    return <>{this.props.children}</>
  }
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
