// Collegamento a Firebase: accesso, database con cache offline e separazione dei dati riservati.
// I costi (e quindi i margini, e le analisi delle voci) stanno in raccolte "priv_*" che solo l'ufficio può leggere:
// il telefono di un caposquadra non li riceve mai.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import {getAuth,connectAuthEmulator,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,signOut,reload} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import {initializeFirestore,connectFirestoreEmulator,persistentLocalCache,persistentMultipleTabManager,collection,doc,onSnapshot,writeBatch,getDoc} from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js';

export const configured=!!(firebaseConfig&&firebaseConfig.apiKey&&!String(firebaseConfig.apiKey).startsWith('INCOLLA'));
const app=configured?initializeApp(firebaseConfig):null;
export const auth=app?getAuth(app):null;
if(auth)auth.languageCode='it';
let fs=null;
if(app){try{fs=initializeFirestore(app,{localCache:persistentLocalCache({tabManager:persistentMultipleTabManager()})})}catch(e){fs=initializeFirestore(app,{})}}
// Per le prove in locale: apri l'app con ?emulatori per usare gli emulatori di Firebase.
if(app&&/^(localhost|127\.0\.0\.1)$/.test(location.hostname)&&new URLSearchParams(location.search).has('emulatori')){connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});connectFirestoreEmulator(fs,'127.0.0.1',8080)}

/* Campi riservati: per ogni raccolta, cosa togliere dal documento pubblico e salvare in priv_<raccolta>. */
const PRIV={
 listino:{split:d=>({costo:d.costo??0,an:d.an??null}),strip:d=>{delete d.costo;delete d.an}},
 operai:{split:d=>({costo:d.costo??0}),strip:d=>{delete d.costo}},
 preventivi:{split:d=>({righe:Object.fromEntries((d.righe||[]).map(r=>[r.id,r.costo??0])),an:Object.fromEntries((d.righe||[]).filter(r=>r.an).map(r=>[r.id,r.an]))}),strip:d=>{(d.righe||[]).forEach(r=>{delete r.costo;delete r.an})}},
 config:{split:(d,id)=>id==='impresa'?{ricarico:d.ricarico??'',ricaricoMat:d.ricaricoMat??'',costoOrario:d.costoOrario??''}:matPrezzi(d),
  strip:(d,id)=>{if(id==='impresa'){delete d.ricarico;delete d.ricaricoMat;delete d.costoOrario}else eachComp(d,o=>{delete o.prezzo})}}
};
// config/materiali: {lavorazione:{componente:{resa,conf,prezzo}}}: il prezzo d'acquisto è riservato.
function eachComp(d,f){for(const m in d||{})for(const c in d[m]||{})if(d[m][c]&&typeof d[m][c]==='object')f(d[m][c],m,c)}
function matPrezzi(d){const o={};eachComp(d,(x,m,c)=>{if(x.prezzo!==undefined)(o[m]=o[m]||{})[c]={prezzo:x.prezzo}});return o}
export const PRIV_COLS=Object.keys(PRIV);
const privOf=(c,id)=>{const p=PRIV[c];return p&&(c!=='config'||id==='impresa'||id==='materiali')?p:null};
/* Rimette i campi riservati nel documento letto. */
export function mergePriv(c,id,d,pv){if(!d||!pv)return d;const p=privOf(c,id);if(!p)return d;
 if(c==='preventivi'){const m=pv.righe||{},a=pv.an||{};(d.righe||[]).forEach(r=>{if(r.id in m)r.costo=m[r.id];if(r.id in a)r.an=a[r.id]});return d}
 if(c==='config'&&id==='materiali'){for(const m in pv)for(const k in pv[m]){d[m]=d[m]||{};d[m][k]=Object.assign(d[m][k]||{},pv[m][k])}return d}
 return Object.assign(d,pv)}

let canPriv=false;
export function setRole(r){canPriv=r==='ufficio'}
const clone=o=>JSON.parse(JSON.stringify(o));

/* Stessa interfaccia usata dall'app: collection(c).onSnapshot, doc(path).set/delete/onSnapshot. */
export const db=fs&&{
 collection:c=>({onSnapshot:(f,err)=>onSnapshot(collection(fs,c),s=>f({docs:s.docs.map(d=>({id:d.id,data:()=>d.data()})),metadata:s.metadata}),err)}),
 doc:path=>{const [c,id]=path.split('/');return{
  async set(data){const b=writeBatch(fs);const p=privOf(c,id);
   if(p){const pub=clone(data);p.strip(pub,id);b.set(doc(fs,c,id),pub);if(canPriv)b.set(doc(fs,'priv_'+c,id),p.split(data,id))}
   else b.set(doc(fs,c,id),data);
   await b.commit()},
  async delete(){const b=writeBatch(fs);b.delete(doc(fs,c,id));if(privOf(c,id)&&canPriv)b.delete(doc(fs,'priv_'+c,id));await b.commit()},
  onSnapshot:(f,err)=>onSnapshot(doc(fs,c,id),d=>f({exists:d.exists(),data:()=>d.data(),metadata:d.metadata}),err),
  async get(){const d=await getDoc(doc(fs,c,id));return d.exists()?d.data():null}}}
};

export const A={
 onUser:f=>auth?onAuthStateChanged(auth,f):f(null),
 login:(e,p)=>signInWithEmailAndPassword(auth,e,p),
 async signup(e,p){const r=await createUserWithEmailAndPassword(auth,e,p);await sendEmailVerification(r.user);return r},
 resend:()=>auth.currentUser&&sendEmailVerification(auth.currentUser),
 reset:e=>sendPasswordResetEmail(auth,e),
 async refresh(){if(auth.currentUser){await reload(auth.currentUser);await auth.currentUser.getIdToken(true)}return auth.currentUser},
 logout:()=>signOut(auth)
};
