import { usePreferredDark } from '@vueuse/core'
import { watchEffect } from 'vue'

/**
 * Follows the OS light/dark preference by toggling the `dark` class on
 * `<html>`, which drives the shadcn-vue CSS variables in `assets/main.css`.
 */
export function useColorScheme(): void {
  const prefersDark = usePreferredDark()
  watchEffect(() => {
    document.documentElement.classList.toggle('dark', prefersDark.value)
  })
}
