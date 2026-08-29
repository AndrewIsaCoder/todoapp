/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Adresa API-ului când clientul este servit de alt host (ex. https://api.exemplu.ro). */
  readonly VITE_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

declare module '*.vue' {
  import type { DefineComponent } from 'vue'
  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}
