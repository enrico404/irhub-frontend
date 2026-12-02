import { createI18n } from 'vue-i18n'

export const messages = {
  it: {
    app: {
      title: 'IRHub',
    },
    health: {
      label: 'Stato del servizio',
      loading: 'Caricamento…',
      unreachable: 'Servizio non raggiungibile',
    },
  },
}

export function createAppI18n() {
  return createI18n({
    legacy: false,
    locale: 'it',
    fallbackLocale: 'it',
    messages,
  })
}
