import React from 'react';
import { reportApplicationError } from '../utils/errorReporting';

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<
  React.PropsWithChildren,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    reportApplicationError(error, info.componentStack ?? undefined);
    if (import.meta.env.DEV) {
      console.error('[PlayForge UI Error]', error, info.componentStack);
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <main
        className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 text-[var(--text-primary)]"
        role="alert"
      >
        <div className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-container)] p-8 text-center shadow-2xl">
          <h1 className="text-xl font-bold">حدث خطأ غير متوقع</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            تعذر عرض التطبيق بشكل كامل. أعد تحميل الصفحة للمتابعة.
          </p>
          <button
            type="button"
            onClick={this.handleReload}
            className="mt-5 rounded-lg bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--on-accent)]"
          >
            إعادة تحميل الصفحة
          </button>
        </div>
      </main>
    );
  }
}
