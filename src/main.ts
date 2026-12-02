import { createPinia } from 'pinia'
import { createApp } from 'vue'

import App from './App.vue'
import { createAppI18n } from './i18n'
import { createAppRouter } from './router'
import './style.css'

createApp(App).use(createAppI18n()).use(createPinia()).use(createAppRouter()).mount('#app')
