import { defineStore } from 'pinia'
import { ref } from 'vue'

import { readToken, writeToken } from '../api'

export const useSessionStore = defineStore('session', () => {
  const token = ref(readToken())

  function save(value: string) {
    writeToken(value)
    token.value = readToken()
  }

  return { token, save }
})
