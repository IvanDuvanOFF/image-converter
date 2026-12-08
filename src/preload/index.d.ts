import type { ImageConverterApi } from '../shared/api'

declare global {
  interface Window {
    api: ImageConverterApi
  }
}

export {}
