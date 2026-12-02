// Modelli di preventivo. Ogni voce: descrizione, unità, quantità iniziale (o "mis": quantità presa dalle misure dei locali),
// materiali €/unità (prezzi dalle fatture fornitori), ore/unità (× costo orario dell'impresa), altri costi €/unità (noli, smaltimenti).
// Chiavi delle misure: pavimento, pavimento_nb (esclusi i bagni), bagni, soffitti, battiscopa, pareti (da rasare), rivestimenti, tinteggiatura.

const ESCLUSIONI_FORNITURE = 'Escluse le forniture di piastrelle, battiscopa, sanitari, lavabi, piatti doccia, rubinetterie, box doccia, mobili bagno, specchi e accessori, caldaia, porte interne, serramenti e corpi illuminanti decorativi: ne sono comprese posa e collegamenti.';
const ESCLUSIONI_GENERALI = 'Esclusi spese tecniche, pratiche edilizie e catastali, diritti amministrativi, interventi strutturali, bonifiche di materiali pericolosi e opere sulle parti comuni non descritte. Importi IVA esclusa. Quantità da confermare al sopralluogo.';

export const MODELLI = [
{
 id: 'appartamento',
 nome: 'Ristrutturazione appartamento',
 oggetto: 'Ristrutturazione interna alloggio',
 note: ESCLUSIONI_FORNITURE + ' ' + ESCLUSIONI_GENERALI + ' Punti elettrici oltre quelli previsti e sostituzione di teli, guide o cassonetti delle tapparelle saranno contabilizzati a parte. Grandi lastre, decori e pose speciali da valutare.',
 h: 2.9,
 locali: [['Soggiorno',0],['Cucina',0],['Camera',0],['Camera',0],['Bagno',1],['Ingresso e corridoio',0]],
 voci: [
  ['1.1','Allestimento del cantiere: aree di lavoro e deposito, protezione delle parti da conservare e dei percorsi comuni, movimentazione dei materiali e disallestimento finale','a corpo',1,null,250,12,0],
  ['2.1','Demolizione di tramezzi non portanti previsti dal progetto','mq',0,null,0,0.6,0],
  ['2.2','Rimozione delle porte interne esistenti, comprensive di telai e coprifili','cad',0,null,0,1.3,0],
  ['2.3','Demolizione completa del bagno esistente: rimozione di sanitari e rubinetterie, pavimentazione, rivestimenti e sottofondi necessari al rifacimento','a corpo',1,null,0,22,0],
  ['2.4','Demolizione di finiture e impianti della cucina','a corpo',0,null,0,16,0],
  ['2.5','Disattivazione e rimozione delle parti del vecchio impianto idraulico ed elettrico interessate dal rifacimento, con messa in sicurezza dei collegamenti','a corpo',1,null,30,10,0],
  ['3.1','Carico, trasporto e conferimento a impianti autorizzati dei materiali di risulta (macerie, porte, sanitari, componenti dei vecchi impianti), compresi gli oneri di conferimento','a corpo',1,null,40,14,650],
  ['4.1','Nuova parete in laterizio forato sp. 8 cm, collegata alle strutture esistenti','mq',0,null,6.3,0.75,0],
  ['4.2','Intonaco su nuove pareti e preparazione per le finiture','mq',0,null,3.7,0.55,0],
  ['4.3','Apertura delle tracce a parete e a pavimento per impianti idraulici, elettrici e di climatizzazione','ml',0,null,0,0.22,0.3],
  ['4.4','Chiusura delle tracce, ripristino localizzato di sottofondi e intonaci','ml',0,null,0.6,0.15,0],
  ['4.5','Assistenze murarie al completamento degli impianti','a corpo',1,null,80,24,0],
  ['5.1','Nuovo impianto di distribuzione acqua calda e fredda con collettori ispezionabili, tubazioni, raccordi e valvole di intercettazione; chiusura generale accessibile','a corpo',1,null,520,18,0],
  ['5.2','Punti acqua e scarico (doccia, WC, bidet, lavabo) con raccordo alla rete di scarico esistente','cad',4,null,65,4,0],
  ['5.3','Posa e collegamento di sanitari, piatto doccia, box doccia e rubinetterie forniti dal committente, prove di tenuta e funzionamento','a corpo',1,null,60,12,0],
  ['5.4','Predisposizione impianto cucina: alimentazioni, scarichi e attacchi per lavello e lavastoviglie','a corpo',1,null,90,6,0],
  ['5.5','Posa caldaia (fornitura esclusa): collegamenti idraulici, elettrici e gas, evacuazione fumi, scarico condensa, prove e verifiche','a corpo',0,null,260,14,0],
  ['5.6','Predisposizione attacco lavatrice con alimentazione, rubinetto di intercettazione e scarico dedicato','cad',1,null,45,2.5,0],
  ['7.1','Punti elettrici (prese, comandi, punti luce e alimentazione) con tubazioni, scatole, conduttori e cassette di derivazione, serie civile standard','cad',0,null,14,0.75,0],
  ['7.2','Nuovo quadro elettrico con interruttore generale, protezioni, suddivisione dei circuiti e linee dedicate','a corpo',1,null,520,12,0],
  ['7.3','Collegamento all’impianto di terra esistente, verifiche strumentali e dichiarazione di conformità','a corpo',1,null,30,8,0],
  ['8.1','Motorizzazione tapparelle esistenti: motore tubolare, accessori di adattamento, collegamenti e pulsante locale','cad',0,null,135,2.5,0],
  ['9.1','Climatizzatore trial split (1 unità esterna, 3 interne): linee frigorifere coibentate, collegamenti elettrici, scarichi condensa, staffe, installazione, prova di tenuta, vuoto e avviamento','a corpo',0,null,2300,24,150],
  ['10.1','Ripristino delle porzioni di pavimento interessate dalle tracce e preparazione dei supporti','a corpo',1,null,60,10,0],
  ['10.2','Primer e autolivellante sulla superficie da pavimentare, spessore medio 4 mm (ove necessario)','mq',0,'pavimento_nb',7.1,0.18,0],
  ['10.3','Ripristino sottofondi nei bagni per le nuove pavimentazioni','mq',0,'bagni',8.5,0.5,0],
  ['10.4','Impermeabilizzazione delle zone doccia con trattamento di raccordi e attraversamenti','mq',4,null,15.2,0.4,0],
  ['11.1','Posa nuova pavimentazione (piastrelle fornite dal committente) con collanti, stuccatura fughe e tagli ordinari, formato fino a 60×60','mq',0,'pavimento',3.3,0.6,0],
  ['11.2','Posa battiscopa fornito dal committente','ml',0,'battiscopa',0.4,0.15,0],
  ['11.3','Posa rivestimenti dei bagni fino a h 1,20 m, zona doccia fino a h 2,20 m (piastrelle fornite dal committente)','mq',0,'rivestimenti',3.0,0.85,0],
  ['12.1','Preparazione e rasatura completa delle pareti da pitturare, con stuccature, carteggiatura e fondo','mq',0,'pareti',0.9,0.27,0],
  ['12.2','Tinteggiatura di pareti e soffitti con idropittura per interni bianca o tinte chiare, fino a copertura uniforme','mq',0,'tinteggiatura',1.5,0.1,0],
  ['13.1','Verifiche finali di opere e impianti, rimozione delle protezioni, sgombero dei residui e pulizia di fine cantiere','a corpo',1,null,40,12,0]
 ]
},
{
 id: 'bagno',
 nome: 'Rifacimento bagno',
 oggetto: 'Rifacimento completo del bagno',
 note: ESCLUSIONI_FORNITURE + ' ' + ESCLUSIONI_GENERALI,
 h: 2.7,
 locali: [['Bagno',1]],
 voci: [
  ['1','Protezione dei percorsi e delle parti da conservare, allestimento e disallestimento','a corpo',1,null,60,4,0],
  ['2','Demolizione completa del bagno: sanitari e rubinetterie, pavimento, rivestimenti e sottofondo','a corpo',1,null,0,20,0],
  ['3','Carico, trasporto e conferimento a impianto autorizzato dei materiali di risulta','a corpo',1,null,20,4,250],
  ['4','Nuovo impianto idrico a collettore con tubazioni, raccordi e valvole di intercettazione','a corpo',1,null,260,10,0],
  ['5','Punti acqua e scarico (doccia, WC, bidet, lavabo)','cad',4,null,65,4,0],
  ['6','Punti elettrici del bagno (luci, prese, alimentazione termoarredo/aspiratore)','cad',4,null,14,0.75,0],
  ['7','Tracce per impianti, successiva chiusura e ripristini','ml',20,null,0.6,0.37,0.3],
  ['8','Ripristino del sottofondo per la nuova pavimentazione','mq',0,'bagni',8.5,0.5,0],
  ['9','Impermeabilizzazione della zona doccia con trattamento di raccordi e attraversamenti','mq',4,null,15.2,0.4,0],
  ['10','Posa pavimento (piastrelle fornite dal committente) con collante e stuccatura fughe','mq',0,'pavimento',3.3,0.6,0],
  ['11','Posa rivestimento fino a h 1,20 m, zona doccia fino a h 2,20 m (piastrelle fornite dal committente)','mq',0,'rivestimenti',3.0,0.85,0],
  ['12','Posa e collegamento di sanitari, piatto doccia, box doccia e rubinetterie forniti dal committente, prove di tenuta','a corpo',1,null,60,12,0],
  ['13','Rasatura delle pareti non rivestite e del soffitto','mq',0,'pareti',0.9,0.27,0],
  ['14','Tinteggiatura di pareti non rivestite e soffitto con idropittura antimuffa','mq',0,'tinteggiatura',1.8,0.12,0],
  ['15','Pulizia di fine cantiere','a corpo',1,null,20,4,0]
 ]
}
];
