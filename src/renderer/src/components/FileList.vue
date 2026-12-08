<script setup lang="ts">
import { Trash2, X, ImagePlus } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import StatusBadge from '@/components/StatusBadge.vue'
import type { ListItem } from '@/composables/useConverter'
import { shortenPath } from '@/lib/path'

defineProps<{ items: ListItem[]; busy: boolean }>()
const emit = defineEmits<{
  pick: []
  remove: [path: string]
  clear: []
}>()
</script>

<template>
  <section class="flex min-h-0 flex-1 flex-col gap-2">
    <button
      v-if="items.length === 0"
      type="button"
      class="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border p-6 text-center transition-colors hover:border-primary hover:bg-accent/40 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      data-testid="empty-state"
      @click="emit('pick')"
    >
      <ImagePlus class="size-10 text-muted-foreground" />
      <p class="text-base font-medium">Перетащите сюда изображения или папки</p>
      <p class="text-sm text-muted-foreground">или нажмите, чтобы выбрать файлы</p>
      <p class="mt-2 max-w-md text-xs text-muted-foreground">
        Поддерживаются: JPEG, PNG, WebP, AVIF, GIF, TIFF, SVG, HEIC/HEIF
      </p>
    </button>

    <template v-else>
      <div class="flex items-center justify-between gap-2 text-sm">
        <span class="text-muted-foreground" data-testid="file-count">Файлов: {{ items.length }}</span>
        <Button variant="ghost" size="sm" :disabled="busy" @click="emit('clear')">
          <Trash2 />
          Очистить список
        </Button>
      </div>
      <ScrollArea class="min-h-0 flex-1 rounded-lg border">
        <ul class="divide-y">
          <li
            v-for="item in items"
            :key="item.path"
            class="flex items-center gap-3 px-3 py-2"
            data-testid="file-row"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium" :title="item.path">{{ item.name }}</p>
              <p class="truncate text-xs text-muted-foreground" :title="item.folder">
                {{ shortenPath(item.folder) }}
              </p>
              <p
                v-if="item.status === 'error' || (item.status === 'cancelled' && item.error)"
                class="mt-0.5 text-xs text-destructive"
                :title="item.error"
              >
                {{ item.error }}
              </p>
            </div>
            <StatusBadge :status="item.status" />
            <Button
              variant="ghost"
              size="icon-xs"
              :disabled="busy"
              aria-label="Убрать из списка"
              @click="emit('remove', item.path)"
            >
              <X />
            </Button>
          </li>
        </ul>
      </ScrollArea>
    </template>
  </section>
</template>
