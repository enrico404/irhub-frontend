# IRHub frontend

Interfaccia mobile first per IRHub. Questo repository è **solo il frontend** e ha un Git proprio, senza remoto. Il backend sta nella cartella sorella `backend`.

La barra in basso apre Casa, dispositivi, tasti, routine, Follow Me, registro e impostazioni. Casa chiede `GET /api/health`: se il backend risponde, compare `ok`. Il token, se il backend ne ha uno, si incolla in Impostazioni e resta nel browser. Follow Me in questa interfaccia crea un profilo in prova a secco: prepara il frame e non lo trasmette. Il protocollo reale della marca non c'è.

## Requisiti

- Node.js 22 o superiore
- npm

## Installazione sul PC

Dalla cartella `frontend`:

```powershell
npm install
npm run install-hooks
npm run dev
```

Per usare l'app dal telefono basta avviare il backend: stampa un indirizzo `http://192.168.x.x:8000` da aprire sullo stesso Wi-Fi. `npm run dev` serve solo mentre si modifica l'interfaccia. Ascolta sulla rete di casa, porta `5173`, e inoltra `/api` a `http://127.0.0.1:8000`. Dopo una modifica visibile, `npm run build` aggiorna la pagina servita dal backend.

`npm run install-hooks` installa l'hook Git `pre-commit`, che esegue lint e test.

Su Linux, Raspberry Pi e Termux, con `make` installato:

```sh
make install
make dev
make check
```

Senza `make` i comandi sono gli script npm: `dev`, `test`, `lint`, `build`, `preview`, `check`.

| Comando | Effetto |
| --- | --- |
| `install` | `npm install` e hook Git |
| `dev` | Vite sulla rete di casa, porta `5173` |
| `test` | Vitest |
| `lint` | ESLint e `vue-tsc` |
| `build` | Type check e build di produzione in `dist/` |
| `run` | Anteprima della build |
| `check` | lint, test e build |

Le stringhe visibili passano da vue-i18n. La lingua predefinita è l'italiano. Il valore `ok` arriva dall'API, non dal catalogo delle traduzioni.

Il tema segue `color-scheme` del sistema. La PWA arriva in una fase successiva: l'installazione sul telefono richiederà HTTPS, documentato quando ci sarà il service worker.
