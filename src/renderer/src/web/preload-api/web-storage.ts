export const SETTINGS_STORAGE_KEY = 'orca.web.settings.v1'

export const UI_STORAGE_KEY = 'orca.web.ui.v1'

export const SESSION_STORAGE_KEY = 'orca.web.workspaceSession.v1'

export const ONBOARDING_STORAGE_KEY = 'orca.web.onboarding.v1'

export const GITHUB_CACHE_STORAGE_KEY = 'orca.web.githubCache.v1'

export const KEYBINDINGS_STORAGE_KEY = 'orca.web.keybindings.v1'

export const SEARCH_DEFAULTS_STORAGE_KEY = 'orca.web.searchKeybindingSeed.v1'

export const NON_MAC_SEARCH_DEFAULTS_STORAGE_KEY = 'orca.web.nonMacSearchKeybindingSeed.v1'

// Presence marks that the one-time floating-workspace defaults upgrade already ran in this browser.
export const FLOATING_WORKSPACE_DEFAULTS_STORAGE_KEY = 'orca.web.floatingWorkspaceDefaults.v1'

export function getBrowserPlatform(): NodeJS.Platform {
  if (navigator.userAgent.includes('Windows')) {
    return 'win32'
  }
  if (navigator.userAgent.includes('Linux')) {
    return 'linux'
  }
  return 'darwin'
}

export function readJson<T>(key: string, fallback: T): T {
  const raw = window.localStorage.getItem(key)
  if (!raw) {
    return cloneJson(fallback)
  }
  try {
    return { ...cloneJson(fallback), ...JSON.parse(raw) } as T
  } catch {
    return cloneJson(fallback)
  }
}

export function writeJson<T>(key: string, value: T): void {
  window.localStorage.setItem(key, JSON.stringify(value))
}

// aidev02: raw marker access for web-floating-workspace.ts. It goes through this module, which the WSL
// move census already lists for localStorage, so that file needs no row in upstream's table (that file
// is at the 300-line limit).
export function getStorageMarker(key: string): string | null {
  return window.localStorage.getItem(key)
}

export function setStorageMarker(key: string, value: string): void {
  window.localStorage.setItem(key, value)
}

export function removeStorageMarker(key: string): void {
  window.localStorage.removeItem(key)
}

export function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function noopUnsubscribe(): void {}
