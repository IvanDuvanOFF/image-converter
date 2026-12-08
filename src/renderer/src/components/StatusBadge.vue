<script setup lang="ts">
import { computed } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import type { FileStatus } from '@shared/conversion'
import { Badge } from '@/components/ui/badge'

const props = defineProps<{ status: FileStatus }>()

const LABELS: Record<FileStatus, string> = {
  pending: 'ожидает',
  processing: 'конвертируется',
  done: 'готово',
  error: 'ошибка',
  cancelled: 'отменено'
}

const variant = computed(() => {
  switch (props.status) {
    case 'processing':
      return 'default'
    case 'error':
      return 'destructive'
    case 'cancelled':
      return 'outline'
    default:
      return 'secondary'
  }
})
</script>

<template>
  <Badge
    :variant="variant"
    :class="status === 'done' ? 'border-transparent bg-emerald-600 text-white' : ''"
    :data-status="status"
  >
    <Loader2 v-if="status === 'processing'" class="animate-spin" />
    {{ LABELS[status] }}
  </Badge>
</template>
