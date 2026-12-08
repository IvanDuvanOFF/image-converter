<script setup lang="ts">
import { computed } from 'vue'
import { ImagePlus, Images } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Toaster } from '@/components/ui/sonner'
import ConvertBar from '@/components/ConvertBar.vue'
import DropOverlay from '@/components/DropOverlay.vue'
import FileList from '@/components/FileList.vue'
import OptionsPanel from '@/components/OptionsPanel.vue'
import { useConverter } from '@/composables/useConverter'
import { useWindowDrop } from '@/composables/useWindowDrop'
import { messages } from '@shared/messages'

const converter = useConverter()
const {
  items,
  format,
  quality,
  outputDir,
  busy,
  canConvert,
  cancelling,
  completed,
  total,
  percent,
  qualityApplies,
  lastOutputRoot
} = converter

const canAdd = computed(() => !busy.value)

const { dragging } = useWindowDrop((paths) => void converter.addPaths(paths), canAdd)
</script>

<template>
  <div class="flex h-full flex-col gap-3 p-4">
    <header class="flex items-center justify-between gap-3">
      <h1 class="flex items-center gap-2 text-lg font-semibold">
        <Images class="size-5 text-primary" />
        {{ messages.appTitle }}
      </h1>
      <Button variant="outline" size="sm" :disabled="busy" @click="converter.pickFiles()">
        <ImagePlus />
        Добавить файлы
      </Button>
    </header>

    <FileList
      :items="items"
      :busy="busy"
      @pick="converter.pickFiles()"
      @remove="converter.removeItem"
      @clear="converter.clearList()"
    />

    <Card class="gap-0 py-0">
      <CardContent class="flex flex-col gap-4 p-4">
        <OptionsPanel
          v-model:format="format"
          v-model:quality="quality"
          :output-dir="outputDir"
          :quality-applies="qualityApplies"
          :busy="busy"
          @choose-folder="converter.chooseOutputFolder()"
          @reset-folder="converter.resetOutputFolder()"
        />
        <ConvertBar
          :busy="busy"
          :cancelling="cancelling"
          :can-convert="canConvert"
          :completed="completed"
          :total="total"
          :percent="percent"
          :has-result="lastOutputRoot !== null"
          @convert="converter.startConversion()"
          @cancel="converter.cancelConversion()"
          @open-result="converter.openFolder()"
        />
      </CardContent>
    </Card>

    <DropOverlay :visible="dragging" />
    <Toaster
      theme="system"
      position="top-center"
      :offset="{ top: '64px' }"
      :mobile-offset="{ top: '64px' }"
      :visible-toasts="1"
      :toast-options="{ style: { maxHeight: '35vh', overflowY: 'auto' } }"
      rich-colors
    />
  </div>
</template>
