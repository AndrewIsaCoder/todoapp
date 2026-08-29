import { onMounted, onUnmounted } from 'vue'

type Handler = (event: KeyboardEvent) => void

/**
 * Nu preluăm tastele când utilizatorul scrie într-un câmp.
 * Ținta poate fi și `window` sau `document`, care nu au `matches`.
 */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return target.matches('input, textarea, select') || target.isContentEditable
}

export interface ShortcutMap {
  /** Ctrl/Cmd + K */
  onPalette?: Handler
  /** Tasta N — sarcină nouă */
  onNewTask?: Handler
  /** Tasta / — caută */
  onSearch?: Handler
  /** Escape */
  onEscape?: Handler
}

/** Înregistrează scurtăturile globale de tastatură cât timp componenta este montată. */
export function useShortcuts(map: ShortcutMap) {
  function handle(event: KeyboardEvent) {
    const typing = isTyping(event.target)

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault()
      map.onPalette?.(event)
      return
    }

    if (event.key === 'Escape') {
      map.onEscape?.(event)
      return
    }

    if (typing || event.ctrlKey || event.metaKey || event.altKey) return

    if (event.key.toLowerCase() === 'n') {
      event.preventDefault()
      map.onNewTask?.(event)
      return
    }

    if (event.key === '/') {
      event.preventDefault()
      map.onSearch?.(event)
    }
  }

  onMounted(() => window.addEventListener('keydown', handle))
  onUnmounted(() => window.removeEventListener('keydown', handle))
}
