import { defineStore } from 'pinia'
import { ref } from 'vue'

export interface Toast {
  id: number
  message: string
  tone: 'info' | 'success' | 'error'
}

let nextId = 1

export const useUiStore = defineStore('ui', () => {
  const toasts = ref<Toast[]>([])
  const commandPaletteOpen = ref(false)
  const sidebarOpen = ref(false)

  function notify(message: string, tone: Toast['tone'] = 'info', timeout = 4000) {
    const toast: Toast = { id: nextId++, message, tone }
    toasts.value.push(toast)

    if (timeout > 0) {
      setTimeout(() => dismiss(toast.id), timeout)
    }
    return toast.id
  }

  const success = (message: string) => notify(message, 'success')
  const error = (message: string) => notify(message, 'error', 6000)

  function dismiss(id: number) {
    toasts.value = toasts.value.filter((toast) => toast.id !== id)
  }

  function toggleCommandPalette(open?: boolean) {
    commandPaletteOpen.value = open ?? !commandPaletteOpen.value
  }

  function toggleSidebar(open?: boolean) {
    sidebarOpen.value = open ?? !sidebarOpen.value
  }

  return {
    toasts,
    commandPaletteOpen,
    sidebarOpen,
    notify,
    success,
    error,
    dismiss,
    toggleCommandPalette,
    toggleSidebar
  }
})
