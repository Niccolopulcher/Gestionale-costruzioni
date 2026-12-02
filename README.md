# Gestionale cantieri

App web per una piccola impresa di costruzioni: preventivi, capitolati d'appalto, SAL e contabilità di cantiere, squadre, magazzino, listino e calcolo materiali. Si usa dal computer in ufficio e dal telefono in cantiere, anche senza rete, e si installa come app.

**Per metterla online segui [GUIDA.md](GUIDA.md).**

## Sezioni
- **Preventivi**: computo con costo e vendita, margine interno, sconto, oneri della sicurezza, IVA; quantità rapide dal listino; documento da stampare o salvare in PDF.
- **Capitolati d'appalto**: generati dal preventivo, con articoli standard modificabili e computo allegato.
- **Squadre**: programma settimanale squadre/cantieri, operai e costo orario.
- **Cantieri**: stato, date, preventivi collegati.
- **Contabilità e SAL**: SAL con libretto delle misure, ritenuta di garanzia, recupero anticipo, conto finale e certificato di pagamento; costi e incassi; margine reale ad oggi.
- **Magazzino**: attrezzature e materiali, scorte minime, ubicazione, scarico in cantiere.
- **Listino prezzi**: costi e vendita con ricarico; libreria di circa 270 lavorazioni standard.
- **Materiali**: quantità e confezioni da ordinare per 28 lavorazioni.
- **Investimenti** (solo ufficio): scout di opportunità immobiliari. Strategie con fascia di budget, capitale allocato e rendimento minimo; link pronti ai portali (Immobiliare.it, Idealista, Casa.it, aste) con i filtri di ogni strategia; annunci incollati e letti in automatico; analisi con costi d’acquisto, lavori (a €/mq o da un preventivo del gestionale al costo interno), utile, ROI, rendita da affitto, sconto sul mercato, offerta massima e punteggio; zone con valori €/mq; terreni con calcolo da indice edificabile.
- **Utenti**: accesso con email e password; ruoli *ufficio* e *caposquadra*. I capisquadra non vedono costi né margini, e la protezione è applicata nel database.

## Tecnologia
- Firebase: Authentication, Firestore con cache offline, Hosting.
- HTML, CSS e JavaScript in `public/`, senza passaggi di compilazione. È una PWA: manifest e service worker.
- Regole di sicurezza in `firestore.rules`.
