import 'vue-sonner/style.css'
import './assets/main.css'

import { createApp } from 'vue'
import App from './App.vue'
import { useColorScheme } from './lib/color-scheme'

useColorScheme()
createApp(App).mount('#app')
