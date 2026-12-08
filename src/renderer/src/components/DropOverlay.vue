<script setup lang="ts">
import { ImagePlus } from 'lucide-vue-next'

defineProps<{ visible: boolean }>()
</script>

<template>
  <div
    v-if="visible"
    class="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
    data-testid="drop-overlay"
  >
    <div
      class="flex h-full w-full flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-primary bg-primary/5"
    >
      <ImagePlus class="size-12 text-primary" />
      <p class="text-lg font-medium">Отпустите, чтобы добавить файлы и папки</p>
    </div>
  </div>
</template>
