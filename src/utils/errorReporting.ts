declare global {
  interface Window {
    __playforgeReportError?: (error: Error, componentStack?: string) => void;
  }
}

export function reportApplicationError(error: Error, componentStack?: string): void {
  window.__playforgeReportError?.(error, componentStack);
}
