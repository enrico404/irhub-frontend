import { createI18n } from 'vue-i18n'

export const messages = {
  it: {
    app: { title: 'IRHub' },
    nav: {
      home: 'Casa',
      devices: 'RM',
      remotes: 'Tasti',
      routines: 'Ore',
      follow: 'Feel',
      log: 'Log',
      settings: 'Altro',
    },
    health: {
      label: 'Stato del servizio',
      loading: 'Caricamento…',
      unreachable: 'Servizio non raggiungibile',
    },
    common: {
      loading: 'Caricamento…',
      empty: 'Niente da mostrare',
      save: 'Salva',
      add: 'Aggiungi',
      delete: 'Elimina',
      send: 'Invia',
      enable: 'Attiva',
      disable: 'Disattiva',
      name: 'Nome',
      error: 'Operazione non riuscita',
    },
    devices: {
      title: 'Dispositivi',
      ip: 'Indirizzo IP',
      discover: 'Cerca in rete',
      test: 'Prova',
      online: 'In linea',
      offline: 'Non raggiungibile',
      locked: 'Bloccato',
    },
    remotes: {
      title: 'Telecomandi',
      device: 'Dispositivo',
      remote: 'Telecomando',
      learn: 'Impara tasto',
      newRemote: 'Nuovo telecomando',
    },
    routines: {
      title: 'Routine',
      hour: 'Ora',
      minute: 'Minuto',
      code: 'Codice da inviare',
      days: 'Giorni',
      day0: 'Lun',
      day1: 'Mar',
      day2: 'Mer',
      day3: 'Gio',
      day4: 'Ven',
      day5: 'Sab',
      day6: 'Dom',
    },
    follow: {
      title: 'Follow Me',
      help: 'La prova a secco prepara il frame e non lo trasmette. Il protocollo reale della marca non è incluso.',
      sensor: 'Sensore',
      temperature: 'Temperatura',
      reading: 'Registra lettura',
      frame: 'Frame esadecimale',
      codec: 'Crea codec e profilo',
      state: 'Stato',
    },
    log: {
      title: 'Registro',
    },
    settings: {
      title: 'Impostazioni',
      token: 'Token di accesso',
      help: 'Se il backend ha ACCESS_TOKEN, incollalo qui. Resta solo in questo browser.',
      saved: 'Token salvato',
    },
    errors: {
      generic: 'Operazione non riuscita',
      unauthorized: 'Token non valido',
      device: {
        locked: 'Sblocca il dispositivo nell’app BroadLink e riprova.',
        busy: 'Il dispositivo è occupato',
        unreachable: 'Il dispositivo non risponde',
      },
      validation: 'Controlla i dati inseriti',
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
