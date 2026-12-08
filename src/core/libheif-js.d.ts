// Minimal typing for the parts of libheif-js (WASM build with the WASM binary
// embedded in the JS bundle) used by src/core/heif.ts.
declare module 'libheif-js/wasm-bundle.js' {
  export interface HeifDisplayTarget {
    data: Uint8ClampedArray
    width: number
    height: number
  }

  export interface HeifImage {
    get_width(): number
    get_height(): number
    is_primary(): boolean
    has_alpha_channel(): boolean
    display(target: HeifDisplayTarget, callback: (result: HeifDisplayTarget | null) => void): void
    free(): void
  }

  export interface HeifDecoder {
    decoder: { delete(): void } | null
    decode(buffer: Uint8Array): HeifImage[]
  }

  export interface LibheifModule {
    HeifDecoder: new () => HeifDecoder
    heif_get_version(): string
  }

  const libheif: LibheifModule
  export default libheif
}
