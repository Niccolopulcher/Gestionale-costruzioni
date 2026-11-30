# Gestionale cantieri

Gestionale per piccola impresa di costruzioni, in un'unica pagina HTML (`index.html`).

Pubblicato come artifact su claude.ai: https://claude.ai/artifact/3qxp1zLmEHExPibFTZeRTq

## Sezioni
- **Preventivi** – computo lavori con costi/vendita, margine interno, sconto, oneri sicurezza, IVA; inserimento rapido delle quantità dal listino; download documento e copia testo.
- **Capitolati d'appalto** – generati da un preventivo, con articoli standard modificabili e segnaposto (`{committente}`, `{importo}`, `{inizio}`…), allegato computo.
- **Squadre** – programma settimanale squadre/cantieri, operai con costo orario, stima manodopera per cantiere.
- **Cantieri** – stato, date, preventivi collegati, margine previsto, manodopera programmata.
- **Contabilità e SAL** – per ogni cantiere: SAL con libretto delle misure (quantità a tutto oggi), ritenuta di garanzia, recupero anticipo, conto finale, documento SAL + certificato di pagamento; registro costi e incassi (materiali, manodopera, noli, subappalti, spese), manodopera stimata dal programma squadre, margine reale ad oggi, crediti e debiti.
- **Magazzino** – attrezzature e materiali con quantità, scorta minima, ubicazione (sede o cantiere), valore; scarico in cantiere che registra il costo in contabilità.
- **Librerie standard** – ~270 lavorazioni in 20 categorie (costi indicativi) da importare nel listino e ~210 articoli di magazzino.
- **Listino prezzi** – costo e vendita per voce, ricarico predefinito, analisi margini.
- **Materiali** – calcolo quantità e confezioni per 28 lavorazioni (pitture, rasature, intonaci, massetti, autolivellante, calcestruzzo, impermeabilizzazioni, cappotto, cartongesso, murature, pavimenti, rivestimenti, parquet, tegole) con riga da portare nel preventivo.
- **Impresa** – dati aziendali, condizioni standard, backup JSON.

## Dati
L'archivio usa il database condiviso dell'artifact (`window.claude.use('db')`) e la capacità `downloads`:
aperta fuori da claude.ai la pagina funziona ma non salva i dati.
