<script setup lang="ts">
import { FolderOpen, Play, Square } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'

defineProps<{
  busy: boolean
  cancelling: boolean
  canConvert: boolean
  completed: number
  total: number
  percent: number
  hasResult: boolean
}>()
const emit = defineEmits<{
  convert: []
  cancel: []
  'open-result': []
}>()
</script>

<template>
  <div class="flex flex-wrap items-center gap-3">
    <div v-if="busy || total > 0" class="flex min-w-48 flex-1 flex-col gap-1">
      <Progress :model-value="percent" data-testid="progress" />
      <span class="text-xs text-muted-foreground" data-testid="progress-text">
        {{ completed }} из {{ total }}
      </span>
    </div>
    <div class="ml-auto flex flex-wrap items-center gap-2">
      <Button v-if="hasResult && !busy" variant="outline" @click="emit('open-result')">
        <FolderOpen />
        Открыть папку с результатом
      </Button>
      <Button v-if="busy" variant="destructive" :disabled="cancelling" @click="emit('cancel')">
        <Square />
        {{ cancelling ? 'Отмена…' : 'Отменить' }}
      </Button>
      <Button :disabled="!canConvert" data-testid="convert-button" @click="emit('convert')">
        <Play />
        Конвертировать
      </Button>
    </div>
  </div>
</template>
