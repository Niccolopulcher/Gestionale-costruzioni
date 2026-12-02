// Scout investimenti immobiliari (solo ufficio).
// - Strategie e budget: fasce di prezzo, capitale allocato, rendimento minimo, comuni e tipi di immobile.
// - Cerca: link pronti ai portali con i filtri di ogni strategia (modelli di indirizzo modificabili).
// - Opportunità: si incolla l'annuncio, l'app legge prezzo, mq, locali, stato; poi calcola costi,
//   utile, ROI, rendimento da affitto, sconto sul mercato, offerta massima e un punteggio.
// - Zone: valori di mercato €/mq e affitti per zona (da OMI o dai portali).
// - I lavori si stimano a €/mq oppure collegando un preventivo del gestionale (costo interno).

export const SCOUT_COLS=['opportunita','strategie','zone','scoutcfg'];
// Chi può vedere la sezione (email di accesso, in minuscolo). Va tenuta uguale a scoutOwner() in firestore.rules.
export const SCOUT_OWNERS=['tua-email@esempio.it'];

export function scout(X){
const {C,L,save,render,toast,esc,E,num,nf,uid,iso,fld,inp,selx,delBtn,pct,arm,fmtD,tot,newPrevObj,state}=X;

const TIPI={appartamento:'Appartamento',casa:'Casa indipendente / villa',immobile:'Immobile intero / palazzina',rustico:'Rustico / cascina',commerciale:'Commerciale / capannone',terreno:'Terreno edificabile'};
const STRAT={flip:'Ristruttura e rivendi',affitto:'Compra e affitta',sviluppo:'Costruisci e vendi (terreni)'};
const FASI={nuova:'Da valutare',interessante:'Interessante',visita:'Sopralluogo',offerta:'Offerta fatta',acquistata:'Acquistata',scartata:'Scartata'};
const STATO={pesante:'Da ristrutturare completamente',medio:'Da rinnovare (impianti e finiture)',leggero:'Da rinfrescare',nessuno:'Ristrutturato / abitabile'};
const IMPEGNO=['offerta','acquistata'];

/* ---------- parametri ---------- */
const DEFP={rist_pesante:1000,rist_medio:650,rist_leggero:300,rist_nessuno:0,acq:10,agAcq:3.66,agVend:3.66,tecn:8,imprev:10,mensili:150,leva:0,tasso:5,tasse:24,speseAff:30,roi:20,rend:6,mesiFlip:12,mesiSvil:30,costr:1500,oneri:150};
const DEFPORT=[
 {id:'imm',nome:'Immobiliare.it',per:'case',url:'https://www.immobiliare.it/vendita-case/{comune}/?prezzoMinimo={min}&prezzoMassimo={max}'},
 {id:'immt',nome:'Immobiliare.it',per:'terreni',url:'https://www.immobiliare.it/vendita-terreni/{comune}/?prezzoMinimo={min}&prezzoMassimo={max}'},
 {id:'ide',nome:'Idealista',per:'case',url:'https://www.idealista.it/vendita-case/{comune}-{provincia}/con-prezzo_{max}/'},
 {id:'idet',nome:'Idealista',per:'terreni',url:'https://www.idealista.it/vendita-terreni/{comune}-{provincia}/con-prezzo_{max}/'},
 {id:'casa',nome:'Casa.it',per:'case',url:'https://www.casa.it/vendita/residenziale/{comune}/?priceMax={max}'},
 {id:'ggl',nome:'Google, ultima settimana',per:'tutti',url:'https://www.google.com/search?q={parole}+{tipo}+vendita+{luogo}&tbs=qdr:w'},
 {id:'aste',nome:'Aste giudiziarie (Google)',per:'tutti',url:'https://www.google.com/search?q=asta+giudiziaria+{tipo}+{luogo}&tbs=qdr:m'},
 {id:'pvp',nome:'Portale Vendite Pubbliche',per:'tutti',url:'https://pvp.giustizia.it/pvp/'}];
const par=()=>{const p=C.scoutcfg.param||{};const o={...DEFP};for(const k in DEFP)if(p[k]!==undefined&&p[k]!=='')o[k]=num(p[k]);return o};
const portali=()=>{const p=C.scoutcfg.param;return p&&Array.isArray(p.portali)?p.portali:DEFPORT};
const ensureP=()=>C.scoutcfg.param=C.scoutcfg.param||{id:'param'};

/* ---------- strategie ---------- */
const comuni=s=>String(s.comuni||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);
const low=s=>String(s||'').trim().toLowerCase();
function fits(o,s){const P=num(o.offerta)||num(o.prezzo);
 if(s.attiva===false)return false;
 if(P&&num(s.max)&&(P<num(s.min)||P>num(s.max)))return false;
 if((s.tipi||[]).length&&!s.tipi.includes(o.tipo||'appartamento'))return false;
 const cs=comuni(s).map(low);if(cs.length){const z=C.zone[o.zona];const c=[low(o.comune),low(z&&z.comune)].filter(Boolean);if(c.length&&!c.some(x=>cs.includes(x)))return false}
 return true}
const strOf=o=>C.strategie[o.str]||L('strategie').sort((a,b)=>num(a.min)-num(b.min)).find(s=>fits(o,s))||null;

/* ---------- calcolo ---------- */
function calc(o,Pforce){
 const p=par(),z=C.zone[o.zona]||{},s=strOf(o);
 const terr=o.tipo==='terreno';
 const P=Pforce??(num(o.offerta)||num(o.prezzo));
 const mq=num(o.mq);
 const acq=P*(p.acq+(o.asta?0:p.agAcq))/100;
 const pv=X.C.preventivi[o.prev];let lavDa='';
 let rist=0,oneri=0,area=mq,valMq=0;
 if(terr){area=num(o.slp)||num(o.lotto)*num(o.indice);rist=area*(num(o.costrMq)||p.costr);oneri=area*(num(o.oneriMq)||p.oneri);valMq=num(o.valMq)||num(z.vNuovo)||num(z.vRis);lavDa='costruzione'}
 else{const rMq=num(o.ristMq)||p['rist_'+(o.stato||'medio')]||0;rist=mq*rMq;lavDa=num(o.ristMq)?'€/mq inserito':'€/mq da parametri';valMq=num(o.valMq)||num(z.vRis)}
 if(pv){const t=tot(pv);const c=t.cost>0?t.cost:t.im;if(c>0){rist=c;lavDa='preventivo n. '+pv.numero+(t.cost>0?' (costo interno)':' (prezzo di vendita)')}}
 const mesi=num(o.mesi)||(terr?p.mesiSvil:p.mesiFlip);
 const tec=rist*p.tecn/100,impr=rist*p.imprev/100,hold=mesi*p.mensili;
 const debt=P*p.leva/100,int=debt*p.tasso/100*mesi/12;
 const totale=P+acq+rist+oneri+tec+impr+hold+int;
 const val=area*valMq,agV=val*p.agVend/100;
 const utileL=val-agV-totale,tax=Math.max(0,utileL)*p.tasse/100,utileN=utileL-tax;
 const equity=totale-debt;
 const roi=equity>0?utileN/equity*100:0,roiA=mesi?roi*12/mesi:0,marg=val>0?utileL/val*100:0;
 const affMq=num(o.affMq)||num(z.affitto);const canone=terr?0:(num(o.canone)?num(o.canone)*12:mq*affMq*12);
 const invAff=P+acq+rist+tec+impr;
 const rendL=invAff>0&&canone?canone/invAff*100:0,rendN=invAff>0&&canone?canone*(1-p.speseAff/100)/invAff*100:0;
 const pMq=mq&&!terr?P/mq:0,mercMq=num(z.vDa);const sconto=pMq&&mercMq?(1-pMq/mercMq)*100:null;
 const tipoS=s?s.tipo:(terr?'sviluppo':'flip');
 const aff=tipoS==='affitto';
 const target=aff?(num(s&&s.rendMin)||p.rend):(num(s&&s.roiMin)||p.roi);
 const metric=aff?rendN:roi;
 const miss=[];if(!P)miss.push('prezzo');if(terr?!area:!mq)miss.push(terr?'superficie edificabile (lotto × indice)':'metri quadri');
 if(aff?!canone:!valMq)miss.push(aff?'affitto €/mq (nella zona o nell’annuncio)':'valore di mercato €/mq dopo i lavori (nella zona o nell’annuncio)');
 return {p,z,s,terr,P,mq,area,acq,rist,oneri,tec,impr,hold,debt,int,totale,val,valMq,agV,utileL,tax,utileN,equity,roi,roiA,marg,canone,rendL,rendN,pMq,mercMq,sconto,mesi,tipoS,aff,target,metric,miss,lavDa,pv}}
function maxOffer(o){const r=calc(o);if(r.miss.length)return null;const f=P=>calc(o,P).metric;
 let lo=0,hi=Math.max(r.val,r.P*2,1000);if(f(lo)<r.target)return 0;if(f(hi)>=r.target)return hi;
 for(let i=0;i<50;i++){const m=(lo+hi)/2;if(f(m)>=r.target)lo=m;else hi=m}return Math.floor(lo/1000)*1000}
function score(o,r){r=r||calc(o);if(r.miss.length)return null;
 const q=r.target>0?r.metric/r.target:0;
 let s=q<=0?Math.max(0,20+q*20):Math.min(80,q*55);
 if(r.sconto!==null)s+=r.sconto>0?Math.min(15,r.sconto/2):Math.max(-10,r.sconto/3);
 if(num(o.voto))s+=(num(o.voto)-3)*2.5;
 return Math.round(Math.max(0,Math.min(100,s)))}
const giud=s=>s===null?['nd','Dati mancanti']:s>=70?['top','Ottima']:s>=55?['ok','Buona']:s>=40?['mid','Al limite']:['ko','Scarsa'];
const badge=s=>{const [c,t]=giud(s);return `<span class="score ${c}" title="${t}"><b>${s===null?'—':s}</b><small>${t}</small></span>`};
const P1=n=>nf.format(Math.round(n*10)/10)+'%';

/* ---------- lettura annuncio ---------- */
const itNum=s=>num(String(s).replace(/\./g,'').replace(',','.'));
function parse(text,link){const t=String(text||'');const o={};const lo=t.toLowerCase();
 const pb=t.match(/(?:prezzo base|offerta minima|base d['’]asta)[^\d€]{0,30}€?\s*([\d.]{4,}(?:,\d{1,2})?)/i);
 if(pb)o.prezzo=itNum(pb[1]);else{const v=[];const re=/(?:€|eur(?:o)?)\s*([\d.]{4,}(?:,\d{1,2})?)|([\d.]{4,}(?:,\d{1,2})?)\s*(?:€|euro)/gi;let m;while((m=re.exec(t)))v.push(itNum(m[1]||m[2]));const ok=v.filter(x=>x>=5000);if(ok.length)o.prezzo=Math.max(...ok)}
 if(/terreno|lotto edificabile|area edificabile|terreni/.test(lo))o.tipo='terreno';
 else if(/palazzina|intero (stabile|edificio|immobile)|cielo[- ]terra|stabile/.test(lo))o.tipo='immobile';
 else if(/cascina|rustico|casale/.test(lo))o.tipo='rustico';
 else if(/villa|casa indipendente|semindipendente|villetta/.test(lo))o.tipo='casa';
 else if(/capannone|negozio|ufficio|locale commerciale|laboratorio/.test(lo))o.tipo='commerciale';
 else o.tipo='appartamento';
 const sq=t.match(/(\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?\s*(?:m²|m\^2|mq|m2|metri quadr)/i);
 if(sq){const v=itNum(sq[1]);if(o.tipo==='terreno')o.lotto=v;else o.mq=v}
 const lc=t.match(/(\d+)\s*local/i);if(lc)o.locali=+lc[1];
 const pi=t.match(/piano\s*(terra|rialzato|seminterrato|ultimo|\d+[°ºo]?)/i);if(pi)o.piano=pi[1];
 if(/asta|tribunale|vendita giudiziaria|esecuzione immobiliare|prezzo base|offerta minima/.test(lo))o.asta=true;
 if(/da ristrutturare|completamente da ristrutturare|ristrutturazione totale|da rifare/.test(lo))o.stato='pesante';
 else if(/da rimodernare|da rinnovare|da sistemare|parzialmente/.test(lo))o.stato='medio';
 else if(/ristrutturato|nuova costruzione|ottimo stato|nuovo/.test(lo))o.stato='nessuno';
 else if(/buono stato|abitabile/.test(lo))o.stato='leggero';
 const z=L('zone').find(z=>z.nome&&lo.includes(low(z.nome)))||null;if(z){o.zona=z.id;o.comune=z.comune||''}
 if(!o.comune){const cs=[...new Set([...L('zone').map(z=>z.comune),...L('strategie').flatMap(comuni)].filter(Boolean))];const c=cs.find(c=>new RegExp('\\b'+c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','i').test(t));if(c){o.comune=c;if(!o.zona){const zz=L('zone').find(z=>low(z.comune)===low(c));if(zz)o.zona=zz.id}}}
 const first=t.split('\n').map(x=>x.trim()).find(x=>x.length>6);o.titolo=first?first.slice(0,90):'';
 try{if(link){const u=new URL(link);o.fonte=u.hostname.replace(/^www\./,'')}}catch(e){}
 return o}
const safeUrl=u=>{try{const x=new URL(u);return /^https?:$/.test(x.protocol)?x.href:''}catch(e){return ''}};

/* ---------- interfaccia ---------- */
let tab='opp',ff='attive',fs='tutte',srt='score';
const TABS={opp:'Opportunità',cerca:'Cerca sui portali',budget:'Budget e strategie',zone:'Zone e valori di mercato',param:'Parametri di calcolo'};
function view(){const {sel,kind}=state();
 if(kind==='opportunita')return C.opportunita[sel]?vOpp(C.opportunita[sel]):'<p class="empty">Opportunità non trovata. <a href="#investimenti">Torna all’elenco</a></p>';
 return `<div class="head"><h1>Investimenti</h1></div>
 <div class="tabs" role="tablist">${Object.entries(TABS).map(([k,v])=>`<button class="tab ${tab===k?'on':''}" role="tab" aria-selected="${tab===k}" data-act="scTab" data-t="${k}">${v}</button>`).join('')}</div>
 ${({opp:vList,cerca:vCerca,budget:vBudget,zone:vZone,param:vParam})[tab]()}`}

function kpis(){const all=L('opportunita');const att=all.filter(o=>o.fase!=='scartata'&&o.fase!=='acquistata');
 const sc=att.map(o=>score(o)).filter(s=>s!==null);const top=sc.filter(s=>s>=70).length;
 const cap=L('strategie').filter(s=>s.attiva!==false).reduce((a,s)=>a+num(s.capitale),0);
 const imp=all.filter(o=>IMPEGNO.includes(o.fase)).reduce((a,o)=>a+calc(o).equity,0);
 return `<div class="kpis"><div><span>Opportunità aperte</span><b>${att.length}</b><small>${all.length} in archivio</small></div>
 <div><span>Ottime (punteggio ≥ 70)</span><b class="${top?'pos':''}">${top}</b><small>${sc.length} con dati completi</small></div>
 <div><span>Capitale impegnato</span><b>${E(imp)}</b><small>${cap?`su ${E(cap)} allocati · liberi ${E(cap-imp)}`:'imposta il capitale in Budget e strategie'}</small></div></div>`}

function vList(){
 const str=L('strategie').sort((a,b)=>num(a.min)-num(b.min));
 let all=L('opportunita').map(o=>{const r=calc(o);return{o,r,s:score(o,r)}});
 all=all.filter(({o})=>ff==='tutte'||(ff==='attive'?o.fase!=='scartata'&&o.fase!=='acquistata':o.fase===ff));
 if(fs!=='tutte')all=all.filter(({r})=>(r.s&&r.s.id)===fs);
 all.sort(srt==='score'?(a,b)=>(b.s??-1)-(a.s??-1):srt==='prezzo'?(a,b)=>a.r.P-b.r.P:(a,b)=>String(b.o.data||'').localeCompare(String(a.o.data||'')));
 return `${kpis()}
 <section class="card"><h2>Aggiungi un annuncio</h2><p class="mute" style="margin:6px 0 12px">Apri l’annuncio sul portale, seleziona tutto il testo della pagina (o la parte con prezzo e caratteristiche), copialo e incollalo qui. L’app legge prezzo, metri quadri, locali, stato e se è un’asta: controlla poi i dati nella scheda.</p>
 <div class="form" style="grid-template-columns:1fr">${fld('Link dell’annuncio','<input id="sclink" type="url" inputmode="url" placeholder="https://…">')}${fld('Testo dell’annuncio','<textarea id="sctxt" rows="5" placeholder="Incolla qui il testo copiato dall’annuncio"></textarea>')}</div>
 <div class="add"><button class="btn pri" data-act="scParse">Analizza annuncio</button><button class="btn" data-act="scNew">Inserisci a mano</button></div></section>
 <div class="sortr"><input class="search" type="search" data-q placeholder="Cerca per titolo, comune, note" aria-label="Cerca opportunità">
 <select data-scf="ff" aria-label="Fase"><option value="attive" ${ff==='attive'?'selected':''}>Aperte</option><option value="tutte" ${ff==='tutte'?'selected':''}>Tutte</option>${Object.entries(FASI).map(([k,v])=>`<option value="${k}" ${ff===k?'selected':''}>${v}</option>`).join('')}</select>
 <select data-scf="fs" aria-label="Strategia"><option value="tutte">Tutte le strategie</option>${str.map(s=>`<option value="${esc(s.id)}" ${fs===s.id?'selected':''}>${esc(s.nome)}</option>`).join('')}</select>
 <select data-scf="srt" aria-label="Ordina"><option value="score" ${srt==='score'?'selected':''}>Migliori prima</option><option value="data" ${srt==='data'?'selected':''}>Più recenti</option><option value="prezzo" ${srt==='prezzo'?'selected':''}>Prezzo crescente</option></select></div>
 <div class="list">${all.map(({o,r,s})=>{const mo=maxOffer(o);const st=r.s;
  return `<a class="row opp" href="#opportunita-${esc(o.id)}" data-t="${esc(low([o.titolo,o.comune,o.note,o.indirizzo].join(' ')))}">${badge(s)}<div class="oi"><b>${esc(o.titolo||'Senza titolo')}</b>
  <span>${esc([TIPI[o.tipo]||'',o.comune,r.terr?(r.area?nf.format(r.area)+' mq edificabili':''):(r.mq?nf.format(r.mq)+' mq':''),o.asta?'asta':''].filter(Boolean).join(' · '))}</span>
  <span class="chip ${esc(o.fase||'nuova')}">${FASI[o.fase||'nuova']}</span>${st?` <span class="chip">${esc(st.nome)}</span>`:' <span class="chip">fuori dalle strategie</span>'}</div>
  <div class="r"><b>${r.P?E(r.P):'—'}</b><span>${r.miss.length?'dati mancanti':(r.aff?'rendita netta '+P1(r.rendN):'ROI '+P1(r.roi))}</span>${mo!==null?`<span>offerta max ${E(mo)}</span>`:''}</div></a>`}).join('')||'<p class="empty">Nessuna opportunità. Usa “Cerca sui portali” per trovare annunci, poi incollali qui sopra.</p>'}</div>`}

function vOpp(o){const c=`data-c="opportunita" data-id="${esc(o.id)}"`,p=par(),r=calc(o);const terr=o.tipo==='terreno';
 const zs=L('zone').sort((a,b)=>String(a.nome).localeCompare(String(b.nome)));const z=C.zone[o.zona];
 const link=safeUrl(o.link);const n=(k,l,ph)=>fld(l,inp(c,k,num(o[k])||'','number',1,ph));
 const pvs=L('preventivi').sort((a,b)=>String(b.numero).localeCompare(String(a.numero)));
 return `<a class="back" href="#investimenti">‹ Tutte le opportunità</a>
 <div class="head"><h1>${esc(o.titolo||'Opportunità')}</h1><div class="acts">${link?`<a class="btn" style="display:inline-flex;align-items:center;text-decoration:none" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Apri annuncio ↗</a>`:''}<button class="btn" data-act="scDup" data-id="${esc(o.id)}">Duplica</button>${delBtn('opportunita',o.id,'Elimina')}</div></div>
 <div class="split"><div>
 <section class="card"><h2>Annuncio</h2><div class="form" style="margin-top:12px">
 ${fld('Titolo',inp(c,'titolo',o.titolo),'w')}${fld('Link',inp(c,'link',o.link,'url'),'w')}
 ${fld('Tipo',selx(c,'tipo',o.tipo||'appartamento',Object.entries(TIPI)))}${fld('Fase',selx(c,'fase',o.fase||'nuova',Object.entries(FASI)))}${fld('Trovato il',inp(c,'data',o.data,'date'))}
 ${fld('Comune',inp(c,'comune',o.comune))}${fld('Zona (valori di mercato)',selx(c,'zona',o.zona||'',[['','— nessuna —'],...zs.map(z=>[z.id,z.nome+(z.comune&&!low(z.nome).includes(low(z.comune))?' ('+z.comune+')':'')])]))}${fld('Indirizzo',inp(c,'indirizzo',o.indirizzo))}
 ${fld('Strategia',selx(c,'str',o.str||'',[['','Automatica'+(r.s&&!o.str?': '+r.s.nome:'')],...L('strategie').map(s=>[s.id,s.nome])]))}${fld('Fonte',inp(c,'fonte',o.fonte,'text',0,'immobiliare.it, agenzia, passaparola…'))}${fld('Il tuo voto (1–5)',selx(c,'voto',String(o.voto||''),[['','—'],['1','1 · no'],['2','2'],['3','3 · neutro'],['4','4'],['5','5 · mi piace molto']]))}
 <label class="chk" style="align-self:end"><input type="checkbox" ${c} data-k="asta" ${o.asta?'checked':''}> Asta giudiziaria (niente agenzia)</label></div></section>
 <section class="card"><h2>${terr?'Terreno e progetto':'Immobile e lavori'}</h2><div class="form" style="margin-top:12px">
 ${n('prezzo','Prezzo richiesto / base d’asta €')}${n('offerta','La tua offerta € (facoltativa)','uguale al prezzo')}
 ${terr?`${n('lotto','Superficie del lotto mq')}${n('indice','Indice edificabile mq/mq','es. 0,4')}${n('slp','Superficie edificabile mq',r.area?nf.format(r.area)+' calcolata':'lotto × indice')}
  ${n('costrMq','Costo di costruzione €/mq',nf.format(p.costr)+' da parametri')}${n('oneriMq','Oneri di urbanizzazione €/mq',nf.format(p.oneri)+' da parametri')}${n('valMq','Vendita del nuovo €/mq',z&&(num(z.vNuovo)||num(z.vRis))?nf.format(num(z.vNuovo)||num(z.vRis))+' dalla zona':'')}`
 :`${n('mq','Superficie commerciale mq')}${fld('Locali',inp(c,'locali',o.locali,'text'))}${fld('Piano',inp(c,'piano',o.piano))}
  ${fld('Stato',selx(c,'stato',o.stato||'medio',Object.entries(STATO)))}${n('ristMq','Lavori €/mq',nf.format(p['rist_'+(o.stato||'medio')]||0)+' da parametri')}${n('valMq','Valore dopo i lavori €/mq',z&&num(z.vRis)?nf.format(num(z.vRis))+' dalla zona':'')}
  ${n('affMq','Affitto €/mq al mese',z&&num(z.affitto)?nf.format(num(z.affitto))+' dalla zona':'')}${n('canone','Oppure canone mensile €')}`}
 ${n('mesi','Durata operazione mesi',String(terr?p.mesiSvil:p.mesiFlip))}
 ${fld('Preventivo lavori collegato',selx(c,'prev',o.prev||'',[['','— nessuno: stima a €/mq —'],...pvs.map(v=>[v.id,v.numero+' · '+(v.oggetto||v.cliente||'')])]),'w')}</div>
 <div class="add">${o.prev&&C.preventivi[o.prev]?`<a class="btn" style="display:inline-flex;align-items:center;text-decoration:none" href="#preventivo-${esc(o.prev)}">Apri il preventivo</a>`:`<button class="btn" data-act="scPrev" data-id="${esc(o.id)}">Crea preventivo lavori</button>`}</div>
 <p class="sample">Col preventivo collegato i lavori si calcolano con il vostro costo interno delle voci (il prezzo di vendita se i costi mancano): è il vantaggio di chi ristruttura in proprio.</p></section>
 <section class="card"><h2>Note</h2><textarea ${c} data-k="note" rows="4" style="margin-top:10px" placeholder="Sopralluogo, vincoli, condominio, conformità urbanistica, contatti…">${esc(o.note)}</textarea>
 ${o.testo?`<details style="margin-top:10px"><summary class="mute">Testo originale dell’annuncio</summary><p style="white-space:pre-wrap;font-size:14px">${esc(o.testo)}</p></details>`:''}</section>
 </div><aside class="tot" id="oan">${an(o)}</aside></div>`}

function an(o){const r=calc(o),s=score(o,r),mo=maxOffer(o),[,g]=giud(s);
 const row=(a,b,cl)=>`<div><dt>${a}</dt><dd class="${cl||''}">${b}</dd></div>`;
 return `<div class="sch">${badge(s)}<div><b>${g}</b><br><small>${r.s?'Strategia: '+esc(r.s.nome):'Fuori da tutte le strategie'} · obiettivo ${r.aff?'rendita netta':'ROI'} ${P1(r.target)}</small></div></div>
 ${r.miss.length?`<p class="miss">Per il calcolo manca: ${r.miss.join(', ')}.</p>`:''}
 <dl>${row('Prezzo'+(num(o.offerta)?' (offerta)':''),E(r.P))}${row(o.asta?'Imposte e notaio':'Imposte, notaio e agenzia',E(r.acq))}
 ${row(r.terr?'Costruzione':'Lavori · '+esc(r.lavDa),E(r.rist))}${r.oneri?row('Oneri di urbanizzazione',E(r.oneri)):''}${row('Tecnici e pratiche',E(r.tec))}${row('Imprevisti',E(r.impr))}
 ${row(`Gestione ${nf.format(r.mesi)} mesi`,E(r.hold))}${r.int?row('Interessi mutuo',E(r.int)):''}</dl>
 <div class="lab">Investimento totale</div><span class="big">${E(r.totale)}</span>
 ${r.debt?`<small>di cui capitale proprio ${E(r.equity)}</small>`:''}
 <div class="int"><dl>${row('Valore di vendita'+(r.valMq?` (${E(r.valMq)}/mq)`:''),E(r.val))}${row('Agenzia in vendita','− '+E(r.agV))}
 ${row('Utile lordo',E(r.utileL),r.utileL<0?'neg':'')}${row('Tasse '+P1(r.p.tasse),'− '+E(r.tax))}${row('Utile netto',E(r.utileN),r.utileN<0?'neg':'')}
 ${row('ROI sul capitale',P1(r.roi))}${row('ROI annuo',P1(r.roiA))}${row('Margine sulla vendita',P1(r.marg))}
 ${r.terr?'':row('Affitto annuo',r.canone?E(r.canone):'—')+row('Rendita lorda / netta',r.canone?P1(r.rendL)+' / '+P1(r.rendN):'—')}
 ${r.pMq?row('Prezzo al mq',E(r.pMq)+(r.mercMq?` · mercato ${E(r.mercMq)}`:'')):''}${r.sconto!==null?row('Sconto sul mercato',P1(r.sconto),r.sconto<0?'neg':''):''}</dl>
 <div class="lab">Offerta massima per ${r.aff?'una rendita netta':'un ROI'} del ${P1(r.target)}</div><span class="mgbig">${mo===null?'—':E(mo)}</span>
 ${mo!==null&&r.P?`<small>${mo>=r.P?'Il prezzo richiesto rientra nell’obiettivo':'Il prezzo richiesto è sopra di '+E(r.P-mo)+' ('+P1((r.P-mo)/r.P*100)+')'}</small>`:''}</div>`}

function vCerca(){const st=L('strategie').filter(s=>s.attiva!==false).sort((a,b)=>num(a.min)-num(b.min));
 if(!st.length)return `<p class="empty">Crea prima una strategia con budget e comuni in “Budget e strategie”.</p><button class="btn pri" data-act="scSeed">Crea strategie di esempio</button>`;
 const slug=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/['’]/g,'-').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 const enc=s=>encodeURIComponent(String(s||'').trim()).replace(/%20/g,'+');
 const links=(s,cm)=>{const terr=(s.tipi||[]).length&&s.tipi.every(t=>t==='terreno');const case_=!(s.tipi||[]).length||s.tipi.some(t=>t!=='terreno');
  const tipo=terr?'terreno edificabile':((s.tipi||[]).length===1?TIPI[s.tipi[0]].split(' /')[0].toLowerCase():'immobile');
  const v={comune:slug(cm),provincia:slug(s.provincia||cm),min:Math.round(num(s.min))||'',max:Math.round(num(s.max))||'',luogo:enc(cm),parole:enc(s.parole||''),tipo:enc(tipo)};
  return portali().filter(x=>x.url&&(x.per==='tutti'||(x.per==='terreni'&&(s.tipi||[]).includes('terreno'))||(x.per==='case'&&case_))).map(x=>{const u=safeUrl(String(x.url).replace(/\{(\w+)\}/g,(a,k)=>k in v?v[k]:a).replace(/\+{2,}/g,'+').replace(/q=\+/,'q='));
   return u?`<a class="btn plink" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(x.nome)}${x.per!=='tutti'&&case_&&(s.tipi||[]).includes('terreno')?' · '+x.per:''} ↗</a>`:''}).join('')};
 return `<p class="mute" style="margin-bottom:14px">Ogni pulsante apre il portale con i filtri della strategia (comune e fascia di prezzo). Sul portale salva la ricerca per ricevere gli avvisi via email; quando trovi un annuncio interessante copialo e incollalo in “Opportunità”. Se un portale cambia il formato degli indirizzi si corregge in “Parametri di calcolo”.</p>
 ${st.map(s=>{const cs=comuni(s);return `<section class="card" style="--c:${esc(s.colore||'#1f6feb')}"><div class="ttl"><span class="dot"></span><h2>${esc(s.nome)}</h2></div>
 <p class="mute">${STRAT[s.tipo]||''} · ${E(s.min)} – ${E(s.max)}${(s.tipi||[]).length?' · '+s.tipi.map(t=>TIPI[t]).join(', '):''}${s.parole?' · “'+esc(s.parole)+'”':''}</p>
 ${cs.length?cs.map(cm=>`<div class="pcom"><b>${esc(cm)}</b><div class="acts">${links(s,cm)}</div></div>`).join(''):'<p class="miss">Aggiungi almeno un comune alla strategia per creare i link.</p>'}</section>`}).join('')}`}

function vBudget(){const st=L('strategie').sort((a,b)=>num(a.min)-num(b.min));const opp=L('opportunita');
 return `<div class="head"><p class="mute" style="max-width:720px">Ogni strategia è una fascia di investimento: prezzo d’acquisto minimo e massimo, capitale che vuoi dedicarle, rendimento minimo, comuni e tipi di immobile. Le opportunità vengono assegnate in automatico alla prima strategia in cui rientrano.</p><div class="acts">${st.length?'':'<button class="btn" data-act="scSeed">Crea strategie di esempio</button>'}<button class="btn pri" data-act="scNewStr">+ Nuova strategia</button></div></div>
 <div class="grid">${st.map(s=>{const c=`data-c="strategie" data-id="${esc(s.id)}"`;const mine=opp.filter(o=>strOf(o)===s&&o.fase!=='scartata');
  const imp=mine.filter(o=>IMPEGNO.includes(o.fase)).reduce((a,o)=>a+calc(o).equity,0);const sc=mine.map(o=>score(o)).filter(x=>x!==null);const cap=num(s.capitale);
  return `<section class="card" style="--c:${esc(s.colore||'#1f6feb')}"><div class="ttl"><span class="dot"></span>${inp(c,'nome',s.nome,'text',0,'Nome strategia')}${delBtn('strategie',s.id)}</div>
  <div class="form" style="grid-template-columns:repeat(2,minmax(0,1fr))">
  ${fld('Obiettivo',selx(c,'tipo',s.tipo||'flip',Object.entries(STRAT)),'w')}
  ${fld('Prezzo da €',inp(c,'min',s.min,'number',1))}${fld('Prezzo fino a €',inp(c,'max',s.max,'number',1))}
  ${fld('Capitale allocato €',inp(c,'capitale',s.capitale,'number',1))}${s.tipo==='affitto'?fld('Rendita netta minima %',inp(c,'rendMin',s.rendMin,'number',1,String(par().rend))):fld('ROI minimo %',inp(c,'roiMin',s.roiMin,'number',1,String(par().roi)))}
  ${fld('Comuni (separati da virgola)',inp(c,'comuni',s.comuni,'text',0,'Torino, Moncalieri, Collegno'),'w')}
  ${fld('Provincia (per Idealista)',inp(c,'provincia',s.provincia,'text',0,'Torino'))}${fld('Parole chiave',inp(c,'parole',s.parole,'text',0,'da ristrutturare'))}</div>
  <div style="margin-top:10px">${Object.entries(TIPI).map(([k,v])=>`<label class="chk"><input type="checkbox" data-stipo="${esc(s.id)}" value="${k}" ${(s.tipi||[]).includes(k)?'checked':''}> ${v}</label>`).join('')}</div>
  <label class="chk"><input type="checkbox" ${c} data-k="attiva" ${s.attiva!==false?'checked':''}> Strategia attiva</label>
  <div class="stats"><div><span>Opportunità aperte</span><b>${mine.length}</b></div><div><span>Ottime</span><b>${sc.filter(x=>x>=70).length}</b></div>
  <div><span>Capitale impegnato</span><b>${E(imp)}</b></div><div><span>Capitale libero</span><b class="${cap&&cap-imp<0?'neg':''}">${cap?E(cap-imp):'—'}</b></div></div>
  ${cap?`<div class="bar" style="margin-top:10px"><span class="mute">Impegnato</span><span class="mute">${P1(Math.min(999,imp/cap*100))}</span><i><em style="width:${Math.min(100,imp/cap*100)}%"></em></i></div>`:''}</section>`}).join('')||'<p class="empty">Nessuna strategia. Crea quelle di esempio e adattale al tuo budget.</p>'}</div>`}

function vZone(){const zs=L('zone').sort((a,b)=>String(a.comune).localeCompare(String(b.comune))||String(a.nome).localeCompare(String(b.nome)));
 const ml=(z,k,l,n)=>`<label class="m"><span>${l}</span>${inp(`data-c="zone" data-id="${esc(z.id)}"`,k,n?(num(z[k])||''):z[k],n?'number':'text',n)}</label>`;
 return `<div class="head"><p class="mute" style="max-width:760px">I valori €/mq della zona servono a stimare quanto vale l’immobile dopo i lavori, se il prezzo è sotto il mercato e quanto renderebbe in affitto. Prendili dalle <a href="https://www1.agenziaentrate.gov.it/servizi/geopoi_omi/index.php" target="_blank" rel="noopener noreferrer">quotazioni OMI dell’Agenzia delle Entrate</a> o dalle pagine “mercato immobiliare” dei portali, e correggili con la tua esperienza.</p><button class="btn pri" data-act="scNewZona">+ Nuova zona</button></div>
 <section class="card"><div class="lr zn lh"><span>Zona</span><span>Comune</span><span>Da ristrutturare €/mq</span><span>Ristrutturato €/mq</span><span>Nuovo €/mq</span><span>Affitto €/mq/mese</span><span></span></div>
 ${zs.map(z=>`<div class="lr zn">${ml(z,'nome','Zona')}${ml(z,'comune','Comune')}${ml(z,'vDa','Da ristrutturare €/mq',1)}${ml(z,'vRis','Ristrutturato €/mq',1)}${ml(z,'vNuovo','Nuovo €/mq',1)}${ml(z,'affitto','Affitto €/mq/mese',1)}${delBtn('zone',z.id)}</div>`).join('')||'<p class="empty">Nessuna zona. Aggiungi i quartieri o i comuni che ti interessano.</p>'}</section>`}

function vParam(){const p=C.scoutcfg.param||{},d=DEFP,c='data-c="scoutcfg" data-id="param"';
 const f=(k,l)=>fld(l,inp(c,k,p[k]??'','number',1,nf.format(d[k])));
 return `<section class="card"><h2>Lavori (stima a €/mq)</h2><p class="mute" style="margin:6px 0 12px">Costi di ristrutturazione al mq per stato dell’immobile. Se fate i lavori voi, mettete il vostro costo e non il prezzo al cliente.</p>
 <div class="form">${f('rist_pesante','Completa €/mq')}${f('rist_medio','Media €/mq')}${f('rist_leggero','Leggera €/mq')}${f('tecn','Tecnici e pratiche % sui lavori')}${f('imprev','Imprevisti % sui lavori')}${f('costr','Nuova costruzione €/mq')}${f('oneri','Oneri di urbanizzazione €/mq')}</div></section>
 <section class="card"><h2>Acquisto, vendita e tempi</h2><div class="form" style="margin-top:12px">${f('acq','Imposte e notaio % sul prezzo')}${f('agAcq','Agenzia in acquisto % (IVA inclusa)')}${f('agVend','Agenzia in vendita % (IVA inclusa)')}
 ${f('mensili','Spese di gestione € al mese')}${f('mesiFlip','Durata ristrutturazione e vendita mesi')}${f('mesiSvil','Durata costruzione e vendita mesi')}${f('tasse','Tasse % sull’utile')}${f('leva','Quota del prezzo finanziata %')}${f('tasso','Tasso del finanziamento % annuo')}</div>
 <p class="sample">Imposte d’acquisto: per una società che compra da un privato l’imposta di registro è il 9% del prezzo, più notaio e volture; per una persona fisica si paga sul valore catastale ed è molto meno. Verificate con il notaio caso per caso.</p></section>
 <section class="card"><h2>Obiettivi e affitti</h2><div class="form" style="margin-top:12px">${f('roi','ROI minimo predefinito %')}${f('rend','Rendita netta minima predefinita %')}${f('speseAff','Spese e tasse sull’affitto % del canone')}</div></section>
 <section class="card"><h2>Indirizzi dei portali</h2><p class="mute" style="margin:6px 0 12px">Segnaposto disponibili: {comune} {provincia} {min} {max} {luogo} {parole} {tipo}. “Per” decide quando mostrarlo: case, terreni o tutti.</p>
 ${portali().map((x,i)=>`<div class="lr pt"><label class="m"><span>Nome</span><input data-pi="${i}" data-pf="nome" value="${esc(x.nome)}"></label><label class="m"><span>Per</span><select data-pi="${i}" data-pf="per">${['case','terreni','tutti'].map(v=>`<option ${x.per===v?'selected':''}>${v}</option>`).join('')}</select></label><label class="m"><span>Indirizzo</span><input data-pi="${i}" data-pf="url" value="${esc(x.url)}"></label><button class="x" data-act="scDelPort" data-i="${i}" aria-label="Elimina">×</button></div>`).join('')}
 <div class="add"><button class="btn" data-act="scAddPort">+ Aggiungi portale</button><button class="btn" data-act="scResetPort">Ripristina i portali predefiniti</button></div></section>`}

/* ---------- azioni ---------- */
const newOpp=x=>{const id=uid();const o={id,titolo:'',link:'',tipo:'appartamento',fase:'nuova',data:iso(new Date()),comune:'',zona:'',indirizzo:'',stato:'medio',prezzo:0,mq:0,note:'',...x};C.opportunita[id]=o;save('opportunita',id);location.hash='opportunita-'+id};
const PALS=['#1f6feb','#e8590c','#2f9e44','#ae3ec9','#0c8599','#b08900'];
const SEED=[
 {nome:'Piccoli tagli da affittare',tipo:'affitto',min:40000,max:120000,capitale:150000,rendMin:6,tipi:['appartamento'],parole:''},
 {nome:'Appartamenti da ristrutturare e rivendere',tipo:'flip',min:60000,max:250000,capitale:300000,roiMin:20,tipi:['appartamento','casa'],parole:'da ristrutturare'},
 {nome:'Immobili interi e frazionamenti',tipo:'flip',min:250000,max:900000,capitale:600000,roiMin:25,tipi:['immobile','casa','rustico'],parole:'da ristrutturare'},
 {nome:'Terreni edificabili',tipo:'sviluppo',min:50000,max:600000,capitale:500000,roiMin:25,tipi:['terreno'],parole:'edificabile'}];
const A={
 scTab(b){tab=b.dataset.t;render()},
 scParse(){const t=(document.getElementById('sctxt')||{}).value||'',l=((document.getElementById('sclink')||{}).value||'').trim();
  if(!t.trim()&&!l){toast('Incolla il testo o il link dell’annuncio');return}
  const o=parse(t,l);newOpp({...o,link:l,testo:t.slice(0,6000)});toast(o.prezzo?'Annuncio letto: controlla i dati':'Prezzo non trovato: inseriscilo a mano')},
 scNew(){newOpp({})},
 scDup(b){const o=C.opportunita[b.dataset.id];if(!o)return;const n=JSON.parse(JSON.stringify(o));delete n.id;n.titolo=(n.titolo||'')+' (copia)';n.prev='';newOpp(n);toast('Duplicata: utile per confrontare scenari')},
 scPrev(b){const o=C.opportunita[b.dataset.id];if(!o)return;const p=newPrevObj();p.cliente='Investimento interno';p.oggetto='Ristrutturazione '+(o.titolo||'');p.indirizzo=[o.indirizzo,o.comune].filter(Boolean).join(', ');p.note='';C.preventivi[p.id]=p;save('preventivi',p.id);o.prev=p.id;save('opportunita',o.id);location.hash='preventivo-'+p.id;toast('Preventivo creato e collegato: inserisci le lavorazioni con i vostri costi')},
 scNewStr(){const id=uid();const n=L('strategie').length;C.strategie[id]={id,nome:'Nuova strategia',tipo:'flip',min:0,max:0,capitale:0,comuni:'',provincia:'',parole:'',tipi:[],attiva:true,colore:PALS[n%PALS.length]};save('strategie',id);tab='budget';render()},
 scSeed(){const cm=(L('zone')[0]||{}).comune||'Torino';SEED.forEach((s,i)=>{const id=uid();C.strategie[id]={id,...s,comuni:cm,provincia:cm,attiva:true,colore:PALS[i]};save('strategie',id)});tab='budget';render();toast('Strategie create: adatta budget e comuni')},
 scNewZona(){const id=uid();C.zone[id]={id,nome:'',comune:'',vDa:0,vRis:0,vNuovo:0,affitto:0};save('zone',id);render();const r=document.querySelectorAll('.lr.zn input[data-k="nome"]');r.length&&r[r.length-1].focus()},
 scAddPort(){const p=ensureP();p.portali=[...portali(),{id:uid(),nome:'Nuovo portale',per:'tutti',url:'https://'}];save('scoutcfg','param');render()},
 scDelPort(b){if(!arm(b))return;const p=ensureP();p.portali=portali().filter((x,i)=>i!==num(b.dataset.i));save('scoutcfg','param');render()},
 scResetPort(b){if(!arm(b))return;const p=ensureP();delete p.portali;save('scoutcfg','param');render();toast('Portali predefiniti ripristinati')}
};

/* ---------- eventi ---------- */
function input(el){
 if(el.dataset.pi!==undefined&&el.tagName!=='SELECT'){const p=ensureP();p.portali=portali().map(x=>({...x}));const x=p.portali[num(el.dataset.pi)];if(x){x[el.dataset.pf]=el.value;save('scoutcfg','param')}return true}
 if(el.dataset.scf!==undefined||el.dataset.stipo!==undefined)return true;
 return false}
function change(el){
 if(el.dataset.scf!==undefined){({ff:()=>ff=el.value,fs:()=>fs=el.value,srt:()=>srt=el.value})[el.dataset.scf]();render();return true}
 if(el.dataset.stipo!==undefined){const s=C.strategie[el.dataset.stipo];if(!s)return true;const t=new Set(s.tipi||[]);el.checked?t.add(el.value):t.delete(el.value);s.tipi=[...t];save('strategie',s.id);render();return true}
 if(el.dataset.pi!==undefined&&el.tagName==='SELECT'){const p=ensureP();p.portali=portali().map(x=>({...x}));const x=p.portali[num(el.dataset.pi)];if(x){x[el.dataset.pf]=el.value;save('scoutcfg','param')}return true}
 return false}
// Dopo la modifica di un campo: aggiorna l'analisi senza ridisegnare il modulo.
function after(c){const {kind,sel}=state();if(kind==='opportunita'){const o=C.opportunita[sel],a=document.getElementById('oan');if(o&&a)a.innerHTML=an(o)}}
return {view,A,input,change,after,ensureP}}
