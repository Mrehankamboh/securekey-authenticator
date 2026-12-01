interface ChromeRuntime {
  getURL?: (path: string) => string
  openOptionsPage?: () => Promise<void> | void
}

function extensionRuntime(): ChromeRuntime | undefined {
  const scope = globalThis as typeof globalThis & { chrome?: { runtime?: ChromeRuntime } }
  return scope.chrome?.runtime
}

export function openDashboard(): void {
  const runtime = extensionRuntime()
  if (runtime?.openOptionsPage) {
    void runtime.openOptionsPage()
    return
  }

  window.open('/dashboard.html', '_blank', 'noopener')
}
