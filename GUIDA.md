# Mettere online il gestionale

Tempo totale: circa 30–40 minuti, una volta sola. Serve un account Google (va bene anche uno nuovo creato per l'impresa, ad esempio `gestionale.tuaimpresa@gmail.com`).

## 1. Crea il progetto Firebase (5 minuti)

1. Vai su <https://console.firebase.google.com> ed entra con l'account Google.
2. **Crea un progetto** → nome, per esempio `gestionale-cantieri` → disattiva Google Analytics (non serve) → **Crea progetto**.
3. Il piano resta **Spark (gratuito)**: non serve la carta di credito.

## 2. Attiva database e accesso (5 minuti)

**Database**
1. Menu a sinistra → **Build → Firestore Database → Crea database**.
2. Località: **eur3 (Europa)** oppure **europe-west8 (Milano)**. Non si può cambiare dopo.
3. Scegli **Avvia in modalità di produzione** → **Crea**. Le regole di sicurezza vere le carichiamo al passo 5.

**Accesso con email e password**
1. **Build → Authentication → Inizia**.
2. Scheda **Metodo di accesso** → **Email/password** → attiva il primo interruttore → **Salva**.
3. Scheda **Modelli** → icona della matita in basso, **Lingua dei modelli: Italiano**. Così le email di conferma e di recupero password arrivano in italiano.

## 3. Registra l'app web e mandami la configurazione (2 minuti)

1. Ruota dentata in alto a sinistra → **Impostazioni progetto** → in basso **Le tue app** → icona **`</>`** (Web).
2. Nome: `Gestionale`. **Non** spuntare Firebase Hosting qui → **Registra app**.
3. Compare un blocco così:

   ```js
   const firebaseConfig = {
     apiKey: "AIza…",
     authDomain: "gestionale-cantieri.firebaseapp.com",
     projectId: "gestionale-cantieri",
     …
   };
   ```

4. **Copialo e mandamelo in chat**: lo inserisco io in `public/firebase-config.js` e in `.firebaserc`. Non è una password: identifica solo il progetto. I dati li proteggono le regole di sicurezza.

## 4. Abilita te stesso come "ufficio" (2 minuti)

Il primo utente si crea a mano. Gli altri li aggiungi poi dall'app, nella sezione **Utenti**.

1. **Firestore Database → Dati → + Avvia raccolta**.
2. ID raccolta: `utenti` → **Avanti**.
3. ID documento: **la tua email, tutta in minuscolo** (es. `mario@edilrossi.it`).
4. Aggiungi i campi, tutti di tipo *string*:
   - `email` → la tua email in minuscolo
   - `nome` → il tuo nome
   - `ruolo` → `ufficio`
5. **Salva**.

## 5. Pubblica l'app (15 minuti la prima volta, poi un comando)

Si fa dal computer dell'ufficio.

1. Installa **Node.js** (versione LTS) da <https://nodejs.org> con le opzioni predefinite.
2. Scarica il progetto: su GitHub apri il repository → pulsante verde **Code → Download ZIP** → estrai la cartella.
3. Apri il terminale **dentro quella cartella**:
   - Windows: apri la cartella, clic sulla barra dell'indirizzo, scrivi `cmd` e premi Invio.
   - Mac: tasto destro sulla cartella → **Nuovo terminale nella cartella**.
4. Scrivi questi due comandi, uno alla volta:

   ```
   npx firebase-tools login
   npx firebase-tools deploy
   ```

   Il primo apre il browser per entrare con lo stesso account Google. Il secondo carica l'app e le regole di sicurezza. Alla fine stampa l'indirizzo, del tipo `https://gestionale-cantieri.web.app`.

Per pubblicare un aggiornamento: riscarichi lo ZIP e ripeti solo `npx firebase-tools deploy`. Più avanti posso impostare la pubblicazione automatica da GitHub, così non serve più il terminale.

## 6. Primo accesso e importazione dei dati

1. Apri l'indirizzo dell'app → **Primo accesso: crea la password** → la tua email e una password.
2. Ti arriva un'email di conferma: apri il link, torna all'app e premi **Ho confermato**.
3. Ora porta i dati dal vecchio gestionale su claude.ai:
   - nel **vecchio** gestionale: **Impresa → Copia backup**;
   - nella **nuova** app: **Impresa → Importa dati** → incolla → **Importa** (premi due volte per confermare).
4. Controlla che ci sia tutto. Da quel momento usate solo la nuova app.

## 7. Aggiungi i capisquadra

1. Nella nuova app: **Utenti → Aggiungi una persona** → email, nome, ruolo **Caposquadra**.
2. Il caposquadra apre l'indirizzo dal telefono → **Primo accesso** → crea la password → conferma l'email.

| Ruolo | Cosa vede |
|---|---|
| **Ufficio** | Tutto: costi, margini, contabilità, impostazioni dell'impresa, utenti. |
| **Caposquadra** | Preventivi e capitolati (solo prezzi di vendita), squadre, cantieri, SAL, magazzino, listino senza costi, calcolo materiali senza prezzi. Niente costi, ricarichi, margini, contabilità né costo orario degli operai. |

I costi stanno in una parte separata del database che il telefono di un caposquadra non riceve proprio. Non sono semplicemente nascosti nella pagina.

## 8. Installa l'app sul telefono

- **iPhone (Safari)**: apri l'indirizzo → pulsante **Condividi** → **Aggiungi alla schermata Home**.
- **Android (Chrome)**: apri l'indirizzo → menu **⋮** → **Installa app** (o **Aggiungi a schermata Home**).

L'app si apre a tutto schermo con la sua icona. **Funziona anche senza campo**: le modifiche fatte offline si salvano sul telefono e partono da sole quando torna la rete.

## 9. Collega il tuo dominio

Consiglio un sottodominio, per esempio `gestionale.tuaimpresa.it`: il sito principale dell'impresa resta libero.

1. Firebase → **Build → Hosting → Aggiungi dominio personalizzato** → scrivi `gestionale.tuaimpresa.it`.
2. Firebase ti mostra uno o due **record DNS** (tipo TXT e A, oppure CNAME). Nel pannello del sito dove hai comprato il dominio (Aruba, Register.it, OVH, GoDaddy…) vai su **Gestione DNS** e aggiungili uguali.
3. Aspetta la verifica e il certificato HTTPS: di solito meno di un'ora, al massimo 24.
4. **Authentication → Impostazioni → Domini autorizzati**: controlla che ci sia il tuo dominio, altrimenti aggiungilo. Senza questo l'accesso dal nuovo indirizzo non funziona.

## Costi

- Il piano **Spark** è gratuito e per un'impresa piccola dovrebbe bastare.
- Se un giorno si superano i limiti gratuiti (circa 50.000 letture al giorno), l'app smette di sincronizzare fino al giorno dopo. In quel caso si passa al piano **Blaze** (a consumo, serve la carta): per i volumi di un'impresa piccola dovrebbero essere pochi centesimi o pochi euro al mese. Conviene impostare subito un avviso di budget, per esempio 5 €.
- Dominio: 10–15 € l'anno al registrar.

## Copie di sicurezza

Ogni tanto: **Impresa → Copia backup** e incolla il testo in un file salvato altrove (Drive, chiavetta). Con lo stesso testo e **Importa dati** si ripristina tutto.

## Per chi sviluppa

- `public/` è l'app: HTML, CSS e JS senza compilazione. `fb.js` è il collegamento a Firebase, `app.js` l'applicazione, `sw.js` il funzionamento offline.
- `firestore.rules` contiene le regole di sicurezza; `firebase.json` la configurazione di hosting.
- Prove in locale con gli emulatori: `npx firebase-tools emulators:start --only auth,firestore,hosting`, poi apri `http://localhost:5000/?emulatori`.
- `artifact/index.html` è la versione originale che girava su claude.ai.
