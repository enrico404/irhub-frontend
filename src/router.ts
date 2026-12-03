import { createRouter, createWebHistory, type RouterHistory } from 'vue-router'

import DevicesView from './views/DevicesView.vue'
import HomeView from './views/HomeView.vue'
import KeysView from './views/KeysView.vue'
import LogView from './views/LogView.vue'
import RemotesView from './views/RemotesView.vue'
import RoutinesView from './views/RoutinesView.vue'
import SettingsView from './views/SettingsView.vue'

export const routes = [
  { path: '/', component: HomeView },
  { path: '/devices', component: DevicesView },
  { path: '/remotes', component: RemotesView },
  { path: '/keys', component: KeysView },
  { path: '/routines', component: RoutinesView },
  { path: '/follow-me', redirect: '/remotes' },
  { path: '/log', component: LogView },
  { path: '/settings', component: SettingsView },
]

export function createAppRouter(history: RouterHistory = createWebHistory()) {
  return createRouter({ history, routes })
}
