# Gestionale cantieri

Gestionale per piccola impresa di costruzioni, in un'unica pagina HTML (`index.html`).

Pubblicato come artifact su claude.ai: https://claude.ai/artifact/3qxp1zLmEHExPibFTZeRTq

## Sezioni
- **Preventivi** – computo lavori con costi/vendita, margine interno, sconto, oneri sicurezza, IVA; inserimento rapido delle quantità dal listino; download documento e copia testo.
- **Capitolati d'appalto** – generati da un preventivo, con articoli standard modificabili e segnaposto (`{committente}`, `{importo}`, `{inizio}`…), allegato computo.
- **Squadre** – programma settimanale squadre/cantieri, operai con costo orario, stima manodopera per cantiere.
- **Cantieri** – stato, date, preventivi collegati, margine previsto, manodopera programmata.
- **Listino prezzi** – costo e vendita per voce, ricarico predefinito, analisi margini.
- **Materiali** – calcolo quantità e confezioni (pitture, rasature, intonaco, massetto, piastrelle) con riga da portare nel preventivo.
- **Impresa** – dati aziendali, condizioni standard, backup JSON.

## Dati
L'archivio usa il database condiviso dell'artifact (`window.claude.use('db')`) e la capacità `downloads`:
aperta fuori da claude.ai la pagina funziona ma non salva i dati.
