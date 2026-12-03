# IRHub · frontend

L'app che tieni in mano: telecomandi, clima, routine e sensori di casa in una pagina
sola, installabile sul telefono come un'app vera.

È una PWA in Vue 3, servita dal backend sulla rete di casa. Non c'è un secondo login
né un server in più: una volta che il telefono è sul Wi-Fi, apri l'indirizzo e la
aggiungi alla schermata Home.

## Perché esiste

Il telecomando a infrarossi è un oggetto che si perde dietro il divano e che non sa
che ora è. Questa interfaccia mette insieme le due cose: il comando immediato — accendi,
alza, cambia ventola — e quello che accade da solo mentre non guardi, cioè le routine
a orario e l'inseguimento della temperatura. La schermata Ore mostra la prossima
esecuzione e com'è andata le ultime tre volte, perché un'automazione di cui non ti fidi
non la usi.

## Le schermate

| | |
| --- | --- |
| **Casa** | Il clima adesso, i comandi rapidi, gli ultimi eventi |
| **Dispositivi** | Scoperta e salvataggio dei BroadLink sulla rete, provisioning Wi-Fi |
| **Clima** | Il telecomando del condizionatore: ghiera della temperatura, gradini di ventola, sensore collegato, profili Follow Me |
| **Telecomandi** | I codici infrarossi appresi, con invio |
| **Ore** | Le routine: orari, giorni, passi, prossima esecuzione, esiti |
| **Log** | Cosa è successo e quando, con i livelli di errore |
| **Impostazioni** | Lo stato dell'app e il collegamento al BroadLink |

Sotto i 960 px la navigazione è una barra in basso; sopra diventa una barra laterale,
così sul computer non resta una striscia di icone in mezzo allo schermo.

## Come è fatto

Vue 3 con Composition API e TypeScript, Pinia per lo stato, vue-router per le schermate,
vue-i18n per le stringhe, Vitest per i test. Nessun framework CSS: le regole stanno in
`src/style.css`, con le variabili del tema in cima.

``` 
src/
  views/           una per schermata
  components/      pezzi condivisi (icona di navigazione, guida all'installazione)
  api.ts           un solo punto per le chiamate REST
  live.ts          il WebSocket degli eventi
  theme.ts         il tema chiaro/scuro, anche per la barra di sistema
  i18n.ts          le stringhe, in italiano
```

Il tema segue quello di sistema, e `theme.ts` allinea anche il colore della barra di
stato su iOS e la cornice della finestra su Windows.

## Avvio

Serve Node.js 22 o superiore.

```powershell
npm install
npm run install-hooks
npm run dev
```

`npm run dev` serve solo mentre modifichi l'interfaccia: ascolta sulla porta 5173 e
inoltra `/api` al backend su `127.0.0.1:8000`. Per usare l'app dal telefono basta
avviare il backend, che serve la build già pronta.

Dopo una modifica visibile, `npm run build` aggiorna la pagina servita dal backend.

| Comando | Effetto |
| --- | --- |
| `dev` | Vite sulla rete di casa, porta 5173 |
| `test` | Vitest |
| `lint` | ESLint e `vue-tsc` |
| `build` | Type check e build di produzione in `dist/` |
| `check` | lint, test e build |

L'hook `pre-commit`, installato da `npm run install-hooks`, esegue lint e test prima
di ogni commit: un commit che rompe i test non passa.

## L'icona

Lo split da parete con le tre onde infrarosse. La stessa geometria, scritta una volta
in `scripts/make_icons.py`, genera sia la favicon vettoriale sia le PNG per il
telefono, così le due non possono divergere. I colori vengono dalle variabili del
tema, e la versione maskable tiene il disegno dentro l'80% centrale, che è la zona
che Android non ritaglia.

```powershell
python scripts/make_icons.py
```

Dopo un ridisegno, la scorciatoia già presente in Home continua a mostrare l'icona
vecchia: il launcher la copia una volta sola, quando la crei. Va rimossa e riaggiunta.
Per non farla restare appesa alla cache, la build rinomina ogni icona in `dist/`
aggiungendo un digest del contenuto, per esempio `icon-192.22471d62.png`, e riscrive
`index.html` e il manifest di conseguenza (`scripts/versionIcons.ts`). Il backend serve
quei nomi con `Cache-Control: immutable`, mentre `index.html`, `sw.js` e il manifest
restano `no-cache`: una icona nuova ha sempre un URL che nessuno ha ancora visto.

## Come parla col backend

Tutte le chiamate passano da `api.ts`, che aggiunge il token, traduce gli errori in
chiavi di traduzione e restituisce i tipi già pronti. Gli eventi in tempo reale
arrivano da un WebSocket su `/api/ws`.

Se il backend ha un token impostato, incollalo in Impostazioni: resta nel browser e
viaggia come `Authorization: Bearer`.

## Limiti noti

Follow Me può creare un profilo in prova a secco: prepara il frame e non lo trasmette,
perché il protocollo reale della marca non è noto. Il Bluetooth è solo un segnaposto.

## Il resto del progetto

Il backend è in [irhub-backend](https://github.com/enrico404/irhub-backend):
il processo che serve questa pagina e parla con l'hardware.
