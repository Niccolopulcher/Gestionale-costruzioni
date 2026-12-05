import {db as FDB,A as AUTH,configured,setRole,mergePriv,PRIV_COLS} from './fb.js';
import {MODELLI} from './modelli.js';

{
const $=s=>document.querySelector(s);
const app=$('#app');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'});
const nf=new Intl.NumberFormat('it-IT',{maximumFractionDigits:2});
const E=n=>eur.format(+n||0);
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const uid=()=>Math.random().toString(36).slice(2,10);
const clone=o=>JSON.parse(JSON.stringify(o));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const monday=d=>{const x=new Date(d.getFullYear(),d.getMonth(),d.getDate());return addD(x,-((x.getDay()+6)%7))};
const fmtD=s=>{if(!s)return '';const p=String(s).split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:s};
const pDate=s=>new Date(s+'T00:00');
const GG=['Lun','Mar','Mer','Gio','Ven','Sab'];
const PAL=['#1f6feb','#e8590c','#2f9e44','#ae3ec9','#d6336c','#0c8599','#b08900','#5c7cfa'];
const STATI={bozza:'Bozza',inviato:'Inviato',accettato:'Accettato',rifiutato:'Rifiutato'};
const SCANT={attivo:'Attivo',sospeso:'Sospeso',chiuso:'Chiuso'};
const COLS=['listino','preventivi','capitolati','cantieri','operai','squadre','plan','sal','movimenti','magazzino','prezzi'];
const SOLO_UFF=['movimenti','prezzi'];
const TIPI={materiali:'Materiali',manodopera:'Manodopera',noli:'Noli e mezzi',subappalti:'Subappalti',spese:'Spese varie',incasso:'Incasso'};
const TCOL={subsal:'#0b7285',materiali:'#1f6feb',manodopera:'#e8590c',programma:'#f08c00',noli:'#ae3ec9',subappalti:'#0c8599',spese:'#868e96'};
const SSAL={emesso:'Emesso',fatturato:'Fatturato',pagato:'Pagato'};
// condizioni di pagamento dei SAL: rate in quota del SAL e giorni dalla data fattura
const PAG={vista:{l:'Pagamento immediato (vista fattura)',r:[[1,0]]},meta60:{l:'Metà vista fattura, metà a 60 giorni',r:[[.5,0],[.5,60]]},g30:{l:'A 30 giorni data fattura',r:[[1,30]]},g60:{l:'A 60 giorni data fattura',r:[[1,60]]}};
const addGg=(d,n)=>{const [y,m,g]=String(d).split('-').map(Number);if(!y)return '';return iso(new Date(y,m-1,g+n))};
function salRate(s,c){c=c||salCalc(s);const t=PAG[s.pagamento]||PAG.vista;const base=s.dataFatt||s.data;const inc=Array.isArray(s.inc)?s.inc:t.r.map(()=>s.stato==='pagato');
 return t.r.map(([q,g],i)=>({i,q,g,scad:addGg(base,g),imp:r2(c.imp*q),tot:r2(c.totale*q),ok:!!inc[i]}))}
const rataL=r=>`${r.q===1?'':nf.format(r.q*100)+'% '}${r.g?'a '+r.g+' giorni':'vista fattura'}`;
const UMZ=['cad','pz','sacchi','kg','mq','ml','mc','L','conf','rotoli','barre','secchi'];
const C={config:{impresa:null},utenti:{}};COLS.forEach(k=>C[k]={});
let impText='',importing=false;let ROLE='',ME=null,authState='loading',authMsg='',authMail='';const U=()=>ROLE==='ufficio';
const L=k=>Object.values(C[k]);
const byName=(a,b)=>String(a.nome||'').localeCompare(String(b.nome||''));
const col=k=>PAL[(num(k&&k.colore))%PAL.length];
const imp=()=>C.config.impresa||{};
const ric=()=>{const r=imp().ricarico;return r===undefined||r===''?36:num(r)};
const r2=n=>Math.round(n*100)/100;
const costoOr=()=>{const c=imp().costoOrario;return c===undefined||c===''?31:num(c)};
const ricM=()=>{const r=imp().ricaricoMat;return r===undefined||r===''?10:num(r)};
const UM=['mq','ml','mc','cad','kg','t','ore','giorni','a corpo'];
const corpo=u=>String(u||'').trim().toLowerCase()==='a corpo';
const umSel=(c,v)=>{const t=String(v??'').trim();const o=UM.map(u=>[u,u]);if(t&&!UM.includes(t))o.push([v,t+' (da correggere)']);return selx(c,'um',UM.includes(t)?t:v,o)};
let db=null,dl=null,ro=false,view='preventivi',sel=null,kind='',mvf='tutti',mzf='tutti',wk=monday(new Date()),pending=false,loaded=false;

const DEF=[
['Oggetto dell’appalto','Il presente capitolato regola l’esecuzione dei lavori di {oggetto} presso {indirizzo}, affidati dal Committente {committente} all’Appaltatore {impresa}, ai sensi degli artt. 1655 e seguenti del Codice Civile.'],
['Ammontare dell’appalto','L’importo dei lavori è di {importo} oltre IVA al {iva}%, comprensivo di {oneri} per oneri della sicurezza non soggetti a ribasso. Lavorazioni e prezzi sono indicati nel computo allegato (preventivo n. {numero}), che è parte integrante del contratto.'],
['Varianti e lavori extra','Nessuna variante o lavorazione aggiuntiva potrà essere eseguita senza accordo scritto tra le parti che ne stabilisca prezzo e tempi. Per lavorazioni non previste si applicano i prezzi del computo o, in mancanza, nuovi prezzi concordati per iscritto.'],
['Tempi di esecuzione','I lavori avranno inizio il {inizio} e dovranno essere ultimati entro {durata} giorni naturali e consecutivi, con fine lavori prevista il {fine}. Le sospensioni dovute a maltempo, a ordini del Committente o a cause non imputabili all’Appaltatore prolungano il termine di pari durata, previo verbale.'],
['Penali','Per ogni giorno di ritardo non giustificato sul termine di ultimazione sarà applicata una penale di {penale}, fino a un massimo del 10% dell’importo contrattuale.'],
['Pagamenti','Anticipo del {anticipo}% alla firma del contratto. I pagamenti successivi avverranno per stati di avanzamento lavori (SAL), ogni volta che le opere eseguite raggiungono il {sal}% dell’importo, entro 30 giorni dall’emissione della fattura. Su ciascun SAL è operata una ritenuta di garanzia del {ritenuta}%, svincolata con il saldo alla consegna delle opere.'],
['Sicurezza e personale','L’Appaltatore rispetta il D.Lgs. 81/2008, consegna il proprio Piano Operativo di Sicurezza (POS) prima dell’inizio dei lavori e, ove previsto, si coordina con il Piano di Sicurezza e Coordinamento. Il personale impiegato è regolarmente assunto, formato e in regola con i versamenti contributivi (DURC).'],
['Materiali','I materiali forniti saranno nuovi, di prima qualità, conformi alle norme vigenti e, ove richiesto, marcati CE. Le finiture a scelta del Committente saranno campionate e approvate per iscritto prima della posa.'],
['Direzione lavori e consegna','Il Committente può nominare un Direttore dei Lavori. Al termine delle opere le parti redigono un verbale di fine lavori e di consegna, con l’elenco degli eventuali difetti da eliminare.'],
['Garanzie','L’Appaltatore garantisce le opere per difformità e vizi ai sensi dell’art. 1667 c.c. e risponde dei gravi difetti ai sensi dell’art. 1669 c.c. Dichiara inoltre di essere assicurato per la responsabilità civile verso terzi.'],
['Controversie','Per qualsiasi controversia relativa al presente contratto è competente in via esclusiva il Foro di {foro}.']];

/* ---------- archivio ---------- */
const timers={},busy={},again={},dirty={};
const pathOf=(c,id)=>c==='config'?'config/'+(id||'impresa'):c+'/'+id;
const stat=$('#stat');
function setStat(t,w){stat.textContent=t;stat.classList.toggle('warn',!!w)}
function save(c,id){const p=pathOf(c,id);dirty[p]=1;clearTimeout(timers[p]);setStat('Modifiche in corso…');timers[p]=setTimeout(()=>flush(p,c,id),700)}
async function flush(p,c,id){
 if(!db){setStat('Archivio non disponibile: modifiche non salvate',1);return}
 if(ro){setStat('Sola lettura',1);return}
 if(busy[p]){again[p]=1;return}
 busy[p]=1;
 const data=c==='config'?C.config[id||'impresa']:C[c][id];
 try{if(data)await db.doc(p).set(clone(data));else await db.doc(p).delete();setStat('Tutto salvato')}
 catch(e){const k=e&&e.code;if(k==='permission-denied'){setStat('Non hai i permessi per questa modifica',1)}else if(k==='quota_exceeded')setStat('Archivio pieno: elimina dati vecchi',1);else setStat('Salvataggio non riuscito',1)}
 busy[p]=0;if(again[p]){again[p]=0;flush(p,c,id)}else dirty[p]=0;
}
function editing(){const a=document.activeElement;return a&&app.contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)}
let lt;function later(){clearTimeout(lt);lt=setTimeout(()=>{if(editing())pending=true;else render()},150)}
// Su tablet e telefono il tocco su un pulsante arriva dopo l'uscita dal campo: aspetto prima di ridisegnare, altrimenti il tocco va perso.
app.addEventListener('focusout',()=>setTimeout(()=>{if(pending&&!editing())render()},450));
const PV={};
function subscribe(){
 const cols=COLS.filter(k=>U()||!SOLO_UFF.includes(k)).concat(U()?['utenti']:[]);
 const privs=U()?PRIV_COLS.map(c=>'priv_'+c):[];
 let got=0;const need=cols.length+privs.length+2;
 const tm=setTimeout(()=>{if(got<need){setStat('Senza rete: lavori sui dati salvati sul dispositivo',1);if(!loaded){loaded=true;render()}}},10000);
 const done=()=>{if(++got===need){clearTimeout(tm);if(!loaded){loaded=true;setStat('Tutto salvato');render()}}};
 const err=e=>{setStat(e&&e.code==='permission-denied'?'Accesso ai dati negato: chiedi all’ufficio':'Collegamento all’archivio interrotto',1);if(++got>=need&&!loaded){loaded=true;render()}};
 const pv=(k,id)=>(PV['priv_'+k]||{})[id];
 cols.forEach(k=>{let first=true;db.collection(k).onSnapshot(s=>{
  const o={};s.docs.forEach(d=>{o[d.id]=mergePriv(k,d.id,clone(d.data()),pv(k,d.id))});
  for(const id in C[k])if(dirty[k+'/'+id])o[id]=C[k][id];
  for(const id in o)if(dirty[k+'/'+id]&&!C[k][id])delete o[id];
  C[k]=o;if(first){first=false;done()}else if(loaded)later()},err)});
 privs.forEach(pk=>{const k=pk.slice(5);let first=true;db.collection(pk).onSnapshot(s=>{const o={};s.docs.forEach(d=>{o[d.id]=d.data()});PV[pk]=o;
  const tgt=k==='config'?C.config:C[k];for(const id in tgt)if(tgt[id]&&!dirty[(k==='config'?'config/':k+'/')+id])mergePriv(k,id,tgt[id],o[id]);
  if(first){first=false;done()}else if(loaded)later()},err)});
 ['impresa','materiali'].forEach(n=>{let f2=true;db.doc('config/'+n).onSnapshot(d=>{if(!dirty['config/'+n])C.config[n]=d.exists?mergePriv('config',n,clone(d.data()),pv('config',n)):null;if(f2){f2=false;done()}else if(loaded)later()},err)});
}

/* ---------- calcoli ---------- */
function tot(p){const R=p.righe||[];const lav=R.reduce((s,r)=>s+num(r.qta)*num(r.prezzo),0);const sc=lav*num(p.sconto)/100;const on=num(p.oneri);const im=lav-sc+on;const iv=im*num(p.iva)/100;
 const cost=R.reduce((s,r)=>s+num(r.qta)*num(r.costo),0);const nc=R.filter(r=>!(num(r.costo)>0)).length;const mg=lav-sc-cost;
 return{lav,sc,on,im,iv,tot:im+iv,cost,nc,mg,mgp:lav-sc>0?mg/(lav-sc)*100:0}}
const pct=n=>nf.format(Math.round(n*10)/10)+'%';
const cls=n=>n<0?'neg':'pos';
function mgHtml(costo,prezzo,q){q=q??1;const pr=num(prezzo),co=num(costo);if(!(pr>0))return '<small>—</small>';if(!(co>0))return '<small class="mute">costo da inserire</small>';const m=(pr-co)*q;return `<small class="${cls(m)}">${pct((pr-co)/pr*100)} · ${E(m)}</small>`}
function nextNum(){const y=new Date().getFullYear();let m=0;L('preventivi').forEach(p=>{const r=String(p.numero||'').match(/^(\d{4})\/(\d+)$/);if(r&&+r[1]===y)m=Math.max(m,+r[2])});return y+'/'+pad3(m+1)}
const pad3=n=>String(n).padStart(3,'0');
function crewCost(sqId){const s=C.squadre[sqId];if(!s)return{n:0,ore:0,eur:0};const m=(s.membri||[]).map(id=>C.operai[id]).filter(Boolean);return{n:m.length,ore:m.length*8,eur:m.reduce((a,o)=>a+num(o.costo)*8,0)}}
function capFine(c){return c.inizio?iso(addD(pDate(c.inizio),num(c.durata))):''}
function fill(c,txt){const p=C.preventivi[c.prev]||{};const t=tot(p);const m={impresa:imp().nome,committente:p.cliente,oggetto:p.oggetto,indirizzo:p.indirizzo,numero:p.numero,importo:E(t.im),oneri:E(t.on),iva:num(p.iva),inizio:fmtD(c.inizio)||'(da definire)',durata:num(c.durata),fine:fmtD(capFine(c))||'(da definire)',penale:E(c.penale),anticipo:num(c.anticipo),sal:num(c.sal),ritenuta:num(c.ritenuta),foro:c.foro};return String(txt||'').replace(/\{(\w+)\}/g,(a,k)=>k in m?String(m[k]??'')||'—':a)}

/* ---------- pezzi di interfaccia ---------- */
const fld=(l,h,w)=>`<label class="f ${w||''}"><span>${l}</span>${h}</label>`;
const inp=(c,k,v,t,n,ph)=>`<input ${c} data-k="${k}" type="${t||'text'}" ${n?'data-n="1" inputmode="decimal" step="any"':''} ${ph?`placeholder="${ph}"`:''} value="${esc(v??'')}">`;
const selx=(c,k,v,o,n)=>`<select ${c} data-k="${k}" ${n?'data-n="1"':''}>${o.map(([a,b])=>`<option value="${esc(a)}" ${String(v??'')===String(a)?'selected':''}>${esc(b)}</option>`).join('')}</select>`;
const delBtn=(c,id,label)=>`<button class="${label?'btn dan':'x'}" data-act="del" data-c="${c}" data-id="${esc(id)}" aria-label="Elimina">${label||'×'}</button>`;

function render(){
 pending=false;
 document.body.classList.toggle('out',authState!=='ready');document.body.classList.toggle('capo',ROLE==='capo');
 $('#logout').hidden=!ME;
 if(authState!=='ready'){app.innerHTML=authView();return}
 document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==='#'+(view==='squadre'?'dipendenti':view)));
 {const a=document.querySelector('nav a[href="#contabilita"]');if(a){const n=loaded&&U()?dittaAll().length:0;let bd=a.querySelector('.nbad');if(n){if(!bd){bd=document.createElement('span');bd.className='nbad';a.append(bd)}bd.textContent=n;a.title=n+' documenti di subappaltatori scaduti o in scadenza'}else if(bd){bd.remove();a.title=''}}}
 {const a=document.querySelector('nav a[href="#dipendenti"]');if(a){const n=loaded?scAlert():0;let bd=a.querySelector('.nbad');if(n){if(!bd){bd=document.createElement('span');bd.className='nbad';a.append(bd)}bd.textContent=n;a.title=n+' scadenze dei dipendenti scadute o entro 30 giorni'}else if(bd){bd.remove();a.title=''}}}
 $('#brand img').alt=imp().nome||'Gestionale cantieri';
 if(!loaded){app.innerHTML='<p class="empty">Caricamento archivio…</p>';return}
 {const i=C.config.impresa;if(U()&&i&&/Strada De ?Valle 9\b/i.test(i.indirizzo||'')){i.indirizzo=i.indirizzo.replace(/Strada De ?Valle 9\b/i,'Strada Giorgio Devalle 9');save('config','impresa')}}
 app.innerHTML=({preventivi:vPrev,capitolati:vCap,dipendenti:vDip,squadre:vSq,cantieri:vCant,contabilita:vCont,magazzino:vMag,listino:vList,prezzi:vPrezzi,materiali:vMat,impresa:vImp,utenti:vUt}[view]||vPrev)();
}

/* ---------- preventivi ---------- */
function vPrev(){
 if(sel)return C.preventivi[sel]?edPrev(C.preventivi[sel]):'<p class="empty">Preventivo non trovato. <a href="#preventivi">Torna all’elenco</a></p>';
 const all=L('preventivi').sort((a,b)=>String(b.numero).localeCompare(String(a.numero)));
 const of=k=>all.filter(p=>p.stato===k);
 const sum=k=>of(k).reduce((s,p)=>s+tot(p).im,0);
 const dec=of('accettato').length+of('rifiutato').length;
 return `<div class="head"><h1>Preventivi</h1><div class="acts"><select data-modello aria-label="Nuovo preventivo da modello" style="width:auto"><option value="">+ Nuovo da modello…</option>${MODELLI.map(m=>`<option value="${m.id}">${esc(m.nome)}</option>`).join('')}</select><button class="btn pri" data-act="newPrev">+ Nuovo preventivo</button></div></div>
 <div class="kpis"><div><span>Aperti (in bozza e inviati)</span><b>${E(sum('bozza')+sum('inviato'))}</b><small>${of('bozza').length} in bozza · ${of('inviato').length} inviati · imponibile</small></div>
 <div><span>Acquisiti</span><b>${E(sum('accettato'))}</b><small>${of('accettato').length} accettati${U()?' · margine '+(()=>{const a=of('accettato').map(tot);const n=a.reduce((s,t)=>s+t.lav-t.sc,0);return n?pct(a.reduce((s,t)=>s+t.mg,0)/n*100):'—'})():''}</small></div>
 <div><span>Tasso di accettazione</span><b>${dec?Math.round(of('accettato').length/dec*100)+'%':'—'}</b><small>su ${dec} preventivi decisi</small></div></div>
 <input class="search" type="search" data-q placeholder="Cerca per cliente, oggetto o numero" aria-label="Cerca preventivi">
 <div class="list">${all.map(p=>{const t=tot(p);return `<a class="row" data-t="${esc([p.numero,p.cliente,p.oggetto].join(' ').toLowerCase())}" href="#preventivo-${esc(p.id)}"><div><b>${esc(p.numero)} · ${esc(p.cliente||'Senza cliente')}</b><span>${esc(p.oggetto||'')}${p.data?' · '+fmtD(p.data):''}</span></div><div class="r"><b class="num">${E(t.tot)}</b><br><span class="chip ${esc(p.stato)}">${esc(STATI[p.stato]||p.stato)}</span></div></a>`}).join('')||'<p class="empty">Nessun preventivo. Crea il primo con “Nuovo preventivo”.</p>'}</div>
 <p class="sample">Clienti, cantieri e prezzi presenti all’inizio sono dati di esempio: modificali o eliminali.</p>`;
}
function totHtml(p){const t=tot(p);return `<dl><div><dt>Lavori</dt><dd>${E(t.lav)}</dd></div>${t.sc?`<div><dt>Sconto ${nf.format(num(p.sconto))}%</dt><dd>− ${E(t.sc)}</dd></div>`:''}<div><dt>Oneri sicurezza</dt><dd>${E(t.on)}</dd></div><div><dt>Imponibile</dt><dd>${E(t.im)}</dd></div><div><dt>IVA ${nf.format(num(p.iva))}%</dt><dd>${E(t.iv)}</dd></div></dl><div class="lab">Totale preventivo</div><span class="big">${E(t.tot)}</span>
 ${U()?`<div class="int"><div class="lab">Analisi interna · non va nei documenti</div><dl><div><dt>Lavori scontati</dt><dd>${E(t.lav-t.sc)}</dd></div><div><dt>Nostro costo previsto</dt><dd>${E(t.cost)}</dd></div></dl>
 <div class="lab">Margine lordo</div><span class="mgbig">${E(t.mg)} · ${pct(t.mgp)}</span>${t.nc?`<div class="lab" style="color:#ffd8a8">${t.nc} ${t.nc>1?'voci':'voce'} senza costo: il margine è sovrastimato</div>`:''}</div>`:''}`}
function edPrev(p){
 const c=`data-c="preventivi" data-id="${esc(p.id)}"`;const g={};
 L('listino').filter(v=>!interno(v)).sort((a,b)=>String(a.desc).localeCompare(String(b.desc))).forEach(v=>(g[v.cat||'Varie']=g[v.cat||'Varie']||[]).push(v));
 return `<a class="back" href="#preventivi">← Tutti i preventivi</a>
 <div class="head"><h1>Preventivo ${esc(p.numero)}</h1><div class="acts">
 ${dl?`<button class="btn pri" data-act="dlPrev" data-id="${esc(p.id)}">Apri documento</button>`:''}${dl&&U()?`<button class="btn" data-act="dlPrevInt" data-id="${esc(p.id)}">Documento interno</button>`:''}
 <button class="btn" data-act="copyPrev" data-id="${esc(p.id)}">Copia testo</button>
 <button class="btn" data-act="toCap" data-id="${esc(p.id)}">Capitolato</button>
 <button class="btn" data-act="dupPrev" data-id="${esc(p.id)}">Duplica</button>${delBtn('preventivi',p.id,'Elimina')}</div></div>
 <div class="split"><section class="card form">
 ${fld('Numero',inp(c,'numero',p.numero))}${fld('Data',inp(c,'data',p.data,'date'))}${fld('Stato',selx(c,'stato',p.stato,Object.entries(STATI)))}
 ${fld('Cliente / committente',inp(c,'cliente',p.cliente),'w')}${fld('Indirizzo lavori',inp(c,'indirizzo',p.indirizzo),'w')}${fld('Oggetto dei lavori',inp(c,'oggetto',p.oggetto),'w')}
 ${fld('Cantiere collegato',selx(c,'cantiere',p.cantiere,[['','— nessuno —'],...L('cantieri').sort(byName).map(k=>[k.id,k.nome])]),'w')}
 ${fld('Sconto %',inp(c,'sconto',p.sconto,'number',1))}${fld('Oneri sicurezza €',inp(c,'oneri',p.oneri,'number',1))}
 ${fld('Aliquota IVA',selx(c,'iva',p.iva,[['10','10% ristrutturazione'],['22','22% ordinaria'],['4','4% prima casa'],['0','0% esente / rev. charge']],1))}
 ${fld('Note e condizioni',`<textarea ${c} data-k="note" rows="4">${esc(p.note)}</textarea>`,'w')}
 </section><aside class="tot" id="tot">${totHtml(p)}</aside></div>
 <section class="card" id="misbox">${misHtml(p)}</section>
 <section class="card"><div class="head"><h2>Computo lavori</h2><div class="acts"><span class="mute" style="align-self:center">${(p.righe||[]).length} voci${(p.righe||[]).filter(r=>!(num(r.prezzo)>0)).length?` · <b class="neg">${(p.righe||[]).filter(r=>!(num(r.prezzo)>0)).length} senza prezzo</b>`:''}</span><label class="btn" style="display:inline-flex;align-items:center">Importa computo Excel<input type="file" data-cme="${esc(p.id)}" accept=".xls,.xlsx,.ods,.csv" hidden></label></div></div>
 ${listinoDatalist()}
 <div class="rh"><span>Descrizione</span><span>U.M.</span><span>Q.tà</span>${U()?'<span>Costo un.</span>':''}<span>Vendita un.</span><span>${U()?'Importo · margine':'Importo'}</span><span></span></div>
 ${(p.righe||[]).map(r=>{const rc=`${c} data-sub="righe" data-sid="${esc(r.id)}"`;const nb=(k,l)=>`<label class="m"><span>${l}</span><input ${rc} data-k="${k}" data-n="1" type="number" step="any" inputmode="decimal" value="${esc(r[k])}" aria-label="${l}"></label>`;return `<div class="riga">
 <div class="rdesc"><textarea ${rc} data-k="desc" rows="2" placeholder="Descrizione lavorazione" aria-label="Descrizione">${esc(r.desc)}</textarea>
 <div class="rtools">${U()?`<button class="btn sm${openRA===r.id?' on':''}" data-act="raToggle" data-sid="${esc(r.id)}">${raHas(r)?'Analisi · costo '+E(raCost(r).tot):'+ Analisi'}</button>`:''}${r.mis?`<span class="chip">quantità dalle misure: ${esc((MISK[r.mis]||r.mis).toLowerCase())}</span>`:''}<input class="rlist ${num(r.prezzo)>0?'':'need'}" list="dl-listino" data-rlist="${esc(p.id)}" data-sid="${esc(r.id)}" placeholder="${num(r.prezzo)>0?'Cambia prezzo dal listino…':'Prezzo dal listino…'}" aria-label="Prezzo dal listino"></div></div>
 <label class="m"><span>U.M.</span><input ${rc} data-k="um" value="${esc(r.um)}" aria-label="Unità di misura"></label>
 ${nb('qta','Q.tà')}${U()?nb('costo','Costo un. €'):''}${nb('prezzo','Vendita un. €')}
 <div class="imp"><b class="num" id="imp-${esc(r.id)}">${E(num(r.qta)*num(r.prezzo))}</b><span id="mgr-${esc(r.id)}">${U()?mgHtml(r.costo,r.prezzo,num(r.qta)):''}</span></div>
 <button class="x" data-act="delRiga" data-id="${esc(p.id)}" data-sid="${esc(r.id)}" aria-label="Rimuovi voce">×</button></div>${U()&&openRA===r.id?raHtml(p,r):''}`}).join('')||'<p class="empty">Nessuna voce: aggiungila dal listino o scrivi una riga libera.</p>'}
 <div class="add"><select data-addv="${esc(p.id)}" aria-label="Aggiungi voce dal listino"><option value="">Aggiungi voce dal listino…</option>${Object.keys(g).sort().map(k=>`<optgroup label="${esc(k)}">${g[k].map(v=>`<option value="${esc(v.id)}">${esc(v.desc)} — ${E(v.prezzo)}/${esc(v.um)}${U()&&num(v.costo)>0&&num(v.prezzo)>0?' · margine '+pct((num(v.prezzo)-num(v.costo))/num(v.prezzo)*100):''}</option>`).join('')}</optgroup>`).join('')}</select>
 <button class="btn" data-act="addRiga" data-id="${esc(p.id)}">+ Riga libera</button></div></section>
 ${quickHtml(p,g)}`;
}


function quickHtml(p,g){const R=p.righe||[];const fr=v=>R.find(r=>r.lid===v.id)||R.find(r=>!r.lid&&r.desc===v.desc);
 return `<section class="card"><div class="head"><div><h2>Quantità per lavorazione</h2><p class="mute">Scrivi i mq (o la quantità) accanto a ogni lavorazione: righe e prezzo finale si calcolano da soli. Lascia vuoto o metti 0 per toglierla.</p></div><div class="qt"><span class="mute">Lavori inseriti</span><b class="num" id="qtot">${E(tot(p).lav)}</b></div></div>
 <input class="search" type="search" data-q placeholder="Cerca una lavorazione" aria-label="Cerca lavorazione">
 ${Object.keys(g).sort().map(k=>`<div class="qg"><h3>${esc(k)}</h3>${g[k].map(v=>{const r=fr(v);return `<div class="qr ${r?'on':''}" data-t="${esc((v.desc+' '+k).toLowerCase())}"><span><b>${esc(v.desc||'(senza descrizione)')}</b><small>${E(r?r.prezzo:v.prezzo)} / ${esc(v.um)}</small></span>${corpo(v.um)?`<label class="qi qc"><input type="checkbox" data-quick="${esc(p.id)}" data-lid="${esc(v.id)}" ${r?'checked':''} aria-label="Includi ${esc(v.desc)}"><span>a corpo</span></label>`:`<label class="qi"><input type="text" inputmode="decimal" autocomplete="off" data-quick="${esc(p.id)}" data-lid="${esc(v.id)}" value="${r?esc(String(num(r.qta)).replace('.',',')):''}" placeholder="0" aria-label="Quantità ${esc(v.desc)}"><span>${esc(v.um)}</span></label>`}<b class="num" id="qi-${esc(v.id)}">${r?E(num(r.qta)*num(r.prezzo)):''}</b></div>`}).join('')}</div>`).join('')||'<p class="empty">Il listino è vuoto: aggiungi le lavorazioni nella sezione Listino prezzi.</p>'}</section>`}
function quickSet(el,final){const p=C.preventivi[el.dataset.quick],v=C.listino[el.dataset.lid];if(!p||!v)return;const R=p.righe=p.righe||[];const q=el.type==='checkbox'?(el.checked?1:0):num(el.value);
 let r=R.find(x=>x.lid===v.id)||R.find(x=>!x.lid&&x.desc===v.desc);
 if(q>0){if(r){if(el.type!=='checkbox'||!(num(r.qta)>0))r.qta=q;r.lid=v.id}else{r={id:uid(),lid:v.id,desc:v.desc,um:v.um,qta:q,costo:num(v.costo),prezzo:num(v.prezzo)};R.push(r)}}
 else if(final&&r){p.righe=R.filter(x=>x!==r);r=null}
 else if(!final)return;
 save('preventivi',p.id);const t=tot(p);const i=document.getElementById('qi-'+v.id);if(i)i.textContent=r&&q>0?E(num(r.qta)*num(r.prezzo)):'';
 const row=el.closest('.qr');if(row)row.classList.toggle('on',!!(r&&q>0));const qt=$('#qtot');if(qt)qt.textContent=E(t.lav);const tb=$('#tot');if(tb)tb.innerHTML=totHtml(p);pending=true}


/* ---------- misure dei locali ---------- */
const MISK={pavimento:'Pavimento (tutti i locali)',pavimento_nb:'Pavimento esclusi i bagni',bagni:'Pavimento dei bagni',soffitti:'Soffitti',battiscopa:'Battiscopa',pareti:'Pareti da rasare',rivestimenti:'Rivestimenti dei bagni',tinteggiatura:'Tinteggiatura pareti e soffitti'};
const MISU={pavimento:'mq',pavimento_nb:'mq',bagni:'mq',soffitti:'mq',battiscopa:'ml',pareti:'mq',rivestimenti:'mq',tinteggiatura:'mq'};
function misCalc(p){const m=p.mis||{};const H=num(m.h)||2.7;const L=m.locali||[];const o={pavimento:0,pavimento_nb:0,bagni:0,soffitti:0,battiscopa:0,pareti:0,rivestimenti:0,tinteggiatura:0};
 L.forEach(l=>{const a=num(l.l)*num(l.w),per=2*(num(l.l)+num(l.w)),po=num(l.porte),fi=num(l.fin);if(!(a>0))return;o.pavimento+=a;o.soffitti+=a;
  if(l.bagno){o.bagni+=a;o.rivestimenti+=Math.max(0,per*1.2+1.8-po*0.8*1.2);o.pareti+=Math.max(0,per*(H-1.2)-po*0.8*Math.max(0,2.1-1.2)-1.8-fi*0.5)}
  else{o.pavimento_nb+=a;o.battiscopa+=Math.max(0,per-po*0.8);o.pareti+=Math.max(0,per*H-po*0.8*2.1-fi*1.5)}});
 o.tinteggiatura=o.pareti+o.soffitti;for(const k in o)o[k]=r2(o[k]);return o}
function misApply(p){const q=misCalc(p);(p.righe||[]).forEach(r=>{if(r.mis&&r.mis in q)r.qta=q[r.mis]})}
function misHtml(p){const m=p.mis||{locali:[]},q=misCalc(p),R=p.righe||[];const pid=esc(p.id);
 const ni=(i,k,v,ph,w)=>`<input type="text" inputmode="decimal" autocomplete="off" data-misl="${pid}" data-i="${i}" data-f="${k}" value="${v===undefined||v===''||v===null?'':esc(String(v).replace('.',','))}" placeholder="${ph||''}" ${w?`style="width:${w}"`:''} aria-label="${k}">`;
 return `<div class="head"><div><h2>Misure dei locali</h2><p class="mute">Scrivi lunghezza e larghezza dei locali (dalla pianta): superfici, pareti, battiscopa e rivestimenti si calcolano da soli e aggiornano le righe collegate.</p></div>
 <label class="f" style="width:150px"><span>Altezza locali (m)</span><input type="text" inputmode="decimal" data-mish="${pid}" value="${esc(String(num(m.h)||2.7).replace('.',','))}"></label></div>
 <div class="mis lh"><span>Locale</span><span>Bagno</span><span>Lungh. m</span><span>Largh. m</span><span>Porte</span><span>Finestre</span><span style="text-align:right">Superficie</span><span></span></div>
 ${(m.locali||[]).map((l,i)=>`<div class="mis"><label class="m"><span>Locale</span><input type="text" data-misl="${pid}" data-i="${i}" data-f="nome" value="${esc(l.nome)}" placeholder="Locale"></label><label class="cbl"><input class="cb" type="checkbox" data-misl="${pid}" data-i="${i}" data-f="bagno" ${l.bagno?'checked':''}><span class="mute">bagno</span></label><label class="m"><span>Lungh. m</span>${ni(i,'l',l.l,'0,00')}</label><label class="m"><span>Largh. m</span>${ni(i,'w',l.w,'0,00')}</label><label class="m"><span>Porte</span>${ni(i,'porte',l.porte,'1')}</label><label class="m"><span>Finestre</span>${ni(i,'fin',l.fin,'1')}</label><b class="num" id="misa-${pid}-${i}">${nf.format(r2(num(l.l)*num(l.w)))} mq</b><button class="x" data-act="misDel" data-id="${pid}" data-i="${i}" aria-label="Togli locale">×</button></div>`).join('')||'<p class="empty">Nessun locale: aggiungili con il pulsante qui sotto.</p>'}
 <div class="add"><button class="btn" data-act="misAdd" data-id="${pid}">+ Locale</button></div>
 <div class="misq" id="misq-${pid}">${misQHtml(p,q)}</div>`}
function misQHtml(p,q){const R=p.righe||[];const pid=esc(p.id);
 return Object.keys(MISK).map(k=>{const lk=R.filter(r=>r.mis===k);return `<div class="mq"><div><b>${MISK[k]}</b> <span class="num">${nf.format(q[k])} ${MISU[k]}</span></div><div class="mute">${lk.map(r=>`<span class="chip">${esc(String(r.desc).slice(0,48))}${String(r.desc).length>48?'…':''} <button class="lnk" data-act="misUnlink" data-id="${pid}" data-sid="${esc(r.id)}" aria-label="Scollega">×</button></span>`).join(' ')}
 <select data-mislink="${pid}" data-k="${k}" aria-label="Collega una riga a ${MISK[k]}"><option value="">Collega a una riga…</option>${R.filter(r=>r.mis!==k).map(r=>`<option value="${esc(r.id)}">${esc(String(r.desc).slice(0,70))}</option>`).join('')}</select></div></div>`}).join('')}
function misRefresh(p){misApply(p);save('preventivi',p.id);const q=misCalc(p);const e=document.getElementById('misq-'+p.id);if(e)e.innerHTML=misQHtml(p,q);
 (p.mis.locali||[]).forEach((l,i)=>{const a=document.getElementById(`misa-${p.id}-${i}`);if(a)a.textContent=nf.format(r2(num(l.l)*num(l.w)))+' mq'});
 (p.righe||[]).forEach(r=>{if(!r.mis)return;const inp=app.querySelector(`input[data-sid="${CSS.escape(r.id)}"][data-k="qta"]`);if(inp)inp.value=r.qta;const i=document.getElementById('imp-'+r.id);if(i)i.textContent=E(num(r.qta)*num(r.prezzo))});
 const t=$('#tot');if(t)t.innerHTML=totHtml(p);pending=true}

/* ---------- preventivo da modello ---------- */
function daModello(mid){const M=MODELLI.find(m=>m.id===mid);if(!M)return null;const p=newPrevObj();p.oggetto=M.oggetto;p.note=[M.note,imp().condizioni].filter(Boolean).join('\n\n');
 p.mis={h:M.h,locali:M.locali.map(([n,b])=>({nome:n,bagno:!!b,l:'',w:'',porte:1,fin:b?0:1}))};
 p.righe=M.voci.map(([cod,desc,um,qta,mis,mat,ore,altro])=>{const costo=r2(mat+ore*costoOr()+altro);const r={id:uid(),desc:cod+' – '+desc,um,qta,costo,prezzo:r2(costo*(1+ric()/100))};if(mis)r.mis=mis;const comp=[];if(mat)comp.push({t:'Materiale',d:'Materiali',um,q:1,p:mat});if(altro)comp.push({t:'Altro',d:'Noli, smaltimenti, altro',um,q:1,p:altro});r.an={ore,comp};return r});
 misApply(p);return p}

/* ---------- importa computo metrico da Excel ---------- */
let xlsxLib=null;
function loadXlsx(){if(window.XLSX)return Promise.resolve(window.XLSX);if(xlsxLib)return xlsxLib;
 xlsxLib=new Promise((ok,ko)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';s.onload=()=>ok(window.XLSX);s.onerror=()=>{xlsxLib=null;ko(new Error('xlsx'))};document.head.appendChild(s)});return xlsxLib}
function parseCME(rows){let h=-1;
 for(let i=0;i<Math.min(rows.length,60);i++){const t=(rows[i]||[]).map(x=>String(x??'').toUpperCase());if(t.some(x=>/DESCRIZ|INDICAZIONE|LAVORAZION|DESIGNAZ/.test(x))&&t.some(x=>/QUANTIT/.test(x))){h=i;break}}
 if(h<0)return null;const H=rows[h].map(x=>String(x??'').toUpperCase().replace(/\s+/g,' ').trim());const find=re=>H.findIndex(x=>re.test(x));
 const cD=find(/DESCRIZ|INDICAZIONE|LAVORAZION|DESIGNAZ/);let cC=find(/^VOCE|^N\.?$|^N\.? ?ORD|^NUM|^ART|^COD|TARIFF|^ID/);if(cC===cD)cC=-1;if(cC<0&&cD>0)cC=0;
 const cU=find(/^U\.? ?M\.?$|UNIT[AÀ']* DI MISURA|^UM$|^U\.M/);let cQ=find(/QUANTIT[AÀ']* ?TOT/);if(cQ<0){const qs=H.map((x,i)=>/QUANTIT/.test(x)?i:-1).filter(i=>i>=0);cQ=qs.length?qs[qs.length-1]:-1}
 const cP=find(/PREZZO UNIT|P\.? ?U\.?$|PREZZO$/);const isCode=v=>{v=String(v??'').trim();return v.length<=16&&/\d/.test(v)&&/^[A-Z]{0,4}[.\s]?\d+([.\-\/]\d+)*[a-z]?$/i.test(v)};
 const out=[];let cur=null;
 for(let i=h+1;i<rows.length;i++){const r=rows[i]||[];const d=String(r[cD]??'').replace(/\s+/g,' ').trim();const code=cC>=0?String(r[cC]??'').trim():'';
  if(/^TOTALE\s/i.test(d)){cur=null;continue}
  if(code&&isCode(code)&&d){cur={code,desc:d,um:cU>=0?String(r[cU]??'').trim():'',qta:null,prezzo:null};out.push(cur);}
  if(!cur)continue;const q=cQ>=0?r[cQ]:null;if(typeof q==='number')cur.qta=q;
  if(cU>=0&&r[cU]&&!cur.um)cur.um=String(r[cU]).trim();if(cP>=0&&typeof r[cP]==='number'&&r[cP]>0)cur.prezzo=r[cP]}
 return out}
async function importCME(p,file){try{const X=await loadXlsx();const wb=X.read(await file.arrayBuffer(),{type:'array'});let voci=null;
  for(const n of wb.SheetNames){const v=parseCME(X.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:true,defval:null}));if(v&&v.length){voci=v;break}}
  if(!voci){toast('Non trovo le voci: il foglio deve avere le colonne Descrizione e Quantità');return}
  const R=p.righe=p.righe||[];voci.forEach(v=>R.push({id:uid(),desc:(v.code?v.code+' – ':'')+v.desc,um:v.um||'',qta:v.qta===null?0:Math.round(v.qta*100)/100,costo:0,prezzo:v.prezzo?r2(v.prezzo):0}));
  save('preventivi',p.id);render();const nq=voci.filter(v=>v.qta===null).length;
  toast(`Importate ${voci.length} voci dal computo${nq?`, ${nq} senza quantità`:''}: assegna i prezzi con “Prezzo dal listino”`)}
 catch(e){toast(e&&e.message==='xlsx'?'Serve la connessione internet per leggere il file Excel':'Non riesco a leggere questo file Excel')}}

/* ---------- prezzo dal listino per riga ---------- */
// Categorie a uso interno (abbigliamento, DPI…): servono al personale, non si rivendono, quindi niente prezzo di vendita.
const catInt=()=>{const c=imp().catInterne;return Array.isArray(c)?c:['Materiali · Abbigliamento e DPI','Materiali · Attrezzi e consumabili']};
const interno=v=>catInt().includes(String(v&&v.cat||''));
const lkey=v=>`${v.desc} · ${E(v.prezzo)}/${v.um}`;
function listinoDatalist(){return `<datalist id="dl-listino">${L('listino').filter(v=>v.desc&&!interno(v)).sort((a,b)=>String(a.desc).localeCompare(String(b.desc))).map(v=>`<option value="${esc(lkey(v))}"></option>`).join('')}</datalist>`}

/* ---------- analisi prezzi delle voci di listino ---------- */
let openAn=null;
const matList=()=>L('listino').filter(v=>String(v.cat||'').startsWith('Materiali')).sort((a,b)=>String(a.desc).localeCompare(String(b.desc)));
function anCost(v){const a=v.an||{};const mat=(a.comp||[]).reduce((s,c)=>{const m=C.listino[c.lid];return s+(m?num(m.costo)*num(c.q):0)},0);return{mat,man:num(a.ore)*costoOr(),altro:num(a.altro),tot:r2(mat+num(a.ore)*costoOr()+num(a.altro))}}
function anHtml(v){const a=v.an||{comp:[]},k=anCost(v),id=esc(v.id);
 return `<div class="anbox"><div class="head"><h3>Analisi prezzi · ${esc(v.desc||'voce')} <span class="mute">per 1 ${esc(v.um)}</span></h3><button class="x" data-act="anToggle" data-id="${id}" aria-label="Chiudi">×</button></div>
 <div class="ang"><label class="f"><span>Ore di manodopera per ${esc(v.um)}</span><input type="text" inputmode="decimal" data-an="${id}" data-f="ore" value="${a.ore?esc(String(a.ore).replace('.',',')):''}" placeholder="0,00"></label>
 <label class="f"><span>Noli, smaltimenti, altro €/${esc(v.um)}</span><input type="text" inputmode="decimal" data-an="${id}" data-f="altro" value="${a.altro?esc(String(a.altro).replace('.',',')):''}" placeholder="0,00"></label>
 <div class="f"><span>Costo orario (Impresa)</span><b>${E(costoOr())}/h</b></div></div>
 <div class="anm lh"><span>Materiale</span><span>Quantità per ${esc(v.um)}</span><span style="text-align:right">Costo un.</span><span style="text-align:right">Importo</span><span></span></div>
 ${(a.comp||[]).map((c,i)=>{const m=C.listino[c.lid];return `<div class="anm"><span>${m?esc(m.desc):'<i>materiale eliminato</i>'}</span><label class="m"><span>Quantità</span><input type="text" inputmode="decimal" data-anq="${id}" data-i="${i}" value="${esc(String(c.q??'').replace('.',','))}"> <small class="mute">${m?esc(m.um):''}</small></label><span class="num">${m?E(m.costo):'—'}</span><b class="num">${E(m?num(m.costo)*num(c.q):0)}</b><button class="x" data-act="anDel" data-id="${id}" data-i="${i}" aria-label="Togli">×</button></div>`}).join('')}
 <div class="add"><select data-anadd="${id}" aria-label="Aggiungi materiale"><option value="">+ Aggiungi materiale dal listino…</option>${matList().map(m=>`<option value="${esc(m.id)}">${esc(m.desc)} — ${E(m.costo)}/${esc(m.um)}</option>`).join('')}</select></div>
 <div class="antot" id="antot-${id}">${anTotHtml(v)}</div></div>`}
function anTotHtml(v){const k=anCost(v);return `<span>Materiali ${E(k.mat)} · Manodopera ${E(k.man)} · Altro ${E(k.altro)}</span><b>Costo ${E(k.tot)}/${esc(v.um)} → vendita ${E(r2(k.tot*(1+ric()/100)))}</b><button class="btn pri" data-act="anApply" data-id="${esc(v.id)}">Usa come costo e prezzo</button>`}
function anApply(v){const k=anCost(v);v.costo=k.tot;v.prezzo=r2(k.tot*(1+ric()/100));save('listino',v.id)}

/* ---------- analisi delle voci del preventivo (solo ufficio: sta nei dati riservati) ---------- */
let openRA=null;
const RAT=['Materiale','Nolo','Esterni / subappalto','Smaltimento','Altro'];
const raHas=r=>!!(r.an&&(num(r.an.ore)||(r.an.comp||[]).length));
function raCost(r){const a=r.an||{};const man=num(a.ore)*costoOr();const by={};let comp=0;(a.comp||[]).forEach(c=>{const v=num(c.q)*num(c.p),t=c.t||'Altro';comp+=v;by[t]=(by[t]||0)+v});return{man,by,tot:r2(man+comp)}}
const raPrezzo=(r,k)=>r.an&&r.an.nm?k.tot:r2(k.tot*(1+ric()/100));
function raApply(r){const k=raCost(r);r.costo=k.tot;r.prezzo=raPrezzo(r,k)}
const raDec=v=>v===undefined||v===null||v===''?'':esc(String(v).replace('.',','));
function raHtml(p,r){const a=r.an||{},sid=esc(r.id),d=`data-pid="${esc(p.id)}" data-sid="${sid}"`,u=esc(r.um||'unità');
 return `<div class="anbox ra"><div class="head"><h3>Analisi della voce <span class="mute">· importi per 1 ${u}</span></h3><button class="x" data-act="raToggle" data-sid="${sid}" aria-label="Chiudi analisi">×</button></div>
 <div class="ang"><label class="f"><span>Ore di manodopera per ${u}</span><input type="text" inputmode="decimal" data-ra="ore" ${d} value="${raDec(a.ore)}" placeholder="0,00"></label>
 <div class="f"><span>Costo orario (da Impresa)</span><b>${E(costoOr())}/h · ${E(num(a.ore)*costoOr())}</b></div>
 <label class="chk" style="align-self:end"><input type="checkbox" data-ra="nm" ${d} ${a.nm?'checked':''}> Senza ricarico (costo riaddebitato)</label></div>
 <div class="rac lh"><span>Tipo</span><span>Descrizione</span><span>U.M.</span><span>Q.tà per ${u}</span><span>Costo un. €</span><span style="text-align:right">Importo</span><span></span></div>
 ${(a.comp||[]).map((c,i)=>`<div class="rac">
 <label class="m"><span>Tipo</span><select data-rac="t" data-i="${i}" ${d} aria-label="Tipo">${RAT.map(t=>`<option${t===(c.t||'Altro')?' selected':''}>${t}</option>`).join('')}</select></label>
 <label class="m"><span>Descrizione</span><input data-rac="d" data-i="${i}" ${d} value="${esc(c.d||'')}" placeholder="es. collante, nolo ponteggio…" aria-label="Descrizione"></label>
 <label class="m"><span>U.M.</span><input data-rac="um" data-i="${i}" ${d} value="${esc(c.um||'')}" aria-label="Unità di misura"></label>
 <label class="m"><span>Q.tà per ${u}</span><input type="text" inputmode="decimal" data-rac="q" data-i="${i}" ${d} value="${raDec(c.q)}" aria-label="Quantità"></label>
 <label class="m"><span>Costo un. €</span><input type="text" inputmode="decimal" data-rac="p" data-i="${i}" ${d} value="${raDec(c.p)}" aria-label="Costo unitario"></label>
 <b class="num" id="rai-${sid}-${i}">${E(num(c.q)*num(c.p))}</b>
 <button class="x" data-act="raDel" ${d} data-i="${i}" aria-label="Togli riga">×</button></div>`).join('')}
 <div class="add"><button class="btn" data-act="raAdd" ${d}>+ Materiale, nolo o altra spesa</button></div>
 <label class="f"><span>Note dell’analisi</span><textarea data-ra="nota" ${d} rows="2" placeholder="fornitore, fattura, rese…">${esc(a.nota||'')}</textarea></label>
 <div class="antot" id="ratot-${sid}">${raTotHtml(r)}</div></div>`}
function raTotHtml(r){const k=raCost(r);return `<span>Manodopera ${E(k.man)}${Object.entries(k.by).map(([t,v])=>` · ${esc(t)} ${E(v)}`).join('')}</span><b>Costo ${E(k.tot)} → vendita ${E(raPrezzo(r,k))} /${esc(r.um||'u')}</b>`}
function raRefresh(p,r){const q=k=>app.querySelector(`input[data-sid="${CSS.escape(r.id)}"][data-k="${k}"]`);const c=q('costo'),pr=q('prezzo');if(c)c.value=r.costo;if(pr)pr.value=r.prezzo;
 const e=document.getElementById('imp-'+r.id);if(e)e.textContent=E(num(r.qta)*num(r.prezzo));const m=document.getElementById('mgr-'+r.id);if(m)m.innerHTML=mgHtml(r.costo,r.prezzo,num(r.qta));
 const t=$('#tot');if(t)t.innerHTML=totHtml(p);const a=document.getElementById('ratot-'+r.id);if(a)a.innerHTML=raTotHtml(r);
 const b=app.querySelector(`button[data-act="raToggle"][data-sid="${CSS.escape(r.id)}"].sm`);if(b)b.textContent='Analisi · costo '+E(raCost(r).tot)}
const raRow=b=>{const p=C.preventivi[b.dataset.pid];const r=p&&(p.righe||[]).find(x=>x.id===b.dataset.sid);return r?[p,r]:[]};
// analisi di una voce di listino trasformata in analisi di riga (materiali con nome e costo)
function raFromListino(v){const a=v.an;if(!a)return null;const comp=(a.comp||[]).map(c=>{const m=C.listino[c.lid];return m?{t:'Materiale',d:m.desc,um:m.um,q:num(c.q),p:num(m.costo)}:null}).filter(Boolean);if(num(a.altro))comp.push({t:'Altro',d:'Noli, smaltimenti, altro',um:v.um,q:1,p:num(a.altro)});return num(a.ore)||comp.length?{ore:num(a.ore),comp}:null}

/* ---------- calcolo materiali ---------- */
const MAT=[
{id:'facciata',nome:'Pittura facciata silossanica',fat:'mani',def:2,comp:[{id:'fondo',nome:'Fondo fissativo',u:'L',resa:10,once:1,conf:14,cl:'secchi'},{id:'pitt',nome:'Pittura silossanica',u:'L',resa:7,conf:14,cl:'secchi'}]},
{id:'interni',nome:'Idropittura per interni',fat:'mani',def:2,comp:[{id:'fondo',nome:'Fissativo acrilico',u:'L',resa:12,once:1,conf:5,cl:'taniche'},{id:'pitt',nome:'Idropittura traspirante',u:'L',resa:9,conf:14,cl:'secchi'}]},
{id:'gesso',nome:'Rasatura a gesso',fat:'mm',def:2,comp:[{id:'ras',nome:'Rasante a gesso',u:'kg',cons:1,conf:25,cl:'sacchi'}]},
{id:'rasante',nome:'Rasatura armata di facciata',fat:'mm',def:3,comp:[{id:'ras',nome:'Rasante cementizio',u:'kg',cons:1.4,conf:25,cl:'sacchi'},{id:'rete',nome:'Rete in fibra di vetro',u:'mq',cons:1.1,once:1,conf:50,cl:'rotoli'}]},
{id:'intonaco',nome:'Intonaco premiscelato',fat:'cm',def:1.5,comp:[{id:'into',nome:'Intonaco calce-cemento',u:'kg',cons:14,conf:25,cl:'sacchi'}]},
{id:'massetto',nome:'Massetto premiscelato',fat:'cm',def:5,comp:[{id:'mass',nome:'Massetto premiscelato',u:'kg',cons:20,conf:25,cl:'sacchi'}]},
{id:'piastrelle',nome:'Pavimento in piastrelle',fat:null,comp:[{id:'pia',nome:'Piastrelle',u:'mq',cons:1,conf:1.44,cl:'scatole'},{id:'colla',nome:'Colla cementizia C2',u:'kg',cons:4,conf:25,cl:'sacchi'},{id:'fuga',nome:'Stucco per fughe',u:'kg',cons:0.4,conf:5,cl:'sacchi'}]},
{id:'antimuffa',nome:'Pittura antimuffa',fat:'mani',def:2,comp:[{id:'ris',nome:'Soluzione risanante',u:'L',resa:8,once:1,conf:1,cl:'flaconi'},{id:'pitt',nome:'Pittura antimuffa',u:'L',resa:8,conf:14,cl:'secchi'}]},
{id:'lavabile',nome:'Pittura lavabile acrilica',fat:'mani',def:2,comp:[{id:'fondo',nome:'Fissativo acrilico',u:'L',resa:12,once:1,conf:5,cl:'taniche'},{id:'pitt',nome:'Pittura lavabile',u:'L',resa:10,conf:14,cl:'secchi'}]},
{id:'quarzo',nome:'Rivestimento silossanico a spessore 1,5 mm',fat:null,comp:[{id:'fondo',nome:'Fondo pigmentato al quarzo',u:'L',resa:6,conf:14,cl:'secchi'},{id:'riv',nome:'Rivestimento silossanico 1,5 mm',u:'kg',cons:2.3,conf:25,cl:'secchi'}]},
{id:'smalto',nome:'Antiruggine e smalto su ferro',fat:'mani',def:2,comp:[{id:'antir',nome:'Antiruggine',u:'L',resa:10,once:1,conf:2.5,cl:'latte'},{id:'sm',nome:'Smalto sintetico',u:'L',resa:12,conf:2.5,cl:'latte'},{id:'dil',nome:'Diluente',u:'L',cons:0.02,conf:1,cl:'flaconi'}]},
{id:'impregnante',nome:'Impregnante per legno',fat:'mani',def:2,comp:[{id:'imp',nome:'Impregnante all’acqua',u:'L',resa:12,conf:2.5,cl:'latte'}]},
{id:'autoliv',nome:'Autolivellante',fat:'mm',def:4,comp:[{id:'pr',nome:'Primer per autolivellante',u:'kg',cons:0.15,once:1,conf:5,cl:'taniche'},{id:'al',nome:'Autolivellante cementizio',u:'kg',cons:1.6,conf:25,cl:'sacchi'}]},
{id:'sottofondo',nome:'Sottofondo alleggerito',fat:'cm',def:8,comp:[{id:'arg',nome:'Calcestruzzo leggero premiscelato',u:'L',cons:10,conf:50,cl:'sacchi'}]},
{id:'cls',nome:'Getto in calcestruzzo (soletta, platea)',fat:'cm',def:20,comp:[{id:'cls',nome:'Calcestruzzo C25/30 da autobetoniera',u:'mc',cons:0.01,conf:1,cl:'mc'},{id:'rete',nome:'Rete elettrosaldata Ø8 20x20 (2x3 m)',u:'mq',cons:1.15,once:1,conf:6,cl:'pannelli'},{id:'dist',nome:'Distanziatori per armatura',u:'cad',cons:4,once:1,conf:100,cl:'confezioni'}]},
{id:'impcem',nome:'Impermeabilizzante cementizio bicomponente',fat:'mm',def:2,comp:[{id:'imp',nome:'Impermeabilizzante bicomponente',u:'kg',cons:1.7,conf:32,cl:'kit'},{id:'rete',nome:'Rete in fibra di vetro',u:'mq',cons:1.1,once:1,conf:50,cl:'rotoli'},{id:'band',nome:'Bandella per angoli',u:'ml',cons:0.4,once:1,conf:10,cl:'rotoli'}]},
{id:'guaina',nome:'Guaina bituminosa a fiamma',fat:'strati',def:2,comp:[{id:'pr',nome:'Primer bituminoso',u:'L',resa:4,once:1,conf:20,cl:'latte'},{id:'gu',nome:'Membrana bituminosa 4 mm',u:'mq',cons:1.15,conf:10,cl:'rotoli'},{id:'gas',nome:'Gas propano',u:'kg',cons:0.08,conf:10,cl:'bombole'}]},
{id:'cappotto',nome:'Cappotto termico in EPS',fat:null,comp:[{id:'pan',nome:'Pannelli EPS grafitato 100x50',u:'mq',cons:1,conf:2.5,cl:'pacchi'},{id:'coll',nome:'Collante-rasante',u:'kg',cons:9,conf:25,cl:'sacchi'},{id:'tass',nome:'Tasselli a fungo',u:'cad',cons:6,conf:200,cl:'scatole'},{id:'rete',nome:'Rete in fibra di vetro',u:'mq',cons:1.1,conf:50,cl:'rotoli'},{id:'fondo',nome:'Fondo pigmentato',u:'L',resa:6,conf:14,cl:'secchi'},{id:'fin',nome:'Finitura silossanica 1,5 mm',u:'kg',cons:2.3,conf:25,cl:'secchi'}]},
{id:'cartongesso',nome:'Parete in cartongesso (montanti 50 mm)',fat:'lastre',def:1,comp:[{id:'las',nome:'Lastre 120x280',u:'mq',cons:2,conf:3.36,cl:'lastre'},{id:'mon',nome:'Montanti a C 50 mm',u:'ml',cons:2,once:1,conf:3,cl:'barre da 3 m'},{id:'gui',nome:'Guide a U 50 mm',u:'ml',cons:0.8,once:1,conf:3,cl:'barre da 3 m'},{id:'viti',nome:'Viti autoperforanti',u:'cad',cons:25,conf:1000,cl:'scatole'},{id:'stu',nome:'Stucco per giunti',u:'kg',cons:0.7,once:1,conf:20,cl:'sacchi'},{id:'nas',nome:'Nastro microforato',u:'ml',cons:3,once:1,conf:90,cl:'rotoli'},{id:'iso',nome:'Pannelli in lana minerale 4 cm',u:'mq',cons:1,once:1,conf:7.2,cl:'pacchi'}]},
{id:'controsoffitto',nome:'Controsoffitto in cartongesso',fat:null,comp:[{id:'las',nome:'Lastre 120x250',u:'mq',cons:1,conf:3,cl:'lastre'},{id:'pro',nome:'Profili a C 27x50',u:'ml',cons:3.2,conf:4,cl:'barre da 4 m'},{id:'gui',nome:'Guide perimetrali a U',u:'ml',cons:0.8,conf:3,cl:'barre da 3 m'},{id:'pen',nome:'Pendini con molla',u:'cad',cons:1.5,conf:100,cl:'confezioni'},{id:'viti',nome:'Viti autoperforanti',u:'cad',cons:20,conf:1000,cl:'scatole'},{id:'stu',nome:'Stucco per giunti',u:'kg',cons:0.5,conf:20,cl:'sacchi'},{id:'nas',nome:'Nastro microforato',u:'ml',cons:1.5,conf:90,cl:'rotoli'}]},
{id:'forati',nome:'Tramezzo in forati 8x25x50',fat:null,comp:[{id:'for',nome:'Forati 8x25x50',u:'cad',cons:8,conf:1,cl:'pezzi'},{id:'malta',nome:'Malta premiscelata',u:'kg',cons:18,conf:25,cl:'sacchi'}]},
{id:'poroton',nome:'Muratura in laterizio porizzato sp. 30',fat:null,comp:[{id:'bl',nome:'Blocchi 30x25x19',u:'cad',cons:21,conf:1,cl:'pezzi'},{id:'malta',nome:'Malta premiscelata M5',u:'kg',cons:65,conf:25,cl:'sacchi'}]},
{id:'blocchicls',nome:'Muratura in blocchi di cemento sp. 20',fat:null,comp:[{id:'bl',nome:'Blocchi cls 20x20x50',u:'cad',cons:10,conf:1,cl:'pezzi'},{id:'malta',nome:'Malta premiscelata',u:'kg',cons:35,conf:25,cl:'sacchi'}]},
{id:'rivest',nome:'Rivestimento pareti in ceramica',fat:null,comp:[{id:'pia',nome:'Piastrelle da rivestimento',u:'mq',cons:1,conf:1.5,cl:'scatole'},{id:'colla',nome:'Colla C2TE',u:'kg',cons:3.5,conf:25,cl:'sacchi'},{id:'fuga',nome:'Stucco per fughe',u:'kg',cons:0.3,conf:5,cl:'sacchi'}]},
{id:'grande',nome:'Gres grande formato 120x60',fat:null,comp:[{id:'pia',nome:'Lastre 120x60',u:'mq',cons:1,conf:1.44,cl:'scatole'},{id:'colla',nome:'Colla C2TE S1 (doppia spalmatura)',u:'kg',cons:6,conf:25,cl:'sacchi'},{id:'fuga',nome:'Stucco per fughe',u:'kg',cons:0.25,conf:5,cl:'sacchi'},{id:'liv',nome:'Clip livellanti',u:'cad',cons:6,conf:100,cl:'sacchetti'}]},
{id:'parquet',nome:'Parquet o laminato flottante',fat:null,comp:[{id:'dog',nome:'Doghe',u:'mq',cons:1,conf:2.2,cl:'pacchi'},{id:'mat',nome:'Materassino fonoassorbente',u:'mq',cons:1,conf:15,cl:'rotoli'},{id:'bv',nome:'Barriera al vapore in PE',u:'mq',cons:1.1,conf:50,cl:'rotoli'}]},
{id:'tegole',nome:'Manto di copertura in tegole',fat:null,comp:[{id:'teg',nome:'Tegole portoghesi',u:'cad',cons:14,conf:1,cl:'tegole'},{id:'lis',nome:'Listelli porta-tegole',u:'ml',cons:3,conf:4,cl:'listelli da 4 m'},{id:'gu',nome:'Telo sottotegola traspirante',u:'mq',cons:1.1,conf:75,cl:'rotoli'}]}];
const FAT={mani:'Numero di mani',mm:'Spessore (mm)',cm:'Spessore (cm)',strati:'Numero di strati',lastre:'Lastre per lato'};
const PER={mani:'per mano',mm:'per mm',cm:'per cm',strati:'per strato',lastre:'per lastra'};
const M={lav:'facciata',mq:'',vuoti:'',f:'',sfr:10};
const matOf=()=>MAT.find(m=>m.id===M.lav)||MAT[0];
const ov=(m,c)=>(((C.config.materiali||{})[m.id]||{})[c.id])||{};
function matCalc(){const m=matOf();const net=Math.max(0,num(M.mq)-num(M.vuoti));const f=m.fat?(M.f===''?m.def:num(M.f)):1;const sf=1+num(M.sfr)/100;let cost=0,miss=0;
 const rows=m.comp.map(c=>{const o=ov(m,c);const k=c.resa!==undefined?'resa':'cons';const val=o[k]!==undefined?num(o[k]):c[k];const conf=o.conf!==undefined?num(o.conf):c.conf;const pr=num(o.prezzo);
  const per=k==='resa'?(val>0?1/val:0):val;const need=net*per*(c.once?1:f)*sf;const n=conf>0?Math.ceil(need-1e-9>0?need/conf-1e-9:0):0;if(pr>0)cost+=n*pr;else if(n)miss++;
  return{c,k,val,conf,pr,need,n}});
 return{m,net,f,rows,cost,miss}}
function matRes(){const R=matCalc();if(!(R.net>0))return '<p>Inserisci i metri quadri da lavorare: qui compare quanto materiale ordinare.</p>';
 return `<div class="lab">Superficie netta</div><span class="mgbig">${nf.format(R.net)} mq</span><div class="lab" style="margin-top:14px">Da ordinare</div>
 <dl>${R.rows.map(r=>`<div><dt>${esc(r.c.nome)}<br><small style="opacity:.8">fabbisogno ${nf.format(Math.round(r.need*10)/10)} ${r.c.u}</small></dt><dd>${r.n} ${r.c.cl}<br><small style="opacity:.8">da ${nf.format(r.conf)} ${r.c.u}</small></dd></div>`).join('')}</dl>
 ${U()?`<div class="lab">Costo materiale${R.miss?' (mancano dei prezzi)':''}</div><span class="big">${E(R.cost)}</span><div class="lab">${R.cost>0?E(R.cost/R.net)+' al mq · solo materiale, senza manodopera':'Inserisci il prezzo delle confezioni qui sotto per avere il costo'}</div>${R.cost>0?`<div class="int"><div class="lab">Vendita materiale (+${pct(ricM())})</div><span class="mgbig">${E(R.cost*(1+ricM()/100))}</span><div class="lab">${E(R.cost*(1+ricM()/100)/R.net)} al mq · guadagno ${E(R.cost*ricM()/100)}</div></div>`:''}`:''}`}
function vMat(){const m=matOf(),R=matCalc();const mk=(k,l,ph)=>fld(l,`<input type="text" inputmode="decimal" autocomplete="off" data-mk="${k}" value="${esc(M[k]===''?'':String(M[k]).replace('.',','))}" placeholder="${ph||''}">`);
 const pv=L('preventivi').sort((a,b)=>String(b.numero).localeCompare(String(a.numero)));
 return `<div class="head"><h1>Calcolo materiali</h1></div>
 <div class="split"><section class="card form">
 ${fld('Lavorazione',`<select data-mk="lav">${MAT.map(x=>`<option value="${x.id}" ${x.id===m.id?'selected':''}>${esc(x.nome)}</option>`).join('')}</select>`,'w')}
 ${mk('mq','Superficie da lavorare (mq)','es. 620')}${U()?fld('Ricarico sui materiali %',inp('data-c="config"','ricaricoMat',ricM(),'number',1)):''}${mk('vuoti','Vuoti da togliere (mq)','finestre, porte')}${mk('sfr','Sfrido e scorta %','10')}
 ${m.fat?mk('f',FAT[m.fat],String(m.def).replace('.',',')):''}
 <p class="mute f w">${m.fat==='mani'?'Fondi e primer si contano una sola volta; la pittura per il numero di mani.':m.fat==='lastre'?'Lastre e viti si moltiplicano per le lastre per lato; orditura, stucco e isolante una volta sola.':m.fat==='strati'?'Il primer si conta una volta; la membrana per ogni strato, sormonti compresi.':m.fat?'Il consumo cresce con lo spessore: misura quello reale in cantiere.':'Per le piastrelle indica i mq netti di pavimento.'}</p>
 </section><aside class="tot" id="mres">${matRes()}</aside></div>
 <section class="card"><div class="head"><h2>Rese, confezioni e prezzi</h2></div>
 <p class="mute" style="margin-bottom:8px">Valori medi da schede tecniche: cambiali con quelli del prodotto che compri. Le modifiche restano salvate.</p>
 <div class="lr mt lh"><span>Materiale</span><span>Resa / consumo</span><span>Confezione</span>${U()?'<span>Prezzo confezione €</span>':''}</div>
 ${R.rows.map(r=>{const a=`data-mc="${r.c.id}"`;const lab=r.k==='resa'?`Resa mq/${r.c.u} ${r.c.once?'':PER[m.fat]||''}`:`Consumo ${r.c.u}/mq ${r.c.once?'':PER[m.fat]||''}`;
  const ni=(f,v,l)=>`<label class="m"><span>${l}</span><input type="text" inputmode="decimal" autocomplete="off" ${a} data-mf="${f}" value="${v===''?'':esc(String(v).replace('.',','))}" aria-label="${esc(r.c.nome)} ${l}"></label>`;
  const fo=ov(m,r.c).fonte;return `<div class="lr mt"><span><b>${esc(r.c.nome)}</b><small class="mute" style="display:block">${lab}</small>${fo&&U()?`<small class="mute" style="display:block">Prezzo da: ${esc(fo)}</small>`:''}</span>${ni(r.k,r.val,r.k==='resa'?'Resa':'Consumo')}${ni('conf',r.conf,'Confezione '+r.c.u)}${U()?ni('prezzo',r.pr||'','Prezzo €'):''}</div>`}).join('')}</section>
 ${U()?`<section class="card"><h2>Porta nel preventivo</h2><p class="mute" style="margin:6px 0 12px">Aggiunge una riga a corpo con il costo del materiale e la vendita con il ricarico materiali del ${pct(ricM())}.</p>
 <div class="add" style="margin:0"><select id="matprev" aria-label="Preventivo">${pv.map(p=>`<option value="${esc(p.id)}">${esc(p.numero)} · ${esc(p.cliente||'')} · ${esc(p.oggetto||'')}</option>`).join('')||'<option value="">Nessun preventivo</option>'}</select><button class="btn pri" data-act="matToPrev">Aggiungi al preventivo</button></div></section>`:''}
 <p class="sample">Le rese reali dipendono dal supporto (assorbimento, ruvidità) e dal prodotto: per l’ordine definitivo verifica la scheda tecnica.</p>`}
function matUpd(){const e=$('#mres');if(e)e.innerHTML=matRes()}

/* ---------- librerie standard: categoria con #, poi descrizione|U.M.|costo ---------- */
const LIB_LAV=`#Allestimento cantiere e sicurezza
Allestimento cantiere: recinzione, baracca, WC chimico e cartellonistica|a corpo|1200
Recinzione di cantiere in pannelli di rete su basi in cls|ml|9
Ponteggio metallico di facciata, montaggio e smontaggio, primo mese|mq|9
Nolo ponteggio per ogni mese successivo al primo|mq|1.4
Mantovana parasassi su ponteggio|ml|22
Teli di protezione antipolvere su ponteggio|mq|2.2
Trabattello mobile in alluminio, nolo mensile|cad|130
Bagno chimico, nolo mensile con pulizia settimanale|cad|160
Box ufficio o spogliatoio, nolo mensile|cad|220
Impianto elettrico di cantiere con quadro ASC e messa a terra|a corpo|900
Cassone scarrabile per macerie, nolo e svuotamento|cad|380
Piano operativo di sicurezza (POS)|a corpo|450
Linea vita provvisoria in copertura|ml|25
Protezione pavimenti e arredi con cartone e nylon|mq|2.5
Pulizia finale di cantiere|mq|3
#Demolizioni e rimozioni
Demolizione pavimento e sottofondo|mq|14
Demolizione rivestimento ceramico pareti|mq|11
Demolizione tramezzi in laterizio|mq|18
Demolizione muratura portante in mattoni pieni|mc|140
Demolizione massetto fino a 8 cm|mq|12
Demolizione intonaco interno|mq|9
Demolizione intonaco esterno ammalorato|mq|12
Rimozione controsoffitto in cartongesso|mq|7
Rimozione sanitari e rubinetterie|cad|35
Rimozione porta interna con telaio|cad|40
Rimozione serramento esterno con controtelaio|cad|65
Rimozione manto di copertura in tegole|mq|10
Rimozione lastre in cemento-amianto, ditta autorizzata, smaltimento compreso|mq|28
Rimozione caldaia e impianto termico esistente|a corpo|250
Taglio di muratura con sega a disco|ml|65
Apertura vano porta in muro portante con cerchiatura metallica|cad|2200
Sgombero locali da materiali e arredi|mc|25
Carico, trasporto e smaltimento macerie|mc|48
Smaltimento in discarica rifiuti misti da demolizione (CER 170904)|t|120
#Scavi e movimento terra
Scavo di sbancamento con mezzo meccanico|mc|8
Scavo a sezione obbligata per fondazioni|mc|16
Scavo a mano in sezione ristretta|mc|70
Rinterro con materiale di scavo|mc|6
Fornitura e stesa di misto granulare stabilizzato|mc|38
Fornitura e stesa di ghiaia per drenaggio|mc|42
Compattazione con piastra vibrante|mq|1.8
Livellamento e spianamento terreno|mq|2.5
Trasporto a discarica di terre e rocce da scavo|mc|22
#Calcestruzzi e cemento armato
Magrone di sottofondazione C12/15 sp. 10 cm|mq|14
Calcestruzzo C25/30 per fondazioni, fornito e gettato|mc|150
Calcestruzzo C28/35 per strutture in elevazione|mc|175
Acciaio B450C in barre, lavorato e posato|kg|1.6
Rete elettrosaldata Ø6 20x20, posata|kg|1.5
Casseforme in legno per fondazioni|mq|28
Casseforme per pilastri, travi e setti|mq|38
Platea di fondazione in c.a. sp. 30 cm|mq|105
Soletta piena in c.a. sp. 20 cm|mq|95
Solaio in laterocemento h 20+4, getto compreso|mq|78
Scala in c.a. gettata in opera (per mq di rampa)|mq|190
Cordolo in c.a. su muratura|ml|55
Vespaio aerato con casseri a perdere h 40 cm|mq|48
#Murature
Tramezzo in laterizio forato sp. 8 cm|mq|29
Tramezzo in laterizio forato sp. 12 cm|mq|34
Parete in blocchi di calcestruzzo cellulare sp. 10 cm|mq|38
Muratura in blocchi di cemento sp. 20 cm|mq|48
Muratura in laterizio porizzato sp. 30 cm|mq|62
Tamponamento in blocchi termici sp. 38 cm|mq|85
Muratura in mattoni pieni a una testa|mq|72
Muratura in pietrame a faccia vista|mq|180
Cuci-scuci con mattoni pieni|mq|150
Architrave prefabbricato in laterocemento|ml|28
Chiusura di vano porta o finestra con forati|mq|45
Tracce su muratura per impianti|ml|9
Chiusura tracce con malta|ml|5
#Intonaci e rasature
Rinzaffo su muratura|mq|8
Intonaco civile per interni|mq|18
Intonaco premiscelato calce-cemento a macchina, interni|mq|17
Intonaco esterno calce-cemento|mq|22
Intonaco a base di calce naturale|mq|28
Intonaco deumidificante macroporoso|mq|48
Stabilitura a frattazzo fine|mq|8
Rasatura a gesso pareti e soffitti|mq|9
Rasatura cementizia armata con rete|mq|19
Paraspigoli in acciaio zincato|ml|4
#Massetti e sottofondi
Massetto sabbia-cemento sp. 5 cm|mq|17
Massetto premiscelato a rapida asciugatura sp. 5 cm|mq|26
Sottofondo alleggerito in argilla espansa sp. 10 cm|mq|24
Massetto in cls cellulare a copertura impianti sp. 8 cm|mq|20
Autolivellante sp. 3-5 mm|mq|14
Pavimento industriale in cls con spolvero al quarzo|mq|32
Barriera al vapore in polietilene|mq|2.5
Fascia perimetrale desolidarizzante|ml|1.5
#Impermeabilizzazioni
Primer bituminoso|mq|3
Guaina bituminosa armata 4 mm a fiamma|mq|17
Doppio strato di guaina bituminosa 4+4 mm|mq|30
Guaina ardesiata di finitura|mq|20
Impermeabilizzante cementizio bicomponente a due mani|mq|22
Membrana liquida poliuretanica per terrazzi|mq|35
Impermeabilizzazione bagni e docce con guaina liquida e bandelle|mq|26
Telo bugnato in HDPE per muri controterra|mq|7
Telo sottotegola traspirante|mq|5
Sigillatura giunti con sigillante poliuretanico|ml|6
#Isolamento e cappotto
Cappotto termico EPS grafitato 10 cm, finitura compresa|mq|72
Cappotto termico in lana di roccia 10 cm, finitura compresa|mq|95
Cappotto in fibra di legno 10 cm, finitura compresa|mq|110
Zoccolatura del cappotto in XPS 10 cm|mq|60
Profilo di partenza in alluminio per cappotto|ml|8
Paraspigolo con rete per cappotto|ml|4.5
Isolamento sottotetto con lana di vetro 16 cm|mq|18
Isolamento solaio con pannelli XPS 6 cm|mq|22
Isolamento in copertura con pannelli PIR 12 cm|mq|36
Insufflaggio di intercapedine con perle di EPS o cellulosa|mq|20
Controparete isolante in cartongesso accoppiato|mq|42
#Cartongesso
Parete in cartongesso singola lastra per lato con isolante|mq|36
Parete in cartongesso doppia lastra|mq|33
Parete in lastre idrorepellenti per bagni|mq|42
Controparete in cartongesso su orditura|mq|28
Controsoffitto in cartongesso|mq|27
Controsoffitto in lastre idrorepellenti|mq|31
Controsoffitto a quadrotte 60x60 su struttura a vista|mq|22
Veletta o gola per luci LED|ml|42
Lastre ignifughe REI 60|mq|48
Botola d’ispezione|cad|65
Stuccatura e rasatura completa Q3|mq|8
#Pavimenti e rivestimenti
Posa pavimento in gres porcellanato|mq|21
Posa gres grande formato 120x60 e oltre|mq|32
Posa rivestimento ceramico pareti bagno o cucina|mq|28
Maggiorazione per posa a spina di pesce o diagonale|mq|10
Fornitura gres porcellanato 60x60|mq|31
Fornitura gres effetto legno 20x120|mq|36
Fornitura rivestimento ceramico 20x50|mq|22
Posa parquet prefinito incollato|mq|24
Fornitura parquet prefinito in rovere|mq|48
Pavimento in laminato o SPC flottante con materassino, posa|mq|14
Fornitura laminato o SPC|mq|22
Levigatura e verniciatura parquet esistente|mq|22
Battiscopa, fornitura e posa|ml|9
Soglie e davanzali in pietra, fornitura e posa|ml|65
Gradini in pietra, fornitura e posa|ml|95
Profili di finitura in alluminio o acciaio|ml|9
Stuccatura epossidica|mq|12
Pavimento esterno in gres antiscivolo, posa|mq|30
Pavimentazione in masselli autobloccanti su sabbia|mq|38
Pavimento in resina in continuo|mq|75
Microcemento su pavimenti e pareti|mq|70
#Tinteggiature e verniciature
Stuccatura e carteggiatura prima della tinteggiatura|mq|3.5
Fondo fissativo|mq|1.5
Tinteggiatura idropittura traspirante, 2 mani|mq|4.5
Tinteggiatura soffitti, 2 mani|mq|5
Pittura lavabile acrilica, 2 mani|mq|6
Pittura antimuffa con trattamento risanante|mq|7.5
Smalto all’acqua su pareti|mq|9
Pittura silossanica per facciate, 2 mani|mq|12
Pittura ai silicati per facciate|mq|13
Rivestimento silossanico a spessore 1,5 mm|mq|16
Verniciatura ringhiere e inferriate con antiruggine e smalto|mq|22
Verniciatura serramenti metallici|mq|26
Verniciatura persiane e scuri in legno|mq|35
Impregnante per legno su travi e perline, 2 mani|mq|12
Carta da parati, posa|mq|14
#Facciate e ripristini
Idrolavaggio facciata|mq|3.5
Rimozione e rifacimento completo intonaco di facciata|mq|55
Ripristino calcestruzzo con malta tissotropica R4|mq|85
Trattamento ferri d’armatura con passivante|ml|12
Ripristino frontalini dei balconi|ml|75
Rifacimento cornicioni e modanature|ml|60
Pulizia e consolidamento di pietra o mattone a vista|mq|28
Trattamento idrorepellente silossanico|mq|6
#Coperture e lattoneria
Rifacimento completo copertura in tegole con isolamento|mq|130
Struttura del tetto in legno lamellare|mc|1100
Tavolato in legno per copertura sp. 25 mm|mq|28
Listellatura e controlistellatura per tetto ventilato|mq|14
Manto in tegole portoghesi o marsigliesi, posa|mq|28
Fornitura tegole in laterizio|mq|14
Manto in coppi di recupero con integrazione|mq|42
Colmo ventilato|ml|30
Lamiera grecata coibentata sp. 40 mm|mq|42
Revisione manto con sostituzione tegole rotte|mq|14
Canale di gronda in lamiera preverniciata|ml|32
Canale di gronda in rame|ml|65
Pluviale in lamiera preverniciata Ø 80|ml|24
Scossaline e converse|ml|35
Finestra per tetti, fornitura e posa|cad|1100
Linea vita definitiva certificata|a corpo|1800
Rifacimento comignolo|cad|650
#Serramenti e opere da fabbro
Finestra in PVC con vetrocamera, fornitura e posa|mq|420
Finestra in alluminio a taglio termico, fornitura e posa|mq|560
Portafinestra in PVC, fornitura e posa|mq|400
Tapparella in PVC, fornitura e posa|mq|75
Motorizzazione tapparella|cad|220
Persiane in alluminio|mq|300
Zanzariera a rullo|cad|120
Porta interna tamburata laccata, fornitura e posa|cad|380
Porta scorrevole a scomparsa con controtelaio|cad|650
Portoncino blindato classe 3|cad|1400
Portone sezionale da garage motorizzato|cad|1900
Box doccia in cristallo, fornitura e posa|cad|550
Ringhiera in ferro zincato e verniciato|ml|180
Inferriata di sicurezza|mq|260
Cancello pedonale in ferro|cad|900
Carpenteria metallica in profilati, posata|kg|4.5
#Impianto elettrico
Rifacimento impianto elettrico appartamento fino a 80 mq|a corpo|5800
Quadro elettrico con differenziali e magnetotermici|cad|650
Punto luce o presa, impianto elettrico|cad|36
Punto presa TV o dati|cad|60
Linea dorsale in tubo corrugato|ml|12
Faretto LED a incasso|cad|45
Videocitofono, fornitura e posa|cad|550
Impianto di messa a terra|a corpo|700
Predisposizione impianto di allarme|a corpo|900
Wallbox per ricarica auto elettrica|cad|1300
Impianto fotovoltaico 6 kWp con accumulo|a corpo|11500
Dichiarazione di conformità impianto elettrico|a corpo|250
#Impianto idrico-sanitario
Rifacimento impianto idrico-sanitario bagno|a corpo|1250
Impianto idrico cucina completo|a corpo|900
Punto acqua calda, fredda e scarico|cad|190
Tubazione multistrato per adduzione|ml|14
Collettore idrico con valvole|cad|180
Colonna di scarico in PP silenziato|ml|45
Sanitario sospeso con cassetta a incasso, fornitura e posa|cad|520
Lavabo con mobile e miscelatore, fornitura e posa|cad|650
Piatto doccia in resina, fornitura e posa|cad|420
Vasca da bagno, fornitura e posa|cad|700
Colonna doccia termostatica|cad|320
Scaldabagno elettrico 80 L|cad|420
Allaccio lavello e lavastoviglie|a corpo|280
#Impianto termico e climatizzazione
Caldaia a condensazione 25 kW, fornitura e posa|cad|2600
Pompa di calore aria-acqua 8 kW|cad|7500
Pannelli radianti a pavimento|mq|55
Radiatore in alluminio, fornitura e posa|cad|260
Termoarredo bagno|cad|320
Valvola termostatica|cad|75
Cronotermostato wi-fi|cad|160
Climatizzatore monosplit 12000 BTU, fornitura e posa|cad|1100
Climatizzatore dual split|cad|1900
Canna fumaria in acciaio inox|ml|120
Linea gas in rame o multistrato|ml|40
Ventilazione meccanica puntuale|cad|650
Lavaggio impianto di riscaldamento|a corpo|300
Dichiarazione di conformità impianto termico|a corpo|200
#Fognature e opere esterne
Tubazione in PVC SN4 Ø 125 posata in scavo|ml|38
Tubazione in PVC SN4 Ø 160 posata in scavo|ml|45
Pozzetto in cls 40x40 con chiusino|cad|190
Pozzetto 60x60 con chiusino carrabile|cad|340
Degrassatore o fossa biologica|cad|1300
Canaletta di scolo con griglia carrabile|ml|85
Drenaggio perimetrale con tubo fessurato|ml|42
Allaccio alla fognatura comunale|a corpo|1800
Cordolo prefabbricato in cls|ml|28
Marciapiede in cls con cordolo|ml|65
Pavimentazione in conglomerato bituminoso sp. 8 cm|mq|26
Recinzione con muretto e rete|ml|140
Prato a rotoli, posa|mq|9
#Noli e trasporti
Nolo miniescavatore con operatore|ore|55
Nolo escavatore 15-20 t con operatore|ore|80
Nolo autocarro con gru|ore|75
Nolo autopompa per calcestruzzo|ore|150
Nolo piattaforma aerea con operatore|giorni|450
Nolo montacarichi o elevatore|giorni|60
Nolo martello demolitore|giorni|45
Nolo betoniera|giorni|35
Trasporto materiali in cantiere|a corpo|120
#Manodopera in economia
Operaio specializzato|ore|34
Operaio qualificato|ore|31
Operaio comune|ore|28
Elettricista|ore|36
Idraulico|ore|38
Piastrellista|ore|34
Imbianchino|ore|30
#Pratiche e servizi tecnici
Rilievo e restituzione grafica|a corpo|500
Pratica CILA o SCIA con tecnico abilitato|a corpo|1200
Direzione lavori|a corpo|1500
Coordinamento sicurezza in progettazione ed esecuzione|a corpo|1500
Relazione di contenimento energetico (ex L. 10)|a corpo|700
Attestato di prestazione energetica (APE)|a corpo|250
Asseverazione per bonus edilizi|a corpo|900
Aggiornamento catastale (DOCFA)|a corpo|600`;
const LIB_MZ=`#Attrezzature elettriche
Martello demolitore 10 kg|cad|900
Martello perforatore SDS-plus|cad|320
Tassellatore SDS-max|cad|650
Trapano avvitatore a batteria 18V|cad|240
Avvitatore a impulsi 18V|cad|220
Batteria 18V 5 Ah di ricambio|cad|90
Caricabatterie rapido|cad|50
Smerigliatrice angolare 115 mm|cad|110
Smerigliatrice angolare 230 mm|cad|190
Sega circolare|cad|260
Seghetto alternativo|cad|180
Troncatrice per legno|cad|420
Tagliapiastrelle elettrica ad acqua|cad|650
Tagliapiastrelle manuale 120 cm|cad|280
Miscelatore per malte e collanti|cad|230
Fresa scanalatrice per muri|cad|520
Carotatrice con corone|cad|1300
Levigatrice orbitale|cad|160
Levigatrice per cartongesso a giraffa|cad|480
Aspiratore industriale per polveri|cad|380
Idropulitrice ad acqua calda|cad|1200
Compressore 50 L|cad|300
Chiodatrice a gas|cad|700
Saldatrice inverter|cad|350
Vibratore per calcestruzzo a immersione|cad|600
Generatore di corrente 5 kW|cad|1100
Pompa sommersa per acque sporche|cad|280
Deumidificatore da cantiere|cad|650
Riscaldatore a gasolio|cad|550
Faro LED da cantiere con treppiede|cad|90
Avvolgicavo 25 m|cad|60
Quadro elettrico di cantiere ASC|cad|450
#Strumenti di misura
Livella laser rotante con treppiede|cad|900
Livella laser a croce|cad|250
Distanziometro laser|cad|120
Rilevatore di cavi e tubi|cad|150
Igrometro per massetti e murature|cad|180
Livella a bolla 100 cm|cad|35
Filo a piombo|cad|10
Metro rigido 2 m|cad|8
Rotella metrica 30 m|cad|25
Squadra da muratore|cad|20
#Attrezzi manuali
Carriola|cad|90
Badile|cad|20
Pala|cad|18
Piccone|cad|25
Mazza 5 kg|cad|30
Mazzetta 1,25 kg|cad|15
Martello da carpentiere|cad|20
Scalpelli e punte assortiti|cad|10
Piede di porco|cad|20
Cazzuola|cad|12
Frattazzo|cad|10
Spatole per rasatura|cad|15
Staggia in alluminio 3 m|cad|40
Secchio da muratore|cad|5
Mastello per impasti 90 L|cad|20
Tenaglie da ferraiolo|cad|20
Cesoia per tondini|cad|90
Piegaferri|cad|60
Sega a mano|cad|20
Cutter|cad|6
Pistola per silicone|cad|10
Set chiavi e cacciaviti|cad|60
Cassetta attrezzi|cad|50
Sergenti e morsetti|cad|15
Battipiastrelle in gomma|cad|10
Ventosa sollevalastre|cad|30
Pinza per clip livellanti|cad|40
Kit rulli e pennelli|cad|25
Prolunga per rulli|cad|15
Scopa e paletta|cad|12
#Opere provvisionali e scale
Ponteggio a telai prefabbricati|mq|35
Tavola metallica da ponteggio|pz|28
Giunti e morsetti per ponteggio|pz|4
Basette e spinotti|pz|3
Parapetto provvisorio|pz|45
Trabattello in alluminio h 5 m|cad|900
Cavalletto da muratore|cad|45
Scala doppia in alluminio 7 gradini|cad|130
Scala a sfilo 2x12 gradini|cad|320
Puntello metallico regolabile|pz|25
Tavola da cantiere in abete|pz|12
Pannello per casseri|pz|35
Pannello di recinzione mobile|pz|40
Base in cls per recinzione|pz|8
Rete arancione da cantiere 50 m|rotoli|30
Telo di copertura|pz|25
Tubo scarico macerie|pz|40
Argano elevatore|cad|700
Benna per gru|cad|300
#Macchine e mezzi
Furgone|cad|25000
Autocarro ribaltabile|cad|45000
Miniescavatore|cad|35000
Minipala|cad|30000
Motocarriola cingolata|cad|5000
Betoniera a bicchiere 350 L|cad|500
Piastra vibrante|cad|1600
Taglierina a disco per asfalto e cls|cad|1500
Intonacatrice|cad|5500
Rimorchio|cad|2500
#DPI e sicurezza
Elmetto di protezione|pz|10
Occhiali protettivi|pz|5
Cuffie antirumore|pz|15
Tappi auricolari|conf|8
Mascherine FFP2|pz|0.6
Mascherine FFP3|pz|1.5
Guanti da lavoro|pz|3
Guanti antitaglio|pz|6
Scarpe antinfortunistiche S3|pz|70
Gilet ad alta visibilità|pz|6
Giubbotto invernale ad alta visibilità|pz|40
Tuta da lavoro|pz|30
Tuta monouso|pz|4
Ginocchiere|pz|20
Imbracatura anticaduta|pz|90
Cordino con assorbitore di energia|pz|60
Dispositivo anticaduta retrattile|pz|250
Cassetta di pronto soccorso|cad|45
Estintore 6 kg|cad|45
Cartellonistica di cantiere|conf|60
Nastro segnaletico bianco-rosso|rotoli|4
Cono stradale|pz|8
Lampeggiante|pz|20
#Ferramenta e consumo
Tasselli in nylon 8 mm|conf|8
Tasselli metallici a espansione|conf|25
Ancorante chimico|pz|12
Barra filettata M10|pz|3
Viti per cartongesso|conf|12
Viti per legno assortite|conf|10
Chiodi|kg|4
Chiodi per chiodatrice|conf|45
Fascette|conf|5
Staffe e angolari|pz|2
Filo di ferro cotto|rotoli|8
Distanziatori per armature|conf|10
Silicone|pz|5
Schiuma poliuretanica|pz|7
Nastro americano|rotoli|4
Nastro di carta|rotoli|2
Dischi da taglio|conf|15
Disco diamantato|pz|40
Punte da trapano assortite|conf|25
Lame per sega|pz|10
Carta abrasiva|conf|10
Sacchi per macerie|pz|0.4
Big bag|pz|8
Telo in polietilene|rotoli|20
Cartone ondulato di protezione|rotoli|30
#Materiali edili a magazzino
Cemento Portland 25 kg|sacchi|6
Calce idrata|sacchi|7
Sabbia lavata|mc|40
Ghiaia|mc|35
Malta premiscelata|sacchi|5
Intonaco premiscelato|sacchi|6
Rasante a gesso|sacchi|10
Rasante cementizio|sacchi|12
Colla per piastrelle C2|sacchi|14
Stucco per fughe|sacchi|10
Massetto premiscelato|sacchi|5
Autolivellante|sacchi|18
Gesso scagliola|sacchi|12
Malta tissotropica R4|sacchi|28
Forati 8x25x50|pz|0.9
Forati 12x25x50|pz|1.2
Blocchi in laterizio porizzato sp. 30|pz|3.5
Blocchi in cemento 20x20x50|pz|2
Mattoni pieni|pz|0.7
Tavelloni|pz|3
Pignatte per solaio|pz|1.5
Travetti prefabbricati|ml|9
Ferro tondo B450C|kg|1
Rete elettrosaldata|pz|35
Lastre di cartongesso 120x280|pz|9
Lastre di cartongesso idrorepellenti|pz|13
Montanti 50 mm da 3 m|barre|4
Guide 50 mm da 3 m|barre|3.5
Profili a C per controsoffitto|barre|3
Stucco per cartongesso|sacchi|18
Nastro microforato|rotoli|4
Rete in fibra di vetro|rotoli|50
Paraspigoli|barre|2.5
Pannelli EPS grafitato 10 cm|mq|12
Pannelli in lana di roccia|mq|14
Lana di vetro in rotoli|rotoli|35
Guaina bituminosa 4 mm|rotoli|65
Primer bituminoso|L|4
Impermeabilizzante cementizio|conf|60
Tegole in laterizio|pz|1
Coppi|pz|1.2
Listelli in legno|ml|2
Tubi in PVC Ø 110|barre|10
Tubi in PVC Ø 125|barre|14
Raccordi in PVC assortiti|pz|4
Pozzetti prefabbricati|pz|25
Idropittura bianca 14 L|secchi|45
Pittura silossanica 14 L|secchi|110
Fissativo|L|4
Smalto all’acqua|L|15
Antiruggine|L|12
Diluente|L|5
#Materiale elettrico e idraulico
Tubo corrugato Ø 20, 100 m|rotoli|25
Cavo FS17 1,5 mmq, 100 m|rotoli|35
Cavo FS17 2,5 mmq, 100 m|rotoli|50
Scatole da incasso 503|pz|0.5
Cassette di derivazione|pz|3
Tubo multistrato 16 mm|rotoli|90
Raccordi per multistrato|pz|4
Tubo di scarico in PVC Ø 40|barre|3
Tubo di scarico in PVC Ø 50|barre|4
Teflon e canapa|pz|2
Sifoni|pz|8`;
function parseLib(t){let cat='';const o=[];t.split('\n').forEach(l=>{l=l.trim();if(!l)return;if(l[0]==='#'){cat=l.slice(1);return}const [d,u,v]=l.split('|');o.push({cat,desc:d,um:u,v:+v})});return o}
const LIBS={lav:{items:parseLib(LIB_LAV),c:'listino',title:'Libreria lavorazioni'},mz:{items:parseLib(LIB_MZ),c:'magazzino',title:'Libreria articoli di magazzino'}};
const norm=s=>String(s||'').trim().toLowerCase();
function libHtml(k){const lb=LIBS[k];const have=new Set(L(lb.c).map(v=>norm(v.desc)));const g={};lb.items.forEach((v,i)=>(g[v.cat]=g[v.cat]||[]).push([v,i]));const cats=Object.keys(g);const nh=lb.items.filter(v=>have.has(norm(v.desc))).length;
 return `<section class="card lib"><div class="head"><div><h2>${lb.title}</h2><p class="mute">${lb.items.length} voci in ${cats.length} categorie, ${nh} già presenti. Apri una categoria, spunta le voci che ti servono e aggiungile. ${k==='lav'?`I costi sono indicativi (Nord Italia, IVA esclusa); la vendita usa il ricarico del ${pct(ric())}.`:'Gli articoli entrano con quantità zero: poi inserisci quanti ne hai.'}</p></div><div class="acts"><button class="btn" data-act="libAll" data-lib="${k}">Seleziona tutto</button><button class="btn pri" data-act="libAdd" data-lib="${k}">Aggiungi selezionate</button></div></div>
 ${cats.map(c=>{const it=g[c];const h=it.filter(([v])=>have.has(norm(v.desc))).length;return `<details><summary>${esc(c)} <span class="mute">${it.length} voci${h?' · '+h+' già presenti':''}</span></summary><div class="bar2"><button class="btn" data-act="libAll" data-lib="${k}" data-cat="${esc(c)}">Seleziona la categoria</button></div>
 ${it.map(([v,i])=>{const has=have.has(norm(v.desc));return `<div class="it ${has?'has':''}"><label><input type="checkbox" data-libit="${k}" data-cat="${esc(c)}" value="${i}" ${has?'disabled':''}><span>${esc(v.desc)}${has?' · già presente':''}</span></label><span class="num">${k==='lav'?`${E(v.v)} → ${E(r2(v.v*(1+ric()/100)))}`:E(v.v)} / ${esc(v.um)}</span></div>`}).join('')}</details>`}).join('')}</section>`}
async function bulk(c,objs){if(!objs.length){toast('Nessuna voce selezionata');return}
 objs.forEach(o=>{C[c][o.id]=o;dirty[c+'/'+o.id]=1});render();toast(objs.length+' voci aggiunte');
 if(!db){setStat('Archivio non disponibile: modifiche non salvate',1);return}
 let i=0;for(const o of objs){try{await db.doc(c+'/'+o.id).set(clone(o))}catch(e){setStat('Salvataggio non riuscito: riprova',1);return}dirty[c+'/'+o.id]=0;i++;setStat(`Salvataggio ${i} di ${objs.length}…`)}
 setStat('Tutto salvato')}

/* ---------- capitolati ---------- */
function vCap(){
 if(sel)return C.capitolati[sel]?edCap(C.capitolati[sel]):'<p class="empty">Capitolato non trovato. <a href="#capitolati">Torna all’elenco</a></p>';
 const all=L('capitolati');
 return `<div class="head"><h1>Capitolati d’appalto</h1><button class="btn pri" data-act="newCap">+ Nuovo capitolato</button></div>
 <p class="mute" style="margin-bottom:14px">Ogni capitolato parte da un preventivo: importi, committente e computo allegato si aggiornano da soli.</p>
 <div class="list">${all.map(c=>{const p=C.preventivi[c.prev]||{};return `<a class="row" href="#capitolato-${esc(c.id)}"><div><b>${esc(p.oggetto||'Capitolato senza preventivo')}</b><span>${esc(p.cliente||'')}${p.numero?' · prev. '+esc(p.numero):''}${c.inizio?' · inizio '+fmtD(c.inizio):''}</span></div><div class="r"><b class="num">${E(tot(p).im)}</b><br><span class="chip">${num(c.durata)} giorni</span></div></a>`}).join('')||'<p class="empty">Nessun capitolato. Aprine uno da un preventivo con il pulsante “Capitolato”, oppure creane uno nuovo.</p>'}</div>`;
}
function capAside(c){const p=C.preventivi[c.prev];if(!p)return '<p>Scegli il preventivo di riferimento per collegare importi e computo.</p>';const t=tot(p);
 return `<dl><div><dt>Committente</dt><dd>${esc(p.cliente||'—')}</dd></div><div><dt>Fine lavori</dt><dd>${fmtD(capFine(c))||'—'}</dd></div><div><dt>Anticipo ${nf.format(num(c.anticipo))}%</dt><dd>${E(t.im*num(c.anticipo)/100)}</dd></div><div><dt>Penale massima</dt><dd>${E(t.im*.1)}</dd></div></dl><div class="lab">Importo contrattuale (imponibile)</div><span class="big">${E(t.im)}</span>`}
function edCap(c){
 const cc=`data-c="capitolati" data-id="${esc(c.id)}"`;
 return `<a class="back" href="#capitolati">← Tutti i capitolati</a>
 <div class="head"><h1>Capitolato d’appalto</h1><div class="acts">
 ${dl?`<button class="btn pri" data-act="dlCap" data-id="${esc(c.id)}">Apri documento</button>`:''}
 <button class="btn" data-act="copyCap" data-id="${esc(c.id)}">Copia testo</button>${C.preventivi[c.prev]?`<a class="btn" style="display:inline-flex;align-items:center;text-decoration:none" href="#preventivo-${esc(c.prev)}">Apri preventivo</a>`:''}${delBtn('capitolati',c.id,'Elimina')}</div></div>
 <div class="split"><section class="card form">
 ${fld('Preventivo di riferimento',selx(cc,'prev',c.prev,[['','— scegli —'],...L('preventivi').sort((a,b)=>String(b.numero).localeCompare(String(a.numero))).map(p=>[p.id,p.numero+' · '+(p.cliente||'')+' · '+(p.oggetto||'')])]),'w')}
 ${fld('Inizio lavori',inp(cc,'inizio',c.inizio,'date'))}${fld('Durata (giorni)',inp(cc,'durata',c.durata,'number',1))}${fld('Penale € / giorno',inp(cc,'penale',c.penale,'number',1))}
 ${fld('Anticipo %',inp(cc,'anticipo',c.anticipo,'number',1))}${fld('SAL ogni % di lavori',inp(cc,'sal',c.sal,'number',1))}${fld('Ritenuta garanzia %',inp(cc,'ritenuta',c.ritenuta,'number',1))}
 ${fld('Foro competente',inp(cc,'foro',c.foro),'w')}
 </section><aside class="tot" id="tot">${capAside(c)}</aside></div>
 <section class="card"><div class="head"><h2>Articoli</h2><button class="btn" data-act="resetCl" data-id="${esc(c.id)}">Ripristina articoli standard</button></div>
 <p class="mute">Segnaposto sostituiti nel documento: {committente} {impresa} {oggetto} {indirizzo} {numero} {importo} {oneri} {iva} {inizio} {durata} {fine} {penale} {anticipo} {sal} {ritenuta} {foro}</p>
 ${(c.clausole||[]).map((x,i)=>{const xc=`${cc} data-sub="clausole" data-sid="${esc(x.id)}"`;const b=`data-id="${esc(c.id)}" data-sid="${esc(x.id)}"`;return `<div class="cl"><div class="clh"><b>Art. ${i+1}</b><input ${xc} data-k="titolo" value="${esc(x.titolo)}" aria-label="Titolo articolo ${i+1}">
 <button class="x" data-act="mvCl" data-d="-1" ${b} aria-label="Sposta su">↑</button><button class="x" data-act="mvCl" data-d="1" ${b} aria-label="Sposta giù">↓</button><button class="x" data-act="delCl" ${b} aria-label="Elimina articolo">×</button></div>
 <textarea ${xc} data-k="testo" rows="4" aria-label="Testo articolo ${i+1}">${esc(x.testo)}</textarea></div>`}).join('')}
 <div class="add"><button class="btn" data-act="addCl" data-id="${esc(c.id)}">+ Aggiungi articolo</button></div>
 <p class="sample">Testo standard per appalti privati: fallo verificare dal tuo consulente legale prima di usarlo con i clienti.</p></section>`;
}

/* ---------- squadre ---------- */
function vSq(){
 const days=GG.map((_,i)=>addD(wk,i)),today=iso(new Date());
 const sq=L('squadre').sort(byName),act=L('cantieri').filter(k=>k.stato!=='chiuso').sort(byName);
 const wkKeys=new Set(days.map(iso));const agg={};
 L('plan').forEach(e=>{if(!wkKeys.has(e.data)||!C.squadre[e.squadra]||!C.cantieri[e.cantiere])return;const cc=crewCost(e.squadra);const a=agg[e.cantiere]=agg[e.cantiere]||{g:0,ore:0,eur:0};a.g++;a.ore+=cc.ore;a.eur+=cc.eur});
 const max=Math.max(1,...Object.values(agg).map(a=>a.eur));const totW=Object.values(agg).reduce((s,a)=>s+a.eur,0);
 const cell=(d,s)=>{const key=iso(d)+'_'+s.id,v=(C.plan[key]||{}).cantiere||'',k=C.cantieri[v];
  return `<td><select data-plan="${esc(key)}" data-d="${iso(d)}" data-s="${esc(s.id)}" class="${k?'set':''}" style="${k?'--c:'+col(k):''}" aria-label="${esc(s.nome)} ${GG[days.indexOf(d)]} ${fmtD(iso(d))}"><option value="">—</option>${act.map(x=>`<option value="${esc(x.id)}" ${x.id===v?'selected':''}>${esc(x.nome)}</option>`).join('')}${k&&k.stato==='chiuso'?`<option value="${esc(v)}" selected>${esc(k.nome)}</option>`:''}</select></td>`};
 const ops=L('operai').sort(byName);
 return `${subTabs('squadre')}<div class="head"><h1>Squadre e programma</h1><div class="wk"><button class="btn" data-act="wk" data-d="-7" aria-label="Settimana precedente">‹</button><b>${fmtD(iso(days[0]))} – ${fmtD(iso(days[5]))}</b><button class="btn" data-act="wk" data-d="7" aria-label="Settimana successiva">›</button><button class="btn" data-act="wk" data-d="0">Oggi</button></div></div>
 <section class="card">${sq.length?`<div class="scroll"><table class="board"><thead><tr><th>Squadra</th>${days.map((d,i)=>`<th class="${iso(d)===today?'today':''}">${GG[i]} ${d.getDate()}</th>`).join('')}</tr></thead><tbody>
 ${sq.map(s=>{const cc=crewCost(s.id);const capo=C.operai[s.capo];return `<tr><td class="sqn"><b>${esc(s.nome)}</b><small>${cc.n} persone${capo?' · '+esc(capo.nome):''}</small></td>${days.map(d=>cell(d,s)).join('')}</tr>`}).join('')}</tbody></table></div>`:'<p class="empty">Crea una squadra qui sotto per iniziare a programmare.</p>'}
 ${act.length?'':'<p class="mute">Nessun cantiere attivo: aggiungilo nella sezione Cantieri.</p>'}</section>
 ${U()?`<section class="card"><div class="head"><h2>Manodopera della settimana</h2><b class="num">${E(totW)}</b></div>
 <div class="sum">${Object.entries(agg).sort((a,b)=>b[1].eur-a[1].eur).map(([id,a])=>{const k=C.cantieri[id];return `<div class="bar" style="--c:${col(k)}"><span><span class="dot"></span>${esc(k.nome)} · ${a.g} giornate squadra · ${a.ore} ore</span><b class="num">${E(a.eur)}</b><i><em style="width:${(a.eur/max*100).toFixed(1)}%"></em></i></div>`}).join('')||'<p class="empty">Nessuna giornata programmata in questa settimana.</p>'}</div>
 <p class="sample">Stima: 8 ore al giorno per ogni componente della squadra × costo orario dell’operaio.</p></section>`:''}
 <div class="head"><div><h2>Squadre</h2><p class="mute" style="margin:0">Forma le squadre scegliendo tra i <a href="#dipendenti">dipendenti</a>, poi assegnale ai cantieri nel programma qui sopra.${(()=>{const fr=ops.filter(o=>o.attivo!==false&&!sq.some(x=>(x.membri||[]).includes(o.id))).length;return fr?` <b>${fr} ${fr===1?'dipendente non è':'dipendenti non sono'} in nessuna squadra.</b>`:''})()}</p></div><button class="btn pri" data-act="newSq">+ Nuova squadra</button></div>
 <div class="grid" style="margin-bottom:24px">${sq.map(s=>{const c=`data-c="squadre" data-id="${esc(s.id)}"`;const mem=new Set(s.membri||[]);return `<section class="card"><div class="ttl">${inp(c,'nome',s.nome,'text',0,'Nome squadra')}${delBtn('squadre',s.id)}</div>
 ${fld('Caposquadra',selx(c,'capo',s.capo,[['','— nessuno —'],...ops.map(o=>[o.id,o.nome])]))}
 <div style="margin-top:12px"><span class="mute">Componenti</span><div style="margin-top:6px">${ops.filter(o=>o.attivo!==false||mem.has(o.id)).map(o=>{const al=sq.filter(x=>x.id!==s.id&&(x.membri||[]).includes(o.id)).map(x=>x.nome);return `<label class="chk${al.length&&!mem.has(o.id)?' busy':''}"><input type="checkbox" data-mem="${esc(s.id)}" value="${esc(o.id)}" ${mem.has(o.id)?'checked':''}>${esc(o.nome||'(senza nome)')}${al.length?` <small class="mute">· in ${esc(al.join(', '))}</small>`:''}</label>`}).join('')||'<span class="mute">Prima inserisci i dipendenti nella sezione <a href="#dipendenti">Dipendenti</a>.</span>'}</div></div></section>`}).join('')}</div>
`;
}

/* ---------- dipendenti ---------- */
const QUAL=['Operaio comune','Operaio qualificato','Operaio specializzato','Capo squadra','Apprendista','Impiegato'];
let dipF='attivi',openSc=null;
/* ---------- scadenze dei dipendenti ---------- */
// mesi di validità proposti (modificabili scrivendo la data di scadenza a mano)
const SCT=[['Visita medica (idoneità)',12],['Formazione sicurezza lavoratori (aggiornamento)',60],['Preposto',24],['Primo soccorso',36],['Antincendio',60],['Lavori in quota e DPI anticaduta',60],['Montaggio ponteggi (PiMUS)',48],['Piattaforme elevabili (PLE)',60],['Macchine movimento terra',60],['Gru su autocarro',60],['Carrello elevatore',60],['Spazi confinati',60],['RLS',12],['Patente di guida',0],['Altro',0]];
// documenti delle ditte in subappalto: [tipo, mesi, giorni]
const SCD=[['DURC',0,120],['Polizza RC (RCT/RCO)',12],['Visura camerale CCIAA',6],['POS (piano operativo di sicurezza)',0],['Idoneità tecnico-professionale',12],['Altro',0]];
const scMesi=t=>(SCT.find(x=>x[0]===t)||SCD.find(x=>x[0]===t)||[])[1]||0;
const scGiorni=t=>(SCD.find(x=>x[0]===t)||[])[2]||0;
const scCalc=(d,t)=>scGiorni(t)?addGg(d,scGiorni(t)):scMesi(t)?addMesi(d,scMesi(t)):'';
const addMesi=(d,m)=>{const [y,mm,dd]=String(d).split('-').map(Number);if(!y)return '';const x=new Date(y,mm-1+m,dd);if(x.getDate()!==dd)x.setDate(0);return iso(x)};
const ggA=d=>{if(!d)return null;const [y,m,g]=String(d).split('-').map(Number);const t=new Date();t.setHours(0,0,0,0);return Math.round((new Date(y,m-1,g)-t)/864e5)};
const scStato=d=>{const g=ggA(d);return g===null?'':g<0?'scad':g<=30?'pros':g<=60?'vic':'ok'};
const scTxt=d=>{const g=ggA(d);return g===null?'senza data':g<0?`scaduta da ${-g} ${g===-1?'giorno':'giorni'}`:g===0?'scade oggi':`tra ${g} ${g===1?'giorno':'giorni'}`};
function scAll(){const r=[];L('operai').filter(o=>o.attivo!==false).forEach(o=>(o.scad||[]).forEach(x=>{if(x.scade)r.push({o,x})}));return r.sort((a,b)=>a.x.scade.localeCompare(b.x.scade))}
const scAlert=()=>scAll().filter(r=>{const g=ggA(r.x.scade);return g!==null&&g<=30}).length;
function scChips(o){const l=(o.scad||[]).filter(x=>x.tipo||x.scade);if(!l.length)return '<span class="mute">nessuna scadenza inserita</span>';
 const n={scad:0,pros:0};l.forEach(x=>{const st=scStato(x.scade);if(st in n)n[st]++});
 return `${n.scad?`<span class="chip scad">${n.scad} scadut${n.scad===1?'a':'e'}</span>`:''}${n.pros?`<span class="chip pros">${n.pros} entro 30 giorni</span>`:''}${!n.scad&&!n.pros?`<span class="chip okc">${l.length} in regola</span>`:''}`}
function scPanel(o,col='operai',TL=SCT){const c=`data-c="${col}" data-id="${esc(o.id)}" data-sub="scad"`;const l=(o.scad||[]);
 const tOpts=v=>[['','— tipo —'],...TL.map(([a,m,g])=>[a,a+(g?` · ${g} giorni`:m?` · ${m%12?m+' mesi':m/12===1?'1 anno':m/12+' anni'}`:'')]),...(v&&!TL.some(x=>x[0]===v)?[[v,v]]:[])];
 return `<div class="scbox"><div class="scr lh"><span>Tipo</span><span>Fatto il</span><span>Scade il</span><span>Stato</span><span>Note</span><span></span></div>
 ${l.map(x=>{const cc=`${c} data-sid="${esc(x.id)}"`;const st=scStato(x.scade);return `<div class="scr">
 <label class="m"><span>Tipo</span>${selx(cc,'tipo',x.tipo,tOpts(x.tipo))}</label>
 <label class="m"><span>Fatto il</span>${inp(cc,'fatto',x.fatto,'date')}</label>
 <label class="m"><span>Scade il</span>${inp(cc,'scade',x.scade,'date')}</label>
 <div class="scst"><span class="chip ${st||'nd'}${st==='ok'||st==='vic'?' okc':''}">${scTxt(x.scade)}</span></div>
 <label class="m"><span>Note</span>${inp(cc,'note',x.note,'text',0,'es. ente, attestato n.')}</label>
 <button class="x" data-act="scDel" data-col="${col}" data-id="${esc(o.id)}" data-sid="${esc(x.id)}" aria-label="Togli scadenza">×</button></div>`}).join('')||`<p class="mute">${col==='operai'?'Nessuna scadenza: aggiungi visita medica, corsi e patentini.':'Nessun documento: aggiungi DURC, polizza e visura.'}</p>`}
 <div class="acts"><button class="btn sm" data-act="scAdd" data-col="${col}" data-id="${esc(o.id)}">+ Aggiungi ${col==='operai'?'scadenza':'documento'}</button><span class="mute">Scegli il tipo e la data in cui è stato fatto: la scadenza si calcola da sola (puoi correggerla).</span></div></div>`}
function scCard(){const r=scAll().filter(({x})=>ggA(x.scade)<=60);if(!L('operai').some(o=>(o.scad||[]).length)&&!r.length)return '';
 return `<section class="card"><div class="head"><h2>Scadenze dei prossimi 60 giorni</h2><span class="mute">${r.length?`${r.filter(({x})=>ggA(x.scade)<0).length} scadute`:''}</span></div>
 ${r.length?`<div class="scl">${r.map(({o,x})=>`<button class="scli ${scStato(x.scade)}" data-act="scOpen" data-id="${esc(o.id)}"><b>${esc(o.nome||'senza nome')}</b><span>${esc(x.tipo||'Scadenza')}</span><span>${fmtD(x.scade)}</span><span class="chip ${scStato(x.scade)}${scStato(x.scade)==='vic'?' okc':''}">${scTxt(x.scade)}</span></button>`).join('')}</div>`:'<p class="mute">Nessuna scadenza nei prossimi 60 giorni: tutto in regola.</p>'}</section>`}
const subTabs=v=>`<div class="subtabs" role="tablist"><a href="#dipendenti" role="tab" class="${v==='dipendenti'?'on':''}">Dipendenti</a><a href="#squadre" role="tab" class="${v==='squadre'?'on':''}">Squadre e programma</a></div>`;
const squadOf=id=>L('squadre').filter(s=>(s.membri||[]).includes(id));
function vDip(){
 const all=L('operai').sort(byName),sq=L('squadre').sort(byName);
 const att=all.filter(o=>o.attivo!==false),vis=dipF==='tutti'?all:att;
 const free=att.filter(o=>!squadOf(o.id).length);
 const conCosto=att.filter(o=>num(o.costo)>0),media=conCosto.length?conCosto.reduce((s,o)=>s+num(o.costo),0)/conCosto.length:0;
 const qOpts=v=>[['','— qualifica —'],...QUAL.map(q=>[q,q]),...(v&&!QUAL.includes(v)?[[v,v]]:[])];
 return `${subTabs('dipendenti')}<div class="head"><h1>Dipendenti</h1><button class="btn pri" data-act="newOp">+ Nuovo dipendente</button></div>
 <div class="kpis"><div><span>Dipendenti attivi</span><b>${att.length}</b><small>${all.length-att.length?`${all.length-att.length} non più attivi`:'tutto il personale in forza'}</small></div>
 <div><span>Non assegnati a una squadra</span><b class="${free.length?'neg':''}">${free.length}</b><small>${free.length?esc(free.slice(0,3).map(o=>o.nome||'senza nome').join(', '))+(free.length>3?'…':''):'tutti in una squadra'}</small></div>
 ${U()?`<div><span>Costo orario medio</span><b>${conCosto.length?E(media)+'/h':'—'}</b><small>${att.length-conCosto.length?`${att.length-conCosto.length} senza costo inserito`:'su tutti i dipendenti attivi'}</small></div>`:`<div><span>Squadre</span><b>${sq.length}</b><small><a href="#squadre">vai alle squadre</a></small></div>`}</div>
 ${scCard()}
 <div class="sortr"><input class="search" type="search" data-q placeholder="Cerca per nome o qualifica" aria-label="Cerca dipendenti"><select data-dipf aria-label="Mostra"><option value="attivi" ${dipF==='attivi'?'selected':''}>Solo attivi</option><option value="tutti" ${dipF==='tutti'?'selected':''}>Tutti, anche non più attivi</option></select></div>
 <section class="card"><div class="lr dp lh"><span>Nome e cognome</span><span>Qualifica</span><span>Telefono</span>${U()?'<span>Costo €/h</span>':''}<span>Squadra</span><span>Attivo</span><span></span></div>
 ${vis.map(o=>{const c=`data-c="operai" data-id="${esc(o.id)}"`;const mine=squadOf(o.id);return `<div class="lr dp${o.attivo===false?' off':''}" data-t="${esc(((o.nome||'')+' '+(o.qualifica||'')).toLowerCase())}">
 <label class="m"><span>Nome e cognome</span>${inp(c,'nome',o.nome,'text',0,'Nome e cognome')}</label>
 <label class="m"><span>Qualifica</span>${selx(c,'qualifica',o.qualifica,qOpts(o.qualifica))}</label>
 <label class="m"><span>Telefono</span>${inp(c,'tel',o.tel,'tel',0,'Telefono')}</label>
 ${U()?`<label class="m"><span>Costo €/h</span>${inp(c,'costo',o.costo,'number',1,'€/ora')}</label>`:''}
 <label class="m"><span>Squadra</span><select data-dsq="${esc(o.id)}" aria-label="Squadra"><option value="">— nessuna —</option>${sq.map(x=>`<option value="${esc(x.id)}" ${mine[0]&&mine[0].id===x.id?'selected':''}>${esc(x.nome)}</option>`).join('')}${mine.length>1?`<option disabled>(anche in: ${esc(mine.slice(1).map(x=>x.nome).join(', '))})</option>`:''}</select></label>
 <label class="m chkc"><span>Attivo</span><input type="checkbox" ${c} data-k="attivo" ${o.attivo!==false?'checked':''} aria-label="Attivo"></label>
 ${delBtn('operai',o.id)}<div class="dsc"><span class="mute">Scadenze:</span> ${scChips(o)} <button class="lnk" data-act="scOpen" data-id="${esc(o.id)}">${openSc===o.id?'chiudi':'gestisci'}</button></div></div>${openSc===o.id?scPanel(o):''}`}).join('')||'<p class="empty">Nessun dipendente: aggiungili con “Nuovo dipendente”.</p>'}</section>
 <p class="mute">Poi apri <a href="#squadre">Squadre e programma</a> per formare le squadre e mandarle nei cantieri. Chi non è più attivo resta in archivio ma non compare nelle squadre.</p>`;
}

/* ---------- cantieri ---------- */
function vCant(){
 const all=L('cantieri').sort((a,b)=>(a.stato==='chiuso')-(b.stato==='chiuso')||byName(a,b));
 const plan=L('plan');
 return `<div class="head"><h1>Cantieri</h1><button class="btn pri" data-act="newCant">+ Nuovo cantiere</button></div>
 <div class="grid">${all.map(k=>{const c=`data-c="cantieri" data-id="${esc(k.id)}"`;const pr=L('preventivi').filter(p=>p.cantiere===k.id);const acc=pr.filter(p=>p.stato==='accettato').reduce((s,p)=>s+tot(p).im,0);const pl=plan.filter(e=>e.cantiere===k.id&&C.squadre[e.squadra]);const man=pl.reduce((s,e)=>s+crewCost(e.squadra).eur,0);
 return `<section class="card" style="--c:${col(k)}"><div class="ttl"><span class="dot"></span>${inp(c,'nome',k.nome,'text',0,'Nome cantiere')}${delBtn('cantieri',k.id)}</div><div class="form" style="grid-template-columns:repeat(2,minmax(0,1fr))">
 ${fld('Indirizzo',inp(c,'indirizzo',k.indirizzo),'w')}${fld('Committente',inp(c,'cliente',k.cliente),'w')}
 ${fld('Inizio',inp(c,'inizio',k.inizio,'date'))}${fld('Fine prevista',inp(c,'fine',k.fine,'date'))}${fld('Stato',selx(c,'stato',k.stato,Object.entries(SCANT)),'w')}</div>
 <div class="stats"><div><span>Preventivi accettati</span><b>${E(acc)}</b></div><div><span>Preventivi collegati</span><b>${pr.map(p=>`<a href="#preventivo-${esc(p.id)}">${esc(p.numero)}</a>`).join(', ')||'—'}</b></div>${U()?`<div><span>Margine previsto (accettati)</span><b>${E(pr.filter(p=>p.stato==='accettato').reduce((s,p)=>s+tot(p).mg,0))}</b></div><div><span>Manodopera / ricavi</span><b>${acc?pct(man/acc*100):'—'}</b></div>`:''}<div><span>Giornate squadra programmate</span><b>${pl.length}</b></div>${U()?`<div><span>Manodopera programmata</span><b>${E(man)}</b></div>`:''}</div><div class="acts" style="margin-top:14px"><a class="btn" style="display:inline-flex;align-items:center;text-decoration:none" href="#conto-${esc(k.id)}">Contabilità e SAL</a></div></section>`}).join('')||'<p class="empty">Nessun cantiere. Creane uno per collegare preventivi e squadre.</p>'}</div>`;
}

/* ---------- SAL e contabilità ---------- */
const salList=pid=>L('sal').filter(s=>s.prev===pid).sort((a,b)=>num(a.numero)-num(b.numero));
const capOf=pid=>L('capitolati').find(c=>c.prev===pid);
function salCalc(s,d){const p=C.preventivi[s.prev];if(!p||(d||0)>50)return null;const t=tot(p),R=p.righe||[],av=s.avanz||{};
 const lav=R.reduce((a,r)=>a+num(av[r.id])*num(r.prezzo),0);const sc=lav*num(p.sconto)/100;const on=t.lav>0?t.on*lav/t.lav:0;const cum=lav-sc+on;
 const perc=t.im>0?cum/t.im:0;const rit=s.finale?0:cum*num(s.ritenuta)/100;const antT=t.im*num(s.anticipo)/100;const rec=s.finale?antT:Math.min(antT,antT*perc);
 const net=cum-rit-rec;const pr=salList(s.prev).filter(x=>num(x.numero)<num(s.numero)).pop();const pc=pr?salCalc(pr,(d||0)+1):null;const prevNet=pc?pc.net:0;
 const imp=net-prevNet,iv=imp*num(p.iva)/100;return{p,t,lav,sc,on,cum,perc,rit,antT,rec,net,prevNet,imp,iv,totale:imp+iv,prev:pr}}
function salRows(c,s){const p=c.p;return [['Lavori eseguiti a tutto oggi',E(c.lav)],c.sc?['Sconto '+nf.format(num(p.sconto))+'%','− '+E(c.sc)]:null,['Oneri della sicurezza (quota)',E(c.on)],['Totale lavori a tutto oggi ('+pct(c.perc*100)+')',E(c.cum)],
 s.finale?['Ritenuta di garanzia (svincolata)',E(0)]:c.rit?['Ritenuta di garanzia '+nf.format(num(s.ritenuta))+'%','− '+E(c.rit)]:null,c.rec?['Recupero anticipo','− '+E(c.rec)]:null,c.prevNet?['A dedurre SAL precedenti','− '+E(c.prevNet)]:null,
 ['Importo del presente SAL',E(c.imp),1],['IVA '+nf.format(num(p.iva))+'%',E(c.iv)],['Totale da fatturare',E(c.totale),1]].filter(Boolean)}
function salAside(s){const c=salCalc(s);if(!c)return '<p>Il preventivo di questo SAL non esiste più.</p>';const r=salRows(c,s);
 return `<dl>${r.slice(0,-3).map(([a,b])=>`<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="lab">Importo del SAL (imponibile)</div><span class="big">${E(c.imp)}</span>
 <dl style="margin-top:10px"><div><dt>IVA ${nf.format(num(c.p.iva))}%</dt><dd>${E(c.iv)}</dd></div><div><dt>Totale da fatturare</dt><dd>${E(c.totale)}</dd></div></dl>
 <div class="int"><div class="lab">Avanzamento del contratto</div><span class="mgbig">${pct(c.perc*100)}</span><div class="pb2" style="background:rgba(255,255,255,.2)"><em style="width:${Math.min(100,c.perc*100).toFixed(1)}%;background:#e8b04a"></em></div></div>`}
function contoCalc(k){const today=iso(new Date());const ps=L('preventivi').filter(p=>p.cantiere===k.id&&p.stato==='accettato').sort((a,b)=>String(a.numero).localeCompare(String(b.numero)));
 let contratto=0,costoPrev=0,maturato=0,antDa=0,antInc=0,salDa=0,salPag=0,salFatt=0,salScad=0;
 ps.forEach(p=>{const t=tot(p);contratto+=t.im;costoPrev+=t.cost;const sl=salList(p.id);if(sl.length){maturato+=salCalc(sl[sl.length-1]).cum}
  sl.forEach(s=>{const c=salCalc(s);salRate(s,c).forEach(r=>{if(r.ok)salPag+=r.imp;else{salDa+=r.imp;if(s.stato!=='emesso'&&r.scad&&r.scad<today)salScad+=r.imp}});if(s.stato!=='emesso')salFatt+=c.imp});
  const cap=capOf(p.id);const a=cap?t.im*num(cap.anticipo)/100:0;if(p.antInc)antInc+=a;else antDa+=a});
 const mov=L('movimenti').filter(m=>m.cantiere===k.id&&!m.sub);const cst=mov.filter(m=>m.tipo!=='incasso');const byT={};
 cst.forEach(m=>byT[m.tipo]=(byT[m.tipo]||0)+num(m.importo));
 const oreGg=new Set(mov.filter(m=>m.tipo==='manodopera'&&m.dip).flatMap(movDays));const pl=L('plan').filter(e=>e.cantiere===k.id&&e.data<=today&&C.squadre[e.squadra]&&!oreGg.has(e.data));const manoProg=k.noProg?0:pl.reduce((s,e)=>s+crewCost(e.squadra).eur,0);if(manoProg)byT.programma=manoProg;
 const SB=subCalcK(k.id);if(SB.mat)byT.subsal=SB.mat;const costi=Object.values(byT).reduce((a,b)=>a+b,0);const altriInc=mov.filter(m=>m.tipo==='incasso').reduce((s,m)=>s+num(m.importo),0);
 return{nsal:L('sal').filter(s=>ps.some(p=>p.id===s.prev)).length,ps,contratto,costoPrev,maturato,avz:contratto?maturato/contratto:0,salDa,salFatt,salPag,antDa,antInc,incassato:salPag+antInc+altriInc,daInc:salDa+antDa,salScad,costi,byT,debiti:cst.filter(m=>!m.pagato).reduce((s,m)=>s+num(m.importo),0)+SB.daPag,subScad:SB.scad,sb:SB,manoProg,giorn:pl.length,mg:maturato-costi,mgPrev:contratto-costoPrev,mov}}
function contoSum(k){const x=contoCalc(k);const cp=x.costoPrev?x.costi/x.costoPrev:0;const mx=Math.max(1,...Object.values(x.byT));
 return `${x.nsal&&x.costoPrev&&cp>x.avz+.1?`<div class="warnbox"><b>I costi corrono più dei lavori.</b> Hai speso il ${pct(cp*100)} dei costi previsti ma hai eseguito il ${pct(x.avz*100)} dei lavori: controlla sprechi, extra non contabilizzati o un SAL da aggiornare.</div>`:''}
 <div class="kpis k4"><div><span>Contratto</span><b>${E(x.contratto)}</b><small>${x.ps.length===1?'1 preventivo accettato':x.ps.length+' preventivi accettati'} · imponibile</small></div>
 <div><span>Lavori eseguiti</span><b>${E(x.maturato)}</b><small>${pct(x.avz*100)} del contratto, dall’ultimo SAL</small></div>
 <div><span>Incassato</span><b>${E(x.incassato)}</b><small>da incassare ${E(x.daInc)}${x.salScad?` · <span class="neg">scaduti ${E(x.salScad)}</span>`:''}</small></div>
 <div><span>Margine ad oggi</span><b class="${cls(x.mg)}">${E(x.mg)}</b><small>previsto a fine lavori ${E(x.mgPrev)}</small></div></div>
 <section class="card"><div class="head"><h2>Costi sostenuti</h2><b class="num">${E(x.costi)}</b></div>
 <div class="sum">${Object.entries(x.byT).sort((a,b)=>b[1]-a[1]).map(([t,v])=>`<div class="bar" style="--c:${TCOL[t]||'#868e96'}"><span><span class="dot"></span>${t==='subsal'?'Subappalti (lavori eseguiti dai SAL dei subappaltatori)':t==='programma'?`Manodopera da programma squadre (${x.giorn} ${x.giorn===1?'giornata':'giornate'}, stima)`:esc(TIPI[t]||t)}</span><b class="num">${E(v)}</b><i><em style="width:${(v/mx*100).toFixed(1)}%"></em></i></div>`).join('')||'<p class="empty">Nessun costo registrato.</p>'}</div>
 <div class="stats"><div><span>Costi previsti nei preventivi</span><b>${E(x.costoPrev)}</b></div><div><span>Speso sul previsto</span><b>${x.costoPrev?pct(cp*100):'—'}</b></div><div><span>Da pagare a fornitori e subappaltatori</span><b class="${x.debiti?'neg':''}">${E(x.debiti)}</b>${x.subScad?`<small class="neg" style="display:block">rate di subappalto scadute ${E(x.subScad)}</small>`:''}</div><div><span>Cassa del cantiere (incassi − costi pagati)</span><b>${E(x.incassato-(x.costi-x.debiti))}</b></div></div></section>`}
/* ---------- ore dei dipendenti sul cantiere ---------- */
let oreK=null,oreD='',oreSel={},oreM='giorno',oreA='',oreFer=true;
// giorni coperti: un giorno solo, oppure un periodo (di base solo lunedì-venerdì)
function dayRange(da,a,fer){const out=[];if(!da)return out;if(!a||a<da)return [da];let [y,m,g]=da.split('-').map(Number);let d=new Date(y,m-1,g);for(let i=0;i<400;i++){const x=iso(d);if(x>a)break;const w=d.getDay();if(!fer||(w!==0&&w!==6))out.push(x);d.setDate(d.getDate()+1)}return out}
const oreDays=()=>oreM==='periodo'?dayRange(oreD,oreA,oreFer):(oreD?[oreD]:[]);
const movDays=m=>m.al?dayRange(m.data,m.al,m.fer!==false):[m.data];
const dipName=o=>o?(o.nome||'senza nome'):'';
function dipOpts(cur){const a=L('operai').filter(o=>o.attivo!==false||o.id===cur).sort(byName);return [['','— scegli —'],...a.map(o=>[o.id,dipName(o)+(num(o.costo)>0?'':' (costo mancante)')])]}
function oreOpen(k){oreK=k.id;oreD=iso(new Date());oreA=oreD;oreSel={};oreFromPlan(k)}
function oreFromPlan(k){const ds=new Set(oreDays());L('plan').filter(e=>e.cantiere===k.id&&ds.has(e.data)).forEach(e=>{const s=C.squadre[e.squadra];(s&&s.membri||[]).forEach(id=>{const o=C.operai[id];if(o&&o.attivo!==false&&!(id in oreSel))oreSel[id]=8})})}
function oreTot(){const n=oreDays().length;return Object.entries(oreSel).reduce((a,[id,h])=>{const o=C.operai[id];a.h+=num(h)*n;a.e+=num(h)*n*num(o&&o.costo);return a},{h:0,e:0})}
function oreTotTxt(){const t=oreTot(),n=Object.keys(oreSel).length;const g=oreDays().length;return n?`${n} ${n===1?'dipendente':'dipendenti'}${oreM==='periodo'?` × ${g} ${g===1?'giorno':'giorni'}`:''} · ${nf.format(t.h)} ore · <b>${E(t.e)}</b>`:'Nessun dipendente scelto'}
function oreHtml(k){const a=L('operai').filter(o=>o.attivo!==false).sort(byName),sq=L('squadre').sort(byName);const ds=new Set(oreDays()),g=ds.size;const reg=new Set(L('movimenti').filter(m=>m.cantiere===k.id&&!m.sub&&m.tipo==='manodopera'&&m.dip&&movDays(m).some(d=>ds.has(d))).map(m=>m.dip));
 return `<div class="orebox"><div class="oreh"><div class="subtabs" role="tablist" style="margin:0"><a href="#" role="tab" data-act="oreMode" data-m="giorno" class="${oreM==='giorno'?'on':''}">Un giorno</a><a href="#" role="tab" data-act="oreMode" data-m="periodo" class="${oreM==='periodo'?'on':''}">Periodo</a></div>
 <label class="f"><span>${oreM==='periodo'?'Dal':'Giorno'}</span><input type="date" data-od value="${esc(oreD)}"></label>
 ${oreM==='periodo'?`<label class="f"><span>Al</span><input type="date" data-oa value="${esc(oreA)}"></label><label class="cbl"><input class="cb" type="checkbox" data-ofer ${oreFer?'checked':''}> Solo da lunedì a venerdì</label><span class="mute">${g} ${g===1?'giorno lavorativo':'giorni lavorativi'}</span>`:''}
 ${sq.length?`<div class="oresq"><span class="mute">Aggiungi tutta una squadra:</span> ${sq.map(s=>`<button class="btn sm" data-act="oreSq" data-id="${esc(s.id)}">${esc(s.nome)}</button>`).join(' ')}</div>`:''}</div>
 <div class="orel">${a.map(o=>{const on=o.id in oreSel;return `<div class="orer${on?' on':''}"><label class="cbl"><input class="cb" type="checkbox" data-oc="${esc(o.id)}" ${on?'checked':''}> <span><b>${esc(dipName(o))}</b><small class="mute"> ${esc(o.qualifica||'')}${num(o.costo)>0?' · '+E(o.costo)+'/h':' · <span class="neg">costo orario mancante</span>'}${reg.has(o.id)?` · <span class="neg">ore già registrate ${oreM==='periodo'?'in questo periodo':'in questo giorno'}</span>`:''}</small></span></label>
 <label class="m oreh2"><span>${oreM==='periodo'?'Ore al giorno':'Ore'}</span><input type="text" inputmode="decimal" data-oo="${esc(o.id)}" value="${on?esc(String(oreSel[o.id]).replace('.',',')):''}" placeholder="8" ${on?'':'disabled'}></label></div>`}).join('')||'<p class="empty">Nessun dipendente attivo: aggiungili in Dipendenti e squadre.</p>'}</div>
 <div class="oref"><span id="oretot">${oreTotTxt()}</span><div class="acts"><button class="btn" data-act="oreClose">Annulla</button><button class="btn pri" data-act="oreSave" data-id="${esc(k.id)}">Registra le ore</button></div></div></div>`}
/* ---------- subappalti: contratti con i subappaltatori e loro SAL (da pagare) ---------- */
// stanno nella raccolta "movimenti" (solo ufficio) con sub:'contratto' oppure sub:'sal'
const subCon=kid=>L('movimenti').filter(m=>m.sub==='contratto'&&m.cantiere===kid).sort((a,b)=>String(a.creato||a.id).localeCompare(String(b.creato||b.id)));
const subSals=cid=>L('movimenti').filter(m=>m.sub==='sal'&&m.contratto===cid).sort((a,b)=>num(a.numero)-num(b.numero));
function subSalCalc(s){const c=C.movimenti[s.contratto];if(!c)return null;const l=subSals(c.id);const i=l.findIndex(x=>x.id===s.id);const pr=i>0?l[i-1]:null;
 const lav=num(s.cum),rit=s.finale?0:r2(lav*num(c.ritenuta)/100),net=r2(lav-rit),prevNet=pr?subSalCalc(pr).net:0,imp=r2(net-prevNet),iv=c.rc===false?r2(imp*num(c.iva||22)/100):0;
 return{c,lav,rit,net,prevNet,imp,iv,totale:r2(imp+iv),perc:num(c.importo)?lav/num(c.importo):0}}
function subRate(s,k){k=k||subSalCalc(s);const t=PAG[k.c.pagamento]||PAG.vista;const base=s.dataFatt||s.data;const inc=Array.isArray(s.inc)?s.inc:[];
 return t.r.map(([q,g],i)=>({i,q,g,scad:addGg(base,g),imp:r2(k.imp*q),tot:r2(k.totale*q),ok:!!inc[i]}))}
function subCalcK(kid){const t=iso(new Date());let mat=0,daPag=0,scad=0,pag=0,con=0;subCon(kid).forEach(c=>{con+=num(c.importo);const l=subSals(c.id);if(l.length)mat+=num(l[l.length-1].cum);
 l.forEach(s=>subRate(s).forEach(r=>{if(r.ok)pag+=r.imp;else{daPag+=r.imp;if(r.scad<t)scad+=r.imp}}))});return{mat,daPag,scad,pag,con}}
let openDt=null;
const dittaKey=n=>String(n||'').toLowerCase().replace(/[^a-z0-9]+/g,'');
// documenti della ditta: un documento "sub:'ditta'" per subappaltatore, legato al nome
function ditta(n,crea){const k=dittaKey(n);if(!k)return null;let o=L('movimenti').find(m=>m.sub==='ditta'&&m.key===k);if(!o&&crea){const id='ditta-'+k.slice(0,40);o=C.movimenti[id]={id,sub:'ditta',key:k,nome:String(n).trim(),scad:[]};save('movimenti',id)}return o}
function dittaAlert(o){const l=(o&&o.scad||[]).filter(x=>x.scade);const scad=l.filter(x=>ggA(x.scade)<0),pros=l.filter(x=>{const g=ggA(x.scade);return g>=0&&g<=30});const durc=l.filter(x=>x.tipo==='DURC').sort((a,b)=>b.scade.localeCompare(a.scade))[0];return{scad,pros,durc,durcOk:!!durc&&ggA(durc.scade)>=0}}
function dittaBox(c){if(!String(c.fornitore||'').trim())return '';const o=ditta(c.fornitore);const a=dittaAlert(o);const open=o&&openDt===o.id;
 return `<div class="dsc dt"><span class="mute">Documenti ditta:</span> ${!a.durc?'<span class="chip scad">DURC non inserito</span>':a.durcOk?`<span class="chip ${ggA(a.durc.scade)<=30?'pros':'okc'}">DURC valido fino al ${fmtD(a.durc.scade)}</span>`:`<span class="chip scad">DURC scaduto il ${fmtD(a.durc.scade)}: non pagare</span>`}
 ${a.scad.filter(x=>x.tipo!=='DURC').map(x=>`<span class="chip scad">${esc(x.tipo)} scaduto</span>`).join('')}${a.pros.filter(x=>x.tipo!=='DURC').map(x=>`<span class="chip pros">${esc(x.tipo)} ${scTxt(x.scade)}</span>`).join('')}
 <button class="lnk" data-act="dittaDoc" data-n="${esc(c.fornitore)}">${open?'chiudi':'gestisci'}</button></div>${open?scPanel(o,'movimenti',SCD):''}`}
function dittaAll(){return L('movimenti').filter(m=>m.sub==='ditta').flatMap(o=>(o.scad||[]).filter(x=>x.scade).map(x=>({o,x}))).filter(({o,x})=>ggA(x.scade)<=30&&L('movimenti').some(c=>c.sub==='contratto'&&dittaKey(c.fornitore)===o.key)).sort((a,b)=>a.x.scade.localeCompare(b.x.scade))}
const subCalcTxt=z=>`Lavori ${E(z.lav)}${z.rit?` − ritenuta ${E(z.rit)}`:''}${z.prevNet?` − SAL precedenti ${E(z.prevNet)}`:''} = <b>da pagare ${E(z.imp)}</b>${z.iv?` + IVA ${E(z.iv)} = ${E(z.totale)}`:''}`;
function subLive(s){const z=subSalCalc(s);const e=document.getElementById('subcalc-'+s.id);if(e&&z)e.innerHTML=subCalcTxt(z);const k=C.cantieri[s.cantiere];const cs=$('#csum');if(cs&&k)cs.innerHTML=contoSum(k)}
function subSection(k){const cs=subCon(k.id);const T=subCalcK(k.id);const forn=[...new Set([...L('prezzi').map(p=>p.fornitore),...L('movimenti').map(m=>m.fornitore)].filter(Boolean))].sort();
 return `<section class="card" id="subs"><div class="head"><div><h2>Subappalti</h2>${cs.length?`<p class="mute">Contratti ${E(T.con)} · eseguito ${E(T.mat)} · pagato ${E(T.pag)} · da pagare <b class="${T.daPag?'neg':''}">${E(T.daPag)}</b>${T.scad?` · <span class="neg">scaduto ${E(T.scad)}</span>`:''}</p>`:''}</div><button class="btn" data-act="subNew" data-id="${esc(k.id)}">+ Contratto di subappalto</button></div>
 <datalist id="dl-forn">${forn.map(f=>`<option value="${esc(f)}">`).join('')}</datalist>
 ${cs.map(c=>{const cc=`data-c="movimenti" data-id="${esc(c.id)}"`;const l=subSals(c.id);const last=l[l.length-1];const perc=last&&num(c.importo)?num(last.cum)/num(c.importo):0;
 return `<div class="subc"><div class="subf">
 <label class="f"><span>Subappaltatore</span><input ${cc} data-k="fornitore" list="dl-forn" value="${esc(c.fornitore||'')}" placeholder="Ragione sociale"></label>
 <label class="f w2"><span>Lavori affidati</span>${inp(cc,'desc',c.desc,'text',0,'es. rifacimento copertura')}</label>
 <label class="f"><span>Importo contratto €</span>${inp(cc,'importo',c.importo,'number',1)}</label>
 <label class="f"><span>Rif. loro preventivo</span>${inp(cc,'doc',c.doc,'text',0,'n. e data')}</label>
 <label class="f"><span>Ritenuta di garanzia %</span>${inp(cc,'ritenuta',c.ritenuta,'number',1)}</label>
 <label class="f w2"><span>Pagamento</span>${selx(cc,'pagamento',c.pagamento||'vista',Object.entries(PAG).map(([a,b])=>[a,b.l]))}</label>
 <label class="cbl"><input class="cb" type="checkbox" ${cc} data-k="rc" ${c.rc!==false?'checked':''}> Inversione contabile (senza IVA)</label>
 ${delBtn('movimenti',c.id)}</div>
 ${dittaBox(c)}
 <div class="subp"><span>Eseguito ${pct(perc*100)}${last?` · ${E(last.cum)} a tutto il ${fmtD(last.data)}`:''}</span><div class="pb2"><em style="width:${Math.min(100,perc*100).toFixed(1)}%"></em></div></div>
 ${l.map(s=>{const sc=`data-c="movimenti" data-id="${esc(s.id)}"`;const z=subSalCalc(s);const rr=subRate(s,z);const t=iso(new Date());
 return `<div class="subs"><div class="subsh"><b>SAL n. ${esc(s.numero)}${s.finale?' · conto finale':''}</b>
 <label class="m"><span>Lavori a tutto il</span>${inp(sc,'data',s.data,'date')}</label>
 <label class="m"><span>Eseguito a tutto oggi %</span><input type="text" inputmode="decimal" data-subpct="${esc(s.id)}" value="${num(c.importo)?esc(nf.format(r2(num(s.cum)/num(c.importo)*100))):''}" placeholder="%"></label>
 <label class="m"><span>oppure in €</span>${inp(sc,'cum',s.cum,'number',1)}</label>
 <label class="m"><span>Data fattura</span>${inp(sc,'dataFatt',s.dataFatt,'date')}</label>
 <label class="m"><span>N. fattura</span>${inp(sc,'nFatt',s.nFatt,'text',0,'n.')}</label>
 <label class="cbl"><input class="cb" type="checkbox" ${sc} data-k="finale" ${s.finale?'checked':''}> Conto finale</label>${delBtn('movimenti',s.id)}</div>
 <div class="subcalc" id="subcalc-${esc(s.id)}">${subCalcTxt(z)}</div>
 ${rr.map(r=>{const late=!r.ok&&r.scad<t;return `<label class="rata${r.ok?' ok':late?' late':''}"><input class="cb" type="checkbox" data-subrata="${esc(s.id)}" data-i="${r.i}" ${r.ok?'checked':''}><span><b>${esc(rataL(r))}</b><small>scade il ${fmtD(r.scad)}${r.ok?' · pagata':late?' · scaduta':''}${s.dataFatt?'':' · manca la data fattura'}</small></span><span class="num"><b>${E(r.tot)}</b>${z.iv?`<small>${E(r.imp)} + IVA</small>`:''}</span></label>`}).join('')}</div>`}).join('')}
 <button class="btn sm" data-act="subSal" data-id="${esc(c.id)}">+ SAL del subappaltatore</button></div>`}).join('')||'<p class="empty">Nessun subappalto su questo cantiere. Aggiungi il contratto con l’importo del loro preventivo, poi i loro SAL man mano.</p>'}
 <p class="sample">Per ogni SAL scrivi i lavori eseguiti a tutto oggi (in % o in €): l’app toglie la ritenuta e i SAL precedenti e calcola le rate da pagare con le scadenze.</p></section>`}
function vCont(){
 if(sel&&kind==='sal')return C.sal[sel]?edSal(C.sal[sel]):'<p class="empty">SAL non trovato. <a href="#contabilita">Torna alla contabilità</a></p>';
 if(sel)return C.cantieri[sel]?vConto(C.cantieri[sel]):'<p class="empty">Cantiere non trovato. <a href="#contabilita">Torna alla contabilità</a></p>';
 const ks=L('cantieri').sort((a,b)=>(a.stato==='chiuso')-(b.stato==='chiuso')||byName(a,b));const rows=ks.map(k=>[k,contoCalc(k)]);const S=f=>rows.reduce((s,[,x])=>s+f(x),0);
 if(!U())return `<div class="head"><h1>SAL dei cantieri</h1></div>
 <section class="card"><div class="scroll"><table class="tbl" style="min-width:0"><thead><tr><th>Cantiere</th><th class="n">Contratto</th><th>Avanzamento</th></tr></thead><tbody>
 ${rows.map(([k,x])=>`<tr><td><a href="#conto-${esc(k.id)}">${esc(k.nome)}</a></td><td class="n">${E(x.contratto)}</td><td style="min-width:130px">${pct(x.avz*100)}<div class="pb2"><em style="width:${Math.min(100,x.avz*100).toFixed(1)}%"></em></div></td></tr>`).join('')||'<tr><td colspan="3" class="empty">Nessun cantiere.</td></tr>'}</tbody></table></div></section>`;
 return `<div class="head"><h1>Contabilità e SAL</h1></div>
 <div class="kpis k4"><div><span>Lavori eseguiti</span><b>${E(S(x=>x.maturato))}</b><small>su ${E(S(x=>x.contratto))} di contratti</small></div>
 <div><span>Da incassare</span><b>${E(S(x=>x.daInc))}</b><small>${S(x=>x.salScad)?`<span class="neg">di cui scaduti ${E(S(x=>x.salScad))}</span>`:'SAL non pagati e anticipi'}</small></div>
 <div><span>Da pagare ai fornitori</span><b>${E(S(x=>x.debiti))}</b><small>costi registrati non pagati</small></div>
 <div><span>Margine ad oggi</span><b class="${cls(S(x=>x.mg))}">${E(S(x=>x.mg))}</b><small>lavori eseguiti − costi sostenuti</small></div></div>
 ${(()=>{const d=dittaAll();return d.length?`<section class="card"><div class="head"><h2>Documenti dei subappaltatori</h2><span class="mute">scaduti o in scadenza entro 30 giorni</span></div><div class="scl">${d.map(({o,x})=>`<div class="scli ${scStato(x.scade)}"><b>${esc(o.nome)}</b><span>${esc(x.tipo)}</span><span>${fmtD(x.scade)}</span><span class="chip ${scStato(x.scade)}">${scTxt(x.scade)}</span></div>`).join('')}</div></section>`:''})()}
 <section class="card"><div class="scroll"><table class="tbl"><thead><tr><th>Cantiere</th><th class="n">Contratto</th><th>Avanzamento</th><th class="n">Incassato</th><th class="n">Da incassare</th><th class="n">Costi</th><th class="n">Margine ad oggi</th></tr></thead><tbody>
 ${rows.map(([k,x])=>`<tr><td><a href="#conto-${esc(k.id)}">${esc(k.nome)}</a><br><span class="chip ${esc(k.stato)}">${esc(SCANT[k.stato]||k.stato)}</span></td><td class="n">${E(x.contratto)}</td><td style="min-width:130px">${pct(x.avz*100)}<div class="pb2"><em style="width:${Math.min(100,x.avz*100).toFixed(1)}%"></em></div></td><td class="n">${E(x.incassato)}</td><td class="n">${E(x.daInc)}</td><td class="n">${E(x.costi)}</td><td class="n ${cls(x.mg)}"><b>${E(x.mg)}</b></td></tr>`).join('')||'<tr><td colspan="7" class="empty">Nessun cantiere. Creane uno nella sezione Cantieri.</td></tr>'}</tbody></table></div></section>
 <p class="sample">Importi IVA esclusa. I lavori eseguiti vengono dall’ultimo SAL di ogni preventivo accettato collegato al cantiere.</p>`}
function vConto(k){const x=contoCalc(k);const kc=`data-c="cantieri" data-id="${esc(k.id)}"`;
 const mv=x.mov.filter(m=>mvf==='tutti'||(mvf==='costi'?m.tipo!=='incasso':mvf==='dapagare'?m.tipo!=='incasso'&&!m.pagato:m.tipo===mvf)).sort((a,b)=>String(b.data).localeCompare(String(a.data)));
 return `<a class="back" href="#contabilita">← Contabilità</a>
 <div class="head"><h1>${esc(k.nome)}</h1><span class="chip ${esc(k.stato)}">${esc(SCANT[k.stato]||k.stato)}</span></div>
 ${U()?`<div id="csum">${contoSum(k)}</div>`:''}
 <section class="card"><div class="head"><h2>Stati di avanzamento lavori</h2></div>
 ${x.ps.map(p=>{const t=tot(p),sl=salList(p.id),cap=capOf(p.id),last=sl[sl.length-1],lc=last?salCalc(last):null,a=cap?t.im*num(cap.anticipo)/100:0;
 return `<div class="ctr"><div><b>Preventivo ${esc(p.numero)} · ${esc(p.oggetto||p.cliente||'')}</b><span class="mute" style="display:block">Contratto ${E(t.im)} · eseguito ${pct((lc?lc.perc:0)*100)}</span><div class="pb2"><em style="width:${Math.min(100,(lc?lc.perc:0)*100).toFixed(1)}%"></em></div></div>
 <button class="btn pri" data-act="newSal" data-id="${esc(p.id)}">+ Nuovo SAL</button>
 <div style="grid-column:1/-1">${a?`<label class="cbl"><input class="cb" type="checkbox" data-c="preventivi" data-id="${esc(p.id)}" data-k="antInc" ${p.antInc?'checked':''}> Anticipo del ${nf.format(num(cap.anticipo))}% da capitolato: ${E(a)} · ${p.antInc?'incassato':'da incassare'}</label>`:''}
 ${sl.map(s=>{const c=salCalc(s);return `<a class="salr" href="#sal-${esc(s.id)}"><div><b>SAL n. ${esc(s.numero)}${s.finale?' · conto finale':''}</b><span> · ${fmtD(s.data)} · a tutto oggi ${E(c.cum)}</span></div><div class="r" style="text-align:right"><b class="num">${E(c.imp)}</b><br><span class="chip ${esc(s.stato)}">${esc(SSAL[s.stato]||s.stato)}</span>${(()=>{const rr=salRate(s,c);const n=rr.filter(r=>r.ok).length;return rr.length>1&&n&&n<rr.length?`<small class="mute" style="display:block">${n} di ${rr.length} rate incassate</small>`:''})()}</div></a>`}).join('')||'<p class="mute" style="margin-top:6px">Nessun SAL emesso per questo preventivo.</p>'}</div></div>`}).join('')||'<p class="empty">Nessun preventivo accettato per questo cantiere. Nel preventivo scegli questo cantiere in “Cantiere collegato” e metti lo stato su Accettato.</p>'}</section>
 ${U()?subSection(k):''}
 ${U()?`<section class="card"><div class="head"><h2>Costi e incassi</h2><div class="acts"><button class="btn" data-act="newMov" data-id="${esc(k.id)}" data-t="incasso">+ Incasso</button><button class="btn" data-act="oreOpen" data-id="${esc(k.id)}">+ Ore dipendenti</button><button class="btn pri" data-act="newMov" data-id="${esc(k.id)}" data-t="materiali">+ Costo</button></div></div>
 ${oreK===k.id?oreHtml(k):''}<div class="sortr"><select data-mvf aria-label="Filtra movimenti">${[['tutti','Tutti i movimenti'],['costi','Solo costi'],['dapagare','Costi da pagare'],...Object.entries(TIPI)].map(([a,b])=>`<option value="${a}" ${mvf===a?'selected':''}>${b}</option>`).join('')}</select>
 <label class="cbl"><input class="cb" type="checkbox" ${kc} data-k="noProg" ${k.noProg?'checked':''}> Non contare la manodopera dal programma squadre</label></div>
 <div class="lr mv lh"><span>Data</span><span>Tipo</span><span>Descrizione</span><span>Fornitore / dipendente</span><span>N. doc. / ore</span><span style="text-align:right">Importo €</span><span>Pagato</span><span></span></div>
 ${mv.map(m=>{const c=`data-c="movimenti" data-id="${esc(m.id)}"`;const ml=(l,h)=>`<label class="m"><span>${l}</span>${h}</label>`;return `<div class="lr mv">${ml('Data',inp(c,'data',m.data,'date'))}${ml('Tipo',selx(c,'tipo',m.tipo,Object.entries(TIPI)))}${ml('Descrizione',inp(c,'desc',m.desc,'text',0,'Descrizione'))}${m.tipo==='manodopera'?ml('Dipendente',selx(c,'dip',m.dip,dipOpts(m.dip)))+ml('Ore',inp(c,'ore',m.ore,'number',1)):ml('Fornitore / cliente',inp(c,'fornitore',m.fornitore))+ml('N. documento',inp(c,'doc',m.doc,'text',0,'Fattura n.'))}${ml('Importo €',inp(c,'importo',m.importo,'number',1))}<label class="cbl"><input class="cb" type="checkbox" ${c} data-k="pagato" ${m.pagato?'checked':''} aria-label="Pagato"><span class="mute">${m.tipo==='incasso'?'incassato':'pagato'}</span></label>${delBtn('movimenti',m.id)}</div>`}).join('')||'<p class="empty">Nessun movimento. Registra fatture di fornitori, noli, subappalti e incassi.</p>'}
 <p class="sample">Importi IVA esclusa. La manodopera dal programma è una stima (giornate passate × componenti della squadra × 8 ore × costo orario) e non conta i giorni in cui avete registrato le ore dei dipendenti.</p></section>`:''}`}
function edSal(s){const c=salCalc(s);const sc=`data-c="sal" data-id="${esc(s.id)}"`;const k=C.cantieri[s.cantiere];
 if(!c)return `<a class="back" href="#contabilita">← Contabilità</a><p class="empty">Il preventivo di questo SAL è stato eliminato.</p>${delBtn('sal',s.id,'Elimina SAL')}`;
 const p=c.p,pa=c.prev?c.prev.avanz||{}:{},av=s.avanz||{};
 return `<a class="back" href="#conto-${esc(s.cantiere)}">← ${esc(k?k.nome:'Cantiere')}</a>
 <div class="head"><h1>SAL n. ${esc(s.numero)}</h1><div class="acts">${dl?`<button class="btn pri" data-act="dlSal" data-id="${esc(s.id)}">Apri documento</button>`:''}<button class="btn" data-act="copySal" data-id="${esc(s.id)}">Copia testo</button>${delBtn('sal',s.id,'Elimina')}</div></div>
 <p class="mute" style="margin:-6px 0 14px">Preventivo ${esc(p.numero)} · ${esc(p.cliente||'')} · ${esc(p.oggetto||'')}</p>
 <div class="split"><section class="card form">
 ${fld('Numero',inp(sc,'numero',s.numero,'number',1))}${fld('Lavori a tutto il',inp(sc,'data',s.data,'date'))}${fld('Stato',selx(sc,'stato',s.stato,Object.entries(SSAL)))}
 ${fld('Pagamento',selx(sc,'pagamento',s.pagamento||'vista',Object.entries(PAG).map(([a,b])=>[a,b.l])))}${fld('Data fattura',inp(sc,'dataFatt',s.dataFatt,'date'))}${fld('N. fattura',inp(sc,'nFatt',s.nFatt,'text',0,'es. 45/2026'))}
 ${fld('Ritenuta di garanzia %',inp(sc,'ritenuta',s.ritenuta,'number',1))}${fld('Anticipo da recuperare %',inp(sc,'anticipo',s.anticipo,'number',1))}
 <label class="cbl" style="grid-column:1/-1"><input class="cb" type="checkbox" ${sc} data-k="finale" ${s.finale?'checked':''}> Conto finale: svincola la ritenuta di garanzia e chiude il recupero dell’anticipo</label>
 ${fld('Note',`<textarea ${sc} data-k="note" rows="3">${esc(s.note)}</textarea>`,'w')}</section><aside class="tot" id="tot">${salAside(s)}</aside></div>
 <section class="card" id="rate">${rateHtml(s)}</section>
 <section class="card"><div class="head"><div><h2>Libretto delle misure</h2><p class="mute">Per ogni voce scrivi la quantità eseguita a tutto oggi, compresa quella dei SAL precedenti.</p></div>
 <div class="add" style="margin:0"><input id="salpct" type="text" inputmode="decimal" placeholder="%" style="width:90px" aria-label="Percentuale"><button class="btn" data-act="salPct" data-id="${esc(s.id)}">Porta tutte le voci a questa %</button></div></div>
 <div class="sr lh"><span>Voce</span><span>U.M.</span><span class="num">Contratto</span><span class="num">Precedente</span><span class="num">A tutto oggi</span><span class="num">Importo a oggi</span></div>
 ${(p.righe||[]).map(r=>{const q=num(av[r.id]),qc=num(r.qta);return `<div class="sr"><span><b>${esc(r.desc||'(senza descrizione)')}</b><small>${E(r.prezzo)} / ${esc(r.um)}</small></span><label class="m"><span>U.M.</span>${esc(r.um)}</label><label class="m num"><span>Contratto</span>${nf.format(qc)}</label><label class="m num"><span>Precedente</span>${nf.format(num(pa[r.id]))}</label>
 <label class="m"><span>A tutto oggi</span><input type="text" inputmode="decimal" autocomplete="off" data-av="${esc(r.id)}" data-sal="${esc(s.id)}" value="${q?esc(String(q).replace('.',',')):''}" placeholder="0" aria-label="Quantità a tutto oggi ${esc(r.desc)}"></label>
 <span class="num"><b id="sa-${esc(r.id)}">${E(q*num(r.prezzo))}</b><small id="sp-${esc(r.id)}">${qc?pct(q/qc*100)+' eseguito':'—'}</small></span></div>`}).join('')||'<p class="empty">Il preventivo non ha voci.</p>'}</section>`}
function rateHtml(s){const c=salCalc(s);if(!c)return '';const rr=salRate(s,c);const t=today0();
 return `<div class="head"><div><h2>Incassi</h2><p class="mute">${esc((PAG[s.pagamento]||PAG.vista).l)} · ${s.dataFatt?'fattura del '+fmtD(s.dataFatt):'<span class="neg">inserisci la data fattura</span> (per ora le scadenze partono dalla data del SAL)'}</p></div></div>
 ${rr.map(r=>{const late=!r.ok&&s.stato!=='emesso'&&r.scad<t;return `<label class="rata${r.ok?' ok':late?' late':''}"><input class="cb" type="checkbox" data-rata="${esc(s.id)}" data-i="${r.i}" ${r.ok?'checked':''}><span><b>${esc(rataL(r))}</b><small>scade il ${fmtD(r.scad)}${r.ok?' · incassata':late?' · scaduta':''}</small></span><span class="num"><b>${E(r.tot)}</b><small>${E(r.imp)} + IVA</small></span></label>`}).join('')}`}
const today0=()=>iso(new Date());
function salUpd(s,rid){const p=C.preventivi[s.prev];if(!p)return;const r=(p.righe||[]).find(x=>x.id===rid);if(r){const q=num((s.avanz||{})[rid]);const a=document.getElementById('sa-'+rid);if(a)a.textContent=E(q*num(r.prezzo));const b=document.getElementById('sp-'+rid);if(b)b.textContent=num(r.qta)?pct(q/num(r.qta)*100):'—'}const t=$('#tot');if(t)t.innerHTML=salAside(s)}
function salDoc(s){const c=salCalc(s),p=c.p,pa=c.prev?c.prev.avanz||{}:{},av=s.avanz||{};
 return docShell('SAL n. '+s.numero,`<div class="hd">${impBlock()}<div style="text-align:right">Committente<br><b>${esc(p.cliente)}</b><br>${esc(p.indirizzo)}</div></div>
 <h1>Stato di avanzamento lavori n. ${esc(s.numero)}${s.finale?' – conto finale':''}</h1><p>Lavori eseguiti a tutto il ${fmtD(s.data)}<br>Oggetto: <b>${esc(p.oggetto)}</b><br>Contratto: preventivo n. ${esc(p.numero)} del ${fmtD(p.data)}, importo ${E(c.t.im)} oltre IVA</p>
 <h2>Libretto delle misure</h2><table><thead><tr><th>N.</th><th>Descrizione</th><th>U.M.</th><th class="n">Contratto</th><th class="n">Precedente</th><th class="n">Attuale</th><th class="n">A tutto oggi</th><th class="n">Prezzo</th><th class="n">Importo</th></tr></thead><tbody>
 ${(p.righe||[]).map((r,i)=>{const q=num(av[r.id]),q0=num(pa[r.id]);return `<tr><td>${i+1}</td><td>${esc(r.desc)}</td><td>${esc(r.um)}</td><td class="n">${nf.format(num(r.qta))}</td><td class="n">${nf.format(q0)}</td><td class="n">${nf.format(q-q0)}</td><td class="n">${nf.format(q)}</td><td class="n">${E(r.prezzo)}</td><td class="n">${E(q*num(r.prezzo))}</td></tr>`}).join('')}</tbody></table>
 <h2>Certificato di pagamento</h2><table class="t" style="width:70%;margin-left:30%">${salRows(c,s).map(([a,b,g])=>`<tr${g?' class="g"':''}><td>${a}</td><td class="n">${b}</td></tr>`).join('')}</table>
 <p style="margin-top:10px">Pagamento: ${esc((PAG[s.pagamento]||PAG.vista).l.toLowerCase())}${salRate(s,c).length>1?' ('+salRate(s,c).map(r=>E(r.tot)+' '+(r.g?'a '+r.g+' giorni':'vista fattura')).join(', ')+')':''}.</p>
 ${s.note?`<h2>Note</h2><p>${esc(s.note).replace(/\n/g,'<br>')}</p>`:''}<div class="firme"><div>L’impresa</div><div>Il Direttore dei lavori</div><div>Il Committente</div></div>`)}
function salText(s){const c=salCalc(s),p=c.p,av=s.avanz||{};return `STATO DI AVANZAMENTO LAVORI N. ${s.numero}${s.finale?' – CONTO FINALE':''}\nLavori a tutto il ${fmtD(s.data)}\n${imp().nome||''}\nCommittente: ${p.cliente||''}\nOggetto: ${p.oggetto||''}\nContratto: preventivo n. ${p.numero}\n\n`+(p.righe||[]).filter(r=>num(av[r.id])).map((r,i)=>`${i+1}. ${r.desc} — ${nf.format(num(av[r.id]))} di ${nf.format(num(r.qta))} ${r.um} × ${E(r.prezzo)} = ${E(num(av[r.id])*num(r.prezzo))}`).join('\n')+'\n\n'+salRows(c,s).map(([a,b])=>a+': '+b).join('\n')}

/* ---------- magazzino ---------- */
function magSum(){const all=L('magazzino');const val=all.reduce((s,v)=>s+num(v.qta)*num(v.val),0);const low=all.filter(v=>num(v.min)>0&&num(v.qta)<num(v.min)).length;const out=all.filter(v=>v.dove&&C.cantieri[v.dove]).length;
 return `<div class="kpis"><div><span>Valore in magazzino</span><b>${E(val)}</b><small>${all.length} articoli · quantità × valore unitario</small></div>
 <div><span>Sotto la scorta minima</span><b class="${low?'neg':''}">${low}</b><small>da riordinare</small></div>
 <div><span>Fuori in cantiere</span><b>${out}</b><small>attrezzature e materiali assegnati</small></div></div>`}
function vMag(){const ks=L('cantieri').filter(k=>k.stato!=='chiuso').sort(byName);
 const all=L('magazzino').filter(v=>mzf==='tutti'||(mzf==='scorta'?num(v.min)>0&&num(v.qta)<num(v.min):mzf==='sede'?!(v.dove&&C.cantieri[v.dove]):v.dove===mzf)).sort((a,b)=>String(a.cat).localeCompare(String(b.cat))||String(a.desc).localeCompare(String(b.desc)));
 const g={};all.forEach(v=>(g[v.cat||'Varie']=g[v.cat||'Varie']||[]).push(v));
 const dove=v=>[['','Magazzino / sede'],...ks.map(k=>[k.id,k.nome]),...(v.dove&&C.cantieri[v.dove]&&C.cantieri[v.dove].stato==='chiuso'?[[v.dove,C.cantieri[v.dove].nome+' (chiuso)']]:[])];
 const disp=L('magazzino').filter(v=>num(v.qta)>0).sort((a,b)=>String(a.desc).localeCompare(String(b.desc)));
 return `<div class="head"><h1>Magazzino e attrezzature</h1><button class="btn pri" data-act="newMz">+ Nuovo articolo</button></div>
 <div id="msum">${magSum()}</div>
 <section class="card"><h2>Scarica materiale in cantiere</h2><p class="mute" style="margin:6px 0 12px">Toglie la quantità dal magazzino e la registra come costo materiali nella contabilità del cantiere.</p>
 <div class="scar">${fld('Articolo',`<select id="scArt"><option value="">— scegli —</option>${disp.map(v=>`<option value="${esc(v.id)}">${esc(v.desc)} · ${nf.format(num(v.qta))} ${esc(v.um)}</option>`).join('')}</select>`)}${fld('Quantità','<input id="scQ" type="text" inputmode="decimal" placeholder="0">')}${fld('Cantiere',`<select id="scK">${ks.map(k=>`<option value="${esc(k.id)}">${esc(k.nome)}</option>`).join('')||'<option value="">Nessun cantiere attivo</option>'}</select>`)}<button class="btn pri" data-act="scarica">Scarica</button></div></section>
 <div class="sortr"><input class="search" type="search" data-q placeholder="Cerca un articolo" aria-label="Cerca in magazzino"><select data-mzf aria-label="Filtra">${[['tutti','Tutti gli articoli'],['scorta','Sotto scorta minima'],['sede','In magazzino'],...ks.map(k=>[k.id,'In cantiere: '+k.nome])].map(([a,b])=>`<option value="${esc(a)}" ${mzf===a?'selected':''}>${esc(b)}</option>`).join('')}</select></div>
 <section class="card"><div class="lr mz lh"><span>Articolo</span><span>Categoria</span><span>U.M.</span><span>Quantità</span><span>Scorta min.</span><span>Dove si trova</span><span>Valore un. €</span><span></span></div>
 ${Object.keys(g).sort().map(c=>`<div class="qg"><h3>${esc(c)}</h3>${g[c].map(v=>{const a=`data-c="magazzino" data-id="${esc(v.id)}"`;const low=num(v.min)>0&&num(v.qta)<num(v.min);const ml=(l,h)=>`<label class="m"><span>${l}</span>${h}</label>`;
 return `<div class="lr mz ${low?'low':''}" data-t="${esc((v.desc+' '+v.cat).toLowerCase())}">${ml('Articolo',inp(a,'desc',v.desc,'text',0,'Descrizione'))}${ml('Categoria',inp(a,'cat',v.cat))}${ml('U.M.',selx(a,'um',v.um,UMZ.includes(v.um)?UMZ.map(u=>[u,u]):[...UMZ.map(u=>[u,u]),[v.um,v.um]]))}
 ${`<div class="m"><span>Quantità</span><div class="qty"><button class="x" data-act="mzq" data-id="${esc(v.id)}" data-d="-1" aria-label="Togli uno">−</button>${inp(a,'qta',v.qta,'number',1)}<button class="x" data-act="mzq" data-id="${esc(v.id)}" data-d="1" aria-label="Aggiungi uno">+</button></div></div>`}${ml('Scorta min.',inp(a,'min',v.min,'number',1))}${ml('Dove si trova',selx(a,'dove',v.dove||'',dove(v)))}${ml('Valore un. €',inp(a,'val',v.val,'number',1))}${delBtn('magazzino',v.id)}</div>`}).join('')}</div>`).join('')||'<p class="empty">Nessun articolo. Aggiungili dalla libreria qui sotto o con “Nuovo articolo”.</p>'}</section>
 ${libHtml('mz')}`}

/* ---------- listino ---------- */
let lsort='cat';
function vList(){
 const mp=v=>!interno(v)&&num(v.prezzo)>0&&num(v.costo)>0?(num(v.prezzo)-num(v.costo))/num(v.prezzo):null;
 if(!U())lsort='cat';const all=L('listino').sort(lsort==='mg'?(a,b)=>(mp(a)??9)-(mp(b)??9):(a,b)=>String(a.cat).localeCompare(String(b.cat))||String(a.desc).localeCompare(String(b.desc)));
 const ok=all.filter(v=>mp(v)!==null),avg=ok.length?ok.reduce((s,v)=>s+mp(v),0)/ok.length*100:0;
 const low=ok.filter(v=>mp(v)<.15).length,miss=all.filter(v=>interno(v)?!(num(v.costo)>0):mp(v)===null).length;
 const ml=(k,l,v)=>`<label class="m"><span>${l}</span>${inp(`data-c="listino" data-id="${esc(v.id)}"`,k,v[k],k==='desc'||k==='cat'||k==='um'?'text':'number',k==='costo'||k==='prezzo'?1:0,k==='desc'?'Descrizione':'')}</label>`;
 return `<div class="head"><h1>Listino prezzi</h1><button class="btn pri" data-act="newVoce">+ Nuova voce</button></div>
 ${U()?`<div class="kpis"><div><span>Margine medio sul prezzo</span><b>${ok.length?pct(avg):'—'}</b><small>media di ${ok.length} voci con costo · escluse quelle a uso interno</small></div>
 <div><span>Voci sotto il 15% di margine</span><b class="${low?'neg':''}">${low}</b><small>ordina per margine per trovarle</small></div>
 <div><span>Voci senza costo</span><b>${miss}</b><small>inserisci il costo per analizzarle</small></div></div>
 <section class="card ric"><label class="f"><span>Ricarico predefinito sul costo %</span>${inp('data-c="config"','ricarico',ric(),'number',1)}</label><p class="mute">Con il ${pct(ric())} di ricarico il margine sul prezzo di vendita è del ${pct(ric()/(100+ric())*100)}. Si usa per calcolare la vendita quando inserisci un costo su una voce senza prezzo.</p><button class="btn pri" data-act="applyRic">Applica a tutte le voci con costo</button></section>
 <section class="card ric"><label class="f"><span>Costo orario manodopera €/h</span>${inp('data-c="config"','costoOrario',costoOr(),'number',1)}</label><p class="mute">Si usa nelle analisi prezzi delle voci (tasto “Analisi” su ogni riga) e nei preventivi creati da modello.</p><button class="btn" data-act="anAll">Ricalcola le voci con analisi</button></section>`:''}
 ${U()?(()=>{const cats=[...new Set(L('listino').map(v=>String(v.cat||'')).filter(Boolean))].sort();return cats.length?`<section class="card"><h2 style="margin-top:0">Categorie a uso interno</h2><p class="mute">Spunta le categorie che usate voi (abbigliamento, DPI, attrezzi…): non hanno prezzo di vendita e non si aggiungono ai preventivi. Le altre si possono rivendere.</p><div>${cats.map(c=>`<label class="chk"><input type="checkbox" data-catint="${esc(c)}" ${catInt().includes(c)?'checked':''}> ${esc(c)} <span class="mute">(${L('listino').filter(v=>v.cat===c).length})</span></label>`).join('')}</div></section>`:''})():''}
 <div class="sortr"><input class="search" type="search" data-q placeholder="Cerca una lavorazione" aria-label="Cerca nel listino"><select data-lsort aria-label="Ordina"><option value="cat" ${lsort==='cat'?'selected':''}>Ordina per categoria</option>${U()?`<option value="mg" ${lsort==='mg'?'selected':''}>Ordina per margine, dal più basso</option>`:''}</select></div>
 <section class="card"><div class="lr li lh"><span>Descrizione</span><span>Categoria</span><span>U.M.</span>${U()?'<span>Nostro costo €</span>':''}<span>Vendita €</span>${U()?'<span style="text-align:right">Margine</span>':''}<span></span></div>
 ${all.map(v=>`<div class="lr li" data-t="${esc((v.desc+' '+v.cat).toLowerCase())}">${ml('desc','Descrizione',v)}${ml('cat','Categoria',v)}<label class="m"><span>U.M.</span>${umSel(`data-c="listino" data-id="${esc(v.id)}"`,v.um)}</label>${U()?ml('costo','Nostro costo €',v):''}${interno(v)?'<span class="m mute int-u">uso interno</span>':ml('prezzo','Vendita €',v)}${U()?`<div class="mg" id="mgl-${esc(v.id)}">${interno(v)?'':mgHtml(v.costo,v.prezzo)}${String(v.cat||'').startsWith('Materiali')?'':`<button class="lnk" data-act="anToggle" data-id="${esc(v.id)}">${v.an&&(v.an.comp||[]).length+num(v.an.ore)?'Analisi ✓':'Analisi'}</button>`}</div>`:''}${delBtn('listino',v.id)}</div>${U()&&openAn===v.id?anHtml(v):''}`).join('')||'<p class="empty">Listino vuoto.</p>'}</section>
 ${U()?`<p class="sample">Margine = (vendita − costo) ÷ vendita. Il costo è un dato interno: non compare mai nei preventivi e nei capitolati scaricati o copiati.</p>
 <p class="sample">Prezzi indicativi di esempio: sostituiscili con i tuoi.</p>
 ${libHtml('lav')}`:''}`;
}

/* ---------- impresa ---------- */
function vImp(){
 const i=imp(),c='data-c="config"';
 return `<div class="head"><h1>Dati dell’impresa</h1></div>
 <section class="card form">${fld('Ragione sociale',inp(c,'nome',i.nome),'w')}${fld('Sede',inp(c,'indirizzo',i.indirizzo),'w')}
 ${fld('Partita IVA',inp(c,'piva',i.piva))}${fld('Telefono',inp(c,'tel',i.tel,'tel'))}${fld('Email',inp(c,'email',i.email,'email'))}
 ${fld('Condizioni standard dei nuovi preventivi',`<textarea ${c} data-k="condizioni" rows="4">${esc(i.condizioni)}</textarea>`,'w')}</section>
 <section class="card"><h2>Copia di sicurezza</h2><p class="mute" style="margin:8px 0 12px">Copia tutti i dati in formato testo (JSON) da conservare altrove.</p><button class="btn" data-act="backup">Copia backup</button></section>
 <section class="card"><h2>Importa dati</h2><p class="mute" style="margin:8px 0 12px">Per portare qui i dati del vecchio gestionale: lì vai in Impresa, premi “Copia backup”, poi incolla il testo qui sotto. Le voci con lo stesso codice vengono sovrascritte.</p>
 <label class="f" style="margin-bottom:10px"><span>Da file (.json)</span><input id="impfile" type="file" accept=".json,application/json"></label>
 <textarea id="imptxt" rows="6" placeholder='{"impresa":…,"listino":[…],…}' aria-label="Testo del backup">${esc(impText)}</textarea>
 <div class="add"><button class="btn pri" data-act="importa" ${importing?'disabled':''}>${importing?'Importazione in corso…':'Importa'}</button></div></section>`;
}

/* ---------- prezzi fornitori ---------- */
let pff='tutti';
const UMB={kg:'€/kg',L:'€/L',mq:'€/mq',m:'€/m'};
function vPrezzi(){if(!U())return '<p class="empty">Sezione riservata all’ufficio.</p>';
 const all=L('prezzi');const forn=[...new Set(all.map(p=>p.fornitore))].sort();
 const vis=all.filter(p=>pff==='tutti'||p.fornitore===pff).sort((a,b)=>String(a.cat).localeCompare(String(b.cat))||String(a.desc).localeCompare(String(b.desc)));
 const g={};vis.forEach(p=>(g[p.cat||'Varie']=g[p.cat||'Varie']||[]).push(p));
 const spesa=all.reduce((s,p)=>s+num(p.spesa),0);const last=all.reduce((m,p)=>p.ultimo>m?p.ultimo:m,'');
 const up=all.filter(p=>num(p.max)>num(p.min)*1.005);
 return `<div class="head"><h1>Prezzi fornitori</h1></div>
 <div class="kpis"><div><span>Articoli</span><b>${all.length}</b><small>${forn.length} fornitori: ${esc(forn.join(', ')||'—')}</small></div>
 <div><span>Acquisti analizzati</span><b>${E(spesa)}</b><small>imponibile delle fatture importate</small></div>
 <div><span>Ultimo acquisto</span><b>${last?fmtD(last):'—'}</b><small>${up.length} articoli con prezzo cambiato nel tempo</small></div></div>
 <div class="sortr"><input class="search" type="search" data-q placeholder="Cerca prodotto o codice" aria-label="Cerca nei prezzi"><select data-pff aria-label="Fornitore">${[['tutti','Tutti i fornitori'],...forn.map(f=>[f,f])].map(([a,b])=>`<option value="${esc(a)}" ${pff===a?'selected':''}>${esc(b)}</option>`).join('')}</select></div>
 <section class="card">${Object.keys(g).sort().map(c=>`<div class="qg"><h3>${esc(c)}</h3><div class="scroll"><table class="tbl" style="min-width:720px"><thead><tr><th>Prodotto</th><th class="n">Listino</th><th class="n">Sconto</th><th class="n">Netto</th><th class="n">Al kg / L / mq</th><th>Ultimo acquisto</th></tr></thead><tbody>
 ${g[c].map(p=>`<tr data-t="${esc((p.desc+' '+p.codice+' '+p.fornitore).toLowerCase())}"><td><b>${esc(p.desc)}</b><br><span class="mute">${esc(p.fornitore)} · cod. ${esc(p.codice)}${p.conf?` · ${nf.format(p.conf)} ${esc(p.confUm)}`:''}</span></td>
 <td class="n">${E(p.listino)} <span class="mute">/${esc(p.um)}</span></td><td class="n">${num(p.sconto)?pct(num(p.sconto)):'—'}</td><td class="n"><b>${E(p.netto)}</b> <span class="mute">/${esc(p.um)}</span>${num(p.prezzoConf)&&num(p.prezzoConf)!==num(p.netto)?`<br><span class="mute">${E(p.prezzoConf)} a confezione</span>`:''}</td>
 <td class="n">${p.perUnita?E(p.perUnita)+' '+(UMB[p.baseUm]||''):'—'}</td><td>${fmtD(p.ultimo)}<br><span class="mute">${p.acquisti} ${p.acquisti==1?'acquisto':'acquisti'} · ${E(p.spesa)}${num(p.max)>num(p.min)*1.005?` · da ${E(p.min)} a ${E(p.max)}`:''}</span></td></tr>`).join('')}</tbody></table></div></div>`).join('')||'<p class="empty">Nessun prezzo. Importa i prezzi dalle fatture dei fornitori in Impresa → Importa dati.</p>'}</section>
 <p class="sample">Prezzo netto = totale della riga ÷ quantità: sconti compresi, IVA esclusa. Riservato all’ufficio.</p>`}

/* ---------- utenti ---------- */
const RUOLI={ufficio:'Ufficio · vede e gestisce tutto',capo:'Caposquadra · tutto tranne costi e margini'};
function vUt(){if(!U())return '<p class="empty">Sezione riservata all’ufficio.</p>';
 const me=(ME&&ME.email||'').toLowerCase();const all=L('utenti').sort((a,b)=>String(a.email).localeCompare(String(b.email)));
 return `<div class="head"><h1>Utenti</h1></div>
 <section class="card"><h2>Aggiungi una persona</h2><p class="mute" style="margin:6px 0 12px">Poi la persona apre l’app, sceglie “Primo accesso” e crea la sua password con la stessa email. Riceve un’email per confermare l’indirizzo.</p>
 <div class="scar">${fld('Email','<input id="ue" type="email" autocomplete="off" placeholder="nome@esempio.it">')}${fld('Nome','<input id="un" type="text" placeholder="Mario Rossi">')}${fld('Ruolo',`<select id="ur">${Object.entries(RUOLI).map(([a,b])=>`<option value="${a}" ${a==='capo'?'selected':''}>${b.split(' · ')[0]}</option>`).join('')}</select>`)}<button class="btn pri" data-act="addUt">Aggiungi</button></div></section>
 <section class="card">${all.map(u=>{const c=`data-c="utenti" data-id="${esc(u.id)}"`;const self=u.id===me;return `<div class="lr op"><span><b>${esc(u.email||u.id)}</b>${self?'<small class="mute" style="display:block">sei tu</small>':''}</span>${inp(c,'nome',u.nome,'text',0,'Nome')}${self?`<span class="mute">${esc((RUOLI[u.ruolo]||u.ruolo).split(' · ')[0])}</span>`:selx(c,'ruolo',u.ruolo,Object.entries(RUOLI).map(([a,b])=>[a,b.split(' · ')[0]]))}${self?'<span></span>':delBtn('utenti',u.id)}</div>`}).join('')||'<p class="empty">Nessun utente.</p>'}
 <p class="sample">${Object.values(RUOLI).join('<br>')}</p></section>`}

/* ---------- accesso ---------- */
const AERR={'auth/invalid-credential':'Email o password non corretti.','auth/wrong-password':'Email o password non corretti.','auth/user-not-found':'Email o password non corretti.','auth/invalid-email':'L’email non è valida.','auth/email-already-in-use':'Esiste già un account con questa email: accedi, oppure usa “Password dimenticata”.','auth/weak-password':'La password deve avere almeno 6 caratteri.','auth/too-many-requests':'Troppi tentativi: riprova tra qualche minuto.','auth/network-request-failed':'Nessuna connessione: controlla la rete e riprova.','auth/missing-password':'Scrivi la password.'};
const aerr=e=>AERR[e&&e.code]||'Qualcosa non ha funzionato: riprova.';
function authView(){const msg=authMsg?`<p class="amsg">${esc(authMsg)}</p>`:'';const em=esc(authMail||(ME&&ME.email)||'');
 const box=(t,b)=>`<section class="card auth"><h1>${t}</h1>${msg}${b}</section>`;
 const ef=`<label class="f"><span>Email</span><input id="ae" type="email" autocomplete="username" required value="${em}"></label>`;
 if(authState==='loading')return '<p class="empty">Caricamento…</p>';
 if(authState==='setup')return box('Configurazione mancante','<p>L’app non è ancora collegata a Firebase. Incolla la configurazione del progetto nel file <b>firebase-config.js</b> (vedi GUIDA.md, passo 3) e pubblica di nuovo.</p>');
 if(authState==='signup')return box('Primo accesso',`<p class="mute">Usa l’email che l’ufficio ha abilitato e scegli una password.</p><form data-auth="signup" class="aform">${ef}<label class="f"><span>Password (almeno 6 caratteri)</span><input id="ap" type="password" autocomplete="new-password" required></label><label class="f"><span>Ripeti la password</span><input id="ap2" type="password" autocomplete="new-password" required></label><button class="btn pri">Crea account</button></form><p class="alinks"><a href="#" data-act="go" data-to="login">Ho già un account</a></p>`);
 if(authState==='reset')return box('Password dimenticata',`<p class="mute">Ti mandiamo un link per sceglierne una nuova.</p><form data-auth="reset" class="aform">${ef}<button class="btn pri">Invia il link</button></form><p class="alinks"><a href="#" data-act="go" data-to="login">Torna all’accesso</a></p>`);
 if(authState==='verify')return box('Conferma la tua email',`<p>Abbiamo mandato un’email a <b>${em}</b>. Apri il link che contiene, poi torna qui e premi “Ho confermato”. Controlla anche nella posta indesiderata.</p><div class="acts" style="margin-top:14px"><button class="btn pri" data-act="verified">Ho confermato</button><button class="btn" data-act="resend">Rimanda l’email</button></div>`);
 if(authState==='noaccess')return box('Account non abilitato',`<p>L’account <b>${em}</b> non è ancora abilitato. Chiedi all’ufficio di aggiungere questa email nella sezione Utenti, poi premi “Riprova”.</p><div class="acts" style="margin-top:14px"><button class="btn pri" data-act="retry">Riprova</button></div>`);
 return box('Accedi',`<form data-auth="login" class="aform">${ef}<label class="f"><span>Password</span><input id="ap" type="password" autocomplete="current-password" required></label><button class="btn pri">Accedi</button></form><p class="alinks"><a href="#" data-act="go" data-to="signup">Primo accesso: crea la password</a><a href="#" data-act="go" data-to="reset">Password dimenticata</a></p>`)}
let roleUnsub=null;
function onUser(u){ME=u;authMsg='';if(roleUnsub){roleUnsub();roleUnsub=null}
 if(!u){if(ROLE){location.reload();return}authState=configured?'login':'setup';render();return}
 if(!u.emailVerified){authState='verify';render();return}
 const email=u.email.toLowerCase();authState='loading';render();
 roleUnsub=db.doc('utenti/'+email).onSnapshot(d=>{const r=d.exists?(d.data().ruolo||''):'';
  if(ROLE&&r!==ROLE){location.reload();return}
  if(!r){authState='noaccess';render();return}
  if(!ROLE){ROLE=r;setRole(r);authState='ready';setStat('Caricamento…');subscribe();route()}},()=>{authState='noaccess';render()})}
app.addEventListener('submit',async e=>{const fm=e.target.closest('[data-auth]');if(!fm)return;e.preventDefault();const k=fm.dataset.auth;
 const em=($('#ae')||{}).value?.trim()||'',pw=($('#ap')||{}).value||'';authMail=em;const btn=fm.querySelector('button');if(btn)btn.disabled=true;
 try{if(k==='login')await AUTH.login(em,pw);
  else if(k==='signup'){if(pw!==($('#ap2')||{}).value){authMsg='Le due password non coincidono.';render();return}await AUTH.signup(em,pw)}
  else if(k==='reset'){await AUTH.reset(em);authState='login';authMsg='Se l’email è registrata, ti è arrivato il link per la nuova password.';render()}}
 catch(err){authMsg=aerr(err);render()}finally{if(btn)btn.disabled=false}});
$('#logout').onclick=()=>AUTH.logout();

/* ---------- documenti ---------- */
const docShell=(t,b)=>`<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><title>${esc(t)}</title><style>@page{size:A4;margin:16mm}body{font:10.5pt/1.5 Arial,Helvetica,sans-serif;color:#111;max-width:178mm;margin:12mm auto}h1{font-size:17pt;margin:0 0 3mm}h2{font-size:11.5pt;margin:6mm 0 1.5mm}table{width:100%;border-collapse:collapse;margin:3mm 0}th,td{border-bottom:1px solid #bbb;padding:1.8mm 1.5mm;vertical-align:top;text-align:left}th{font-size:9pt;background:#eef3ef}.n{text-align:right;white-space:nowrap}.hd{display:flex;justify-content:space-between;gap:10mm;border-bottom:2px solid #1f4a36;padding-bottom:4mm;margin-bottom:6mm;font-size:9.5pt}.t td{border:0;padding:1mm 1.5mm}.t .g td{font-weight:bold;font-size:12pt;border-top:2px solid #111}.firme{display:flex;gap:20mm;margin-top:16mm}.firme div{flex:1;border-top:1px solid #111;padding-top:2mm;font-size:9pt}p{margin:0 0 3mm;text-align:justify}.pb{page-break-before:always}</style></head><body>${b}</body></html>`;
let LOGO='';fetch('img/logo.png').then(r=>r.ok?r.blob():null).then(b=>{if(!b)return;const f=new FileReader();f.onload=()=>LOGO=f.result;f.readAsDataURL(b)}).catch(()=>{});
const impBlock=()=>{const i=imp();return `<div>${LOGO?`<img src="${LOGO}" alt="" style="height:15mm;display:block;margin-bottom:2mm">`:''}<b>${esc(i.nome)}</b><br>${esc(i.indirizzo)}${i.piva?'<br>P.IVA '+esc(i.piva):''}<br>${esc([i.tel,i.email].filter(Boolean).join(' · '))}</div>`};
function computo(p){const t=tot(p);return `<table><thead><tr><th>N.</th><th>Descrizione</th><th>U.M.</th><th class="n">Q.tà</th><th class="n">Prezzo un.</th><th class="n">Importo</th></tr></thead><tbody>${(p.righe||[]).map((r,i)=>`<tr><td>${i+1}</td><td>${esc(r.desc)}</td><td>${esc(r.um)}</td><td class="n">${nf.format(num(r.qta))}</td><td class="n">${E(r.prezzo)}</td><td class="n">${E(num(r.qta)*num(r.prezzo))}</td></tr>`).join('')}</tbody></table>
 <table class="t" style="width:60%;margin-left:40%"><tr><td>Totale lavori</td><td class="n">${E(t.lav)}</td></tr>${t.sc?`<tr><td>Sconto ${nf.format(num(p.sconto))}%</td><td class="n">− ${E(t.sc)}</td></tr>`:''}<tr><td>Oneri della sicurezza (non soggetti a ribasso)</td><td class="n">${E(t.on)}</td></tr><tr><td>Imponibile</td><td class="n">${E(t.im)}</td></tr><tr><td>IVA ${nf.format(num(p.iva))}%${num(p.iva)?'':' (esente / inversione contabile)'}</td><td class="n">${E(t.iv)}</td></tr><tr class="g"><td>Totale IVA compresa</td><td class="n">${E(t.tot)}</td></tr></table>`}
function prevDoc(p){return docShell('Preventivo '+p.numero,`<div class="hd">${impBlock()}<div style="text-align:right">Spett.le<br><b>${esc(p.cliente)}</b><br>${esc(p.indirizzo)}</div></div>
 <h1>Preventivo n. ${esc(p.numero)}</h1><p>Data: ${fmtD(p.data)}<br>Oggetto: <b>${esc(p.oggetto)}</b>${p.indirizzo?'<br>Luogo dei lavori: '+esc(p.indirizzo):''}</p>${computo(p)}
 ${p.note?`<h2>Note e condizioni</h2><p>${esc(p.note).replace(/\n/g,'<br>')}</p>`:''}<div class="firme"><div>L’impresa</div><div>Per accettazione, il committente</div></div>`)}
// Documento interno: stesso preventivo con costi e margini, da NON consegnare al cliente.
function prevDocInt(p){const t=tot(p);const R=p.righe||[];const cT=R.reduce((s,r)=>s+num(r.qta)*num(r.costo),0);const mg=t.lav-t.sc-cT;const base=t.lav-t.sc;
 return docShell('Preventivo '+p.numero+' – interno',`<style>@page{size:A4 landscape;margin:12mm}body{max-width:270mm;font-size:9.5pt}th,td{padding:1.4mm 1.2mm}.int{background:#fff4e0;border:1px solid #a35d0a;color:#7a4300;padding:2mm 3mm;border-radius:2mm;font-weight:bold;margin-bottom:4mm}.c{background:#f6f5ef}</style>
 <div class="int">DOCUMENTO INTERNO – contiene costi e margini: non consegnare al cliente</div>
 <div class="hd">${impBlock()}<div style="text-align:right">Cliente<br><b>${esc(p.cliente)}</b><br>${esc(p.indirizzo)}</div></div>
 <h1>Preventivo n. ${esc(p.numero)} – analisi interna</h1><p>Data: ${fmtD(p.data)}<br>Oggetto: <b>${esc(p.oggetto)}</b></p>
 <table><thead><tr><th>N.</th><th>Descrizione</th><th>U.M.</th><th class="n">Q.tà</th><th class="n c">Costo un.</th><th class="n c">Costo tot.</th><th class="n">Prezzo un.</th><th class="n">Importo</th><th class="n">Margine</th></tr></thead><tbody>
 ${R.map((r,i)=>{const q=num(r.qta),co=num(r.costo),pr=num(r.prezzo);return `<tr><td>${i+1}</td><td>${esc(r.desc)}</td><td>${esc(r.um)}</td><td class="n">${nf.format(q)}</td><td class="n c">${co>0?E(co):'—'}</td><td class="n c">${co>0?E(q*co):'—'}</td><td class="n">${E(pr)}</td><td class="n">${E(q*pr)}</td><td class="n">${pr>0&&co>0?pct((pr-co)/pr*100):'—'}</td></tr>`}).join('')}</tbody></table>
 <div style="display:flex;gap:10mm;align-items:flex-start"><table class="t" style="width:50%"><tr><td>Costo totale previsto</td><td class="n">${E(cT)}</td></tr><tr><td>Margine lordo</td><td class="n">${E(mg)}</td></tr><tr class="g"><td>Margine sul prezzo</td><td class="n">${base?pct(mg/base*100):'—'}</td></tr></table>
 <table class="t" style="width:50%"><tr><td>Totale lavori</td><td class="n">${E(t.lav)}</td></tr>${t.sc?`<tr><td>Sconto ${nf.format(num(p.sconto))}%</td><td class="n">− ${E(t.sc)}</td></tr>`:''}<tr><td>Oneri della sicurezza</td><td class="n">${E(t.on)}</td></tr><tr><td>Imponibile</td><td class="n">${E(t.im)}</td></tr><tr><td>IVA ${nf.format(num(p.iva))}%${num(p.iva)?'':' (esente / inversione contabile)'}</td><td class="n">${E(t.iv)}</td></tr><tr class="g"><td>Totale IVA compresa</td><td class="n">${E(t.tot)}</td></tr></table></div>`)}
function capDoc(c){const p=C.preventivi[c.prev]||{};return docShell('Capitolato d’appalto',`<div class="hd">${impBlock()}<div style="text-align:right">Committente<br><b>${esc(p.cliente)}</b></div></div>
 <h1>Capitolato speciale d’appalto</h1><p>Oggetto: <b>${esc(p.oggetto)}</b><br>Luogo dei lavori: ${esc(p.indirizzo)}</p>
 ${(c.clausole||[]).map((x,i)=>`<h2>Art. ${i+1} – ${esc(x.titolo)}</h2><p>${esc(fill(c,x.testo)).replace(/\n/g,'<br>')}</p>`).join('')}
 <p style="margin-top:8mm">Luogo e data ______________________</p><div class="firme"><div>Il Committente</div><div>L’Appaltatore</div></div>
 ${p.righe?`<div class="pb"></div><h1>Allegato A – Computo dei lavori</h1><p>Preventivo n. ${esc(p.numero)} del ${fmtD(p.data)}</p>${computo(p)}`:''}`)}
function prevText(p){const t=tot(p);return `PREVENTIVO N. ${p.numero} del ${fmtD(p.data)}\n${imp().nome||''}\nCliente: ${p.cliente||''}\nOggetto: ${p.oggetto||''}\nLuogo: ${p.indirizzo||''}\n\n`+(p.righe||[]).map((r,i)=>`${i+1}. ${r.desc} — ${nf.format(num(r.qta))} ${r.um} × ${E(r.prezzo)} = ${E(num(r.qta)*num(r.prezzo))}`).join('\n')+`\n\nTotale lavori: ${E(t.lav)}${t.sc?`\nSconto ${num(p.sconto)}%: −${E(t.sc)}`:''}\nOneri sicurezza: ${E(t.on)}\nImponibile: ${E(t.im)}\nIVA ${num(p.iva)}%: ${E(t.iv)}\nTOTALE: ${E(t.tot)}${p.note?'\n\n'+p.note:''}`}
function capText(c){const p=C.preventivi[c.prev]||{};return `CAPITOLATO SPECIALE D’APPALTO\nOggetto: ${p.oggetto||''}\nCommittente: ${p.cliente||''}\nAppaltatore: ${imp().nome||''}\n\n`+(c.clausole||[]).map((x,i)=>`Art. ${i+1} – ${x.titolo}\n${fill(c,x.testo)}`).join('\n\n')}
const fname=s=>String(s).replace(/[^\w\-]+/g,'-').replace(/-+/g,'-').slice(0,80);
async function download(name,html){if(!dl)return;try{await dl.save({filename:name,data:html});toast('Documento aperto: premi “Stampa / Salva PDF”')}catch(e){const k=e&&e.code;toast(k==='popup'?'Il browser ha bloccato la finestra: consenti i pop-up per questo sito':'Non sono riuscito ad aprire il documento')}}
async function copy(t){try{await navigator.clipboard.writeText(t);toast('Copiato negli appunti')}catch(e){$('#mtext').value=t;$('#modal').classList.add('on')}}
$('#mclose').onclick=()=>$('#modal').classList.remove('on');
let tt;function toast(t){const el=$('#toast');el.textContent=t;el.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>el.classList.remove('on'),2600)}

/* ---------- azioni ---------- */
function arm(b){if(b.dataset.armed)return true;b.dataset.armed=1;b.classList.add('armed');const t=b.textContent;b.textContent=b.classList.contains('x')?'Sicuro?':'Conferma';setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.classList.remove('armed');b.textContent=t}},3000);return false}
function newPrevObj(){const id=uid();return{id,numero:nextNum(),data:iso(new Date()),stato:'bozza',cliente:'',indirizzo:'',oggetto:'',cantiere:'',sconto:0,oneri:0,iva:10,note:imp().condizioni||'',righe:[]}}
function newCapObj(prev){const id=uid();return{id,prev:prev||'',inizio:'',durata:60,penale:100,anticipo:20,sal:25,ritenuta:5,foro:'Torino',clausole:DEF.map(([t,x])=>({id:uid(),titolo:t,testo:x}))}}
const P=b=>C.preventivi[b.dataset.id],K=b=>C.capitolati[b.dataset.id];
const A={
 newPrev(){const p=newPrevObj();C.preventivi[p.id]=p;save('preventivi',p.id);location.hash='preventivo-'+p.id},
 dupPrev(b){const p=clone(P(b));p.id=uid();p.numero=nextNum();p.data=iso(new Date());p.stato='bozza';p.righe=(p.righe||[]).map(r=>({...r,id:uid()}));C.preventivi[p.id]=p;save('preventivi',p.id);location.hash='preventivo-'+p.id;toast('Preventivo duplicato')},
 addRiga(b){const p=P(b);(p.righe=p.righe||[]).push({id:uid(),desc:'',um:'a corpo',qta:1,costo:0,prezzo:0});save('preventivi',p.id);render();const t=app.querySelectorAll('.riga textarea');t.length&&t[t.length-1].focus()},
 delRiga(b){if(!arm(b))return;const p=P(b);p.righe=p.righe.filter(r=>r.id!==b.dataset.sid);save('preventivi',p.id);render()},
 dlPrev(b){const p=P(b);download('Preventivo-'+fname(p.numero+'-'+(p.cliente||''))+'.html',prevDoc(p))},
 dlPrevInt(b){const p=P(b);download('Interno-Preventivo-'+fname(p.numero+'-'+(p.cliente||''))+'.html',prevDocInt(p))},
 copyPrev(b){copy(prevText(P(b)))},
 toCap(b){const p=P(b);const ex=L('capitolati').find(c=>c.prev===p.id);if(ex){location.hash='capitolato-'+ex.id;return}const c=newCapObj(p.id);const k=C.cantieri[p.cantiere];if(k&&k.inizio){c.inizio=k.inizio;if(k.fine)c.durata=Math.max(1,Math.round((pDate(k.fine)-pDate(k.inizio))/864e5))}C.capitolati[c.id]=c;save('capitolati',c.id);location.hash='capitolato-'+c.id},
 newCap(){const c=newCapObj('');C.capitolati[c.id]=c;save('capitolati',c.id);location.hash='capitolato-'+c.id},
 dlCap(b){const c=K(b),p=C.preventivi[c.prev]||{};download('Capitolato-'+fname(p.oggetto||p.numero||'appalto')+'.html',capDoc(c))},
 copyCap(b){copy(capText(K(b)))},
 addCl(b){const c=K(b);c.clausole.push({id:uid(),titolo:'Nuovo articolo',testo:''});save('capitolati',c.id);render()},
 delCl(b){if(!arm(b))return;const c=K(b);c.clausole=c.clausole.filter(x=>x.id!==b.dataset.sid);save('capitolati',c.id);render()},
 mvCl(b){const c=K(b),a=c.clausole,i=a.findIndex(x=>x.id===b.dataset.sid),j=i+num(b.dataset.d);if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];save('capitolati',c.id);render()},
 resetCl(b){if(!arm(b))return;const c=K(b);c.clausole=DEF.map(([t,x])=>({id:uid(),titolo:t,testo:x}));save('capitolati',c.id);render();toast('Articoli standard ripristinati')},
 wk(b){const d=num(b.dataset.d);wk=d?addD(wk,d):monday(new Date());render()},
 newSq(){const id=uid();C.squadre[id]={id,nome:'Nuova squadra',capo:'',membri:[]};save('squadre',id);render()},
 newOp(){const id=uid();C.operai[id]={id,nome:'',qualifica:'Operaio qualificato',tel:'',costo:31,attivo:true};save('operai',id);render();const r=app.querySelectorAll('.lr.op input[data-k="nome"]');r.length&&r[r.length-1].focus()},
 newCant(){const id=uid();C.cantieri[id]={id,nome:'Nuovo cantiere',indirizzo:'',cliente:'',stato:'attivo',inizio:iso(new Date()),fine:'',colore:L('cantieri').length%PAL.length};save('cantieri',id);render()},
 newVoce(){const id=uid();C.listino[id]={id,cat:'Varie',desc:'',um:'mq',costo:0,prezzo:0};save('listino',id);render();const r=app.querySelectorAll('.lr input[data-k="desc"]');r.length&&r[r.length-1].focus()},
 applyRic(b){if(!arm(b))return;const r=ric();let n=0;L('listino').forEach(v=>{if(num(v.costo)>0&&!interno(v)){v.prezzo=r2(num(v.costo)*(1+r/100));save('listino',v.id);n++}});render();toast(`Ricarico del ${pct(r)} applicato a ${n} voci`)},
 matToPrev(){const R=matCalc();const pid=($('#matprev')||{}).value;const p=C.preventivi[pid];if(!p){toast('Crea prima un preventivo');return}if(!(R.net>0)){toast('Inserisci i metri quadri');return}if(!(R.cost>0)){toast('Inserisci i prezzi delle confezioni');return}
  const det=R.rows.map(r=>`${r.n} ${r.c.cl} ${r.c.nome.toLowerCase()} da ${nf.format(r.conf)} ${r.c.u}`).join(', ');
  (p.righe=p.righe||[]).push({id:uid(),desc:`Fornitura materiali ${R.m.nome.toLowerCase()} (${nf.format(R.net)} mq): ${det}`,um:'a corpo',qta:1,costo:r2(R.cost),prezzo:r2(R.cost*(1+ricM()/100))});save('preventivi',p.id);location.hash='preventivo-'+p.id;toast('Materiale aggiunto al preventivo')},
 newSal(b){const p=P(b);if(!p)return;const sl=salList(p.id),last=sl[sl.length-1],cap=capOf(p.id)||{};
  const s={id:uid(),prev:p.id,cantiere:p.cantiere,numero:last?num(last.numero)+1:1,data:iso(new Date()),stato:'emesso',ritenuta:last?num(last.ritenuta):(cap.ritenuta!==undefined?num(cap.ritenuta):5),anticipo:last?num(last.anticipo):num(cap.anticipo),finale:false,note:'',pagamento:last&&last.pagamento||'vista',avanz:last?clone(last.avanz||{}):{}};
  C.sal[s.id]=s;save('sal',s.id);location.hash='sal-'+s.id},
 salPct(b){const s=C.sal[b.dataset.id],p=s&&C.preventivi[s.prev];if(!p)return;const v=num(($('#salpct')||{}).value);if(!(v>=0&&v<=100)){toast('Scrivi una percentuale tra 0 e 100');return}
  s.avanz=s.avanz||{};(p.righe||[]).forEach(r=>s.avanz[r.id]=r2(num(r.qta)*v/100));save('sal',s.id);render();toast('Tutte le voci al '+pct(v))},
 dlSal(b){const s=C.sal[b.dataset.id];if(s&&salCalc(s))download('SAL-'+fname(s.numero+'-'+(C.preventivi[s.prev].cliente||''))+'.html',salDoc(s))},
 copySal(b){const s=C.sal[b.dataset.id];if(s&&salCalc(s))copy(salText(s))},
 scOpen(b){const id=b.dataset.id;const was=openSc===id;openSc=was?null:id;if(!was&&C.operai[id]&&C.operai[id].attivo===false)dipF='tutti';if(view!=='dipendenti'){location.hash='dipendenti'}render();if(!was){const r=app.querySelector('.scbox');r&&r.scrollIntoView({block:'center'})}},
 scAdd(b){const col=b.dataset.col||'operai';const o=C[col][b.dataset.id];if(!o)return;(o.scad=o.scad||[]).push({id:uid(),tipo:col==='operai'?'':(o.scad||[]).some(x=>x.tipo==='DURC')?'':'DURC',fatto:'',scade:'',note:''});save(col,o.id);if(col==='operai')openSc=o.id;render()},
 scDel(b){const col=b.dataset.col||'operai';const o=C[col][b.dataset.id];if(!o)return;o.scad=(o.scad||[]).filter(x=>x.id!==b.dataset.sid);save(col,o.id);render()},
 dittaDoc(b){const o=ditta(b.dataset.n,true);if(!o)return;openDt=openDt===o.id?null:o.id;render()},
 subNew(b){const id=uid();C.movimenti[id]={id,sub:'contratto',cantiere:b.dataset.id,creato:new Date().toISOString(),fornitore:'',desc:'',importo:0,doc:'',ritenuta:5,pagamento:'vista',rc:true,iva:22,tipo:'subappalti'};save('movimenti',id);render();const r=app.querySelector(`input[data-id="${CSS.escape(id)}"][data-k="fornitore"]`);r&&r.focus()},
 subSal(b){const c=C.movimenti[b.dataset.id];if(!c)return;const l=subSals(c.id),last=l[l.length-1];const id=uid();C.movimenti[id]={id,sub:'sal',contratto:c.id,cantiere:c.cantiere,numero:last?num(last.numero)+1:1,data:iso(new Date()),cum:last?num(last.cum):0,dataFatt:'',nFatt:'',finale:false,inc:[],tipo:'subappalti'};save('movimenti',id);render();const r=app.querySelector(`input[data-subpct="${CSS.escape(id)}"]`);r&&r.focus()},
 oreOpen(b){const k=C.cantieri[b.dataset.id];if(!k)return;oreOpen(k);render()},
 oreClose(){oreK=null;render()},
 oreMode(b){oreM=b.dataset.m;if(!oreA||oreA<oreD)oreA=oreD;const k=C.cantieri[oreK];if(k)oreFromPlan(k);render()},
 oreSq(b){const s=C.squadre[b.dataset.id];(s&&s.membri||[]).forEach(id=>{const o=C.operai[id];if(o&&o.attivo!==false&&!(id in oreSel))oreSel[id]=8});render()},
 oreSave(b){const k=C.cantieri[b.dataset.id];const ids=Object.keys(oreSel).filter(id=>num(oreSel[id])>0&&C.operai[id]);if(!k||!ids.length){toast('Scegli almeno un dipendente con le ore');return}if(!oreD){toast('Scegli il giorno');return}const days=oreDays();if(!days.length){toast('Nel periodo scelto non ci sono giorni lavorativi');return}const per=oreM==='periodo'&&days.length>1;
  let h=0,eu=0;ids.forEach(id=>{const o=C.operai[id],hg=num(oreSel[id]),ore=r2(hg*days.length),imp=r2(ore*num(o.costo));h+=ore;eu+=imp;const mid=uid();C.movimenti[mid]=Object.assign({id:mid,cantiere:k.id,data:days[0],tipo:'manodopera',dip:id,ore,desc:per?`Dal ${fmtD(days[0])} al ${fmtD(days[days.length-1])} · ${days.length} giorni × ${nf.format(hg)} h`:'',fornitore:'',doc:'',importo:imp,pagato:true},per?{al:days[days.length-1],fer:oreFer}:{});save('movimenti',mid)});
  oreK=null;render();toast(`Registrate ${nf.format(h)} ore di ${ids.length} ${ids.length===1?'dipendente':'dipendenti'}: ${E(eu)}`)},
 newMov(b){const id=uid();const t=b.dataset.t;C.movimenti[id]={id,cantiere:b.dataset.id,data:iso(new Date()),tipo:t,desc:'',fornitore:'',doc:'',importo:0,pagato:t==='incasso'};save('movimenti',id);if(mvf!=='tutti'){mvf='tutti'}render();const r=app.querySelector(`.lr.mv input[data-id="${CSS.escape(id)}"][data-k="desc"]`);r&&r.focus()},
 newMz(){const id=uid();C.magazzino[id]={id,cat:'Varie',desc:'',um:'cad',qta:0,min:0,dove:'',val:0};save('magazzino',id);mzf='tutti';render();const r=app.querySelector(`.lr.mz input[data-id="${CSS.escape(id)}"][data-k="desc"]`);r&&r.focus()},
 mzq(b){const v=C.magazzino[b.dataset.id];if(!v)return;v.qta=Math.max(0,r2(num(v.qta)+num(b.dataset.d)));save('magazzino',v.id);render()},
 scarica(){const v=C.magazzino[($('#scArt')||{}).value],q=num(($('#scQ')||{}).value),k=C.cantieri[($('#scK')||{}).value];
  if(!v){toast('Scegli un articolo');return}if(!(q>0)){toast('Scrivi la quantità');return}if(!k){toast('Scegli un cantiere');return}if(q>num(v.qta)){toast(`In magazzino ci sono solo ${nf.format(num(v.qta))} ${v.um}`);return}
  v.qta=r2(num(v.qta)-q);save('magazzino',v.id);const id=uid();C.movimenti[id]={id,cantiere:k.id,data:iso(new Date()),tipo:'materiali',desc:`Da magazzino: ${nf.format(q)} ${v.um} ${v.desc}`,fornitore:'Magazzino',doc:'',importo:r2(q*num(v.val)),pagato:true};save('movimenti',id);render();toast(`Scaricato su ${k.nome}`)},
 libAll(b){const k=b.dataset.lib,c=b.dataset.cat;app.querySelectorAll(`input[data-libit="${k}"]:not(:disabled)`).forEach(i=>{if(!c||i.dataset.cat===c)i.checked=true});if(c){const d=b.closest('details');if(d)d.open=true}},
 libAdd(b){const k=b.dataset.lib,lb=LIBS[k];const have=new Set(L(lb.c).map(v=>norm(v.desc)));const objs=[];
  app.querySelectorAll(`input[data-libit="${k}"]:checked`).forEach(i=>{const v=lb.items[+i.value];if(!v||have.has(norm(v.desc)))return;have.add(norm(v.desc));const id=uid();
   objs.push(k==='lav'?{id,cat:v.cat,desc:v.desc,um:v.um,costo:v.v,prezzo:r2(v.v*(1+ric()/100))}:{id,cat:v.cat,desc:v.desc,um:v.um,qta:0,min:0,dove:'',val:v.v})});
  bulk(lb.c,objs)},
 go(b,e){e&&e.preventDefault();authState=b.dataset.to;authMsg='';render()},
 async verified(){const u=await AUTH.refresh().catch(()=>null);if(u&&u.emailVerified)onUser(u);else{authMsg='L’email non risulta ancora confermata. Apri il link nell’email e riprova.';render()}},
 async resend(){try{await AUTH.resend();authMsg='Email rimandata.'}catch(e){authMsg=aerr(e)}render()},
 retry(){location.reload()},
 addUt(){const em=($('#ue')||{}).value.trim().toLowerCase(),nm=($('#un')||{}).value.trim(),r=($('#ur')||{}).value;
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)){toast('Scrivi un’email valida');return}if(C.utenti[em]){toast('Questa email c’è già');return}
  C.utenti[em]={id:em,email:em,nome:nm,ruolo:r};save('utenti',em);render();toast('Utente aggiunto: ora può fare il primo accesso')},
 async importa(b){const ta=$('#imptxt');if(ta&&ta.value)impText=ta.value;let o;try{o=JSON.parse(impText)}catch(e){toast(impText?'Il testo incollato non è un backup valido':'Scegli un file o incolla il testo del backup');return}
  if(!o||typeof o!=='object'){toast('Il testo incollato non è un backup valido');return}
  if(importing)return;importing=true;b.disabled=true;b.textContent='Importazione in corso…';const jobs=[];
  COLS.forEach(k=>{(Array.isArray(o[k])?o[k]:[]).forEach(d=>{if(d&&d.id){C[k][d.id]=d;jobs.push([k+'/'+d.id,d])}})});
  if(o.impresa){C.config.impresa=o.impresa;jobs.push(['config/impresa',o.impresa])}
  if(o.materiali){const cm=C.config.materiali=C.config.materiali||{};for(const m in o.materiali){cm[m]=cm[m]||{};for(const c in o.materiali[m])cm[m][c]=Object.assign(cm[m][c]||{},o.materiali[m][c])}jobs.push(['config/materiali',cm])}
  jobs.forEach(([p])=>dirty[p]=1);render();let i=0,ko=0;
  for(let j=0;j<jobs.length;j+=10){await Promise.all(jobs.slice(j,j+10).map(([p,d])=>db.doc(p).set(clone(d)).then(()=>{dirty[p]=0;i++}).catch(()=>{ko++})));setStat(`Importazione ${i} di ${jobs.length}…`)}
  setStat(ko?`Importati ${i}, non riusciti ${ko}`:'Tutto salvato',!!ko);importing=false;if(!ko)impText='';toast(ko?`Importati ${i} elementi, ${ko} non riusciti: riprova`:`Importati ${i} elementi`);render()},
 misAdd(b){const p=P(b);p.mis=p.mis||{h:2.7,locali:[]};p.mis.locali.push({nome:'',bagno:false,l:'',w:'',porte:1,fin:1});save('preventivi',p.id);render();const r=app.querySelectorAll('.mis input[data-f="nome"]');r.length&&r[r.length-1].focus()},
 misDel(b){if(!arm(b))return;const p=P(b);p.mis.locali.splice(num(b.dataset.i),1);misApply(p);save('preventivi',p.id);render()},
 misUnlink(b){const p=P(b);const r=(p.righe||[]).find(x=>x.id===b.dataset.sid);if(r){delete r.mis;save('preventivi',p.id);render()}},
 raToggle(b){openRA=openRA===b.dataset.sid?null:b.dataset.sid;render();if(openRA){const x=app.querySelector('.anbox.ra');if(x)x.scrollIntoView({block:'nearest',behavior:'smooth'})}},
 raAdd(b){const [p,r]=raRow(b);if(!r)return;r.an=r.an||{comp:[]};(r.an.comp=r.an.comp||[]).push({t:'Materiale',d:'',um:'',q:1,p:0});save('preventivi',p.id);render();const x=app.querySelectorAll('.anbox.ra input[data-rac="d"]');x.length&&x[x.length-1].focus()},
 raDel(b){const [p,r]=raRow(b);if(!r||!arm(b))return;r.an.comp.splice(num(b.dataset.i),1);raApply(r);save('preventivi',p.id);render()},
 anToggle(b){openAn=openAn===b.dataset.id?null:b.dataset.id;render()},
 anDel(b){const v=C.listino[b.dataset.id];v.an.comp.splice(num(b.dataset.i),1);save('listino',v.id);render()},
 anApply(b){const v=C.listino[b.dataset.id];anApply(v);render();toast('Costo e prezzo aggiornati dall’analisi')},
 anAll(b){if(!arm(b))return;let n=0;L('listino').forEach(v=>{if(v.an&&((v.an.comp||[]).length||num(v.an.ore)||num(v.an.altro))){anApply(v);n++}});render();toast(n?`Ricalcolate ${n} voci`:'Nessuna voce con analisi')},
 backup(){const o={impresa:C.config.impresa,materiali:C.config.materiali};COLS.forEach(k=>o[k]=L(k));copy(JSON.stringify(o,null,1))},
 del(b){if(!arm(b))return;const {c,id}=b.dataset;const ob=C[c][id]||{};delete C[c][id];save(c,id);
  if(c==='movimenti'&&ob.sub==='contratto')L('movimenti').filter(m=>m.sub==='sal'&&m.contratto===id).forEach(m=>{delete C.movimenti[m.id];save('movimenti',m.id)});
  if(c==='squadre'||c==='cantieri')for(const k in C.plan){const e=C.plan[k];if(e[c==='squadre'?'squadra':'cantiere']===id){delete C.plan[k];save('plan',k)}}
  toast('Eliminato');if(c==='utenti'){render();return}if(sel===id)location.hash=c==='sal'?'conto-'+(ob.cantiere||''):c;else render()}
};
function setField(el){
 const {c,id,k,sub,sid}=el.dataset;let o=c==='config'?(C.config.impresa=C.config.impresa||{}):C[c]&&C[c][id];if(!o)return;
 if(sub){o=(o[sub]||[]).find(x=>x.id===sid);if(!o)return}
 o[k]=el.type==='checkbox'?el.checked:el.dataset.n?num(el.value):el.value;
 if(sub==='scad'&&(k==='fatto'||k==='tipo')&&o.fatto&&scCalc(o.fatto,o.tipo)){o.scade=scCalc(o.fatto,o.tipo);const si=app.querySelector(`input[data-sid="${CSS.escape(sid)}"][data-k="scade"]`);if(si)si.value=o.scade}
 if(sub==='scad'&&(k==='fatto'||k==='scade'||k==='tipo')){const ch=el.closest('.scr')&&el.closest('.scr').querySelector('.chip');if(ch){const st=scStato(o.scade);ch.className='chip '+(st||'nd')+(st==='ok'||st==='vic'?' okc':'');ch.textContent=scTxt(o.scade)}pending=true}
 save(c,id);
 if(c==='sal'&&k==='stato'){const n=(PAG[o.pagamento]||PAG.vista).r.length;if(o.stato==='pagato')o.inc=Array(n).fill(true);else if(Array.isArray(o.inc)&&o.inc.every(Boolean))o.inc=Array(n).fill(false);if(o.stato!=='emesso'&&!o.dataFatt)o.dataFatt=iso(new Date());save(c,id)}
 if(c==='sal'&&k==='pagamento'){const n=(PAG[o.pagamento]||PAG.vista).r.length;o.inc=Array(n).fill(o.stato==='pagato');save(c,id)}
 if(c==='sal'&&kind==='sal'){const t=$('#tot');if(t)t.innerHTML=salAside(o);const rt=$('#rate');if(rt)rt.innerHTML=rateHtml(o)}
 if(c==='movimenti'&&(k==='ore'||k==='dip'||k==='tipo')&&o.tipo==='manodopera'&&o.dip){const d=C.operai[o.dip];o.importo=r2(num(o.ore)*num(d&&d.costo));save(c,id);const ii=app.querySelector(`input[data-c="movimenti"][data-id="${CSS.escape(id)}"][data-k="importo"]`);if(ii)ii.value=o.importo}
 if(c==='movimenti'&&o.sub){pending=true;if(o.sub==='sal'){if(k==='cum'){const cc=C.movimenti[o.contratto];const pe=app.querySelector(`input[data-subpct="${CSS.escape(id)}"]`);if(pe&&cc&&num(cc.importo))pe.value=nf.format(r2(num(o.cum)/num(cc.importo)*100))}subLive(o)}}
 if(c==='movimenti'){const e=$('#csum'),k=C.cantieri[o.cantiere];if(e&&k)e.innerHTML=contoSum(k)}
 if(c==='magazzino'){const e=$('#msum');if(e)e.innerHTML=magSum()}
 if(c==='preventivi'&&view==='preventivi'){const p=C.preventivi[id];if(sub){const r=o;const e=document.getElementById('imp-'+r.id);if(e)e.textContent=E(num(r.qta)*num(r.prezzo));const m=document.getElementById('mgr-'+r.id);if(m&&U())m.innerHTML=mgHtml(r.costo,r.prezzo,num(r.qta))}const t=$('#tot');if(t)t.innerHTML=totHtml(p)}
 if(c==='capitolati'&&view==='capitolati'){const t=$('#tot');if(t)t.innerHTML=capAside(C.capitolati[id])}
 if(c==='listino'&&k==='costo'&&!interno(o)&&!(num(o.prezzo)>0)&&num(o.costo)>0){o.prezzo=r2(num(o.costo)*(1+ric()/100));const pi=app.querySelector(`input[data-c="listino"][data-id="${CSS.escape(id)}"][data-k="prezzo"]`);if(pi)pi.value=o.prezzo}
 if(c==='listino'){const m=document.getElementById('mgl-'+id);if(m&&!interno(o))m.innerHTML=mgHtml(o.costo,o.prezzo)}
 if(c==='listino'&&k==='cat')render();
 if(c==='config'&&k==='ricaricoMat')matUpd();
 if(c==='config'&&k==='nome')$('#brand img').alt=el.value||'Gestionale cantieri';
}
app.addEventListener('input',e=>{const el=e.target;
 if(el.matches('[data-q]')){const v=el.value.toLowerCase().trim();app.querySelectorAll('[data-t]').forEach(r=>r.hidden=!!v&&!r.dataset.t.includes(v));return}
 if(el.dataset.mk&&el.tagName!=='SELECT'){M[el.dataset.mk]=el.value.trim();matUpd();return}
 if(el.dataset.mf){const m=matOf();const cm=C.config.materiali=C.config.materiali||{};const o=(cm[m.id]=cm[m.id]||{})[el.dataset.mc]=cm[m.id][el.dataset.mc]||{};const v=el.value.trim();if(v==='')delete o[el.dataset.mf];else o[el.dataset.mf]=num(v);save('config','materiali');matUpd();return}
 if(el.dataset.quick){quickSet(el,false);return}
 if(el.dataset.subpct){const sa=C.movimenti[el.dataset.subpct];const c=sa&&C.movimenti[sa.contratto];if(!sa||!c)return;sa.cum=r2(num(c.importo)*num(el.value)/100);save('movimenti',sa.id);const e=app.querySelector(`input[data-id="${CSS.escape(sa.id)}"][data-k="cum"]`);if(e)e.value=sa.cum;subLive(sa);pending=true;return}
 if(el.dataset.oo){if(el.dataset.oo in oreSel){oreSel[el.dataset.oo]=num(el.value)}const t=$('#oretot');if(t)t.innerHTML=oreTotTxt();return}
 if(el.id==='imptxt'){impText=el.value;return}
 if(el.dataset.misl&&el.type!=='checkbox'){const p=C.preventivi[el.dataset.misl];if(!p)return;const l=p.mis.locali[num(el.dataset.i)];if(!l)return;l[el.dataset.f]=el.dataset.f==='nome'?el.value:num(el.value);misRefresh(p);return}
 if(el.dataset.mish){const p=C.preventivi[el.dataset.mish];if(!p)return;p.mis=p.mis||{locali:[]};p.mis.h=num(el.value);misRefresh(p);return}
 if(el.dataset.an){const v=C.listino[el.dataset.an];if(!v)return;v.an=v.an||{comp:[]};v.an[el.dataset.f]=num(el.value);save('listino',v.id);const t=document.getElementById('antot-'+v.id);if(t)t.innerHTML=anTotHtml(v);return}
 if(el.dataset.anq){const v=C.listino[el.dataset.anq];if(!v)return;const c=v.an.comp[num(el.dataset.i)];if(c)c.q=num(el.value);save('listino',v.id);const t=document.getElementById('antot-'+v.id);if(t)t.innerHTML=anTotHtml(v);pending=true;return}
 if(el.dataset.ra||el.dataset.rac){const [p,r]=raRow(el);if(!r)return;const a=r.an=r.an||{comp:[]};a.comp=a.comp||[];
  if(el.dataset.ra){const f=el.dataset.ra;a[f]=f==='nota'?el.value:f==='nm'?el.checked:num(el.value)}
  else{const c=a.comp[num(el.dataset.i)];if(!c)return;const f=el.dataset.rac;c[f]=f==='q'||f==='p'?num(el.value):el.value;const o=document.getElementById(`rai-${r.id}-${el.dataset.i}`);if(o)o.textContent=E(num(c.q)*num(c.p))}
  if(el.dataset.ra!=='nota'&&el.dataset.rac!=='d'&&el.dataset.rac!=='um')raApply(r);save('preventivi',p.id);raRefresh(p,r);return}
 if(el.dataset.rlist!==undefined)return;
 if(el.dataset.av){const s=C.sal[el.dataset.sal];if(!s)return;(s.avanz=s.avanz||{})[el.dataset.av]=num(el.value);save('sal',s.id);salUpd(s,el.dataset.av);return}
 if(el.dataset.libit||el.dataset.mvf!==undefined||el.dataset.mzf!==undefined||el.dataset.pff!==undefined)return;
 if(el.dataset.k&&el.tagName!=='SELECT')setField(el)});
app.addEventListener('change',e=>{const el=e.target;
 if(el.dataset.mk==='lav'){M.lav=el.value;M.f='';render();return}
 if(el.dataset.quick){quickSet(el,true);return}
 if(el.dataset.lsort!==undefined){lsort=el.value;render();return}
 if(el.dataset.mvf!==undefined){mvf=el.value;render();return}
 if(el.dataset.mzf!==undefined){mzf=el.value;render();return}
 if(el.dataset.pff!==undefined){pff=el.value;render();return}
 if(el.dataset.modello!==undefined&&el.value){const p=daModello(el.value);if(p){C.preventivi[p.id]=p;save('preventivi',p.id);location.hash='preventivo-'+p.id;toast('Preventivo creato dal modello: inserisci le misure dei locali e le quantità')}return}
 if(el.dataset.misl&&el.type==='checkbox'){const p=C.preventivi[el.dataset.misl];const l=p&&p.mis.locali[num(el.dataset.i)];if(l){l.bagno=el.checked;misRefresh(p)}return}
 if(el.dataset.mislink){const p=C.preventivi[el.dataset.mislink];const r=p&&(p.righe||[]).find(x=>x.id===el.value);if(r){r.mis=el.dataset.k;misApply(p);save('preventivi',p.id);render();toast('Riga collegata: la quantità segue le misure')}return}
 if(el.dataset.cme&&el.files&&el.files[0]){const p=C.preventivi[el.dataset.cme];if(p)importCME(p,el.files[0]);return}
 if(el.dataset.rlist!==undefined){const p=C.preventivi[el.dataset.rlist];const r=p&&(p.righe||[]).find(x=>x.id===el.dataset.sid);const v=L('listino').find(x=>lkey(x)===el.value);
  if(r&&v){r.costo=num(v.costo);r.prezzo=num(v.prezzo);r.lid=v.id;if(U()){const a=raFromListino(v);if(a)r.an=a}if(!r.um)r.um=v.um;if(!String(r.desc||'').trim())r.desc=v.desc;save('preventivi',p.id);render();toast('Prezzo assegnato dal listino')}else if(el.value)toast('Scegli una voce dall’elenco');return}
 if(el.dataset.anadd){const v=C.listino[el.dataset.anadd];if(v&&el.value){v.an=v.an||{comp:[]};v.an.comp=v.an.comp||[];v.an.comp.push({lid:el.value,q:1});save('listino',v.id);render()}return}
 if(el.id==='impfile'&&el.files&&el.files[0]){el.files[0].text().then(t=>{impText=t;const ta=$('#imptxt');if(ta)ta.value=t;toast('File caricato: premi Importa')});return}
 if(el.dataset.k&&(el.tagName==='SELECT'||el.type==='checkbox')){setField(el);render();if(el.dataset.c==='operai'&&el.dataset.k==='attivo'&&!el.checked)toast('Non più attivo: lo trovi scegliendo “Tutti, anche non più attivi”');return}
 if(el.dataset.plan){const key=el.dataset.plan;if(el.value)C.plan[key]={data:el.dataset.d,squadra:el.dataset.s,cantiere:el.value};else delete C.plan[key];save('plan',key);render();return}
 if(el.dataset.addv&&el.value){const p=C.preventivi[el.dataset.addv],v=C.listino[el.value];if(p&&v){{const r={id:uid(),lid:v.id,desc:v.desc,um:v.um,qta:1,costo:num(v.costo),prezzo:num(v.prezzo)};if(U()){const a=raFromListino(v);if(a)r.an=a}(p.righe=p.righe||[]).push(r)}save('preventivi',p.id);render();toast('Voce aggiunta: imposta la quantità')}return}
 if(el.dataset.catint!==undefined){const i=C.config.impresa=C.config.impresa||{};const set=new Set(catInt());el.checked?set.add(el.dataset.catint):set.delete(el.dataset.catint);i.catInterne=[...set];save('config','impresa');render();return}
 if(el.dataset.oc){const id=el.dataset.oc;if(el.checked)oreSel[id]=8;else delete oreSel[id];render();return}
 if(el.dataset.oa!==undefined){oreA=el.value;const k=C.cantieri[oreK];if(k)oreFromPlan(k);render();return}
 if(el.dataset.ofer!==undefined){oreFer=el.checked;render();return}
 if(el.dataset.od!==undefined){oreD=el.value;if(oreM==='periodo'&&(!oreA||oreA<oreD))oreA=oreD;const k=C.cantieri[oreK];if(k)oreFromPlan(k);render();return}
 if(el.dataset.subrata){const sa=C.movimenti[el.dataset.subrata];if(!sa)return;const rr=subRate(sa);const inc=rr.map(r=>r.ok);inc[num(el.dataset.i)]=el.checked;sa.inc=inc;if(el.checked&&!sa.dataFatt)sa.dataFatt=iso(new Date());save('movimenti',sa.id);render();return}
 if(el.dataset.rata){const sa=C.sal[el.dataset.rata];if(!sa)return;const rr=salRate(sa);const inc=rr.map(r=>r.ok);inc[num(el.dataset.i)]=el.checked;sa.inc=inc;if(inc.every(Boolean))sa.stato='pagato';else if(sa.stato==='pagato')sa.stato='fatturato';if(sa.stato==='emesso'&&el.checked){sa.stato='fatturato';if(!sa.dataFatt)sa.dataFatt=iso(new Date())}save('sal',sa.id);render();return}
 if(el.dataset.dipf!==undefined){dipF=el.value;render();return}
 if(el.dataset.dsq!==undefined){const id=el.dataset.dsq;L('squadre').forEach(x=>{const m=x.membri||[];const has=m.includes(id);if(x.id===el.value&&!has){x.membri=[...m,id];save('squadre',x.id)}else if(x.id!==el.value&&has){x.membri=m.filter(v=>v!==id);if(x.capo===id)x.capo='';save('squadre',x.id)}});render();toast(el.value?'Dipendente spostato nella squadra':'Dipendente tolto dalla squadra');return}
 if(el.dataset.mem){const s=C.squadre[el.dataset.mem];if(!s)return;const m=new Set(s.membri||[]);el.checked?m.add(el.value):m.delete(el.value);s.membri=[...m];save('squadre',s.id)}});
app.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&A[b.dataset.act]){if(b.tagName==='A')e.preventDefault();A[b.dataset.act](b,e)}});

const VIEWS=['preventivi','capitolati','dipendenti','squadre','cantieri','contabilita','magazzino','listino','prezzi','materiali','impresa','utenti'];
// Safari a volte tiene l'icona vecchia della scheda per la pagina iniziale: la ripubblichiamo a ogni cambio di sezione.
function favRefresh(){document.querySelectorAll('link[rel="icon"]').forEach(l=>{const n=l.cloneNode();n.href=l.href.replace(/([?&]v=)[^&]*/,'$1'+7);l.replaceWith(n)})}
function route(){if(!location.hash)history.replaceState(null,'','#preventivi');setTimeout(favRefresh,300);const h=location.hash.slice(1);const m=h.match(/^(preventivo|capitolato|sal|conto)-([a-z0-9]+)$/);if(m){kind=m[1];view={preventivo:'preventivi',capitolato:'capitolati',sal:'contabilita',conto:'contabilita'}[kind];sel=m[2]}else{kind='';view=VIEWS.includes(h)?h:'preventivi';sel=null}render();window.scrollTo(0,0)}
addEventListener('hashchange',route);
db=FDB;
dl={async save({filename,data}){const w=window.open('','_blank');if(!w){const e=new Error('popup');e.code='popup';throw e}
 const bar=`<div class="np" style="position:sticky;top:0;display:flex;gap:12px;align-items:center;padding:10px 14px;background:#1f4a36;color:#fff;font:14px Arial,sans-serif;margin:-12mm -4mm 6mm"><button onclick="print()" style="font:600 15px Arial;padding:10px 16px;border:0;border-radius:6px;background:#a35d0a;color:#fff;cursor:pointer">Stampa / Salva PDF</button><span>${esc(filename.replace(/\.html$/,''))}</span></div><style>@media print{.np{display:none!important}}</style>`;
 w.document.open();w.document.write(data.replace('<body>','<body>'+bar));w.document.close()}};
route();
if(!configured){authState='setup';render()}else AUTH.onUser(onUser);
}
