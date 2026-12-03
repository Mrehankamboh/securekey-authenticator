interface ChromeRuntime {
  getURL?: (path: string) => string
  openOptionsPage?: () => Promise<void> | void
}

function extensionRuntime(): ChromeRuntime | undefined {
  const scope = globalThis as typeof globalThis & { chrome?: { runtime?: ChromeRuntime } }
  return scope.chrome?.runtime
}

export function isExtensionPage(): boolean {
  return typeof extensionRuntime()?.getURL === 'function'
}

export function openDashboard(view?: string): void {
  if (view && typeof localStorage !== 'undefined') localStorage.setItem('securekey.nav', view)
  const runtime = extensionRuntime()
  if (runtime?.openOptionsPage) {
    void runtime.openOptionsPage()
    return
  }

  window.open('/dashboard.html', '_blank', 'noopener')
}
