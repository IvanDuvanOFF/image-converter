<script setup lang="ts">
import { computed } from 'vue'
import { FolderOpen, RotateCcw } from 'lucide-vue-next'
import { isOutputFormat, type OutputFormat } from '@shared/conversion'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'

const props = defineProps<{
  format: OutputFormat
  quality: number
  outputDir: string | null
  qualityApplies: boolean
  busy: boolean
}>()
const emit = defineEmits<{
  'update:format': [value: OutputFormat]
  'update:quality': [value: number]
  'choose-folder': []
  'reset-folder': []
}>()

const FORMAT_LABELS: { value: OutputFormat; label: string }[] = [
  { value: 'webp', label: 'WebP' },
  { value: 'jpeg', label: 'JPEG' },
  { value: 'png', label: 'PNG' },
  { value: 'avif', label: 'AVIF' },
  { value: 'tiff', label: 'TIFF' },
  { value: 'gif', label: 'GIF' }
]

const folderText = computed(() => props.outputDir ?? 'Рядом с исходниками (папка converted)')

function onFormat(value: unknown): void {
  if (isOutputFormat(value)) emit('update:format', value)
}

function onQuality(value: number[] | undefined): void {
  if (value && value.length > 0) emit('update:quality', value[0])
}
</script>

<template>
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <div class="flex flex-col gap-3">
      <div class="flex items-center gap-3">
        <span class="w-20 shrink-0 text-sm text-muted-foreground">Формат</span>
        <Select :model-value="format" :disabled="busy" @update:model-value="onFormat">
          <SelectTrigger class="w-32" size="sm" data-testid="format-select">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="f in FORMAT_LABELS" :key="f.value" :value="f.value">
              {{ f.label }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div class="flex flex-col gap-1">
        <div class="flex items-center gap-3">
          <span class="w-20 shrink-0 text-sm text-muted-foreground">Качество</span>
          <Slider
            :model-value="[quality]"
            :min="1"
            :max="100"
            :step="1"
            :disabled="busy || !qualityApplies"
            data-testid="quality-slider"
            @update:model-value="onQuality"
          />
          <span class="w-8 shrink-0 text-right text-sm tabular-nums" data-testid="quality-value">
            {{ quality }}
          </span>
        </div>
        <p v-if="!qualityApplies" class="pl-[92px] text-xs text-muted-foreground">
          Для PNG, GIF и TIFF качество не применяется
        </p>
      </div>
    </div>

    <div class="flex flex-col gap-2">
      <span class="text-sm text-muted-foreground">Папка для результата</span>
      <p class="truncate text-sm" :title="folderText" data-testid="output-folder">{{ folderText }}</p>
      <div class="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" :disabled="busy" @click="emit('choose-folder')">
          <FolderOpen />
          Выбрать папку…
        </Button>
        <Button
          variant="ghost"
          size="sm"
          :disabled="busy || outputDir === null"
          @click="emit('reset-folder')"
        >
          <RotateCcw />
          По умолчанию
        </Button>
      </div>
    </div>
  </div>
</template>
