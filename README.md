# IRHub

IRHub è il telecomando di casa per i condizionatori collegati a un BroadLink. Dal telefono accendi, scegli i gradi e le ventole, leggi la temperatura della stanza e lasci che il clima si regoli da solo: a un orario, oppure inseguendo il sensore (Segui). Tutto resta sulla rete di casa. Non serve un cloud e non serve un account.

La gestione completa del clima, oggi, è quella dei condizionatori Arca/Midea. Accensione usa i gradi e le ventole salvati sulla schermata, e Segui calcola il segnale per ogni temperatura. Le altre marche si possono aggiungere allo stesso modo: il progetto prevede già la scelta della marca, e con un agente AI si può insegnare al codice il protocollo di una marca nuova, come è stato fatto per Arca/Midea. Finché quella marca non c'è, il tasto invia per intero il segnale imparato dal telecomando originale.

IRHub è pensato per restare acceso su un Raspberry Pi, nella stessa rete dei BroadLink e dei sensori.

## Come si avvia

Sul Raspberry Pi servono Docker e un utente SSH che possa usare Docker senza password. Il computer da cui pubblichi l'app deve avere Node.js e il client Docker, e deve raggiungere il Raspberry in SSH.

I due repository stanno uno accanto all'altro, con questi nomi:

```text
qualcosa/
  irhub-backend/
  irhub-frontend/
```

Nella cartella `irhub-backend` copia la configurazione e indica il Raspberry e i dispositivi veri:

```powershell
copy .env.example .env
```

```text
DEPLOY_HOST=192.168.1.50
DEPLOY_USER=il-tuo-utente
BROADLINK_DRIVER=real
```

`DEPLOY_HOST` è l'indirizzo del Raspberry. `DEPLOY_USER` è l'utente SSH. Poi, da `irhub-backend` oppure da `irhub-frontend`:

```powershell
npm run deploy
```

Il computer costruisce l'immagine e la avvia sul Raspberry, sulla rete della macchina, così i BroadLink si lasciano scoprire. A fine comando compare l'indirizzo da aprire sul telefono, per esempio `http://192.168.1.50:8000`. Il telefono deve stare sulla stessa Wi-Fi.

Se lanci il comando sul Raspberry stesso, lascia `DEPLOY_HOST` vuoto e scrivi `DEPLOY_NETWORK=host`.

Nell'app ufficiale BroadLink il dispositivo va sbloccato, altrimenti IRHub non può comandarlo. Senza `ACCESS_TOKEN` la pagina è aperta a chiunque sia su quella rete: per limitarla, scrivi un token nel `.env` e incollalo in Impostazioni sul telefono.

## Frontend

Questo repository è la pagina che tieni in mano: telecomandi, clima, routine e sensori in una schermata sola, installabile sul telefono. È una PWA in Vue 3, servita dal backend. Una volta che il telefono è sul Wi-Fi, apri l'indirizzo e aggiungila alla schermata Home.

### Le schermate

| | |
| --- | --- |
| **Casa** | Il clima adesso, i comandi rapidi, gli ultimi eventi |
| **Dispositivi** | Scoperta e salvataggio dei BroadLink sulla rete, provisioning Wi-Fi |
| **Clima** | Il telecomando del condizionatore: temperatura, ventole, sensore collegato, Segui. In fase di aggiunta si sceglie Arca/Midea oppure un'altra marca |
| **Telecomandi** | I codici infrarossi appresi, con invio |
| **Ore** | Le routine: orari, giorni, passi, prossima esecuzione, esiti |
| **Log** | Cosa è successo e quando, con i livelli di errore |
| **Impostazioni** | Lo stato dell'app e il collegamento al BroadLink |

Sotto i 960 px la navigazione è una barra in basso; sopra diventa una barra laterale, così sul computer non resta una striscia di icone in mezzo allo schermo.

### Come è fatto

Vue 3 con Composition API e TypeScript, Pinia per lo stato, vue-router per le schermate, vue-i18n per le stringhe, Vitest per i test. Nessun framework CSS: le regole stanno in `src/style.css`, con le variabili del tema in cima.

```text
src/
  views/           una per schermata
  components/      pezzi condivisi (icona di navigazione, guida all'installazione)
  api.ts           un solo punto per le chiamate REST
  live.ts          il WebSocket degli eventi
  theme.ts         il tema chiaro/scuro, anche per la barra di sistema
  i18n.ts          le stringhe, in italiano
```

Il tema segue quello di sistema, e `theme.ts` allinea anche il colore della barra di stato su iOS e la cornice della finestra su Windows.

### Sviluppo su questo computer

Serve Node.js 22 o superiore. Il backend deve essere già in ascolto sulla porta 8000.

```powershell
npm install
npm run install-hooks
npm run dev
```

`npm run dev` serve solo mentre modifichi l'interfaccia: ascolta sulla porta 5173 e inoltra `/api` al backend su `127.0.0.1:8000`. Per usare l'app dal telefono basta il backend, che serve la build già pronta.

Dopo una modifica visibile, `npm run build` aggiorna la pagina servita dal backend. `npm run deploy` pubblica tutto sul Raspberry, come descritto sopra.

| Comando | Effetto |
| --- | --- |
| `dev` | Vite sulla rete di casa, porta 5173 |
| `test` | Vitest |
| `lint` | ESLint e `vue-tsc` |
| `build` | Type check e build di produzione in `dist/` |
| `check` | lint, test e build |

L'hook `pre-commit`, installato da `npm run install-hooks`, esegue lint e test prima di ogni commit: un commit che rompe i test non passa.

### L'icona

Lo split da parete con le tre onde infrarosse. La stessa geometria, scritta una volta in `scripts/make_icons.py`, genera sia la favicon vettoriale sia le PNG per il telefono, così le due non possono divergere. I colori vengono dalle variabili del tema, e la versione maskable tiene il disegno dentro l'80% centrale, che è la zona che Android non ritaglia.

```powershell
python scripts/make_icons.py
```

Dopo un ridisegno, la scorciatoia già presente in Home continua a mostrare l'icona vecchia: il launcher la copia una volta sola, quando la crei. Va rimossa e riaggiunta. Per non farla restare appesa alla cache, la build rinomina ogni icona in `dist/` aggiungendo un digest del contenuto, per esempio `icon-192.22471d62.png`, e riscrive `index.html` e il manifest di conseguenza (`scripts/versionIcons.ts`). Il backend serve quei nomi con `Cache-Control: immutable`, mentre `index.html`, `sw.js` e il manifest restano `no-cache`: una icona nuova ha sempre un URL che nessuno ha ancora visto.

### Come parla col backend

Tutte le chiamate passano da `api.ts`, che aggiunge il token, traduce gli errori in chiavi di traduzione e restituisce i tipi già pronti. Gli eventi in tempo reale arrivano da un WebSocket su `/api/ws`.

Se il backend ha un token impostato, incollalo in Impostazioni: resta nel browser e viaggia come `Authorization: Bearer`.

### Limiti noti

Per una marca che non è Arca/Midea, Segui usa i segnali imparati dal telecomando, uno per temperatura. Il Bluetooth è solo un segnaposto.

### Il resto del progetto

Il backend è in [irhub-backend](https://github.com/enrico404/irhub-backend): il processo che serve questa pagina e parla con l'hardware.
