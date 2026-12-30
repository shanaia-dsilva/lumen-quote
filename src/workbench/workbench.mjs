import { createPricing } from './pricing.js';
import { drawingFiles } from './drawing-files.js';

'use strict';
/* ================= helpers ================= */
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=v=>+v||0, r2=v=>Math.round((v+Number.EPSILON)*100)/100;
/* Money, dates and tax wording follow the country chosen in settings. */
const LOC=()=>(S&&S.set.lang)||'en-AU', CUR=()=>((S&&S.set.currency)||'AUD').toUpperCase();
const TX=()=>(S&&S.set.taxName)||'Tax';
function nf(){const k=LOC()+'|'+CUR();if(nf.k!==k){nf.k=k;try{nf.f=new Intl.NumberFormat(LOC(),{style:'currency',currency:CUR()})}catch(e){nf.f=new Intl.NumberFormat(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}}return nf.f}
const money=v=>nf().format(isFinite(v)?v:0);
const CS=()=>{const p=nf().formatToParts(0).find(x=>x.type==='currency');return p?p.value:'$'};
const withCS=s=>String(s).replace(/\$/g,CS());
const pc=v=>isFinite(v)?(+v).toFixed(1)+'%':'–';
const uid=()=>crypto.randomUUID();
function ymd(d){const z=x=>String(x).padStart(2,'0');return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())}
const today=()=>ymd(new Date());
function addDays(s,k){const d=new Date(s+'T00:00');d.setDate(d.getDate()+Math.round(n(k)));return ymd(d)}
function fmtDate(s){if(!s)return '';const d=new Date(s+'T00:00');return isNaN(d)?'—':d.toLocaleDateString(LOC(),{day:'2-digit',month:'short',year:'numeric'})}
function fmtMin(m){m=n(m);if(m<=0)return '–';if(m<60)return (+m.toFixed(1))+' min';const h=Math.floor(m/60);return h+' h '+Math.round(m-h*60)+' min'}
function bump(no){const m=String(no).match(/^(.*?)(\d+)$/);return m?m[1]+String(+m[2]+1).padStart(m[2].length,'0'):no+'-2'}
function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toast._t);toast._t=setTimeout(()=>t.hidden=true,3800)}

/* ================= material library =================
 * Rows: [thickness mm, sheet cost $, cut speed mm/s, power %, passes, kerf mm, source].
 * Tested rows are settings proven on the NowLaser 150 W. Typical rows are starting points for a 150 W tube.
 * Acrylic prices are the SAS Signage group list (2440×1220). Everything else is an editable estimate. */
const LB='Tested', TY='Typical';
const HZ_CL='Contains chlorine. Lasering it releases hydrochloric acid gas, which is toxic and corrodes the machine. Most laser shops refuse this material.';
function M(id,name,cat,o,rows){const L=o.L||2440,W=o.W||1220;return {id,name,cat,lb:o.lb||'',L,W,hazard:o.hz||'',note:o.note||'',
  eng:o.eng?{speed:o.eng[0],pwr:o.eng[1],interval:o.eng[2],src:o.eng[3]||TY}:null,
  rows:rows.map(r=>({t:r[0],L,W,cost:r[1],speed:r[2],pwr:r[3],passes:r[4]||1,kerf:r[5]||0,src:r[6]||TY}))}}
const DEFAULT_MATS=[
  M('acrylic','Acrylic (cast)','Acrylic & plastics',{lb:'Acrylic',eng:[500,20,0.08,LB],note:'Sheet prices from the SAS Signage group list, 2440×1220.'},
    [[2,57,20,25],[3,60,15,30,1,0,LB],[4.5,80,12,30,1,0.08,LB],[5,100,14,30,1,0,LB],[6,115,10,40],[8,170,7,50],[10,258,5,60,1,0.19,LB],[12,295,4,65],[15,386,3,70],[20,616,2,60,1,0,LB],[25,780,1.2,85]]),
  M('acrylic-col','Acrylic colour / opal','Acrylic & plastics',{eng:[500,20,0.08]},[[3,75,15,30],[4.5,100,12,32],[6,140,10,40]]),
  M('acrylic-mir','Acrylic mirror','Acrylic & plastics',{eng:[500,22,0.08],note:'Cut with the mirror face down. Engrave on the back.'},[[3,140,14,32]]),
  M('pc','Polycarbonate','Acrylic & plastics',{lb:'PC',note:'Cuts with a brown edge and heavy smoke. Fine for thin sheet only.'},[[1,60,30,25],[3,140,14,26,1,0,LB]]),
  M('pom','Acetal (Delrin / POM)','Acrylic & plastics',{L:1000,W:500,note:'Needs strong extraction (formaldehyde fumes).'},[[3,60,10,45],[6,110,5,65]]),
  M('pp','Polypropylene sheet','Acrylic & plastics',{L:2000,W:1000},[[0.8,25,40,25],[1.5,35,25,30]]),
  M('coreflute','Coreflute (polypropylene)','Acrylic & plastics',{lb:'Coreflute'},[[3,18,20,25],[4,22,15,30,1,0.08,LB],[5,28,12,32]]),
  M('laminate','Engraving laminate (2-ply)','Acrylic & plastics',{L:1220,W:610,eng:[400,20,0.08]},[[1.6,45,25,35]]),
  M('pvc','PVC','Acrylic & plastics',{lb:'PVC',hz:HZ_CL},[[1.6,40,30,25,1,0,LB]]),
  M('vinyl','Vinyl','Acrylic & plastics',{lb:'Vinyl',L:1000,W:1000,hz:HZ_CL},[[0.5,20,300,15,1,0,LB]]),
  M('mdf','MDF','Wood & board',{lb:'MDF',eng:[500,20,0.08,LB]},[[2.5,22,35,60,1,0,LB],[3,25,32,28,1,0.1,LB],[3.8,28,45,38,1,0,LB],[5,30,15,60,1,0,LB],[6,35,9,60],[9,45,4,65],[10,48,2,60,1,0,LB],[12,55,1.5,80],[16,65,1,90,2]]),
  M('ply','Plywood','Wood & board',{lb:'Ply',eng:[500,20,0.08,LB]},[[2,40,140,40,1,0,LB],[4.5,55,40,60,1,0,LB],[7.5,75,13,60,1,0,LB],[10,90,11,30,1,0,LB]]),
  M('birch','Birch ply (laser grade)','Wood & board',{eng:[500,20,0.08]},[[3,60,30,45],[4,70,22,50],[6,90,14,60],[9,120,8,65],[12,150,5,75]]),
  M('hoop','Hoop pine ply','Wood & board',{eng:[500,20,0.08]},[[4,60,22,50],[6,80,14,60],[9,105,8,65],[12,130,5,75]]),
  M('bamboo','Bamboo','Wood & board',{lb:'Bamboo',L:1220,W:610,eng:[500,20,0.08,LB]},[[3,60,25,50],[7,110,12,60,1,0,LB]]),
  M('composite','Composite wood','Wood & board',{lb:'Composite Wood'},[[7,60,10,60,1,0,LB]]),
  M('hardboard','Hardboard (Masonite)','Wood & board',{},[[3,20,25,50]]),
  M('cherry','Cherry (solid)','Wood & board',{lb:'Cherry',L:1200,W:200,eng:[500,25,0.08,LB]},[[15,45,3,60,1,0,LB]]),
  M('hardwood','Hardwood (MD)','Wood & board',{lb:'HardWood MD',L:1200,W:200},[[17,40,3,60,1,0,LB]]),
  M('veneer','Timber veneer','Wood & board',{L:2500,W:300},[[0.6,15,150,20]]),
  M('cork','Cork sheet','Wood & board',{L:900,W:600,eng:[500,15,0.1]},[[3,15,40,30],[6,25,20,45]]),
  M('paper','Paper','Paper & card',{lb:'Paper',L:1000,W:700,eng:[500,13,0.08,LB]},[[0.1,1,300,18,1,0,LB]]),
  M('card','Card stock','Paper & card',{L:1020,W:720},[[0.3,1.5,250,20]]),
  M('kraft','Kraft paper','Paper & card',{lb:'Kraft Paper',L:1000,W:1000,eng:[500,20,0.08,LB]},[[0.5,2,300,15,1,0,LB]]),
  M('matboard','Mat board','Paper & card',{L:1020,W:810},[[1.5,12,60,30]]),
  M('cardboard','Cardboard','Paper & card',{lb:'Cardboard',L:1200,W:1000,eng:[500,20,0.08,LB]},[[1.6,3,25,25,1,0,LB],[6,6,22,50,1,0,LB]]),
  M('cloth','Cloth / fabric','Textiles & leather',{lb:'Cloth',L:1400,W:1000},[[0.4,15,250,60,1,0,LB]]),
  M('leather','Leather','Textiles & leather',{lb:'Leather',L:1000,W:1000,eng:[400,20,0.08],note:'Priced per m². Use vegetable-tanned leather; chrome-tanned gives off chromium fumes.'},[[1.5,90,80,60,1,0,LB],[2.5,110,40,60],[3.5,130,25,60]]),
  M('felt','Felt (polyester)','Textiles & leather',{L:1800,W:1000},[[3,25,60,30],[5,35,40,40]]),
  M('foam','Foam (PE)','Foam & rubber',{lb:'Foam',L:2000,W:1000},[[17,30,11,60,1,0,LB]]),
  M('eva','EVA foam','Foam & rubber',{L:2000,W:1000},[[2,12,40,20],[5,25,25,30],[10,40,15,45]]),
  M('rubber','Rubber (laser-safe)','Foam & rubber',{lb:'Rubber',L:1000,W:1000,eng:[300,40,0.08],note:'Check it is chlorine-free. Neoprene (chloroprene) is not safe to laser.'},[[3,45,50,45,3,0,LB],[4,55,9,70,1,0,LB]]),
  M('gasket','Gasket (Sealrite)','Foam & rubber',{lb:'Gasket',L:1000,W:1000},[[0.8,30,25,25,1,0,LB]]),
  M('glass','Glass','Engrave only',{lb:'Glass',eng:[500,15,0.08,LB],note:'The customer usually supplies the item.'},[]),
  M('marble','Marble / stone','Engrave only',{lb:'Marble',eng:[500,18,0.08,LB]},[]),
  M('slate','Slate','Engrave only',{eng:[400,30,0.1]},[]),
  M('tile','Ceramic tile','Engrave only',{eng:[300,40,0.08]},[]),
  M('anodised','Anodised aluminium','Engrave only',{lb:'Anodized Aluminum',eng:[500,25,0.08,LB]},[]),
  M('painted-al','Painted aluminium','Engrave only',{lb:'Painted Aluminum',eng:[500,25,0.08,LB]},[]),
  M('powder','Powder-coated metal','Engrave only',{eng:[300,30,0.08]},[]),
  M('ss','Stainless steel (marking spray)','Engrave only',{lb:'SS',eng:[250,30,0.08,LB],note:'Needs a marking compound such as CerMark. A CO2 laser cannot cut metal.'},[])
];

/* ================= settings ================= */
/* Picking a country fills in currency, tax and registration-number names (all still editable). Same table as CutRight. */
const COUNTRIES={
  AU:{fy:'07-01',name:'Australia',currency:'AUD',lang:'en-AU',taxName:'GST',rate:10,bizIdName:'ABN',taxIdName:'',bankCode:'BSB',city:'Suburb',region:'State',regionHint:'VIC',postcode:'Postcode',
    note:'GST 10%. Show your ABN on every quote and invoice. Not registered for GST? Set the rate to 0. Tax invoices of A$1,000 or more must also show the buyer’s ABN or name.'},
  NZ:{fy:'04-01',name:'New Zealand',currency:'NZD',lang:'en-NZ',taxName:'GST',rate:15,bizIdName:'NZBN',taxIdName:'GST no.',bankCode:'',city:'Suburb / town',region:'Region',regionHint:'Auckland',postcode:'Postcode',
    note:'GST 15%. Tax invoices must show your GST number. Not registered for GST? Set the rate to 0.'},
  IN:{fy:'04-01',name:'India',currency:'INR',lang:'en-IN',taxName:'GST',rate:18,bizIdName:'GSTIN',taxIdName:'PAN',bankCode:'IFSC',city:'City',region:'State',regionHint:'Maharashtra',postcode:'PIN code',
    note:'GST 18% (check the rate for your goods and services). Show your GSTIN on every quote and invoice, and the customer’s GSTIN for business sales.'},
  GB:{fy:'04-06',name:'United Kingdom',currency:'GBP',lang:'en-GB',taxName:'VAT',rate:20,bizIdName:'Company no.',taxIdName:'VAT reg. no.',bankCode:'Sort code',city:'Town / city',region:'County',regionHint:'',postcode:'Postcode',
    note:'VAT 20% standard rate. VAT invoices must show your VAT registration number; limited companies should also show the company number. Not VAT registered? Set the rate to 0.'},
  US:{fy:'01-01',name:'United States',currency:'USD',lang:'en-US',taxName:'Sales tax',rate:0,bizIdName:'EIN',taxIdName:'Sales tax permit',bankCode:'Routing no.',city:'City',region:'State',regionHint:'TX',postcode:'ZIP code',
    note:'There is no national sales tax. The rate depends on your state, county and city, and some services or resale customers are exempt. Enter your combined local rate.'},
  CA:{fy:'01-01',name:'Canada',currency:'CAD',lang:'en-CA',taxName:'GST',rate:5,bizIdName:'Business no.',taxIdName:'GST/HST no.',bankCode:'Transit / institution',city:'City',region:'Province',regionHint:'ON',postcode:'Postal code',
    note:'GST 5%. HST provinces use 13–15% (rename the tax to HST), and some provinces add PST. Show your GST/HST number on invoices.'},
  IE:{fy:'01-01',name:'Ireland',currency:'EUR',lang:'en-IE',taxName:'VAT',rate:23,bizIdName:'CRO no.',taxIdName:'VAT no.',bankCode:'BIC',city:'Town / city',region:'County',regionHint:'Dublin',postcode:'Eircode',
    note:'VAT 23% standard rate. VAT invoices must show your VAT number.'},
  SG:{fy:'01-01',name:'Singapore',currency:'SGD',lang:'en-SG',taxName:'GST',rate:9,bizIdName:'UEN',taxIdName:'GST reg. no.',bankCode:'Bank / branch code',city:'Area',region:'District',regionHint:'',postcode:'Postal code',
    note:'GST 9%. Show your GST registration number on tax invoices. Not GST registered? Set the rate to 0.'},
  ZA:{fy:'03-01',name:'South Africa',currency:'ZAR',lang:'en-GB',taxName:'VAT',rate:15,bizIdName:'Company reg. no.',taxIdName:'VAT no.',bankCode:'Branch code',city:'Suburb / city',region:'Province',regionHint:'Gauteng',postcode:'Postal code',
    note:'VAT 15%. Tax invoices must show your VAT number (and the buyer’s VAT number on full tax invoices).'},
  AE:{fy:'01-01',name:'United Arab Emirates',currency:'AED',lang:'en-AE',taxName:'VAT',rate:5,bizIdName:'Trade licence no.',taxIdName:'TRN',bankCode:'SWIFT / BIC',city:'Area / city',region:'Emirate',regionHint:'Dubai',postcode:'PO box',
    note:'VAT 5%. Tax invoices must show your TRN.'},
  XX:{fy:'01-01',name:'Other country',currency:'',lang:'',taxName:'',rate:null,bizIdName:'',taxIdName:'',bankCode:'',city:'City',region:'State / region',regionHint:'',postcode:'Postcode',
    note:'Set the currency, tax name and rate, and your registration numbers below.'}
};
const CTY=()=>COUNTRIES[S.set.country]||COUNTRIES.XX;
const DEFAULT_SET={
  country:'AU',fyStart:'07-01',currency:'AUD',lang:'en-AU',taxName:'GST',bizIdName:'ABN',taxIdName:'',bankCode:'BSB',
  biz:{name:'Your business name',abn:'',taxId:'',address:'',phone:'',email:'',web:'',bank:'',bsb:'',acct:''},
  machine:{name:'NowLaser 150W CO2',mode:'calc',ownRate:60,ownInclOp:false,price:15000,years:5,hoursYr:1000,kw:2.0,kwh:0.32,tubeCost:1200,tubeLife:4000,consHr:1.0,maintYr:600,overheadHr:20},
  operatorHr:38, attend:75, designHr:45, bendRate:5,
  matMk:30, procMk:100, scrap:10, minCharge:50, gst:10, rush:25, minMargin:30, deliveryDefault:0,
  discounts:[[2,4,5],[5,9,10],[10,999999,15]],
  quoteValid:14, payDays:14, leadDays:5, user:'', theme:'light', units:'mm',
  nextQuote:'Q-1001', nextJob:'J-1001', nextInv:'INV-1001',
  notes:'Thank you for the opportunity to quote. Please contact us with any questions.',
  terms:'Prices are in {cur} and exclude {tax} unless shown.\nThis quote is valid for {valid} days.\nMinimum order {min} ex {tax}.\nCustomer-supplied material is cut at the customer\u2019s risk.\nPayment by bank deposit: {bank}. Please use the quote or invoice number as the reference.'
};
const RATE_FIELDS=[
  ['Machine hourly cost',[['machine.name','Machine','text'],['machine.price','Purchase price, $'],['machine.years','Write off over, years'],['machine.hoursYr','Laser hours per year'],['machine.kw','Power draw incl. chiller + extraction, kW'],['machine.kwh','Electricity, $ per kWh'],['machine.tubeCost','Laser tube replacement, $'],['machine.tubeLife','Tube life, hours'],['machine.consHr','Lenses, mirrors, air assist, $ per hour'],['machine.maintYr','Maintenance and service, $ per year'],['machine.overheadHr','Shop overhead (rent, insurance), $ per laser hour']]],
  ['Labour and pricing',[['operatorHr','Operator wage cost, $ per hour'],['attend','Operator time while the laser runs, %'],['designHr','Artwork / file prep cost, $ per hour'],['bendRate','Bending, default $ per bend'],['matMk','Default material markup, %'],['procMk','Default processing markup (laser, labour), %'],['scrap','Material scrap and offcut allowance, %'],['minCharge','Minimum order, $ ex GST'],['rush','Rush surcharge, %'],['minMargin','Target minimum margin, %'],['deliveryDefault','Default delivery charge, $']]]
];

/* ================= state ================= */
const KEY='co2cultist.v1'; /* the app's former name; changing it would lose saved data */
let S=load();
/* Light unless the user picks dark in Settings; the Windows dark mode no longer decides it. */
function applyTheme(){document.documentElement.dataset.theme=S.set.theme==='dark'?'dark':'light'}
applyTheme();
/* Lengths are always stored in mm. With Inches picked in Settings, sizes are shown and typed in inches
 * (part size, thickness, sheet size, kerf, line interval). Laser speeds stay in mm/s, as LightBurn shows them. */
const INCH=()=>S.set.units==='in';
const UL=()=>INCH()?'in':'mm';
const toU=mm=>INCH()?+(n(mm)/25.4).toFixed(3):+(+n(mm)).toFixed(2);
const fromU=v=>INCH()?n(v)*25.4:n(v);
const fmtL=mm=>toU(mm)+' '+UL();
const fmtSize=(L,W)=>toU(L)+' × '+toU(W)+' '+UL();
/* Older data tagged proven settings with the program they came from; keep the tag neutral. */
S.mats.forEach(m=>{m.rows.forEach(r=>{if(r.src==='LightBurn')r.src=LB});if(m.eng&&m.eng.src==='LightBurn')m.eng.src=LB});
function mergeSet(s){const d=structuredClone(DEFAULT_SET);s=s||{};return {...d,...s,biz:{...d.biz,...(s.biz||{})},machine:{...d.machine,...(s.machine||{})},discounts:s.discounts||d.discounts}}
function load(){let d=window.lumenCloud.initial.state||{};
  const quotes=d.quotes||[];
  return {set:mergeSet(d.set),mats:d.mats||structuredClone(DEFAULT_MATS),cats:d.cats||null,customers:d.customers||custsFromQuotes(quotes),quotes,jobs:d.jobs||[],invoices:d.invoices||[],tasks:d.tasks||[],draft:d.draft||null,view:d.view||'quote'}}
/* Older data has no customer list, so build one from the names on saved quotes. */
function custsFromQuotes(quotes){const out=[];
  quotes.forEach(q=>{const nm=String(q.company||'').trim();if(nm&&!/^cash( sale)?$/i.test(nm)&&!out.some(c=>c.company.toLowerCase()===nm.toLowerCase()))out.push(blankCust({company:nm,contact:q.contact||'',email:q.email||'',phone:q.phone||'',street:q.addr||''}))});return out}
function blankCust(o){return {id:uid(),company:'',contact:'',email:'',phone:'',taxId:'',matMk:'',procMk:'',street:'',suburb:'',state:'',postcode:'',notes:'',...o}}
/* ---------- settings edits wait for Save ----------
 * Settings pages change S directly so every screen previews the edit, but while SAVED holds the last saved
 * settings (as JSON), that copy is what gets stored. Save drops SAVED; Discard puts it back into S.
 * Customers are not included: their form has its own Save. */
const SET_KEYS=['set','mats','cats'];
let SAVED=null;
const isSetView=v=>v==='settings'||v==='materials'||v==='customers';
function settingsStart(){if(SAVED)return;matCats();SAVED={};SET_KEYS.forEach(k=>SAVED[k]=JSON.stringify(S[k]??null))}
function settingsDirty(){return !!SAVED&&SET_KEYS.some(k=>JSON.stringify(S[k]??null)!==SAVED[k])}
function settingsCommit(){SAVED=null;save();if(isSetView(view))settingsStart()}
function settingsDiscard(){if(!SAVED)return;SET_KEYS.forEach(k=>S[k]=JSON.parse(SAVED[k]));SAVED=null;save();if(isSetView(view))settingsStart()}
function persisted(){if(!SAVED)return S;const o={...S};SET_KEYS.forEach(k=>o[k]=JSON.parse(SAVED[k]));return o}
let saveT,pendingJob=null;
function persistNow(){clearTimeout(saveT);if(pendingJob)return Promise.resolve(false);return window.lumenCloud.save(persisted())}
function save(){clearTimeout(saveT);window.lumenCloud.changed();saveT=setTimeout(persistNow,150)}
function takeNo(k){const v=S.set[k];S.set[k]=bump(v);return v}

/* ================= pricing ================= */
const { matById, rowOf, machineRate, lineCalc, quoteCalc } = createPricing(() => S);
/* Change one markup so the price ex GST lands on target. Price is linear in each markup, so two samples solve it. */
function solveFor(q,target){
  for(const key of ['procMk','matMk']){const f=v=>quoteCalc({...q,[key]:v}).raw,a=f(0),b=f(100);
    if(b-a>1e-6)return {key,val:Math.max(-100,Math.round((target-a)/(b-a)*100*100)/100)}}
  return null}
function lineDesc(l,x){return l.desc||[x.m?x.m.name:'Material',x.row?fmtL(x.row.t):''].filter(Boolean).join(' ')}
function lineSub(l,x){const a=[x.m?x.m.name+(x.row?' '+fmtL(x.row.t):''):''];
  if(l.basis==='area'&&x.row)a.push(fmtSize(l.L,l.W));if(l.basis==='customer')a.push('customer-supplied material');
  if(n(l.engMin)>0)a.push('engraved');return a.filter(Boolean).join(' · ')}
function lbText(x,withEng=true){const r=x.row,e=x.m&&x.m.eng,o=[];
  if(r&&n(r.speed)>0)o.push(`Cut ${+r.speed} mm/s @ ${+r.pwr}%${n(r.passes)>1?' × '+r.passes+' passes':''}${n(r.kerf)?' · kerf '+fmtL(r.kerf):''}`);
  if(withEng&&e)o.push(`Engrave ${+e.speed} mm/s @ ${+e.pwr}% · ${INCH()?+(n(e.interval)/25.4).toFixed(4)+' in':+e.interval+' mm'}`);return o.join('  |  ')}

/* ================= views ================= */
const main=$('#main');
let view=S.view||'home';
/* Settings has a home tab and two tabs in the rail, with Material library and Customers listed under it too.
 * Leaving the settings pages with unsaved edits asks first. */
function show(v,tab){
  if (window.lumenCloud.offlineShell && v !== 'quote') { toast('Reconnect to use the rest of the workshop.'); return; }
  if(!isSetView(v)&&settingsDirty()){unsavedPrompt(()=>show(v,tab));return}
  if(view==='quote'&&v!=='quote'&&quoteUnsaved()){draftPrompt(()=>show(v,tab));return}
  if(!isSetView(v))SAVED=null;
  view=v;S.view=v;if(tab)S.setTab=tab;if(isSetView(v))settingsStart();save();const st=S.setTab||'home';
  $$('#nav button').forEach(b=>{const on=b.dataset.v===v&&(v!=='settings'||b.dataset.tab===st);
    if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');b.classList.toggle('open',isSetView(v)&&b.dataset.tab==='home'&&!on)});render();updateSetBar()}
function unsavedPrompt(next){
  drawer(`<div class="dh"><div><h2>Save your settings changes?</h2><div class="sub">You changed settings and have not saved them. Unsaved changes are not used on quotes.</div></div></div>
    <div class="dfoot"><button class="btn ghost danger" id="up-discard">Discard changes</button><span style="flex:1"></span><button class="btn" id="up-stay">Keep editing</button><button class="btn primary" id="up-save">Save changes</button></div>`);
  $('#up-stay').onclick=closeDrawer;
  $('#up-discard').onclick=()=>{settingsDiscard();SAVED=null;closeDrawer();next()};
  $('#up-save').onclick=()=>{settingsCommit();SAVED=null;closeDrawer();toast('Settings saved.');next()}}
/* Leaving a quote with work that is not saved asks first. A new or incomplete quote can go to Drafts to finish;
 * a complete quote with changes can be updated. Discard puts the quote back as it was last saved (or clears a new one). */
function quoteHasWork(q){return !!(q&&(String(q.company||'').trim()||q.ref||q.lines.length>1||q.lines.some(l=>l.desc||l.file||n(l.L)||n(l.W))))}
function quoteUnsaved(){const q=S.draft;if(!q||!q.lines)return false;const rec=q.id&&S.quotes.find(x=>x.id===q.id);
  return rec?quoteSig(rec)!==quoteSig(q):quoteHasWork(q)}
function draftPrompt(next){const q=S.draft,rec=q.id&&S.quotes.find(x=>x.id===q.id),done=rec&&q.status!=='Draft';
  drawer(`<div class="dh"><div><h2>${done?'Update this quote?':'Save this quote to drafts?'}</h2><div class="sub">${done
      ?`You changed quote ${esc(q.no)} and have not saved the changes.`
      :'This quote is not finished. Save what you have done under Drafts to finish and complete it later.'}</div></div></div>
    <div class="dfoot"><button class="btn ghost danger" id="dp-discard">${rec?'Discard changes':'Discard quote'}</button><span style="flex:1"></span><button class="btn" id="dp-stay">Keep editing</button><button class="btn primary" id="dp-save">${done?'Update quote':'Save to drafts'}</button></div>`);
  $('#dp-stay').onclick=closeDrawer;
  $('#dp-discard').onclick=()=>{if(rec)S.draft=structuredClone(rec);else newDraft();save();closeDrawer();next()};
  $('#dp-save').onclick=()=>{if(saveQuote(false,!done)){closeDrawer();next()}}}
/* The save bar sits at the bottom of every settings page. */
function updateSetBar(){const bar=$('#setbar');if(!bar)return;const on=isSetView(view),d=on&&settingsDirty();
  bar.hidden=!on;document.body.classList.toggle('has-setbar',on);if(!on)return;bar.classList.toggle('dirty',d);
  bar.innerHTML=d?`<span class="sb-dot"></span><span><b>Unsaved changes.</b> They take effect when you save.</span><span class="sp"></span><button class="btn ghost" data-sb="discard">Discard</button><button class="btn primary" data-sb="save">Save changes</button>`
    :`<span class="sb-ok">✓</span><span>All changes saved</span><span class="sp"></span><button class="btn primary" disabled>Save changes</button>`}
$('#setbar').onclick=e=>{const b=e.target.closest('[data-sb]');if(!b)return;
  if(b.dataset.sb==='save'){settingsCommit();toast('Settings saved.');render()}
  else if(confirm('Discard your unsaved settings changes?')){settingsDiscard();render();toast('Changes discarded.')}
  updateSetBar()};
let sbT;['input','change','click'].forEach(t=>document.addEventListener(t,()=>{clearTimeout(sbT);sbT=setTimeout(updateSetBar,0)}));
addEventListener('beforeunload',e=>{if(settingsDirty()){e.preventDefault();e.returnValue=''}});
function render(){({home:renderHome,quote:renderQuote,quotes:renderQuotes,jobs:renderJobs,invoices:renderInvoices,customers:renderCustomers,materials:renderMaterials,settings:renderSettings}[view]||renderQuote)();updateCounts();window.scrollTo(0,0);if(typeof LICENCE!=='undefined'&&!licenceOK()&&!$('#veil.locked'))licenceGate()}
function updateCounts(){
  const pend=S.quotes.filter(q=>q.status==='Pending'||q.status==='Modified').length,open=S.jobs.filter(j=>!['Finished','Delivered'].includes(j.status)).length,unpaid=S.invoices.filter(i=>!i.paid),over=unpaid.some(i=>i.due<today());
  $('#c-quotes').textContent=pend||'';$('#c-jobs').textContent=open||'';const ci=$('#c-inv');ci.textContent=unpaid.length||'';ci.classList.toggle('hot',over);
  const mr=machineRate();$('#foot').innerHTML=`<span>Laser hour costs</span><b>${money(mr.total)}</b><span>Sells at ${money(mr.total*(1+n(S.set.procMk)/100))} / h</span>`}
$('#nav').onclick=e=>{const b=e.target.closest('button');if(b)show(b.dataset.v,b.dataset.tab)};

/* ---------- quote calculator ---------- */
function blankLine(){const m=matById('acrylic')||S.mats[0],r=(m&&(rowOf(m,3)||m.rows[0]))||{t:0};
  return {desc:'',mat:m?m.id:'',t:r.t,qty:1,sz:'',file:'',fileNote:'',basis:'area',L:'',W:'',sheets:1,cutMin:2,engMin:0,timeBasis:'part',setupMin:10,designMin:0,extra:0,extraDesc:''}}
function newDraft(){const st=S.set;S.draft={id:null,no:'',status:'Draft',date:today(),valid:st.quoteValid,company:'',contact:'',email:'',phone:'',addr:'',ref:'',notes:st.notes,matMk:st.matMk,procMk:st.procMk,manDisc:0,rush:false,delivery:st.deliveryDefault||0,lines:[blankLine()]};save()}
function matOptions(sel){const cats=[...new Set(S.mats.map(m=>m.cat))];
  return cats.map(c=>`<optgroup label="${esc(c)}">${S.mats.filter(m=>m.cat===c).map(m=>`<option value="${esc(m.id)}" ${m.id===sel?'selected':''}>${esc(m.name)}${m.hazard?' ⚠':''}</option>`).join('')}</optgroup>`).join('')}
/* ---------- customers ---------- */
const custById=id=>S.customers.find(c=>c.id===id);
const custByName=nm=>{nm=String(nm||'').trim().toLowerCase();return nm?S.customers.find(c=>c.company.trim().toLowerCase()===nm):null};
const custAddr=c=>[c.street,[c.suburb,c.state,c.postcode].filter(Boolean).join(' ')].filter(Boolean).join(', ');
function useCustomer(c){const q=S.draft;
  Object.assign(q,{custId:c.id,company:c.company,contact:c.contact,email:c.email,phone:c.phone,addr:custAddr(c),taxId:c.taxId});
  if(c.matMk!==''&&c.matMk!=null)q.matMk=n(c.matMk);if(c.procMk!==''&&c.procMk!=null)q.procMk=n(c.procMk);save()}
function custMatches(t){t=t.trim().toLowerCase();const used=c=>S.quotes.filter(q=>q.custId===c.id||String(q.company||'').trim().toLowerCase()===c.company.trim().toLowerCase()).length;
  return S.customers.filter(c=>!t||[c.company,c.contact,c.email,c.phone].join(' ').toLowerCase().includes(t)).map(c=>({c,u:used(c)})).sort((a,b)=>b.u-a.u||a.c.company.localeCompare(b.c.company)).slice(0,30)}
/* Customer picker used on quotes and invoices. The list always offers New customer and Cash sale first, then the saved customers.
 * o: onPick(customer), onNew(typedName), onCash(), onType(value). */
const isCash=nm=>/^cash( sale)?$/i.test(String(nm||'').trim());
const cboxHTML=(id,val,ph)=>`<div class="cbox"><input id="${id}" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="${id}-list" value="${esc(val)}" placeholder="${esc(ph)}"><button type="button" class="cb-arrow" tabindex="-1" aria-label="Show customers">▾</button><div class="cb-list" id="${id}-list" role="listbox" hidden></div></div>`;
function custPicker(id,o){const inp=$('#'+id);if(!inp)return;const box=$('#'+id+'-list');
  const close=()=>{box.hidden=true;inp.setAttribute('aria-expanded','false')};
  const open=()=>{const t=inp.value.trim(),typed=t&&!isCash(t)?t:'',list=custMatches(typed),exact=custByName(typed);
    box.innerHTML=(exact?'':`<button type="button" role="option" class="cb-opt cb-new" data-v="new">+ ${typed?`Add “${esc(typed)}” as a new customer`:'New customer'}</button>`)+
      `<button type="button" role="option" class="cb-opt cb-cash" data-v="cash"><b>Cash sale</b><span>Walk-in or one-off sale, no customer details</span></button>`+
      `<div class="cb-head">${S.customers.length?`Customers in system (${S.customers.length})`:'No saved customers yet'}</div>`+
      list.map(({c,u})=>`<button type="button" role="option" class="cb-opt" data-cid="${esc(c.id)}"><b>${esc(c.company)}</b><span>${esc([c.contact,c.phone||c.email].filter(Boolean).join(' · '))}${u?` · ${u} quote${u===1?'':'s'}`:''}</span></button>`).join('')+
      (typed&&!list.length&&S.customers.length?'<div class="cb-empty">No saved customer matches.</div>':'');
    box.hidden=false;inp.setAttribute('aria-expanded','true')};
  const pick=b=>{close();const t=inp.value.trim();
    if(b.dataset.cid){const c=custById(b.dataset.cid);if(c){inp.value=c.company;o.onPick(c)}}
    else if(b.dataset.v==='cash'){inp.value='Cash sale';o.onCash()}
    else o.onNew(isCash(t)?'':t)};
  inp.addEventListener('focus',open);
  inp.addEventListener('input',()=>{o.onType&&o.onType(inp.value);open()});
  inp.addEventListener('change',()=>{const c=custByName(inp.value);if(c&&o.isPicked&&!o.isPicked(c))o.onPick(c)});
  inp.addEventListener('keydown',e=>{const os=[...box.querySelectorAll('.cb-opt')],i=os.findIndex(x=>x.classList.contains('hi'));
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();if(box.hidden){open();return}if(!os.length)return;
      const k=e.key==='ArrowDown'?(i+1)%os.length:(i<=0?os.length-1:i-1);os.forEach((x,j)=>x.classList.toggle('hi',j===k));os[k].scrollIntoView({block:'nearest'})}
    else if(e.key==='Enter'&&!box.hidden){e.preventDefault();const t=inp.value.trim(),c=custByName(t);
      const b=i>=0?os[i]:c?os.find(x=>x.dataset.cid===c.id):isCash(t)?os.find(x=>x.dataset.v==='cash'):t?os.find(x=>x.dataset.v==='new'):null;if(b)pick(b);else close()}
    else if(e.key==='Escape'&&!box.hidden){e.stopPropagation();close()}
    else if(e.key==='Tab')close()});
  box.addEventListener('mousedown',e=>e.preventDefault());
  box.addEventListener('click',e=>{const b=e.target.closest('.cb-opt');if(b)pick(b)});
  const arrow=inp.parentElement.querySelector('.cb-arrow');arrow.addEventListener('mousedown',e=>e.preventDefault());
  arrow.addEventListener('click',()=>{if(box.hidden){inp.focus();open()}else close()})}
document.addEventListener('click',e=>$$('.cbox').forEach(w=>{if(!w.contains(e.target)){const l=w.querySelector('.cb-list');if(l&&!l.hidden){l.hidden=true;w.querySelector('input').setAttribute('aria-expanded','false')}}}));
function custForm(c,onSave){const C=CTY(),isNew=!custById(c.id),f=(k,l,ph='',cls='')=>`<label class="f ${cls}">${l}<input data-cf="${k}" value="${esc(c[k])}" placeholder="${esc(ph)}"></label>`;
  drawer(`<div class="dh"><h2>${isNew?'New customer':'Edit customer'}</h2><button class="btn ghost" id="d-close">Close</button></div>
    <div class="fields cform">
      ${f('company','Company / customer name *','e.g. Acme Signs Pty Ltd','span2')}${f('contact','Contact person','Name','span2')}
      ${f('email','Email','name@company.com','span2')}${f('phone','Phone','','span2')}
      ${f('taxId',S.set.bizIdName||S.set.taxIdName||'Business / tax number','','span2')}
      <label class="f">Material markup %<input type="number" step="any" data-cf="matMk" value="${esc(c.matMk)}" placeholder="optional"></label>
      <label class="f">Processing markup %<input type="number" step="any" data-cf="procMk" value="${esc(c.procMk)}" placeholder="optional"></label>
      <h3 class="span4">Address</h3>
      ${f('street','Street','','span2')}${f('suburb',C.city,'','span2')}${f('state',C.region,C.regionHint,'span2')}${f('postcode',C.postcode,'','span2')}
      <h3 class="span4">Notes</h3>
      <label class="f span4"><textarea rows="3" data-cf="notes" placeholder="Delivery notes, account terms, preferences…">${esc(c.notes)}</textarea></label>
    </div>
    <div class="dfoot">${!isNew?'<button class="btn ghost danger" id="cf-del">Delete customer</button>':''}<span style="flex:1"></span><button class="btn" id="cf-cancel">Cancel</button><button class="btn primary" id="cf-save">${isNew?'Add customer':'Save changes'}</button></div>`);
  const nm=$('[data-cf=company]');nm.focus();nm.setSelectionRange(nm.value.length,nm.value.length);
  $('#cf-cancel').onclick=closeDrawer;
  $('#cf-save').onclick=()=>{const v={};$$('#drawer-root [data-cf]').forEach(el=>v[el.dataset.cf]=el.type==='number'?(el.value===''?'':n(el.value)):el.value.trim());
    if(!v.company){toast('Enter the customer name.');nm.focus();return}
    const dup=custByName(v.company);if(dup&&dup.id!==c.id){toast(`${dup.company} is already a customer.`);nm.focus();return}
    Object.assign(c,v);if(isNew)S.customers.push(c);save();closeDrawer();toast(isNew?`Added ${c.company}.`:`Saved ${c.company}.`);onSave&&onSave(c)};
  const del=$('#cf-del');if(del)del.onclick=()=>{if(!confirm(`Delete ${c.company}? Saved quotes and invoices keep their copy of the details.`))return;
    S.customers=S.customers.filter(x=>x.id!==c.id);if(S.draft&&S.draft.custId===c.id)S.draft.custId=null;save();closeDrawer();render()};
  $('#drawer-root .drawer').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')$('#cf-save').click()})}
function newCustomer(name,toQuote=true){custForm(blankCust({company:name||''}),c=>{if(toQuote){useCustomer(c);renderQuote()}else render()})}
/* The quote is made in four steps: 1 customer and quote details, 2 parts and their drawings or sizes,
 * 3 material, quantity and laser time for each part, 4 summary and quote. */
let qstep=1;
const ICON={
  draw:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2z"/><path d="M8.5 16.5l2.5-5 2 3 1.5-2 2 4z"/></svg>',
  cust:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="3.6"/><path d="M5 20.5v-1.2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1.2"/></svg>',
  parts:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="5" cy="6" r="1.6"/><circle cx="5" cy="12" r="1.6"/><circle cx="5" cy="18" r="1.6"/><path d="M5 7.6v2.8M5 13.6v2.8M9.5 6h10M9.5 9h7M9.5 12h10M9.5 15h7M9.5 18h10"/></svg>',
  sum:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4.5" width="13" height="16.5" rx="1.5"/><path d="M9 4.5V3h5v1.5M8 9h5M8 12h7M8 15h7M8 18h4"/><path d="M14.5 8.5l2 2 4-4.5" stroke="var(--ok)" stroke-width="2.2"/></svg>'};
function stepper(){const stp=(k,i,t)=>`<button type="button" class="stp ${qstep===k?'on':qstep>k?'done':''}" data-act="qstep" data-b="${k}" ${qstep===k?'aria-current="step"':''}><span class="ic">${ICON[i]}</span><span class="lb"><small>Step ${k}</small>${t}</span></button>`,
    bar=k=>`<span class="sbar ${qstep>k?'done':''}"></span>`;
  return `<div class="stepper">${stp(1,'cust','Customer')}${bar(1)}${stp(2,'draw','Parts &amp; drawings')}${bar(2)}${stp(3,'parts','Material &amp; laser')}${bar(3)}${stp(4,'sum','Summary &amp; quote')}</div>`}
function renderQuote(){
  if(!S.draft)newDraft();
  const q=S.draft,st=S.set;
  main.innerHTML=`
  <div class="head"><div><h1>${q.no?'Quote '+esc(q.no):'New quote'} ${q.no?`<span class="pill ${esc(q.status)}">${esc(stLabel(q.status))}</span>`:''}</h1>
    <div class="sub">${['Pick the customer, or add a new one, and set the quote details.','Add the parts: bring in their drawings, several at once if you like, or type each size by hand.','Choose the material, thickness and quantity for each part and type in the laser time. The option icons hold setup, artwork, extras, how material is charged, the cost breakdown and the laser settings; a lit icon is in use.','Check the parts and the price, adjust the margin, then save, print or turn it into a job.'][qstep-1]}</div></div>
    <div class="toolbar"><button class="btn" data-act="new-quote">Start a new quote</button></div></div>
  ${stepper()}
  ${qstep===1?quoteStepCust(q):qstep===2?quoteStepParts(q):qstep===3?quoteStep1(q):quoteStep2(q,st)}`;
  renderTotals();wfFill(main);
  custPicker('cust-in',{onPick:c=>{useCustomer(c);renderQuote()},onNew:nm=>newCustomer(nm),isPicked:c=>S.draft.custId===c.id,
    onCash:()=>{Object.assign(S.draft,{custId:null,company:'Cash sale',contact:'',email:'',phone:'',addr:'',taxId:''});save();renderQuote()},
    onType:v=>{const q=S.draft,c=q.custId&&custById(q.custId);q.company=v;
      if(c&&c.company!==v.trim()){q.custId=null;const was={contact:c.contact,email:c.email,phone:c.phone,addr:custAddr(c),taxId:c.taxId};
        Object.keys(was).forEach(k=>{if(q[k]===was[k]){q[k]='';const el=main.querySelector(`[data-q="${k}"]`);if(el)el.value=''}});
        const ed=main.querySelector('[data-act=cust-edit]');if(ed)ed.remove()}
      save()}});
}
function quoteStepCust(q){return `
    <div class="qmain">
      <div class="panel"><div class="fields">
        <div class="f span2"><span>Customer</span>${cboxHTML('cust-in',q.company,'Pick a customer, or add a new one')}
          ${q.custId&&custById(q.custId)?`<button type="button" class="linkbtn" data-act="cust-edit" data-id="${esc(q.custId)}">Edit customer details</button>`:''}</div>
        <label class="f">Customer ref / PO<input data-q="ref" value="${esc(q.ref)}"></label>
        <label class="f">Quote date<input type="date" data-q="date" value="${esc(q.date)}"></label>
        <label class="f">Valid for, days<input type="number" min="0" data-q="valid" value="${esc(q.valid)}"></label>
        <label class="f">&nbsp;<span class="mono" style="color:var(--muted);padding-top:8px">until ${fmtDate(addDays(q.date||today(),q.valid))}</span></label>
        <label class="f span4">Notes on the quote<textarea rows="2" data-q="notes">${esc(q.notes)}</textarea></label>
      </div></div>
      <div class="panel">${wfPanel('draft',{only:true})}</div>
      <div class="runbar"><div class="sub">${q.company?`For <b>${esc(q.company)}</b>`:'No customer picked yet. Leave it blank for a cash sale.'}</div><div class="toolbar">${q.status==='Draft'?'<button class="btn" data-act="save-draft">Save as draft</button>':''}<button class="btn primary" data-act="qstep" data-b="2">Next: parts →</button></div></div>
    </div>`}
const partCount=q=>{const sized=q.lines.filter(l=>n(l.L)&&n(l.W)).length;
  return `${q.lines.length} part${q.lines.length===1?'':'s'} · ${sized} with a size${sized<q.lines.length?' · parts priced by sheet or supplied by the customer need no size':''}`};
/* Step 2 is split: the parts list on the left, the selected part's drawing on the right. */
let qsel=0;
function quoteStepParts(q){if(qsel>=q.lines.length)qsel=Math.max(0,q.lines.length-1);return `
    <div class="qparts">
      <div class="qmain">
        <div class="dropfile addraw"><button class="btn laser" data-act="add-line">+ Add line</button>${FSH?'<button type="button" class="btn" data-wfa="drawings" data-i="-1">⬆ Add drawings…</button>':`<label class="btn">⬆ Add drawings…<input type="file" accept="${DRAW_EXT}" data-drawing multiple hidden></label>`}
          <span>or drop drawing files here. Each drawing becomes its own line with its size and a preview; type sizes by hand on any line instead.${FSH?' Drawings from another folder are copied into the job folder.':''}</span></div>
        ${wfPanel('draft',{strip:true})}
        <div class="lines plist" id="lines">${q.lines.map((l,i)=>lineCard(l,i)).join('')}</div>
      </div>
      <section class="pvw" id="pvw" aria-label="Drawing preview"></section>
    </div>
    <div class="runbar"><div class="sub" id="partcount">${partCount(q)}</div><div class="toolbar"><button class="btn ghost" data-act="qstep" data-b="1">← Customer</button>${q.status==='Draft'?'<button class="btn" data-act="save-draft">Save as draft</button>':''}<button class="btn primary" data-act="qstep" data-b="3">Next: material &amp; laser →</button></div></div>`}
/* A part as one row of the step 2 list: preview, description, where the size came from, and the size. */
function partRow(l,i){const thumb=l.thumb&&/^data:image\/png;base64,/.test(l.thumb);
  const sz=(k,v)=>`<input type="number" min="0" step="any" data-lk="${k}" data-u value="${v===''||v==null?'':esc(toU(v))}" aria-label="${k==='L'?'Length':'Width'}, ${UL()}" class="${!(n(l.L)&&n(l.W))&&l.basis==='area'?'need':''}">`;
  return `<div class="line prow${i===qsel?' sel':''}" data-i="${i}">
    <span class="lno">${i+1}</span>
    <span class="dthumb sm">${thumb?`<img src="${l.thumb}" alt="">`:`<i>${l.sz==='manual'||n(l.L)?'✎':'—'}</i>`}</span>
    <div class="pmain"><input class="desc" data-lk="desc" placeholder="Describe this part" value="${esc(l.desc)}" aria-label="Part ${i+1} description">
      <div class="psrc">${l.file?`📄 ${esc(l.file)}`:n(l.L)&&n(l.W)?'Typed size':'No drawing yet'} · ${FSH?`<button type="button" class="linkbtn" data-wfa="drawings" data-i="${i}">${l.file?'replace':'add drawing'}</button>`:`<label class="linkbtn">${l.file?'replace':'add drawing'}<input type="file" accept="${DRAW_EXT}" data-drawing multiple hidden></label>`}</div></div>
    <div class="psize">${sz('L',l.L)}<span>×</span>${sz('W',l.W)}<span>${UL()}</span></div>
    <div class="pact"><button type="button" class="iconbtn" data-act="dup-line" title="Duplicate part" aria-label="Duplicate part ${i+1}">${LI.dup}</button><button type="button" class="iconbtn del" data-act="del-line" title="Remove part" aria-label="Remove part ${i+1}">${LI.del}</button></div>
  </div>`}
/* ---------- drawing preview (step 2, right) ----------
 * The shapes read from each drawing stay in memory for this session (drawMem, by line); a saved or reopened quote
 * shows the stored preview picture instead. PDFs open in the built-in PDF viewer; a typed size is drawn to scale. */
const drawMem=new Map();
function rectSVG(l){const w=n(l.L),h=n(l.W),f=Math.max(w,h)*.045,pad=Math.max(w,h)*.14,padR=Math.max(pad,f*(fmtL(h).length*.62+1.2));
  return `<svg viewBox="${-pad} ${-pad} ${w+pad+padR} ${h+2*pad}" preserveAspectRatio="xMidYMid meet"><rect width="${w}" height="${h}" fill="#f3f6fa" stroke="#18212e" stroke-width="1.4" vector-effect="non-scaling-stroke"/>
    <text x="${w/2}" y="${-f*.8}" font-size="${f}" text-anchor="middle" fill="#1f78c8" font-family="sans-serif">${fmtL(w)}</text>
    <text x="${w+f*.6}" y="${h/2}" font-size="${f}" fill="#1f78c8" font-family="sans-serif" dominant-baseline="middle">${fmtL(h)}</text></svg>`}
function renderPreview(){const box=$('#pvw');if(!box)return;const q=S.draft;if(qsel>=q.lines.length)qsel=Math.max(0,q.lines.length-1);
  const l=q.lines[qsel];if(!l){box.innerHTML='';return}
  $$('.prow').forEach(r=>r.classList.toggle('sel',+r.dataset.i===qsel));
  const g=l.did&&drawMem.get(l.did),key=pvKey(l);if(box.dataset.key===key)return;box.dataset.key=key;
  let inner,kind='zoom';const sk=!!(g&&g.polys&&!g.pdf&&!g.svgUrl);
  if(g&&g.pdf){inner=`<iframe src="${g.pdf}#view=Fit" title="Drawing ${esc(l.file)}"></iframe>`;kind='pdf'}
  else if(sk)inner='';
  else if(g&&g.svgUrl)inner=`<img src="${g.svgUrl}" alt="">`;
  else if(l.thumb&&/^data:image\/png;base64,/.test(l.thumb))inner=`<img src="${l.thumb}" alt="">`;
  else if(n(l.L)&&n(l.W))inner=rectSVG(l);
  else{inner='<div class="pvw-empty">No drawing for this part yet.<br>Add one on the left, drop a file here, or type the size.</div>';kind='none'}
  box.innerHTML=`<div class="pvw-h"><b>${qsel+1}. ${esc(l.desc||'Part')}</b><span>${l.file?esc(l.file):n(l.L)&&n(l.W)?'Typed size':'No size yet'}${n(l.L)&&n(l.W)?' · '+fmtSize(l.L,l.W):''}</span></div>
    <div class="pvw-v dropfile ${kind}${sk?' sk':''}">${sk?skRail():''}<div class="pvw-c">${inner}</div></div>
    <div class="pvw-f">${kind==='pdf'?'PDF: use its own zoom and page controls':kind==='none'?'':'Wheel: zoom · drag: pan · double-click: fit · or use the tools at the top'}${!g&&l.file&&kind!=='none'?' · saved preview picture (bring the file in again for the full drawing and the sketch tools)':''}</div>`;
  if(sk)bindSketch(l,g,box);else if(kind==='zoom')bindZoom(box.querySelector('.pvw-v'),box.querySelector('.pvw-c'))}
const pvKey=l=>[qsel,l.did||'',l.L,l.W,l.file||'',(l.thumb||'').length].join('|');
/* ---------- sketch tools (step 2 preview) ----------
 * DXF, LightBurn and PLT drawings can be fixed up in the preview. Shapes are polylines in mm, y up; arcs are already short straight steps.
 *   Trim: click a piece and it is cut away back to the nearest crossings (a shape with no crossings is removed).
 *   Delete: click a shape to remove it.   Explode: split every shape at its corners, so single lines can be trimmed or deleted.
 *   Measure: click two points (snaps to corners and ends).
 *   Profile check: open ends show as red dots.   Join gaps: connect open ends closer than the gap size.
 *   Bend line: click a straight line to make it a bend line (magenta, dashed) or back. Bend lines are kept apart from the cut shapes
 *   (g.bends): they are not cut, not part of the profile check, not trim boundaries, and their count sets the part's Bending option.
 *   Line: click the start and end (snaps to corners and ends).   Remove duplicates: delete segments drawn twice (double cuts).
 * Each edit is kept on the part: its size, preview picture and open-gap count follow the drawing, and the toolbar's undo/redo
 * steps back through edits and view changes. Like the drawing itself, the edited shapes stay for this session; a reopened quote
 * keeps the edited size and picture. */
const SK_EPS=0.05;
const SKI={trim:'<circle cx="6" cy="7" r="2.6"/><circle cx="6" cy="17" r="2.6"/><path d="M8.3 8.4 20 18M8.3 15.6 20 6"/>',
  del:'<path d="m14 4 6 6-9.5 9.5H6L3.5 17z"/><path d="M8.5 9.5l6 6M11 20h9"/>',
  explode:'<rect x="9" y="9" width="6" height="6" rx="1"/><path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5M5 5l2.4 2.4M16.6 16.6 19 19M5 19l2.4-2.4M16.6 7.4 19 5"/>',
  measure:'<path d="M3 17 17 3l4 4L7 21z"/><path d="M7.5 12.5l2 2M10.5 9.5l2 2M13.5 6.5l2 2"/>',
  profile:'<path d="M5 7v6a6 6 0 0 0 6 6h2a6 6 0 0 0 6-6V7"/><circle cx="5" cy="5.5" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="5.5" r="1.7" fill="currentColor" stroke="none"/>',
  join:'<path d="M3 16a5 5 0 0 1 5-5h2"/><path d="M21 8a5 5 0 0 1-5 5h-2"/><path d="M10 11l4 2"/>',
  bend:'<path d="M5.5 8.5 9 5l3.5 3.5"/><path d="M5 19 19 5" stroke="#c026d3" stroke-dasharray="2.6 2.4"/>',
  line:'<path d="M5 19 19 5"/><circle cx="5" cy="19" r="1.9"/><circle cx="19" cy="5" r="1.9"/>',
  dedupe:'<circle cx="12" cy="12" r="8.5"/><path d="M6 18 18 6"/>'};
const SK_TIP={trim:'Trim: click the piece to cut away',del:'Delete: click a shape to remove it',explode:'Explode: split shapes at their corners',
  measure:'Measure: click two points',profile:'Profile check: show open ends',join:'Join gaps: connect nearby open ends',line:'Line: click the start, then the end',dedupe:'Remove duplicates: delete lines drawn twice',bend:'Set as bend line (BEND)'};
const skB=k=>`<button type="button" class="skb" data-sk="${k}" title="${SK_TIP[k]}" aria-label="${SK_TIP[k]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${SKI[k]}</svg></button>`;
const skRail=()=>`<div class="skr" role="toolbar" aria-label="Sketch tools"><span class="skl">Edit</span>${skB('trim')}${skB('del')}${skB('explode')}
  <span class="skl">Check</span>${skB('measure')}<span class="skl">Profile</span>${skB('profile')}${skB('bend')}${skB('line')}${skB('dedupe')}${skB('join')}</div>`;
/* A bend line has to be straight: every point within 0.05 mm of the line between its ends. */
function skStraight(p){const a=p[0],b=p[p.length-1],L=skD(a,b);if(L<SK_EPS)return false;
  return p.every(q=>Math.abs((b[0]-a[0])*(a[1]-q[1])-(a[0]-q[0])*(b[1]-a[1]))/L<SK_EPS)}
/* geometry */
const skD=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const skClosed=p=>p.length>2&&skD(p[0],p[p.length-1])<SK_EPS;
function skCum(p){const c=[0];for(let i=1;i<p.length;i++)c.push(c[i-1]+skD(p[i-1],p[i]));return c}
function skAt(p,c,s){if(s<=0)return p[0];for(let i=1;i<p.length;i++)if(c[i]>=s){const t=(s-c[i-1])/((c[i]-c[i-1])||1);return [p[i-1][0]+(p[i][0]-p[i-1][0])*t,p[i-1][1]+(p[i][1]-p[i-1][1])*t]}return p[p.length-1]}
function skSlice(p,c,s0,s1){const o=[skAt(p,c,s0)];for(let i=1;i<p.length;i++)if(c[i]>s0+1e-9&&c[i]<s1-1e-9)o.push(p[i]);o.push(skAt(p,c,s1));return o}
function skBox(p){const b=bbox();p.forEach(([x,y])=>b.add(x,y));return b}
const skOut=(b,q,t)=>q[0]<b.x0-t||q[0]>b.x1+t||q[1]<b.y0-t||q[1]>b.y1+t;
function skNear(p,q){let best={d:Infinity,s:0};const c=skCum(p);
  for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],dx=b[0]-a[0],dy=b[1]-a[1],L2=dx*dx+dy*dy;let t=L2?((q[0]-a[0])*dx+(q[1]-a[1])*dy)/L2:0;t=Math.max(0,Math.min(1,t));
    const d=Math.hypot(a[0]+dx*t-q[0],a[1]+dy*t-q[1]);if(d<best.d)best={d,s:c[i-1]+t*(c[i]-c[i-1])}}return best}
function skPick(polys,q,tol){let ti=-1,bd=Infinity,bs=0;polys.forEach((p,i)=>{if(skOut(skBox(p),q,tol))return;const r=skNear(p,q);if(r.d<bd){bd=r.d;bs=r.s;ti=i}});return bd<=tol?{i:ti,s:bs}:null}
/* Where segment ab crosses segment cd, as the fraction along ab (touching counts), or null. */
function skX(a,b,c,d){const r0=b[0]-a[0],r1=b[1]-a[1],s0=d[0]-c[0],s1=d[1]-c[1],den=r0*s1-r1*s0;if(Math.abs(den)<1e-12)return null;
  const t=((c[0]-a[0])*s1-(c[1]-a[1])*s0)/den,u=((c[0]-a[0])*r1-(c[1]-a[1])*r0)/den,e=1e-9;return t>=-e&&t<=1+e&&u>=-e&&u<=1+e?Math.max(0,Math.min(1,t)):null}
/* Trim: returns the new shapes and the piece cut away, or null when nothing is near the click. */
function skTrim(polys,q,tol){const hit=skPick(polys,q,tol);if(!hit)return null;const ti=hit.i,p=polys[ti],c=skCum(p),L=c[c.length-1],pb=skBox(p),S=[];
  polys.forEach((o,j)=>{const ob=skBox(o);if(ob.x1<pb.x0-SK_EPS||ob.x0>pb.x1+SK_EPS||ob.y1<pb.y0-SK_EPS||ob.y0>pb.y1+SK_EPS)return;
    for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],x0=Math.min(a[0],b[0])-1e-6,x1=Math.max(a[0],b[0])+1e-6,y0=Math.min(a[1],b[1])-1e-6,y1=Math.max(a[1],b[1])+1e-6;
      for(let k=1;k<o.length;k++){if(j===ti&&Math.abs(k-i)<=1)continue;const cc=o[k-1],dd=o[k];
        if(Math.max(cc[0],dd[0])<x0||Math.min(cc[0],dd[0])>x1||Math.max(cc[1],dd[1])<y0||Math.min(cc[1],dd[1])>y1)continue;
        const t=skX(a,b,cc,dd);if(t!==null)S.push(c[i-1]+t*(c[i]-c[i-1]))}}});
  const closed=skClosed(p);S.sort((a,b)=>a-b);const cuts=[];
  for(const s of S){const v=closed&&L-s<SK_EPS?0:s;if((closed||(v>SK_EPS&&v<L-SK_EPS))&&!cuts.some(u=>Math.abs(u-v)<SK_EPS))cuts.push(v)}
  cuts.sort((a,b)=>a-b);const out=polys.slice(),sc=hit.s,keep=[];let cut;
  if(!closed&&cuts.length){const a=Math.max(0,...cuts.filter(s=>s<sc)),bb=Math.min(L,...cuts.filter(s=>s>sc));cut=skSlice(p,c,a,bb);
    if(a>SK_EPS)keep.push(skSlice(p,c,0,a));if(L-bb>SK_EPS)keep.push(skSlice(p,c,bb,L))}
  else if(closed&&cuts.length>1){const lo=cuts.filter(s=>s<sc),hi=cuts.filter(s=>s>sc);
    if(lo.length&&hi.length){const a=lo[lo.length-1],bb=hi[0];cut=skSlice(p,c,a,bb);keep.push(skSlice(p,c,bb,L).concat(skSlice(p,c,0,a).slice(1)))}
    else{const a=cuts[cuts.length-1],bb=cuts[0];cut=skSlice(p,c,a,L).concat(skSlice(p,c,0,bb).slice(1));keep.push(skSlice(p,c,bb,a))}}
  else cut=p;
  out.splice(ti,1,...keep);return {polys:out,cut}}
function skExplode(polys){const out=[];let n=0,lim=Math.PI*25/180;
  for(const p of polys){let cur=[p[0]];for(let i=1;i<p.length-1;i++){cur.push(p[i]);const a=p[i-1],b=p[i],c=p[i+1],u0=b[0]-a[0],u1=b[1]-a[1],v0=c[0]-b[0],v1=c[1]-b[1];
      if(Math.abs(Math.atan2(u0*v1-u1*v0,u0*v0+u1*v1))>lim){out.push(cur);cur=[b];n++}}cur.push(p[p.length-1]);out.push(cur)}
  return {polys:out,n}}
function skDedupe(polys){const seen=new Set(),out=[];let n=0;const k=pt=>Math.round(pt[0]*100)+','+Math.round(pt[1]*100);
  for(const p of polys){let cur=[p[0]];for(let i=1;i<p.length;i++){const a=k(p[i-1]),b=k(p[i]);if(a===b)continue;const key=a<b?a+'|'+b:b+'|'+a;
      if(seen.has(key)){n++;if(cur.length>1)out.push(cur);cur=[p[i]]}else{seen.add(key);cur.push(p[i])}}if(cur.length>1)out.push(cur)}
  return {polys:out,n}}
/* Points are bucketed in a grid of `cell` so neighbours are found without comparing every pair (drawings can have thousands of ends). */
function skGrid(pts,cell){const m=new Map(),k=(x,y)=>x+','+y;pts.forEach((p,i)=>{const key=k(Math.floor(p[0]/cell),Math.floor(p[1]/cell));let a=m.get(key);if(!a)m.set(key,a=[]);a.push(i)});
  return q=>{const cx=Math.floor(q[0]/cell),cy=Math.floor(q[1]/cell),o=[];for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const a=m.get(k(cx+dx,cy+dy));if(a)o.push(...a)}return o}}
/* Open ends: ends of shapes that are not closed and meet no other end. */
function skOpenEnds(polys){const ends=[];polys.forEach(p=>{if(p.length<2||skClosed(p))return;ends.push(p[0],p[p.length-1])});
  const near=skGrid(ends,SK_EPS*2);return ends.filter((a,i)=>!near(a).some(j=>j!==i&&skD(a,ends[j])<SK_EPS))}
/* Join gaps: pair up open ends within tol, closest first (each end used once), then chain the shapes along those pairs.
 * Ends that touch are merged too; a chain that comes back to its start is closed. */
function skJoin(polys,tol){const P=polys.filter(p=>p.length>1),open=P.map(p=>!skClosed(p)),pt=id=>{const p=P[id>>1];return id&1?p[p.length-1]:p[0]};
  const ids=[];P.forEach((p,i)=>{if(open[i])ids.push(2*i,2*i+1)});const pts=ids.map(pt),near=skGrid(pts,Math.max(tol,SK_EPS)),pairs=[];
  ids.forEach((a,ai)=>{for(const bi of near(pts[ai])){const b=ids[bi];if(b<=a||((a>>1)===(b>>1)&&P[a>>1].length<3))continue;const d=skD(pts[ai],pts[bi]);if(d<=tol)pairs.push([d,a,b])}});
  pairs.sort((x,y)=>x[0]-y[0]);const mate=new Map();let n=0;
  for(const [d,a,b] of pairs){if(mate.has(a)||mate.has(b))continue;mate.set(a,b);mate.set(b,a);if(d>=SK_EPS)n++}
  const used=new Array(P.length).fill(false),out=[];
  for(let i=0;i<P.length;i++){if(used[i])continue;if(!open[i]){used[i]=true;out.push(P[i]);continue}
    let ent=2*i,guard=0;while(mate.has(ent)&&guard++<=P.length){const prev=mate.get(ent)^1;if((prev>>1)===i||used[prev>>1]){break}ent=prev}
    let e=ent,chain=null,lastEx=-1;
    for(;;){const j=e>>1;if(used[j])break;used[j]=true;const p=e&1?P[j].slice().reverse():P[j];
      chain=!chain?p.slice():skD(chain[chain.length-1],p[0])<SK_EPS?chain.concat(p.slice(1)):chain.concat(p);
      lastEx=e^1;if(!mate.has(lastEx))break;e=mate.get(lastEx)}
    if(lastEx>=0&&mate.get(lastEx)===ent){if(skD(chain[chain.length-1],chain[0])<SK_EPS)chain[chain.length-1]=chain[0];else chain.push(chain[0])}
    out.push(chain)}
  return {polys:out,n}}
/* the editor */
let skCur=null;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&skCur&&skCur.alive())skCur.esc()});
function bindSketch(l,g,box){const v=box.querySelector('.pvw-v'),c=box.querySelector('.pvw-c'),rail=box.querySelector('.skr'),foot=box.querySelector('.pvw-f');
  if(!g.bends)g.bends=[];let gs={p:g.polys,b:g.bends};const all=()=>g.polys.concat(g.bends);
  const fr=skBox(all().flat()),fx0=isFinite(fr.x0)?fr.x0:0,fy1=isFinite(fr.y1)?fr.y1:0,W=(fr.x1-fr.x0)||100,H=(fr.y1-fr.y0)||100,pad=Math.max(W,H)*.03;
  c.innerHTML=`<svg viewBox="${-pad} ${-pad} ${W+2*pad} ${H+2*pad}" preserveAspectRatio="xMidYMid meet"><path class="sk-geo" fill="none" stroke="#18212e" stroke-width="1.2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/><path class="sk-bend" fill="none" stroke="#c026d3" stroke-width="1.5" stroke-dasharray="7 5" vector-effect="non-scaling-stroke"/><g class="sk-ov"></g></svg>`;
  const svg=c.querySelector('svg'),geoEl=svg.querySelector('.sk-geo'),bendEl=svg.querySelector('.sk-bend'),ov=svg.querySelector('.sk-ov');
  const V=([X,Y])=>[+(X-fx0).toFixed(3),+(fy1-Y).toFixed(3)];
  const dPath=ps=>ps.map(p=>p.map((pt,j)=>(j?'L':'M')+V(pt).join(' ')).join('')).join('');
  const upp=()=>{const m=svg.getScreenCTM();return m&&m.a?1/m.a:1};
  const evPt=e=>{const m=svg.getScreenCTM();if(!m)return [0,0];const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());return [p.x+fx0,fy1-p.y]};
  let tool=null,profile=false,pend=null,meas=null,cur=null,hov=null,joinTol=1,raf=0;
  const snap=(q,tol)=>{let best=null,bd=tol;for(const p of all())for(const pt of p){const d=skD(pt,q);if(d<bd){bd=d;best=pt}}return best};
  const drawGeo=()=>{geoEl.setAttribute('d',dPath(g.polys));bendEl.setAttribute('d',dPath(g.bends))};
  const drawOv=()=>{const u=upp(),o=[];
    if(hov)o.push(`<path d="${dPath([hov])}" fill="none" stroke="${tool==='trim'?'#e0284f':tool==='bend'?'#c026d3':'#1f78c8'}" stroke-width="3" ${tool==='trim'?'stroke-dasharray="6 4"':''} vector-effect="non-scaling-stroke"/>`);
    if(profile)skOpenEnds(g.polys).forEach(pt=>{const [x,y]=V(pt);o.push(`<circle cx="${x}" cy="${y}" r="${5*u}" fill="#e0284f"/>`)});
    const ln=(a,b,col,dash)=>{const [x1,y1]=V(a),[x2,y2]=V(b);return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width="1.6" ${dash?'stroke-dasharray="5 4"':''} vector-effect="non-scaling-stroke"/>`};
    const lab=(a,b)=>{const d=skD(a,b),[x1,y1]=V(a),[x2,y2]=V(b),fs=12*u;
      const t=`${toU(d)} ${UL()}  ·  Δx ${toU(Math.abs(b[0]-a[0]))}  Δy ${toU(Math.abs(b[1]-a[1]))}`;
      return `<text x="${(x1+x2)/2}" y="${(y1+y2)/2-fs*.7}" font-size="${fs}" text-anchor="middle" fill="#1f78c8" stroke="#fff" stroke-width="${3*u}" paint-order="stroke" font-family="sans-serif">${t}</text>`};
    const end=pt=>{const [x,y]=V(pt);return `<circle cx="${x}" cy="${y}" r="${3.5*u}" fill="#1f78c8"/>`};
    if(pend&&cur){o.push(ln(pend,cur,tool==='line'?'#18212e':'#1f78c8',true),end(pend));if(tool==='measure')o.push(lab(pend,cur))}
    if(meas)o.push(ln(meas.a,meas.b,'#1f78c8'),end(meas.a),end(meas.b),lab(meas.a,meas.b));
    if(cur&&cur.snap&&(tool==='line'||tool==='measure')){const [x,y]=V(cur);o.push(`<rect x="${x-4*u}" y="${y-4*u}" width="${8*u}" height="${8*u}" fill="none" stroke="#d4561e" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`)}
    ov.innerHTML=o.join('')};
  /* banner: profile check result, with the join control */
  const ban=()=>{let el=v.querySelector('.sk-ban');if(!profile){if(el)el.remove();return}
    if(!el){el=document.createElement('div');el.className='sk-ban';v.appendChild(el);
      el.addEventListener('click',e=>{if(e.target.closest('[data-skj]'))runJoin(n(el.querySelector('input').value))});
      el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();runJoin(n(e.target.value))}})}
    const k=skOpenEnds(g.polys).length;el.className='sk-ban '+(k?'bad':'ok');
    el.innerHTML=k?`<b>✕ Open profile</b>${k} open end${k===1?'':'s'} (red dots). Join them, or draw lines to close them, before cutting.
      <span class="jn">Join gaps up to <input type="number" min="0" step="0.1" value="${joinTol}" aria-label="Largest gap to join, mm"> mm <button type="button" class="btn sm" data-skj>Join</button></span>`
      :'<b>✓ Closed profile</b>Every shape is closed.'};
  const hint=()=>{foot.textContent=tool==='trim'?'Trim: click the piece to cut away. It goes back to the nearest crossing lines. Esc to stop.':
    tool==='del'?'Delete: click a shape or bend line to remove it. Esc to stop.':
    tool==='bend'?`Bend line: click a straight line to make it a bend line; click a bend line to turn it back. ${g.bends.length} bend line${g.bends.length===1?'':'s'}. Esc to stop.`:tool==='line'?(pend?'Line: click the end point (snaps to corners and ends). Esc to cancel.':'Line: click the start point.'):
    tool==='measure'?(pend?'Measure: click the second point.':'Measure: click the first point (snaps to corners and ends).'):
    'Wheel: zoom · drag: pan · double-click: fit · sketch tools on the left; undo and redo cover edits too'};
  const paintRail=()=>{rail.querySelectorAll('[data-sk]').forEach(b=>{const k=b.dataset.sk;b.classList.toggle('on',k===tool||(k==='profile'&&profile));b.setAttribute('aria-pressed',k===tool||(k==='profile'&&profile))});
    v.classList.toggle('tool',!!tool);hint()};
  /* saving: the edited drawing sets the part's size, preview picture and open-end count */
  let saveT=0;
  const persist=()=>{clearTimeout(saveT);saveT=setTimeout(async()=>{const b=skBox(all().flat()),ok=isFinite(b.x0);
    l.L=ok?Math.round((b.x1-b.x0)*10)/10:'';l.W=ok?Math.round((b.y1-b.y0)*10)/10:'';l.gaps=skOpenEnds(g.polys).length;l.edited=true;
    /* The bend lines set the part's bend count when their number changes; a count typed in the Options dialog stays otherwise. */
    const nb=g.bends.length;if(nb!==n(l.bendLines)){l.bendLines=nb;l.bends=nb}
    l.fileNote=ok?`${fmtSize(l.L,l.W)}, edited in the preview${nb?` · ${nb} bend line${nb===1?'':'s'}`:''}`:'all shapes removed';l.thumb=ok?await drawingThumb({polys:all(),flip:true}):'';save();
    const i=S.draft.lines.indexOf(l);if(i>=0&&qstep===2&&$(`.line[data-i="${i}"]`)){reLine(i);renderPartCount()}
    box.dataset.key=pvKey(l);const hd=box.querySelector('.pvw-h span');if(hd)hd.textContent=`${l.file}${ok?' · '+fmtSize(l.L,l.W):''} · edited`},250)};
  const setGeo=o=>{gs=o;g.polys=o.p;g.bends=o.b;hov=null;drawGeo();drawOv();ban();hint();persist()};
  let z;
  const commit=(p,msg,b=gs.b)=>{z.mark();setGeo({p,b});if(msg)toast(msg)};
  const runJoin=tol=>{joinTol=tol>0?tol:joinTol;const before=skOpenEnds(g.polys).length,r=skJoin(g.polys,joinTol),after=skOpenEnds(r.polys).length;
    if(r.polys.length===g.polys.length&&after===before){toast(`No open ends within ${joinTol} mm of each other. Raise the gap size, or draw a line across.`);return}
    commit(r.polys,r.n?`Closed ${r.n} gap${r.n===1?'':'s'}.${after?` ${after} open end${after===1?'':'s'} left.`:' The profile is closed.'}`:'Joined touching shapes.')};
  rail.addEventListener('click',e=>{const k=e.target.closest('[data-sk]')?.dataset.sk;if(!k)return;
    if(k==='explode'){const r=skExplode(g.polys);r.n?commit(r.polys,`Split into ${r.polys.length} pieces.`):toast('Nothing to split: no corners found.');return}
    if(k==='dedupe'){const r=skDedupe(g.polys);r.n?commit(r.polys,`Removed ${r.n} duplicate segment${r.n===1?'':'s'}.`):toast('No duplicate lines found.');return}
    if(k==='profile'){profile=!profile;ban();drawOv();paintRail();return}
    if(k==='join'){profile=true;ban();runJoin(joinTol);drawOv();paintRail();return}
    tool=tool===k?null:k;pend=null;meas=null;hov=null;drawOv();paintRail()});
  const move=e=>{const q=evPt(e);cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{const tol=8*upp();
    if(tool==='trim'){const r=skTrim(g.polys,q,tol);hov=r?r.cut:null}
    else if(tool==='del'||tool==='bend'){const A=all(),h=skPick(A,q,tol);hov=h?A[h.i]:null}
    else if(tool==='line'||tool==='measure'){const s=snap(q,tol);cur=s?Object.assign(s.slice(),{snap:true}):q}
    else return;drawOv()})};
  const click=e=>{if(!tool)return;const q=evPt(e),tol=8*upp();
    if(tool==='trim'){const r=skTrim(g.polys,q,tol);if(r)commit(r.polys);else toast('Click on a line to trim it.')}
    else if(tool==='del'){const h=skPick(all(),q,tol),np=g.polys.length;
      if(!h)toast('Click on a shape to delete it.');
      else if(h.i<np){const p=g.polys.slice();p.splice(h.i,1);commit(p)}else{const b=g.bends.slice();b.splice(h.i-np,1);commit(g.polys,'',b)}}
    else if(tool==='bend'){const h=skPick(all(),q,tol),np=g.polys.length;
      if(!h)toast('Click on a straight line to make it a bend line.');
      else if(h.i>=np){const b=g.bends.slice(),[ln]=b.splice(h.i-np,1);commit(g.polys.concat([ln]),'Turned back into a cut line.',b)}
      else{const ln=g.polys[h.i];if(!skStraight(ln)){toast('A bend line has to be straight. Use Explode first to split the shape into single lines.');return}
        const p=g.polys.slice();p.splice(h.i,1);commit(p,`Bend line set. ${g.bends.length+1} bend line${g.bends.length?'s':''} on this part.`,g.bends.concat([[ln[0],ln[ln.length-1]]]))}}
    else{const pt=(snap(q,tol)||q).slice();
      if(!pend){pend=pt;meas=null}
      else{if(tool==='line'){if(skD(pend,pt)>SK_EPS)commit(g.polys.concat([[pend,pt]]))}else meas={a:pend,b:pt};pend=null}
      hint()}
    drawOv()};
  z=bindZoom(v,c,{geo:()=>gs,setGeo,click,move,view:()=>{if(profile||meas||pend)drawOv()},busy:()=>!!tool});
  skCur={alive:()=>v.isConnected,esc:()=>{if(pend){pend=null}else{tool=null;meas=null;hov=null}drawOv();paintRail()}};
  drawGeo();requestAnimationFrame(drawOv);paintRail()}
/* Drawing preview view tools: fit, pan on/off, zoom in/out, and undo/redo of view changes (zoom and pan only, never the drawing). */
const VT={fit:'<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 8l3 3M16 8l-3 3M16 16l-3-3M8 16l3-3"/>',
  pan:'<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  zin:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8M8 10.5h5M10.5 8v5"/>',
  zout:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="M20 20l-4.8-4.8M8 10.5h5"/>',
  undo:'<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo:'<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'};
const vtBtn=(k,t)=>`<button type="button" class="vt-b" data-vt="${k}" title="${t}" aria-label="${t}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${VT[k]}</svg></button>`;
/* h (optional, used by the sketch tools): geo()/setGeo(p) put the drawing into the undo history alongside the view;
 * click(e) gets a click that was not a drag; move(e) gets pointer moves; view() runs after every zoom or pan; busy() blocks double-click fit. */
function bindZoom(v,c,h={}){let s=1,x=0,y=0,drag=null,pan=true,lastWheel=0;const undo=[],redo=[];
  v.insertAdjacentHTML('beforeend',`<div class="vt" role="toolbar" aria-label="View">${vtBtn('fit','Fit to view')}${vtBtn('pan','Pan (drag to move)')}${vtBtn('zin','Zoom in')}${vtBtn('zout','Zoom out')}${vtBtn('undo',h.geo?'Undo':'Undo view change')}${vtBtn('redo',h.geo?'Redo':'Redo view change')}</div>`);
  const bar=v.querySelector('.vt'),b=k=>bar.querySelector(`[data-vt="${k}"]`);
  const ui=()=>{b('undo').disabled=!undo.length;b('redo').disabled=!redo.length;b('pan').classList.toggle('on',pan);v.classList.toggle('nopan',!pan)};
  const set=()=>{c.style.transform=`translate(${x}px,${y}px) scale(${s})`;ui();if(h.view)h.view()};
  const st=()=>({s,x,y,geo:h.geo?h.geo():null}),same=(a,o)=>a&&a.s===o.s&&a.x===o.x&&a.y===o.y&&a.geo===o.geo;
  const mark=()=>{const o=st();if(!same(undo[undo.length-1],o))undo.push(o);if(undo.length>100)undo.shift();redo.length=0;ui()};
  const go=o=>{s=o.s;x=o.x;y=o.y;if(h.setGeo&&o.geo&&o.geo!==h.geo())h.setGeo(o.geo);set()};
  const zoomAt=(mx,my,f)=>{const ns=Math.min(40,Math.max(.5,s*f));x=mx-(mx-x)*ns/s;y=my-(my-y)*ns/s;s=ns;set()};
  const fit=()=>{if(s===1&&!x&&!y)return;mark();go({s:1,x:0,y:0})};
  v.onwheel=e=>{e.preventDefault();const now=Date.now();if(now-lastWheel>400)mark();lastWheel=now;
    const r=v.getBoundingClientRect();zoomAt(e.clientX-r.left,e.clientY-r.top,e.deltaY<0?1.2:1/1.2)};
  v.onpointerdown=e=>{if(e.button!==0||e.target.closest('.vt,.sk-ban,.skr'))return;drag={px:e.clientX,py:e.clientY,x,y,moved:false};v.setPointerCapture(e.pointerId);if(pan)v.classList.add('drag')};
  v.onpointermove=e=>{if(!drag){if(h.move)h.move(e);return}
    if(!drag.moved){if(Math.abs(e.clientX-drag.px)+Math.abs(e.clientY-drag.py)<3)return;drag.moved=true;if(pan)mark()}
    if(!pan){if(h.move)h.move(e);return}
    x=drag.x+e.clientX-drag.px;y=drag.y+e.clientY-drag.py;set()};
  v.onpointerup=e=>{const d=drag;drag=null;v.classList.remove('drag');if(d&&!d.moved&&h.click)h.click(e)};
  v.onpointercancel=()=>{drag=null;v.classList.remove('drag')};
  v.ondblclick=e=>{if(!e.target.closest('.vt,.sk-ban,.skr')&&!(h.busy&&h.busy()))fit()};
  bar.addEventListener('pointerdown',e=>e.stopPropagation());
  bar.addEventListener('click',e=>{e.stopPropagation();const k=e.target.closest('[data-vt]')?.dataset.vt;if(!k)return;const r=v.getBoundingClientRect();
    if(k==='fit')fit();
    else if(k==='pan'){pan=!pan;ui()}
    else if(k==='zin'||k==='zout'){mark();zoomAt(r.width/2,r.height/2,k==='zin'?1.25:1/1.25)}
    else if(k==='undo'&&undo.length){redo.push(st());go(undo.pop())}
    else if(k==='redo'&&redo.length){undo.push(st());go(redo.pop())}});
  ui();return {mark}}
function quoteStep1(q){return `
    <div class="qmain">
      <div class="qtable">
        <div class="qr qhead" aria-hidden="true"><span>#</span><span>Part</span><span>Preview</span><span>Qty</span><span>Material</span><span>Thickness</span><span>Laser time, min</span><span>Options</span><span class="r">Unit · Total</span><span></span><span></span></div>
        <div class="lines" id="lines">${q.lines.map((l,i)=>lineCard(l,i)).join('')}</div>
      </div>
      <div class="runbar"><div id="runtot"></div><div class="toolbar"><button class="btn ghost" data-act="qstep" data-b="2">← Parts</button>${q.status==='Draft'?'<button class="btn" data-act="save-draft">Save as draft</button>':''}<button class="btn primary" data-act="qstep" data-b="4">Next: summary →</button></div></div>
    </div>`}
function quoteStep2(q,st){
  return `<div class="qgrid qg3">
    <div class="qmain qinfo">
      <div><button class="btn" data-act="qstep" data-b="3">← Back to material &amp; laser</button></div>
      <div class="panel">${wfPanel('draft')}</div>
    </div>
    <section class="qprev" aria-label="Print preview">
      <div class="qprev-h"><h2>Quote preview</h2><span class="sub">What the customer gets. Updates as you change the price.</span><span class="sp"></span><button class="btn sm primary" data-act="print-quote">Print</button></div>
      <div class="paper"><div id="qprev"></div></div>
    </section>
    <div class="qside">
      <div class="panel" style="display:flex;flex-direction:column;gap:14px">
        <h2>Pricing</h2>
        <div class="tf">
          <label class="f">Material markup %<input type="number" step="any" data-q="matMk" value="${q.matMk}"></label>
          <label class="f">Processing markup %<input type="number" step="any" data-q="procMk" value="${q.procMk}"></label>
          <label class="f">Extra discount %<input type="number" min="0" max="100" step="any" data-q="manDisc" value="${q.manDisc}"></label>
          <label class="f">Delivery, ${CS()}<input type="number" min="0" step="any" data-q="delivery" value="${q.delivery}"></label>
          <label class="f chk" style="grid-column:1/-1"><input type="checkbox" data-q="rush" ${q.rush?'checked':''}> Rush job (+${n(st.rush)}%)</label>
        </div>
        <div class="sumrows" id="sumrows"></div>
        <div class="tm"><label class="f">Target margin %<input type="number" id="tm" step="any" value="${n(st.minMargin)}"></label><button class="btn" data-act="set-margin" title="Changes the processing markup so the quote earns this margin">Set price</button></div>
        <div class="qbtns">
          <button class="btn primary wide" data-act="analysis">Profit analysis</button>
          <span id="qsave" style="display:contents">${qsaveHTML(q)}</span>
          <button class="btn" data-act="pdf-quote" title="Saves the quote as a PDF">Create PDF</button>
          ${q.status==='Draft'?'<button class="btn wide" data-act="save-draft" title="Not finished? Saves it under Drafts to finish, to complete later">Save to drafts</button>':''}
          ${q.forInvoice?'<button class="btn primary wide" data-act="to-invoice">Create invoice</button>':''}
        </div>
      </div>
    </div>
  </div>`}
/* ---------- part size from a drawing ----------
 * Reads the overall size (bounding box) of the artwork, in mm. Vector formats measure the geometry itself;
 * PDF and AI files that only carry a page box report the artboard, which is said in the note under the file name. */
const DRAW_EXT='.svg,.dxf,.pdf,.ai,.eps,.lbrn,.lbrn2,.plt,.hpgl';
const bbox=()=>({x0:Infinity,y0:Infinity,x1:-Infinity,y1:-Infinity,add(x,y){if(isFinite(x)&&isFinite(y)){this.x0=Math.min(this.x0,x);this.x1=Math.max(this.x1,x);this.y0=Math.min(this.y0,y);this.y1=Math.max(this.y1,y)}}});
function boxMM(b,k,note){const w=(b.x1-b.x0)*k,h=(b.y1-b.y0)*k;
  if(!(w>0||h>0)||!isFinite(w)||!isFinite(h))throw new Error('No shapes found in this drawing. Type the dimensions instead.');
  return {L:Math.round(w*10)/10,W:Math.round(h*10)/10,note}}
async function drawingSize(file){const ext=(file.name.split('.').pop()||'').toLowerCase();
  if(ext==='svg')return svgSize(await file.text());
  if(ext==='dxf')return dxfSize(await file.text());
  if(ext==='lbrn'||ext==='lbrn2')return lbrnSize(await file.text());
  if(ext==='plt'||ext==='hpgl')return pltSize(await file.text());
  if(ext==='pdf'||ext==='ai'||ext==='eps')return psSize(new TextDecoder('latin1').decode(await file.arrayBuffer()));
  if(ext==='dwg')throw new Error('DWG files cannot be read here. Save the drawing as DXF and choose that.');
  throw new Error('That file type is not supported. Use SVG, DXF, PDF, AI, EPS, LBRN or PLT.')}
/* SVG: measure the drawn shapes in the browser, then scale by the document's width and viewBox. */
function svgSize(text){const doc=new DOMParser().parseFromString(text,'image/svg+xml'),svg=doc.documentElement;
  if(svg.nodeName.toLowerCase()!=='svg'||doc.querySelector('parsererror'))throw new Error('That SVG file could not be read.');
  svg.querySelectorAll('script,foreignObject').forEach(e=>e.remove());
  svg.querySelectorAll('*').forEach(e=>[...e.attributes].forEach(a=>{if(/^on/i.test(a.name))e.removeAttribute(a.name)}));
  const unit={mm:1,cm:10,in:25.4,pt:25.4/72,pc:25.4/6,px:25.4/96,'':25.4/96};
  const len=v=>{const m=String(v||'').trim().match(/^([\d.]+)\s*(mm|cm|in|pt|pc|px)?$/);return m?parseFloat(m[1])*unit[m[2]||'']:0};
  const vb=(svg.getAttribute('viewBox')||'').trim().split(/[\s,]+/).map(Number),hasVB=vb.length===4&&vb[2]>0;
  /* Illustrator writes one SVG unit per point (72 per inch); everything else uses 96 per inch. */
  const ai=/Adobe Illustrator/i.test(text),wa=(svg.getAttribute('width')||'').trim(),wmm=ai&&/^[\d.]+$/.test(wa)?parseFloat(wa)*25.4/72:len(wa);
  const k=hasVB&&wmm?wmm/vb[2]:ai?25.4/72:25.4/96;
  const host=document.createElement('div');host.style.cssText='position:absolute;left:-99999px;top:0;width:0;height:0;overflow:hidden';
  const live=document.importNode(svg,true);host.appendChild(live);document.body.appendChild(host);
  try{const r=live.getBBox(),b=bbox();b.add(r.x,r.y);b.add(r.x+r.width,r.y+r.height);
    /* The preview draws the cleaned SVG cropped to its shapes; scripts and event handlers were removed above. */
    svg.setAttribute('viewBox',`${r.x} ${r.y} ${r.width||1} ${r.height||1}`);svg.setAttribute('width',800);svg.setAttribute('height',Math.max(1,Math.round(800*(r.height||1)/(r.width||1))));
    return {...boxMM(b,k,'size read from the SVG shapes'),svg:new XMLSerializer().serializeToString(svg)}}
  finally{host.remove()}}
/* Preview picture of a drawing: a small PNG kept with the part line (about 360 × 220 px), dark outlines on white. */
const TH_W=360,TH_H=220;
function drawingThumb(r){return new Promise(res=>{const c=document.createElement('canvas');c.width=TH_W;c.height=TH_H;const g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,TH_W,TH_H);const fit=(w,h)=>{const s=Math.min((TH_W-24)/(w||1),(TH_H-24)/(h||1));return {s,ox:(TH_W-w*s)/2,oy:(TH_H-h*s)/2}};
  if(r.svg){const img=new Image(),u=URL.createObjectURL(new Blob([r.svg],{type:'image/svg+xml'}));
    img.onload=()=>{const {s,ox,oy}=fit(img.width,img.height);g.drawImage(img,ox,oy,img.width*s,img.height*s);URL.revokeObjectURL(u);res(c.toDataURL('image/png'))};
    img.onerror=()=>{URL.revokeObjectURL(u);res('')};img.src=u;return}
  if(!r.polys||!r.polys.length){res('');return}
  const b=bbox();r.polys.forEach(p=>p.forEach(([x,y])=>b.add(x,y)));const {s,ox,oy}=fit(b.x1-b.x0,b.y1-b.y0);
  g.strokeStyle='#18212e';g.lineWidth=1.2;g.lineJoin=g.lineCap='round';g.beginPath();
  r.polys.forEach(p=>p.forEach(([x,y],j)=>{const X=ox+(x-b.x0)*s,Y=r.flip?oy+(b.y1-y)*s:oy+(y-b.y0)*s;j?g.lineTo(X,Y):g.moveTo(X,Y)}));
  g.stroke();res(c.toDataURL('image/png'))})}
/* DXF: walk the ENTITIES section and take the extents of every shape, in the drawing's units. */
function dxfSize(text){const L=text.split(/\r?\n/),u={1:25.4,2:304.8,4:1,5:10,6:1000,8:0.0000254,9:0.0254,10:914.4},b=bbox();
  let k=1,sec='',ents=[],cur=null;const ext={};
  for(let i=0;i+1<L.length;i+=2){const c=parseInt(L[i]),v=L[i+1].trim();
    if(c===0){if(cur)ents.push(cur);cur=null;if(v==='SECTION')sec='?';else if(v==='ENDSEC')sec='';else if(sec==='ENTITIES')cur={t:v,g:[]};continue}
    if(c===2&&sec==='?'){sec=v;continue}
    if(sec==='HEADER'&&v==='$INSUNITS'&&parseInt(L[i+2])===70){k=u[parseInt(L[i+3])]||1;continue}
    if(sec==='HEADER'&&(v==='$EXTMIN'||v==='$EXTMAX')){ext[v]=[+L[i+3],+L[i+5]];continue}
    if(cur)cur.g.push([c,v])}
  if(cur)ents.push(cur);
  const pts=(g,cx,cy)=>{const o=[];let x=null;g.forEach(([c,v])=>{if(c===cx)x=+v;else if(c===cy&&x!==null){o.push([x,+v]);x=null}});return o};
  /* Outlines for the preview: one polyline per shape; arcs and ellipses are drawn as short straight steps. */
  const polys=[],arc=(cx,cy,rx,ry,rot,a0,a1)=>{const o=[],n=Math.max(8,Math.ceil(Math.abs(a1-a0)/(Math.PI/24)));
    for(let s=0;s<=n;s++){const a=a0+(a1-a0)*s/n,x=rx*Math.cos(a),y=ry*Math.sin(a);o.push([cx+x*Math.cos(rot)-y*Math.sin(rot),cy+x*Math.sin(rot)+y*Math.cos(rot)])}return o};
  let poly=null;
  ents.forEach(e=>{const g=e.g,val=c=>{const p=g.find(x=>x[0]===c);return p?+p[1]:0};
    if(g.some(([c,v])=>c===67&&v==='1'))return;
    if(e.t==='POLYLINE'){poly={p:[],closed:val(70)&1};return}
    if(e.t==='VERTEX'&&poly){poly.p.push(...pts(g,10,20))}
    if(e.t==='SEQEND'&&poly){if(poly.closed&&poly.p.length)poly.p.push(poly.p[0]);polys.push(poly.p);poly=null;return}
    if(e.t==='CIRCLE'||e.t==='ARC'){const cx=val(10),cy=val(20),r=val(40);
      if(e.t==='CIRCLE'){b.add(cx-r,cy-r);b.add(cx+r,cy+r);polys.push(arc(cx,cy,r,r,0,0,2*Math.PI));return}
      const a0=val(50),sw=((val(51)-a0)%360+360)%360||360,at=a=>b.add(cx+r*Math.cos(a*Math.PI/180),cy+r*Math.sin(a*Math.PI/180));
      at(a0);at(a0+sw);[0,90,180,270,360].forEach(a=>{if(((a-a0)%360+360)%360<=sw)at(a)});polys.push(arc(cx,cy,r,r,0,a0*Math.PI/180,(a0+sw)*Math.PI/180));return}
    if(e.t==='ELLIPSE'){const cx=val(10),cy=val(20),ax=val(11),ay=val(21),q=val(40)||1,bx=-ay*q,by=ax*q,hx=Math.hypot(ax,bx),hy=Math.hypot(ay,by);b.add(cx-hx,cy-hy);b.add(cx+hx,cy+hy);
      const p0=g.some(x=>x[0]===41)?val(41):0,p1=g.some(x=>x[0]===42)?val(42):2*Math.PI,ra=Math.hypot(ax,ay);polys.push(arc(cx,cy,ra,ra*q,Math.atan2(ay,ax),p0,p1>p0?p1:p1+2*Math.PI));return}
    if(['LINE','LWPOLYLINE','POLYLINE','VERTEX','SPLINE','POINT','SOLID','3DFACE','TRACE'].includes(e.t)){const p=pts(g,10,20).concat(pts(g,11,21));p.forEach(([x,y])=>b.add(x,y));
      if(e.t==='LWPOLYLINE'&&val(70)&1&&p.length)p.push(p[0]);if(e.t!=='VERTEX'&&e.t!=='POINT'&&p.length>1)polys.push(p)}});
  /* Shapes kept inside blocks are not walked; fall back to the extents the CAD program saved. */
  if(!isFinite(b.x0)&&ext.$EXTMIN&&ext.$EXTMAX&&Math.abs(ext.$EXTMIN[0])<1e19){b.add(...ext.$EXTMIN);b.add(...ext.$EXTMAX);return boxMM(b,k,'size from the DXF drawing extents')}
  return {...boxMM(b,k,'size read from the DXF shapes'),polys,flip:true,k}}
/* LBRN project files: shapes carry their own transform (XForm a b c d e f); groups nest. Units are mm. */
function lbrnSize(text){const doc=new DOMParser().parseFromString(text,'application/xml');
  if(doc.querySelector('parsererror')||!doc.querySelector('LightBurnProject'))throw new Error('That LBRN file could not be read.');
  const b=bbox(),polys=[],mul=(A,B)=>[A[0]*B[0]+A[2]*B[1],A[1]*B[0]+A[3]*B[1],A[0]*B[2]+A[2]*B[3],A[1]*B[2]+A[3]*B[3],A[0]*B[4]+A[2]*B[5]+A[4],A[1]*B[4]+A[3]*B[5]+A[5]];
  const kids=(el,name)=>[...el.children].filter(c=>c.nodeName===name);
  const walk=(sh,P)=>{const xf=kids(sh,'XForm')[0],M=xf?mul(P,xf.textContent.trim().split(/\s+/).map(Number)):P;
    /* Each shape's points, in order, also make one closed outline for the preview. */
    const p=[],at=(x,y)=>{const X=M[0]*x+M[2]*y+M[4],Y=M[1]*x+M[3]*y+M[5];b.add(X,Y);p.push([X,Y])},A=k=>+sh.getAttribute(k)||0,t=sh.getAttribute('Type'),done=()=>{if(p.length>1)polys.push(p.concat([p[0]]))};
    if(t==='Group'){const ch=kids(sh,'Children')[0];if(ch)kids(ch,'Shape').forEach(s=>walk(s,M));return}
    if(t==='Rect'||t==='Bitmap'){const w=A('W')/2,h=A('H')/2;at(-w,-h);at(w,-h);at(w,h);at(-w,h);done();return}
    if(t==='Ellipse'||t==='Polygon'){const rx=A('Rx')||A('R'),ry=A('Ry')||A('R');for(let a=0;a<360;a+=10)at(rx*Math.cos(a*Math.PI/180),ry*Math.sin(a*Math.PI/180));done();return}
    const src=t==='Text'?sh.querySelector('BackupPath')||sh:sh;
    src.querySelectorAll('V').forEach(v=>at(+v.getAttribute('vx'),+v.getAttribute('vy')));
    src.querySelectorAll('VertList').forEach(vl=>{for(const m of vl.textContent.matchAll(/V\s*(-?[\d.]+(?:e-?\d+)?)\s+(-?[\d.]+(?:e-?\d+)?)/gi))at(+m[1],+m[2])});done()};
  kids(doc.documentElement,'Shape').forEach(s=>walk(s,[1,0,0,1,0,0]));
  return {...boxMM(b,1,'size read from the LBRN shapes'),polys,flip:true,k:1}}
/* HPGL / PLT: 40 plotter units per mm; measure only where the pen is down. */
function pltSize(text){const b=bbox(),polys=[];let x=0,y=0,down=false,rel=false,p=null;
  for(const m of text.toUpperCase().matchAll(/(PU|PD|PA|PR)([^;A-Z]*)/g)){const c=m[1],nums=(m[2].match(/-?[\d.]+/g)||[]).map(Number);
    if(c==='PA'){rel=false}else if(c==='PR'){rel=true}else{down=c==='PD';if(!down)p=null}
    for(let j=0;j+1<nums.length;j+=2){const nx=rel?x+nums[j]:nums[j],ny=rel?y+nums[j+1]:nums[j+1];
      if(down){b.add(x,y);b.add(nx,ny);if(!p){p=[[x,y]];polys.push(p)}p.push([nx,ny])}else p=null;x=nx;y=ny}}
  return {...boxMM(b,1/40,'size read from the PLT cut paths'),polys,flip:true,k:1/40}}
/* PDF, AI and EPS: the PostScript bounding box if there is one, otherwise the page box. Both are in points. */
function psSize(text){const k=25.4/72,box=s=>{const v=s.trim().split(/\s+/).map(Number);if(v.length<4||v.some(isNaN))return null;const b=bbox();b.add(v[0],v[1]);b.add(v[2],v[3]);return b};
  const ps=text.match(/%%HiResBoundingBox:\s*([-\d.\s]+)/)||text.match(/%%BoundingBox:\s*([-\d.\s]+)/);
  if(ps){const b=box(ps[1]);if(b&&b.x1>b.x0)return boxMM(b,k,'size read from the artwork bounding box')}
  for(const key of ['ArtBox','TrimBox','CropBox','MediaBox']){const m=text.match(new RegExp('/'+key+'\\s*\\[([^\\]]+)\\]'));
    if(m){const b=box(m[1]);if(b&&b.x1>b.x0)return boxMM(b,k,`size of the ${key==='ArtBox'?'artwork box':'page'}; check it matches the part`)}}
  throw new Error('No size found in this file. Save it as SVG or DXF, or type the dimensions.')}
/* Drawings are cached in this browser and shared by drawing ID. The quote stores the filename, dimensions and preview. */
const { put: drPut, get: drGet } = drawingFiles(window.lumenCloud, toast);
/* Reads one drawing into a line: size, the note on how it was measured, and a preview picture. */
function useDrawing(l,file){
  return drawingSize(file).then(async r=>{const ext=(file.name.split('.').pop()||'').toLowerCase();l.did=uid();drPut(l.did,{name:file.name,blob:file}).catch(()=>{});
    /* Shapes are kept in mm (y up) so the sketch tools measure and resize in real units. */
    const k=r.k||1,mm=r.polys?r.polys.map(p=>p.map(([x,y])=>[x*k,y*k])):null;l.gaps=mm?skOpenEnds(mm).length:0;l.edited=false;
    drawMem.set(l.did,{polys:mm,flip:r.flip,svgUrl:r.svg?URL.createObjectURL(new Blob([r.svg],{type:'image/svg+xml'})):'',pdf:ext==='pdf'?URL.createObjectURL(new Blob([file],{type:'application/pdf'})):''});
    Object.assign(l,{sz:'file',file:file.name,fileNote:`${fmtSize(r.L,r.W)}, ${r.note}`,L:r.L,W:r.W,thumb:await drawingThumb(r)});
    if(!l.desc)l.desc=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ');return true})
  .catch(err=>{toast(`${file.name}: ${err.message||'that drawing could not be read.'}`);return false})}
/* Several drawings at once: the first goes into line i (if given), each other one gets its own new line
 * after it, with the same material, thickness and laser settings to start from. */
async function useDrawings(i,files,note){files=[...files];if(!files.length)return;const q=S.draft;
  const fresh=b=>({...structuredClone(b||blankLine()),desc:'',file:'',fileNote:'',thumb:'',L:'',W:'',sz:'file'});
  let at=i;
  /* From "+ Add drawings" (no line given): fill the last line if it is still empty, otherwise start a new one. */
  if(!q.lines[at]){const last=q.lines[q.lines.length-1];
    if(last&&!last.file&&!last.desc&&!(n(last.L)&&n(last.W)))at=q.lines.length-1;else{q.lines.push(fresh(last));at=q.lines.length-1}}
  for(let k=1;k<files.length;k++)q.lines.splice(at+k,0,fresh(q.lines[at]));
  const targets=q.lines.slice(at,at+files.length);qsel=at;let ok=0;for(let k=0;k<files.length;k++)if(await useDrawing(targets[k],files[k]))ok++;
  save();reLines();if(ok)toast((files.length===1?`${files[0].name}: ${fmtSize(targets[0].L,targets[0].W)}.`:`${ok} of ${files.length} drawings added, one line each.`)+(note?' '+note:''))}
/* Drop targets: a line's drawing box or a step 2 row (that line), the preview (the selected line), the Add drawings bar (new lines). */
main.addEventListener('dragover',e=>{const z=e.target.closest('.dropfile,.prow');if(!z)return;e.preventDefault();z.classList.add('over')});
main.addEventListener('dragleave',e=>{const z=e.target.closest('.dropfile,.prow');if(z&&!z.contains(e.relatedTarget))z.classList.remove('over')});
main.addEventListener('drop',e=>{const z=e.target.closest('.dropfile,.prow');if(!z)return;e.preventDefault();z.classList.remove('over');
  const ln=z.closest('.line'),at=ln?+ln.dataset.i:z.closest('.pvw')?qsel:-1,fs=[...e.dataTransfer.files];
  (FSH&&view==='quote'?wfKeepDropped(fs):Promise.resolve('')).then(note=>useDrawings(at,fs,note))});
/* One part line, shown by step: step 2 has the description and size (drawing or typed); step 3 has material,
 * quantity, laser time and more options, with the part's preview and size as a reminder. */
function lineCard(l,i){if(l.sz===undefined)l.sz=n(l.L)||n(l.W)?'manual':'';
  return qstep===2?partRow(l,i):costRow(l,i)}
/* Step 3 is a table, one row per part: name, preview and size, qty, material, laser time, option icons, unit and total price.
 * The less-used settings sit behind the option icons. A lit icon means that setting is in use; clicking an icon opens
 * its editor in a strip under the row (opOpen), and clicking it again closes it. */
let opOpen=null;
const OPI={opts:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  basis:'<path d="M12 4 4 8l8 4 8-4-8-4M4 12l8 4 8-4M4 16l8 4 8-4"/>',
  setup:'<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  art:'<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 6l3 3"/>',
  extra:'<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M12 8v8M8 12h8"/>',
  bend:'<path d="M3 19h9.5L20 11.5"/><path d="M3 15h7.8l6.4-6.4"/><path d="M17.2 8.6 20 11.5"/>',
  bd:'<path d="M5 20V11M10 20V5M15 20v-7M20 20V9"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v4h1"/>'};
const opIsOpen=(i,k)=>!!(opOpen&&opOpen.i===i&&opOpen.k===k);
function opsState(l,x){const noSheet=!x.row&&l.basis!=='customer';
  const basisT={area:'Part size',sheets:`Sheets (${n(l.sheets)})`,customer:'Customer supplies'}[l.basis]||'Part size';
  return [{k:'opts',t:'Options: edit all settings for this part',on:false,main:true},
    {k:'basis',t:'Charge material by: '+basisT,on:l.basis!=='area'},
    {k:'setup',t:`Setup / loading: ${n(l.setupMin)} min`,on:n(l.setupMin)>0},
    {k:'art',t:`Artwork / file prep: ${n(l.designMin)} min`,on:n(l.designMin)>0},
    {k:'extra',t:n(l.extra)?`Extras: ${money(n(l.extra))}${l.extraDesc?' · '+l.extraDesc:''}`:'Extras: none',on:n(l.extra)>0},
    {k:'bend',t:n(l.bends)?`Bending: ${n(l.bends)} bend${n(l.bends)===1?'':'s'} per part · ${money(x.bend)}`:'Bending: none',on:n(l.bends)>0},
    {k:'bd',t:'Cost breakdown',on:false},
    {k:'info',t:noSheet?'Laser settings · no sheet price for this material':'Laser settings for this material',on:false,warn:noSheet}]}
/* keys picks which icons: the editable four sit in the Options column, info and breakdown at the row's right end. */
const opsHTML=(l,i,x,keys=['opts','basis','setup','art','extra','bend'])=>opsState(l,x).filter(o=>keys.includes(o.k)).sort((a,b)=>keys.indexOf(a.k)-keys.indexOf(b.k)).map(o=>`<button type="button" class="opi${o.main?' main':''}${o.on?' on':''}${o.warn?' warn':''}${opIsOpen(i,o.k)?' open':''}" data-act="op" data-b="${o.k}" title="${esc(o.t)}" aria-label="${esc(o.t)}" aria-expanded="${opIsOpen(i,o.k)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${OPI[o.k]}</svg></button>`).join('');
/* The breakdown and laser-settings icons only show information, in a strip under the row. The editable options open opsDialog. */
const OP_EDIT=['opts','basis','setup','art','extra','bend'];
function opPanel(l,i,x){if(!opOpen||opOpen.i!==i)return '';const k=opOpen.k;
  const ttl=k==='bd'?'Cost breakdown':'Laser settings',h=k==='bd'?bdHTML(l,x):`<div class="lhint" data-hint>${hintHTML(l,x)||'No laser settings for this material.'}</div>`;
  return `<div class="oppanel" data-panel><b class="opt">${ttl}</b><div class="opbody">${h}</div><button type="button" class="iconbtn" data-act="op" data-b="${k}" title="Close" aria-label="Close ${ttl}">✕</button></div>`}
/* Options dialog: every option for one part in a list, like an operations sheet. Tick an option to switch it on and edit it;
 * an unticked option is greyed out and counts as off. Each row shows its rate (from Settings), the amount, and the cost before markup.
 * Nothing changes until Apply. Cancel, ✕ or Esc discards. */
function opsDialog(i,focusKey){const q=S.draft,l=q.lines[i];if(!l)return;const st=S.set,lc=lineCalc(l,q),row=lc.row,qty=lc.qty;
  const d={sheetsOn:l.basis==='sheets',custOn:l.basis==='customer',sheets:n(l.sheets)||1,
    setupOn:n(l.setupMin)>0,setupMin:n(l.setupMin)||10,artOn:n(l.designMin)>0,artMin:n(l.designMin)||15,
    extraOn:n(l.extra)>0,extra:n(l.extra)||0,extraDesc:l.extraDesc||'',
    bendOn:n(l.bends)>0,bends:n(l.bends)||1,bendRate:l.bendRate===undefined||l.bendRate===''?n(st.bendRate):n(l.bendRate)};
  const ro=(v,u)=>`<div class="od-v ro"><span>${v}</span><i>${u}</i></div>`;
  const inp=(k,v,u,step='any')=>`<label class="od-v"><input type="number" min="0" step="${step}" data-odv="${k}" value="${esc(v)}" aria-label="${u}"><i>${u}</i></label>`;
  const ck=(k,t,ic)=>`<label class="od-k"><input type="checkbox" data-odc="${k}"><span class="od-i" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${OPI[ic]}</svg></span>${t}</label>`;
  const dlg=document.createElement('dialog');dlg.className='opsdlg';dlg.setAttribute('aria-labelledby','od-t');
  dlg.innerHTML=`<div class="od-h"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>
      <b id="od-t">Options</b><span class="od-sub">${i+1}. ${esc(l.desc||'Part')}</span><button type="button" class="iconbtn" data-od="close" aria-label="Close without changes">✕</button></div>
    <div class="od-grid">
      <span class="od-hd">Option</span><span class="od-hd">Rate</span><span class="od-hd">Amount</span><span class="od-hd r">Cost</span>
      <div class="od-r" data-r="sheets">${ck('sheets','Charge by sheets','basis')}${ro(row?money(n(row.cost)):'—','/sheet')}${inp('sheets',d.sheets,'sheet(s)','0.25')}<div class="od-c" data-cost="sheets"></div></div>
      <div class="od-r" data-r="cust">${ck('cust','Customer supplies material','basis')}${ro('—','')}${ro('—','')}<div class="od-c" data-cost="cust"></div></div>
      <div class="od-r" data-r="setup">${ck('setup','Setup / loading','setup')}${ro(money(n(st.operatorHr)),'/hr')}${inp('setupMin',d.setupMin,'min')}<div class="od-c" data-cost="setup"></div></div>
      <div class="od-r" data-r="art">${ck('art','Artwork / file prep','art')}${ro(money(n(st.designHr)),'/hr')}${inp('artMin',d.artMin,'min')}<div class="od-c" data-cost="art"></div></div>
      <div class="od-r" data-r="bend">${ck('bend','Bending','bend')}${inp('bendRate',d.bendRate,'/bend')}${inp('bends',d.bends,'bends/part','1')}<div class="od-c" data-cost="bend" title="Rate × bends × qty (${qty})"></div></div>
      <div class="od-r" data-r="extra">${ck('extra','Extras','extra')}<label class="od-v"><input type="number" min="0" step="any" data-odv="extra" value="${esc(d.extra)}" aria-label="Extras cost"><i>${CS()}</i></label>
        <label class="od-v od-wide"><input data-odv="extraDesc" value="${esc(d.extraDesc)}" placeholder="What for: masking, magnets…" aria-label="Extras are for"></label></div>
    </div>
    <p class="od-note">Material is charged by part size unless Sheets or Customer supplies is ticked. Rates come from Settings → Costing; costs are before markup.</p>
    <div class="od-f"><button type="button" class="btn" data-od="close">Cancel</button><button type="button" class="btn primary" data-od="apply">Apply</button></div>`;
  document.body.appendChild(dlg);
  const on={sheets:'sheetsOn',cust:'custOn',setup:'setupOn',art:'artOn',bend:'bendOn',extra:'extraOn'};
  const paint=()=>{for(const k in on){const r=dlg.querySelector(`[data-r="${k}"]`),v=d[on[k]];r.classList.toggle('off',!v);r.querySelector('[data-odc]').checked=v;r.querySelectorAll('[data-odv]').forEach(e=>e.disabled=!v)}
    const c=(k,v)=>{dlg.querySelector(`[data-cost="${k}"]`).textContent=v};
    c('sheets',d.sheetsOn&&row?money(d.sheets*n(row.cost)):'—');c('cust',d.custOn?money(0):'—');
    c('setup',d.setupOn?money(d.setupMin/60*n(st.operatorHr)):'—');c('art',d.artOn?money(d.artMin/60*n(st.designHr)):'—');
    c('bend',d.bendOn?money(d.bends*d.bendRate*qty):'—')};
  dlg.addEventListener('change',e=>{const k=e.target.dataset.odc;if(!k)return;d[on[k]]=e.target.checked;
    if(k==='sheets'&&d.sheetsOn)d.custOn=false;if(k==='cust'&&d.custOn)d.sheetsOn=false;paint();
    if(e.target.checked){const f=dlg.querySelector(`[data-r="${k}"] [data-odv]`);if(f){f.focus();f.select&&f.select()}}});
  dlg.addEventListener('input',e=>{const k=e.target.dataset.odv;if(!k)return;d[k]=e.target.type==='number'?n(e.target.value):e.target.value;paint()});
  const done=()=>{dlg.close()};
  dlg.addEventListener('close',()=>dlg.remove());
  dlg.addEventListener('click',e=>{const a=e.target.closest('[data-od]')?.dataset.od;
    if(e.target===dlg||a==='close')return done();
    if(a==='apply'){l.basis=d.sheetsOn?'sheets':d.custOn?'customer':'area';if(d.sheetsOn)l.sheets=d.sheets;
      l.setupMin=d.setupOn?d.setupMin:0;l.designMin=d.artOn?d.artMin:0;
      l.bends=d.bendOn?d.bends:0;l.bendRate=d.bendRate;
      if(d.extraOn){l.extra=d.extra;l.extraDesc=d.extraDesc}else{l.extra=0;l.extraDesc=''}
      save();reLine(i);renderTotals();done()}});
  dlg.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.type!=='checkbox'){e.preventDefault();dlg.querySelector('[data-od="apply"]').click()}});
  paint();dlg.showModal();
  const fk={basis:'sheets',setup:'setup',art:'art',extra:'extra',bend:'bend'}[focusKey];
  const f=fk&&(dlg.querySelector(`[data-r="${fk}"] [data-odv]:not(:disabled)`)||dlg.querySelector(`[data-r="${fk}"] [data-odc]`));if(f)f.focus()}
function priceHTML(l,x){const mg=x.sell>0?(x.sell-x.cost)/x.sell*100:0;
  if(sizeNeeded(l,x))return '<span class="lwarn">Add the size to price the material</span>';
  return `<span class="qc-unit">${money(x.each)}</span><span class="qc-tot"><b>${money(x.sell)}</b><span>${pc(mg)} margin${x.qtyDisc?' · '+x.qtyDisc+'% qty break':''}</span></span>`}
function costRow(l,i){const x=lineCalc(l,S.draft),m=x.m,thumb=l.thumb&&/^data:image\/png;base64,/.test(l.thumb);
  const tOpts=m&&m.rows.length?m.rows.map(r=>`<option value="${r.t}" ${Math.abs(n(r.t)-n(l.t))<1e-6?'selected':''}>${fmtL(r.t)}</option>`).join(''):'<option value="0">Engrave only</option>';
  const B=(act,k,t,on)=>`<button type="button" data-act="${act}" data-b="${k}" aria-pressed="${on}">${t}</button>`;
  const num=(k,v,lab)=>`<label class="qlt"><span>${lab}</span><input type="number" min="0" step="any" data-lk="${k}" value="${esc(v)}" aria-label="${lab} time, minutes, line ${i+1}"></label>`;
  return `<div class="line qrow" data-i="${i}">
    <div class="qr">
      <span class="lno qc-no">${i+1}</span>
      <div class="qc-name"><input class="desc" data-lk="desc" placeholder="Describe this part" value="${esc(l.desc)}" aria-label="Line ${i+1} description">
        <div class="psrc">${l.file?esc(l.file):l.sz==='manual'?'Typed size':'No drawing'} · <button type="button" class="linkbtn" data-act="qstep" data-b="2">change</button></div>
        ${n(l.gaps)>0?`<div class="lwarn qgap" title="Fix it in step 2 with the sketch tools: Profile check and Join gaps">⚠ Open profile: ${n(l.gaps)} open end${n(l.gaps)===1?'':'s'}</div>`:''}</div>
      <div class="qc-prev"><span class="dthumb sm">${thumb?`<img src="${l.thumb}" alt="">`:'<i>✎</i>'}</span><span class="qc-size">${n(l.L)&&n(l.W)?fmtSize(l.L,l.W):'<span class="lwarn">No size</span>'}</span></div>
      <div class="qc-qty"><input type="number" min="1" step="1" data-lk="qty" value="${esc(l.qty)}" aria-label="Quantity, line ${i+1}"></div>
      <div class="qc-mat"><select data-lk="mat" aria-label="Material, line ${i+1}">${matOptions(l.mat)}</select>
        ${m&&m.hazard?`<div class="haz" title="${esc(m.hazard)}">⚠ ${esc(m.hazard)}</div>`:''}${!m?'<div class="lwarn">No longer in the library. Pick another.</div>':''}</div>
      <div class="qc-thk"><select data-lk="t" aria-label="Thickness, line ${i+1}">${tOpts}</select></div>
      <div class="qc-laser"><div class="qlt-row">${num('cutMin',l.cutMin,'Cut')}${num('engMin',l.engMin,'Engrave')}</div>
        <div class="seg sm">${B('tb','part','Per part',l.timeBasis!=='job')}${B('tb','job','Whole job',l.timeBasis==='job')}</div></div>
      <div class="qc-ops" data-ops role="group" aria-label="Options, line ${i+1}">${opsHTML(l,i,x)}</div>
      <div class="qc-price" data-price>${priceHTML(l,x)}</div>
      <div class="qc-act"><button type="button" class="iconbtn" data-act="dup-line" title="Duplicate line" aria-label="Duplicate line ${i+1}">${LI.dup}</button><button type="button" class="iconbtn del" data-act="del-line" title="Remove line" aria-label="Remove line ${i+1}">${LI.del}</button></div>
      <div class="qc-view" data-view role="group" aria-label="Details, line ${i+1}">${opsHTML(l,i,x,['info','bd'])}</div>
    </div>${opPanel(l,i,x)}
  </div>`}
const LI={dup:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  del:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>'};
/* The material needs a part size before it can be priced. */
const sizeNeeded=(l,x)=>!!(x.row&&l.basis==='area'&&!(n(l.L)>0&&n(l.W)>0));
/* One quiet line of machine settings under the material; warnings only when something needs doing. */
function hintHTML(l,x){const m=x.m,r=x.row;if(!m)return '';const o=[];
  if(r&&n(r.speed)>0)o.push(`${+r.speed} mm/s @ ${+r.pwr}%${n(r.passes)>1?' × '+r.passes:''} · ${INCH()?'1 ft':'1 m'} of cut ≈ <b>${(+((INCH()?304.8:1000)/n(r.speed)/60*Math.max(1,n(r.passes))).toFixed(2))} min</b>`);
  if(r)o.push(`sheet ${money(n(r.cost))}`);
  if(m.eng&&(n(l.engMin)>0||!r))o.push(`engrave ${+m.eng.speed} mm/s @ ${+m.eng.pwr}%`);
  const warn=!r&&l.basis!=='customer'?' <span class="lwarn">No sheet price for this material: open More options and choose Customer supplies, or add the item in Extras.</span>':'';
  return `<span title="${esc(m.note||'')}">${o.join(' · ')}</span>${warn}`}
function bdHTML(l,x){const op=(t,v,s)=>`<div class="op ${v>0?'':'off'}"><span>${t}</span><b>${money(v)}</b>${s?`<span>${s}</span>`:''}</div>`;
  return `<div class="ops">${op('Material',x.mat,l.basis==='customer'?'customer':x.sheets?(+x.sheets.toFixed(2))+' sheet':'')}<div class="op ${x.laserMin>0?'':'off'}"><span>Laser time</span><b>${fmtMin(x.laserMin)}</b></div>${op('Machine',x.machine)}${op('Operator',x.operator)}${op('Setup + artwork',x.setup+x.design)}${x.bend>0?op('Bending',x.bend):''}${op('Extras',x.extra)}${op('Cost',x.cost)}</div>`}
function sumHTML(l,x){const mg=x.sell>0?(x.sell-x.cost)/x.sell*100:0,need=sizeNeeded(l,x);
  return `<div class="lsum"><button type="button" class="linkbtn" data-act="lbd" aria-expanded="${!!l.bd}">${l.bd?'▾':'▸'} Breakdown</button>
    <span class="lcost">${need?'<span class="lwarn">Add the size to price the material</span>':`Cost <b>${money(x.cost)}</b> · laser <b>${fmtMin(x.laserMin)}</b>`}</span>
    <div class="lprice"><b>${money(x.sell)}</b><span>${x.qty>1?money(x.each)+' each · ':''}${pc(mg)} margin${x.qtyDisc?' · '+x.qtyDisc+'% qty break':''}</span></div></div>
    ${l.bd?bdHTML(l,x):''}`}
function renderTotals(){renderPartCount();renderPreview();const q=S.draft,st=S.set,c=quoteCalc(q),minM=n(st.minMargin);
  const qs=$('#qsave');if(qs)qs.innerHTML=qsaveHTML(q);
  const cls=c.margin<0?'bad':c.margin<minM?'warn':'ok',mcls=m=>m<0?'bad':m<minM?'warn':'ok';
  const run=$('#runtot');if(run)run.innerHTML=`<span>${c.lines.length} line${c.lines.length===1?'':'s'}</span><span>Laser <b>${fmtMin(c.laserMin)}</b></span><span>Price ex ${esc(TX())} <b>${money(c.net)}</b></span><span>Margin <span class="mg ${cls}">${pc(c.margin)}</span></span>`;
  const tb=$('#qsumBody');if(tb)tb.innerHTML=c.lines.map((x,i)=>{const l=q.lines[i],mg=x.sell>0?(x.sell-x.cost)/x.sell*100:0;
    return `<tr><td>${i+1}</td><td class="tw"><b>${esc(l.desc||(x.m?x.m.name:'Part'))}</b><div class="sub">${esc(lineSub(l,x))}${x.m&&x.m.hazard?' <span title="'+esc(x.m.hazard)+'">⚠</span>':''}</div>
        <div class="sub mono">Qty ${x.qty} · ${fmtMin(x.laserMin)} laser · cost ${money(x.cost)}</div></td>
      <td class="num"><b>${money(x.sell)}</b>${x.qty>1?`<div class="sub">${money(x.each)} each</div>`:''}${x.qtyDisc?`<div class="sub">${x.qtyDisc}% qty break</div>`:''}</td><td class="num"><span class="mg ${mcls(mg)}">${pc(mg)}</span></td>
      <td><button class="btn sm ghost" data-act="qedit" data-b="${i}">Edit</button></td></tr>`}).join('')+
    `<tr class="tot"><td></td><td><b>Total</b><div class="sub mono">Qty ${c.lines.reduce((a,x)=>a+x.qty,0)} · ${fmtMin(c.laserMin)} laser · cost ${money(c.lines.reduce((a,x)=>a+x.cost,0))}</div></td><td class="num"><b>${money(c.sub)}</b></td><td></td><td></td></tr>`;
  const pv=$('#qprev');if(pv)pv.innerHTML=quoteDoc(q);
  const box=$('#sumrows');if(!box){updateCounts();return}
  const row=(a,b,k='')=>`<div class="${k}"><span>${a}</span><b>${b}</b></div>`;
  const procHrs=c.laserMin/60,earn=procHrs>0?(c.net-c.parts.mat-c.parts.extra-c.parts.delivery-c.parts.setup-c.parts.design-c.parts.bend)/procHrs:0;
  box.innerHTML=row('Lines',money(c.sub))+(c.disc?row('Discounts',money(-c.disc)):'')+(c.rushAmt?row('Rush',money(c.rushAmt)):'')+(c.deliv?row('Delivery',money(c.deliv)):'')+
    (c.minApplied?row('Minimum order top-up',money(c.net-c.raw)):'')+row(`Price ex ${esc(TX())}`,money(c.net),'big')+row(TX(),money(c.gst))+row(`Total inc ${esc(TX())}`,money(c.total),'big')+
    '<hr>'+row('Cost',money(c.cost))+row('Profit',money(c.profit))+`<div><span>Margin</span><span class="mg ${cls}">${pc(c.margin)}</span></div>`+row('Markup on cost',pc(c.markup))+
    row('Laser time',fmtMin(c.laserMin))+(procHrs>0?row('Laser earns',money(earn)+' / h'):'')+
    (c.minApplied?`<div class="notice">Minimum order of ${money(n(st.minCharge))} applied.</div>`:'')+
    (c.margin<minM&&c.lines.length?`<div class="notice">Margin is under your ${pc(minM)} target.</div>`:'');
  updateCounts()}
function refreshLine(i){const el=$(`.line[data-i="${i}"]`);if(!el)return;const l=S.draft.lines[i],x=lineCalc(l,S.draft),nd=sizeNeeded(l,x);
  if(el.classList.contains('qrow')){const p=el.querySelector('[data-price]');if(p)p.innerHTML=priceHTML(l,x);
    const o=el.querySelector('[data-ops]');if(o)o.innerHTML=opsHTML(l,i,x);
    const v=el.querySelector('[data-view]');if(v)v.innerHTML=opsHTML(l,i,x,['info','bd']);
    /* Read-only panels follow the numbers; panels being typed in stay put so the cursor isn't lost. */
    if(opIsOpen(i,'bd')||opIsOpen(i,'info')){const pn=el.querySelector('[data-panel]');if(pn)pn.outerHTML=opPanel(l,i,x)}
    return}
  const sm=el.querySelector('[data-sum]');if(sm)sm.innerHTML=sumHTML(l,x);const h=el.querySelector('[data-hint]');if(h)h.innerHTML=hintHTML(l,x);
  el.querySelectorAll('[data-lk=L],[data-lk=W]').forEach(e=>e.classList.toggle('need',nd))}
function reLine(i){const el=$(`.line[data-i="${i}"]`);if(el)el.outerHTML=lineCard(S.draft.lines[i],i)}
function reLines(){$('#lines').innerHTML=S.draft.lines.map((l,i)=>lineCard(l,i)).join('');renderTotals()}
/* Keeps the part count on step 2 current as sizes are added, typed or lines removed. */
function renderPartCount(){const el=$('#partcount');if(el)el.textContent=partCount(S.draft)}

/* A quote saved as a draft is "incomplete" and waits under Quotes → Continue; any other save completes it. */
const stLabel=s=>s==='Draft'?'Incomplete':s;
const userTag=()=>String(S.set.user||window.lumenCloud.initial.email).trim();
function saveQuote(silent,asDraft){const q=S.draft;if(!q||!q.lines.length){toast('Add a line first.');return null}
  if(!window.lumenCloud.canPublish()){
    if(asDraft&&q.status==='Draft'){void persistNow();return q}
    toast('Reconnect to issue this quote. You can keep editing a draft.');return null
  }
  if(!q.id)q.id=uid();if(!q.no)q.no=takeNo('nextQuote');if(asDraft)q.status='Draft';else if(q.status==='Draft')q.status='Pending';
  if(!q.createdBy)q.createdBy=userTag();
  const nm=String(q.company||'').trim();if(nm&&!isCash(nm)&&!(q.custId&&custById(q.custId))){let c=custByName(nm);
    if(!c){c=blankCust({company:nm,contact:q.contact||'',email:q.email||'',phone:q.phone||'',street:q.addr||'',taxId:q.taxId||''});S.customers.push(c)}q.custId=c.id}
  /* A complete quote whose content changed is Modified, so the register shows it was updated after it went out. */
  const old=S.quotes.find(x=>x.id===q.id),noSt=o=>{const t=JSON.parse(quoteSig(o));delete t.status;return JSON.stringify(t)};
  if(!asDraft&&old&&old.status!=='Draft'&&noSt(old)!==noSt(q)){q.status='Modified';q.modified=true}
  const issued=!asDraft&&old?.issue&&old.status!=='Draft'&&noSt(old)===noSt(q)?old:null;
  const c=issued||quoteCalc(q),rec={...structuredClone(q),saved:issued?issued.saved:new Date().toISOString(),net:c.net,total:c.total,cost:c.cost,margin:c.margin};
  delete rec.issue;if(q.status!=='Draft')rec.issue=issued?.issue||{settings:documentSettings(),document:docRows(rec)};const i=S.quotes.findIndex(x=>x.id===q.id);if(i>=0)S.quotes[i]=rec;else S.quotes.unshift(rec);
  save();if(!silent)toast(asDraft?`Saved ${q.no} to drafts. Finish it later from Drafts to finish on the Home page.`:'Saved quote '+q.no+'.');return rec}
/* Step 4's save button. A new or incomplete quote shows "Create quote": pressing it saves the quote as complete.
 * A complete quote with no changes since it was saved shows "Create quote" greyed out. Edit it and the button becomes "Update quote". */
const quoteSig=o=>{const c={...o};['saved','net','total','cost','margin','issue'].forEach(k=>delete c[k]);return JSON.stringify(c)};
function qsaveHTML(q){const rec=q&&q.id&&S.quotes.find(x=>x.id===q.id);
  if(!rec||q.status==='Draft')return '<button class="btn primary" data-act="save-quote" title="Saves this as a complete quote">Create quote</button>';
  return quoteSig(rec)===quoteSig(q)?'<button class="btn" disabled title="Saved. Change anything and this becomes Update quote.">✓ Create quote</button>'
    :'<button class="btn primary" data-act="save-quote" title="Saves your changes to this quote">Update quote</button>'}
function setQuoteStatus(id,st){const r=S.quotes.find(x=>x.id===id);if(!r)return;r.status=st;if(S.draft&&S.draft.id===id)S.draft.status=st;save()}
/* Status dropdown on the quote register. Accepted means the customer said yes, so the job is made with it
 * (never a second one); Cancel leaves the quote as it was. Moving a quote with a job back to Pending or Lost keeps the job and says so. */
function qStatusChange(id,st){const r=S.quotes.find(x=>x.id===id);if(!r)return;
  const job=S.jobs.find(j=>j.quoteId===id),done=()=>{renderQuotes();updateCounts()};
  if(st==='Accepted'&&!job){acceptDialog(r,done);return}
  if(st==='Accepted'&&job&&r.modified){makeJob(r);setQuoteStatus(id,st);done();toast(`Done. Job ${job.no} and its job sheet are updated with the changes to ${r.no}.`);return}
  /* Invoiced means an invoice was sent, so make it now (never a second one); it shows on the Invoices page with this quote's number. */
  const inv=S.invoices.find(i=>i.quoteId===id);
  if(st==='Invoiced'&&!inv){const v=makeInvoice(r);done();toast(`Done. Invoice ${v.no} created for ${r.no}. It is on the Invoices page.`);return}
  setQuoteStatus(id,st);done();
  if(st==='Invoiced')toast(`${r.no} is already on invoice ${inv.no}.`);
  else if(inv&&(st==='Pending'||st==='Lost'||st==='Accepted'))toast(`Invoice ${inv.no} still exists for ${r.no}. Delete it on the Invoices page if it is not needed.`);
  else if(job&&(st==='Pending'||st==='Lost'))toast(`Job ${job.no} still exists for ${r.no}. Delete it on the Jobs page if it is not needed.`)}
/* Brings a job in line with its updated quote: parts, sizes, laser times and customer. Keeps its number, due date, status, notes and folder. */
function syncJob(j,rec){Object.assign(j,{quoteNo:rec.no,customer:rec.company||'Cash sale',contact:rec.contact,phone:rec.phone,ref:rec.ref,folder:j.folder||rec.folder||''},jobLines(rec));save()}
function jobLines(rec){const c=quoteCalc(rec);
  return {laserMin:c.laserMin,lines:rec.lines.map((l,i)=>{const x=c.lines[i];return {desc:lineDesc(l,x),mat:x.m?x.m.name:'',t:x.row?x.row.t:'',qty:x.qty,size:l.basis==='area'?fmtSize(l.L,l.W):l.basis==='sheets'?n(l.sheets)+' sheet(s)':'Customer material',
      file:l.file||'',did:l.did||'',lb:lbText(x,n(l.engMin)>0),cutMin:n(l.cutMin),engMin:n(l.engMin),per:l.timeBasis!=='job',laserMin:x.laserMin,extra:l.extraDesc||'',done:false}})}}
/* Accepting a quote opens its job window, where the due date, PO number, workshop notes and the PO file are set.
 * "Accept job" confirms it. Cancel (or Close) removes the new job and puts the quote back as it was.
 * The job is made when the window opens so the folder, PO and job sheet work in it. after() runs when the window closes. */
function acceptDialog(r,after){const prev=r.status,ref=r.ref,draftRef=S.draft?.ref;pendingJob=r.id;const {job:j,existed}=makeJob(r);if(existed)pendingJob=null;
  if(prev!=='Invoiced')setQuoteStatus(r.id,'Accepted');updateCounts();
  openJob(j.id,{accepted:existed?null:{quoteId:r.id,prev,ref,draftRef},after})}
function makeJob(rec,o={}){let j=S.jobs.find(x=>x.quoteId===rec.id);
  if(j){let synced=false;if(rec.modified){syncJob(j,rec);rec.modified=false;if(S.draft&&S.draft.id===rec.id)S.draft.modified=false;if(rec.status==='Modified')setQuoteStatus(rec.id,'Accepted');synced=true;save()}return {job:j,existed:true,synced}}
  j={id:uid(),no:takeNo('nextJob'),quoteId:rec.id,quoteNo:rec.no,folder:rec.folder||'',customer:rec.company||'Cash sale',contact:rec.contact,phone:rec.phone,ref:rec.ref,created:today(),due:o.due||addDays(today(),S.set.leadDays),status:'Queued',notes:o.notes||'',
    ...jobLines(rec)};
  S.jobs.unshift(j);if(rec.status!=='Invoiced')setQuoteStatus(rec.id,'Accepted');save();return {job:j,existed:false}}
function docRows(q){if(q.issue && q.status!=='Draft')return q.issue.document;const c=quoteCalc(q);
  const items=c.lines.map((x,i)=>{const l=q.lines[i];return {desc:lineDesc(l,x),sub:lineSub(l,x),qty:x.qty,unit:x.sell/x.qty,amount:x.sell}});
  const sums=[['Subtotal',c.sub]];if(c.disc)sums.push(['Discount',-c.disc]);if(c.rushAmt)sums.push(['Rush service',c.rushAmt]);if(c.deliv)sums.push(['Delivery',c.deliv]);if(c.minApplied)sums.push(['Minimum order adjustment',r2(c.net-c.raw)]);
  return {items,sums,net:c.net,gst:c.gst,total:c.total,cost:c.cost}}
function makeInvoice(rec,jobNo){const d=docRows(rec),dt=today();
  const inv={id:uid(),no:takeNo('nextInv'),date:dt,due:addDays(dt,S.set.payDays),quoteId:rec.id,quoteNo:rec.no,jobNo:jobNo||(S.jobs.find(j=>j.quoteId===rec.id)||{}).no||'',
    cust:{company:rec.company||'Cash sale',contact:rec.contact,email:rec.email,phone:rec.phone,addr:rec.addr,ref:rec.ref,taxId:rec.taxId||''},items:d.items,sums:d.sums,net:d.net,gst:d.gst,total:d.total,cost:d.cost,paid:false,paidDate:''};
  inv.documentSettings=rec.issue?.settings||documentSettings();S.invoices.unshift(inv);setQuoteStatus(rec.id,'Invoiced');save();return inv}

/* ---------- quick invoice (no quote) ----------
 * Lines keep what was typed (price, and whether it included tax) so the invoice can be reopened and edited. */
const blankIL=()=>({desc:'',qty:1,unitName:'ea',price:''});
function quickInvoice(id){const ex=id&&S.invoices.find(x=>x.id===id),dt=today();
  const w=ex?structuredClone(ex):{id:null,no:'',date:dt,due:addDays(dt,S.set.payDays),quoteNo:'',jobNo:'',manual:true,incl:false,notes:'',cost:'',
    cust:{company:'',contact:'',email:'',phone:'',addr:'',ref:'',taxId:''},lines:[blankIL()],paid:false,paidDate:''};
  if(!w.lines)w.lines=(w.items||[]).map(it=>({desc:it.desc,qty:it.qty,unitName:it.unitName||'',price:it.unit}));
  const T=TX(),rate=n(S.set.gst)/100;
  const calc=()=>{const k=w.incl?1/(1+rate):1,items=w.lines.filter(l=>String(l.desc).trim()||n(l.price)).map(l=>{const unit=n(l.price)*k,qty=n(l.qty)||0;return {desc:String(l.desc).trim()||'Item',sub:'',qty,unitName:l.unitName,unit,amount:r2(unit*qty)}});
    const net=r2(items.reduce((s,i)=>s+i.amount,0)),gst=w.incl?r2(w.lines.reduce((s,l)=>s+n(l.price)*(n(l.qty)||0),0)-net):r2(net*rate);return {items,net,gst,total:r2(net+gst)}};
  const lineRow=(l,i)=>`<tr data-il="${i}"><td><input data-k="desc" value="${esc(l.desc)}" placeholder="What you supplied"></td><td><input type="number" step="any" min="0" data-k="qty" value="${esc(l.qty)}" style="width:72px"></td>
    <td><input data-k="unitName" list="units" value="${esc(l.unitName)}" style="width:70px"></td><td><input type="number" step="any" data-k="price" value="${esc(l.price)}" style="width:100px"></td><td class="num" data-amt></td><td><button class="btn sm ghost danger" data-k="del" title="Remove line">✕</button></td></tr>`;
  drawer(`<div class="dh"><div><h2>${ex?'Edit invoice '+esc(ex.no):'New invoice'}</h2><div class="sub">Type the lines yourself. No quote is needed.</div></div><button class="btn ghost" id="d-close">Close</button></div>
    <div class="fields">
      <div class="f span2"><span>Customer</span>${cboxHTML('qi-cust',w.cust.company,'Pick a customer, cash sale, or type a new name')}</div>
      <label class="f">Contact<input data-c="contact" value="${esc(w.cust.contact)}"></label><label class="f">Phone<input data-c="phone" value="${esc(w.cust.phone)}"></label>
      <label class="f span2">Email<input data-c="email" value="${esc(w.cust.email)}"></label><label class="f span2">Address<input data-c="addr" value="${esc(w.cust.addr)}"></label>
      <label class="f">${esc(S.set.bizIdName||'Customer tax no.')}<input data-c="taxId" value="${esc(w.cust.taxId)}"></label><label class="f">Customer ref / PO<input data-c="ref" value="${esc(w.cust.ref)}"></label>
      <label class="f">Invoice date<input type="date" id="qi-date" value="${esc(w.date)}"></label><label class="f">Due<input type="date" id="qi-due" value="${esc(w.due)}"></label></div>
    <div><div class="scroll"><table class="mtab qil"><thead><tr><th>Description</th><th>Qty</th><th>Unit</th><th id="qi-ph">Unit price</th><th class="num">Amount</th><th></th></tr></thead><tbody id="qi-lines"></tbody></table></div>
      <datalist id="units">${['ea','hr','m²','m','sheet','set','job','min'].map(u=>`<option value="${u}">`).join('')}</datalist>
      <div class="toolbar" style="margin-top:8px"><button class="btn sm" id="qi-add">+ Line</button><label class="f chk" style="margin-left:auto"><input type="checkbox" id="qi-incl" ${w.incl?'checked':''}> Prices I type include ${esc(T)}</label></div></div>
    <div class="fields" style="grid-template-columns:2fr 1fr">
      <label class="f">Notes on the invoice<textarea rows="2" id="qi-notes" placeholder="Optional">${esc(w.notes||'')}</textarea></label>
      <label class="f">Your cost, ${esc(CS())} (optional)<input type="number" step="any" min="0" id="qi-cost" value="${esc(w.cost)}" placeholder="for profit figures"></label></div>
    <div class="qi-tot" id="qi-tot"></div>
    <div class="dfoot"><span style="flex:1"></span><button class="btn" id="qi-cancel">Cancel</button><button class="btn" id="qi-save">${ex?'Save changes':'Create invoice'}</button><button class="btn primary" id="qi-saveprint">${ex?'Save and print':'Create and print'}</button></div>`);
  const tb=$('#qi-lines');
  const draw=()=>{tb.innerHTML=w.lines.map(lineRow).join('');totals()};
  const totals=()=>{const c=calc(),k=w.incl?1/(1+rate):1;$('#qi-ph').textContent=`Unit price ${w.incl?'inc':'ex'} ${T}`;
    $$('#qi-lines tr').forEach(tr=>{const l=w.lines[+tr.dataset.il];tr.querySelector('[data-amt]').textContent=money(n(l.price)*(n(l.qty)||0))});
    $('#qi-tot').innerHTML=`<div><span>Total ex ${esc(T)}</span><b>${money(c.net)}</b></div><div><span>${esc(T)} ${n(S.set.gst)}%</span><b>${money(c.gst)}</b></div><div class="big"><span>Total inc ${esc(T)}</span><b>${money(c.total)}</b></div>`};
  tb.addEventListener('input',e=>{const t=e.target,tr=t.closest('tr');if(!tr||!t.dataset.k)return;const l=w.lines[+tr.dataset.il];l[t.dataset.k]=t.type==='number'?(t.value===''?'':n(t.value)):t.value;totals()});
  tb.addEventListener('click',e=>{const b=e.target.closest('[data-k=del]');if(!b)return;w.lines.splice(+b.closest('tr').dataset.il,1);if(!w.lines.length)w.lines.push(blankIL());draw()});
  tb.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT'){e.preventDefault();const tr=e.target.closest('tr');if(+tr.dataset.il===w.lines.length-1){$('#qi-add').click()}}});
  $('#qi-add').onclick=()=>{const last=w.lines[w.lines.length-1];w.lines.push({...blankIL(),unitName:last?last.unitName:'ea'});draw();$$('#qi-lines [data-k=desc]').pop().focus()};
  $('#qi-incl').onchange=e=>{w.incl=e.target.checked;totals()};
  const fillCust=v=>{Object.assign(w.cust,v);$$('#drawer-root [data-c]').forEach(el=>{if(el.dataset.c in v)el.value=v[el.dataset.c]||''})};
  let picked=custByName(w.cust.company);
  custPicker('qi-cust',{isPicked:c=>picked===c,
    onPick:c=>{picked=c;fillCust({company:c.company,contact:c.contact,email:c.email,phone:c.phone,addr:custAddr(c),taxId:c.taxId})},
    onCash:()=>{picked=null;fillCust({company:'Cash sale',contact:'',email:'',phone:'',addr:'',taxId:''})},
    onNew:nm=>{picked=null;fillCust({contact:'',email:'',phone:'',addr:'',taxId:''});if(!nm){$('#qi-cust').focus();toast('Type the new customer’s name, then their details. They are saved to Customers when you create the invoice.');return}
      toast(`New customer “${nm}”. Add their details below; they are saved to Customers when you create the invoice.`);$('#drawer-root [data-c=contact]').focus()}});
  $('#qi-date').onchange=e=>{const d=e.target.value;if(d&&!ex)$('#qi-due').value=addDays(d,S.set.payDays)};
  $('#qi-cancel').onclick=closeDrawer;
  const commit=print=>{const c=calc();if(!c.items.length){toast('Add at least one line with a description and price.');return}
    const nm=$('#qi-cust').value.trim();w.cust.company=nm||'Cash sale';$$('#drawer-root [data-c]').forEach(el=>w.cust[el.dataset.c]=el.value.trim());
    if(nm&&!isCash(nm)&&!custByName(nm))S.customers.push(blankCust({company:nm,contact:w.cust.contact,email:w.cust.email,phone:w.cust.phone,street:w.cust.addr,taxId:w.cust.taxId}));
    Object.assign(w,{date:$('#qi-date').value||today(),due:$('#qi-due').value||$('#qi-date').value||today(),notes:$('#qi-notes').value.trim(),cost:$('#qi-cost').value===''?'':n($('#qi-cost').value),
      items:c.items,sums:[['Subtotal',c.net]],net:c.net,gst:c.gst,total:c.total,documentSettings:documentSettings()});
    w.lines=w.lines.filter(l=>String(l.desc).trim()||n(l.price));
    let rec;if(ex){rec=Object.assign(ex,w)}else{rec={...w,id:uid(),no:takeNo('nextInv')};S.invoices.unshift(rec)}
    save();closeDrawer();toast(`Invoice ${rec.no} ${ex?'saved':'created'}.`);show('invoices');if(print)printDoc(invoiceDoc(rec),'Invoice '+rec.no)};
  $('#qi-save').onclick=()=>commit(false);$('#qi-saveprint').onclick=()=>commit(true);
  draw();(ex?$('#qi-lines [data-k=desc]'):$('#qi-cust')).focus()}
function newInvoiceMenu(){drawer(`<div class="dh"><h2>New invoice</h2><button class="btn ghost" id="d-close">Close</button></div>
  <div class="pick2"><button class="pickc" id="ni-quick"><b>Type the lines</b><span>Description, quantity, unit and price. Quickest for simple sales, repairs, design time or anything you have already priced.</span></button>
  <button class="pickc" id="ni-calc"><b>Price it in the quote calculator</b><span>Pick material and thickness and enter the laser time, check the margin, then press “Create invoice” on the summary step. A matching quote is kept with it.</span></button></div>`);
  $('#ni-quick').onclick=()=>quickInvoice();
  $('#ni-calc').onclick=()=>{closeDrawer();newDraft();S.draft.forInvoice=true;qstep=1;show('quote');toast('Build the job, then press “Create invoice” on the summary step.')}}

/* ---------- profit analysis ---------- */
function openAnalysis(){const q=S.draft,c=quoteCalc(q),st=S.set,minM=n(st.minMargin);
  if(!c.lines.length||c.cost<=0){toast('Add material or laser time first.');return}
  const parts=[['Material',c.parts.mat,'--b1'],['Laser machine',c.parts.machine,'--b2'],['Operator',c.parts.operator,'--b3'],['Setup',c.parts.setup,'--b4'],['Artwork / file prep',c.parts.design,'--b5'],['Bending',c.parts.bend,'--b8'],['Extras',c.parts.extra,'--b6'],['Delivery',c.parts.delivery,'--b7']].filter(p=>p[1]>0.004);
  const max=Math.max(...parts.map(p=>p[1])),priceAt=m=>c.cost/(1-m/100),marginAt=P=>P>0?(P-c.cost)/P*100:-Infinity,each=v=>c.qty>1?` · ${money(v/c.qty)} each`:'';
  const cur=Math.max(0,Math.min(80,Math.round(c.margin*2)/2)),cls=m=>m<0?'neg':m<minM?'warn':'pos';
  const ladder=[...new Set([10,15,20,25,30,35,40,45,50,60,minM])].filter(m=>m>=0&&m<95).sort((a,b)=>a-b);
  drawer(`<div class="dh"><div><h2>Profit analysis</h2><div class="sub">${q.no?'Quote '+esc(q.no):'New quote'}${q.company?' for <b>'+esc(q.company)+'</b>':''} · ${c.qty} part${c.qty===1?'':'s'} · ${fmtMin(c.laserMin)} laser time</div></div><button class="btn ghost" id="d-close">Close</button></div>
    <div class="kpis">
      <div class="kpi"><span>Cost</span><b>${money(c.cost)}</b><em>${c.qty>1?money(c.cost/c.qty)+' each':'&nbsp;'}</em></div>
      <div class="kpi"><span>Your price</span><b>${money(c.net)}</b><em>ex ${esc(TX())}${c.minApplied?' · minimum order':''}</em></div>
      <div class="kpi"><span>Profit</span><b style="color:var(${c.profit<0?'--bad':'--ok'})">${money(c.profit)}</b><em>${c.qty>1?money(c.profit/c.qty)+' each':'&nbsp;'}</em></div>
      <div class="kpi ${c.margin<minM?'alert':''}"><span>Margin</span><b>${pc(c.margin)}</b><em>profit ÷ price · target ${pc(minM)}</em></div>
      <div class="kpi"><span>Markup</span><b>${pc(c.markup)}</b><em>profit ÷ cost</em></div>
    </div>
    <div><h3 style="margin-bottom:10px">Where the cost goes</h3><div class="bars">${parts.map(p=>`<div class="bar"><span>${p[0]}</span><div class="tr"><i style="width:${(p[1]/max*100).toFixed(1)}%;background:var(${p[2]})"></i></div><b>${money(p[1])}</b><em>${pc(p[1]/c.cost*100)}</em></div>`).join('')}</div></div>
    <div class="pa-box">
      <h3>Change the profit</h3>
      <div class="pa-row"><span>Target margin</span><input type="range" id="pa-r" min="0" max="80" step="0.5" value="${cur}"><input type="number" id="pa-n" min="0" max="95" step="any" value="${cur}"><span>%</span></div>
      <div class="pa-res" id="pa-at"></div>
      <div><button class="btn primary" id="pa-apply">Apply this margin to the quote</button></div>
    </div>
    <div class="pa-box">
      <h3>Check a competitor's price</h3>
      <div class="pa-row"><span>Their price ex ${esc(TX())}, ${CS()}</span><input type="number" id="pa-c" min="0" step="any" placeholder="e.g. ${Math.round(c.net*0.9)}"><button class="btn" id="pa-match" disabled>Match it</button></div>
      <div class="pa-res" id="pa-cr">Lowest price that keeps your ${pc(minM)} target margin: <b>${money(priceAt(minM))}</b>${each(priceAt(minM))}. Break-even with no profit: <b>${money(c.cost)}</b>.</div>
    </div>
    <div><h3 style="margin-bottom:8px">Price ladder</h3><div class="scroll"><table><thead><tr><th>Margin</th><th class="num">Price ex ${esc(TX())}</th>${c.qty>1?'<th class="num">Each</th>':''}<th class="num">Profit</th><th class="num">Markup on cost</th><th class="num">Inc GST</th><th></th></tr></thead><tbody>
      ${[...ladder.map(m=>({m,P:priceAt(m)})),{m:c.margin,P:c.net,cur:true}].sort((a,b)=>a.P-b.P).map(r=>`<tr class="${r.cur?'cur':r.m<minM?'below':''}"><td>${pc(r.m)}${r.cur?' <span class="pill Invoiced">now</span>':r.m===minM?' <span class="pill Draft">target</span>':''}</td><td class="num">${money(r.P)}</td>${c.qty>1?`<td class="num">${money(r.P/c.qty)}</td>`:''}<td class="num">${money(r.P-c.cost)}</td><td class="num">${pc((r.P-c.cost)/c.cost*100)}</td><td class="num">${money(r.P*(1+n(st.gst)/100))}</td><td>${r.cur?'':`<button class="btn sm" data-p="${r.P}">Use</button>`}</td></tr>`).join('')}
    </tbody></table></div></div>`);
  const at=()=>{const m=Math.min(95,Math.max(0,n($('#pa-n').value))),P=priceAt(m),s=solveFor(q,P),d=P-c.net;
    $('#pa-at').innerHTML=`At <b>${pc(m)}</b> margin the price is <b>${money(P)}</b> ex ${esc(TX())}${each(P)}, profit <b class="${cls(m)}">${money(P-c.cost)}</b>, markup on cost ${pc((P-c.cost)/c.cost*100)}. That is ${d>=0?'<b class="pos">'+money(d)+' more</b>':'<b class="neg">'+money(-d)+' less</b>'} than now.`+
      (s?` ${s.key==='procMk'?'Processing':'Material'} markup becomes <b>${s.val}%</b>.`:'')+(P<n(st.minCharge)?` <b class="warn">Below the ${money(n(st.minCharge))} minimum order, so the minimum still applies.</b>`:'')};
  $('#pa-r').oninput=e=>{$('#pa-n').value=e.target.value;at()};$('#pa-n').oninput=e=>{$('#pa-r').value=Math.min(80,n(e.target.value));at()};at();
  $('#pa-apply').onclick=()=>applyPrice(priceAt(Math.min(95,Math.max(0,n($('#pa-n').value)))));
  $('#pa-c').oninput=e=>{const P=n(e.target.value);$('#pa-match').disabled=!(P>0);if(!(P>0)){return}
    const m=marginAt(P),pr=P-c.cost,gap=c.net-P;
    $('#pa-cr').innerHTML=`<b>At ${money(P)}${each(P)}:</b> profit <b class="${pr<0?'neg':'pos'}">${money(pr)}</b>, margin <b class="${cls(m)}">${pc(m)}</b>. `+
      (gap>0.005?`Your price is <b>${money(gap)}</b> (${pc(gap/c.net*100)}) higher. `:gap<-0.005?`Your price is already <b>${money(-gap)}</b> lower. `:'Same as your price. ')+
      (m<0?'<b class="neg">Matching it loses money.</b>':m<minM?`<b class="warn">Matching it drops below your ${pc(minM)} target.</b>`:'<b class="pos">You can match it and stay above target.</b>')};
  $('#pa-match').onclick=()=>applyPrice(n($('#pa-c').value));
  $$('#drawer-root [data-p]').forEach(b=>b.onclick=()=>applyPrice(+b.dataset.p));
}
function applyPrice(P){const q=S.draft,s=solveFor(q,P);if(!s){toast('Nothing to mark up yet.');return}
  q[s.key]=s.val;save();renderQuote();const c=quoteCalc(q);
  toast(`${s.key==='procMk'?'Processing':'Material'} markup set to ${s.val}%. Price ${money(c.net)} ex ${esc(TX())}, margin ${pc(c.margin)}.`);openAnalysis()}

/* ---------- quotes list ---------- */
/* Completed quotes (Quote register) and incomplete drafts (Drafts to finish), with sales chart and a task list. */
let qSearch='',dSearch='',qFilter='all',qMonths='12';
/* Sales performance period: a calendar month (bars by day) or the last few months (bars by month). */
const PERIODS=[['lm','last month'],['tm','this month'],['3','last 3 months'],['6','last 6 months'],['12','last 12 months'],['24','last 24 months']];
function perRange(p=qMonths){const now=new Date();
  if(p==='lm'||p==='tm'){const d=new Date(now.getFullYear(),now.getMonth()-(p==='lm'?1:0),1),from=ymd(d),to=p==='lm'?ymd(new Date(d.getFullYear(),d.getMonth()+1,0)):today(),keys=[];
    for(const x=new Date(from+'T00:00');ymd(x)<=to;x.setDate(x.getDate()+1))keys.push(ymd(x));
    return {from,to,keys,cut:10,name:d.toLocaleDateString(LOC(),{month:'long',year:'numeric'}),tick:k=>String(+k.slice(8)),tip:fmtDate}}
  const keys=[];for(let k=+p-1;k>=0;k--){const d=new Date(now.getFullYear(),now.getMonth()-k,1);keys.push(ymd(d).slice(0,7))}
  const mon=m=>new Date(+m.slice(0,4),+m.slice(5)-1,1).toLocaleDateString(LOC(),{month:'short',year:'2-digit'});
  return {from:keys[0]+'-01',to:today(),keys,cut:7,name:'the last '+p+' months',tick:mon,tip:mon}}
const inPer=(s,r)=>{s=String(s||'').slice(0,10);return s>=r.from&&s<=r.to};
const QI={
  quote:'<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M7 3h13l6 6v20H7z"/><path d="M20 3v6h6"/><path d="M15.5 9.5v9M18 11.3c-.5-.8-1.4-1.3-2.5-1.3-1.5 0-2.5.8-2.5 1.9 0 2.6 5 1.4 5 4 0 1.1-1 1.9-2.5 1.9-1.2 0-2.1-.5-2.6-1.3"/><path d="M11 22h11M11 25.5h7"/></svg>',
  cont:'<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M20 29H7V3h13l6 6v8"/><path d="M20 3v6h6"/><path d="M11 13h9M11 17h9M11 21h5"/><path d="m21 27 1-4 6.5-6.5 3 3L25 26z"/></svg>',
  stats:'<svg viewBox="0 0 32 32" fill="currentColor"><rect x="4" y="18" width="5" height="10" rx="1"/><rect x="11" y="12" width="5" height="16" rx="1"/><rect x="18" y="15" width="5" height="13" rx="1"/><rect x="25" y="6" width="5" height="22" rx="1"/><path d="M3 12 10 6l6 4 9-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  tasks:'<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><rect x="6" y="5" width="20" height="24" rx="2"/><path d="M12 3h8v4h-8z"/><path d="m10 13 1.5 1.5L14 12M17 13.5h5M10 19l1.5 1.5L14 18M17 19.5h5M10 25h4M17 25h5"/></svg>',
  refresh:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4.6L4 8"/><path d="M4 3v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4.6L20 16"/><path d="M20 21v-5h-5"/></svg>',
  menu:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>'};
const qMatch=(q,t)=>!t||[q.no,q.company,q.contact,q.ref,q.createdBy].join(' ').toLowerCase().includes(t.toLowerCase());
const dShort=d=>{if(!d)return '';const x=new Date(String(d).slice(0,10)+'T00:00');return isNaN(x)?'':x.toLocaleDateString(LOC(),{day:'2-digit',month:'2-digit',year:'numeric'})};
const byNewest=(a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.saved||'').localeCompare(String(a.saved||''));
function renderQuotes(){
  const done=S.quotes.filter(q=>q.status!=='Draft'),inc=S.quotes.filter(q=>q.status==='Draft');
  const L1=done.filter(q=>qMatch(q,qSearch)).sort(byNewest),L2=inc.filter(q=>qMatch(q,dSearch)).sort(byNewest);
  const F=(k,t,c)=>`<button type="button" data-act="qfilter" data-b="${k}" aria-pressed="${qFilter===k}">${t} <span class="cnt">${c}</span></button>`;
  const head=(ic,t,extra)=>`<div class="qd-h"><span class="qd-ic" aria-hidden="true">${QI[ic]}</span><h2>${t}</h2><span class="sp"></span>${extra||''}</div>`;
  const rm=q=>`<td class="rm"><button type="button" class="rowmenu" data-act="q-menu" data-id="${q.id}" aria-label="Actions for ${esc(q.no)}" title="Print, job, invoice, copy, delete">${QI.menu}</button></td>`;
  const who=q=>esc(q.createdBy||'—');
  const doneRows=L1.length?L1.map(q=>`<tr class="row" data-qid="${q.id}">${rm(q)}<td class="mono">${dShort(q.date)}</td><td class="mono">${esc(q.no)}</td><td class="tw">${esc(q.company||'Cash sale')}</td><td class="num">${money(q.net)}</td>
      <td><select class="pillsel ${q.status==='Modified'?'Modified':''}" data-qstatus="${q.id}" aria-label="Status of ${esc(q.no)}">${[...(q.status==='Modified'?['Modified']:[]),'Pending','Accepted','Lost','Invoiced'].map(s=>`<option ${q.status===s?'selected':''}>${s}</option>`).join('')}</select></td><td class="who">${who(q)}</td></tr>`).join('')
    :`<tr><td colspan="7" class="empty">${done.length?'No completed quotes match.':'No completed quotes yet. In the quote calculator, go to the summary and press Save as complete.'}</td></tr>`;
  const incRows=L2.length?L2.map(q=>`<tr class="row" data-qid="${q.id}">${rm(q)}<td class="mono">${dShort(q.date)}</td><td class="mono">${esc(q.no)}</td><td class="tw">${esc(q.company||'—')}</td><td class="num">${money(q.net)}</td><td class="mono sub">${q.saved?dShort(ymd(new Date(q.saved))):''}</td><td class="who">${who(q)}</td></tr>`).join('')
    :`<tr><td colspan="7" class="empty">${inc.length?'No incomplete quotes match.':'Nothing to continue. Press Save as draft in the quote calculator to park a quote here and finish it later.'}</td></tr>`;
  const search=(id,v)=>`<div class="qd-tools"><input id="${id}" type="search" placeholder="Search" aria-label="Search" value="${esc(v)}"></div>`;
  main.innerHTML=`<div class="head"><div><h1>Quotes</h1><div class="sub">Completed quotes are ready to send. Incomplete quotes are drafts you saved to finish later. Click a row to open it.</div></div>
    <div class="toolbar"><div class="seg qfilt" role="group" aria-label="Show">${F('all','All',S.quotes.length)}${F('done','Completed',done.length)}${F('inc','Incomplete',inc.length)}</div><button class="btn primary" data-act="new-quote">New quote</button></div></div>
  <div class="qdash ${qFilter}">
    ${qFilter!=='inc'?`<section class="qd list">${head('quote','Quote register',`<button type="button" class="iconbtn ok" data-act="q-refresh" title="Refresh" aria-label="Refresh">${QI.refresh}</button>`)}
      <div class="panel">${search('q-search',qSearch)}<div class="qdt-wrap"><table class="qdt"><thead><tr><th class="rm"></th><th>Date</th><th>Quote no.</th><th>Company</th><th class="num" title="Excluding ${esc(TX())}">Amount</th><th>Status</th><th>Created by</th></tr></thead><tbody>${doneRows}</tbody></table></div></div></section>`:''}
    ${qFilter!=='done'?`<section class="qd list">${head('cont','Drafts to finish')}
      <div class="panel">${search('d-search',dSearch)}<div class="qdt-wrap"><table class="qdt"><thead><tr><th class="rm"></th><th>Date</th><th>Quote no.</th><th>Company</th><th class="num" title="Excluding ${esc(TX())}">Amount</th><th>Last saved</th><th>Created by</th></tr></thead><tbody>${incRows}</tbody></table></div></div></section>`:''}
  </div>`;
  const keep=(id,set)=>{const el=$('#'+id);if(el)el.oninput=e=>{set(e.target.value);const p=e.target.selectionStart;renderQuotes();const s=$('#'+id);s.focus();s.setSelectionRange(p,p)}};
  keep('q-search',v=>qSearch=v);keep('d-search',v=>dSearch=v)}

/* Home: a summary card each for Quotes, Jobs and Invoices (click one to open that page),
 * with Sales performance and Tasks underneath. */
const HI={
  job:'<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><rect x="4" y="9" width="24" height="18" rx="2.5"/><path d="M11 9V6.5A2.5 2.5 0 0 1 13.5 4h5A2.5 2.5 0 0 1 21 6.5V9M16 16v.01M4 17a26 26 0 0 0 24 0"/></svg>',
  inv:'<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="M7 3h13l6 6v20H7z"/><path d="M20 3v6h6"/><path d="M11 9h3M11 16h10M11 20.5h10M17 25h4"/></svg>'};
function renderHome(){
  const td=today(),m0=td.slice(0,7),sumBy=(L,k)=>L.reduce((s,x)=>s+n(x[k]),0);
  const done=S.quotes.filter(q=>q.status!=='Draft'),drafts=S.quotes.filter(q=>q.status==='Draft'),pend=done.filter(q=>q.status==='Pending'||q.status==='Modified'),qMon=done.filter(q=>String(q.date||'').startsWith(m0));
  const lad=jobLadder(),open=lad.open,late=open.filter(j=>j.due<td),wait=acceptedNoJob();
  const unpaid=S.invoices.filter(i=>!i.paid),over=unpaid.filter(i=>i.due<td),iMon=S.invoices.filter(i=>String(i.date||'').startsWith(m0));
  const k=(l,v,s,alert)=>`<div${alert?' class="alert"':''}><span>${l}</span><b>${v}</b><em>${s}</em></div>`;
  const card=(v,ic,t,kp,rows,empty,more)=>`<section class="qd hcard">
      <div class="qd-h"><span class="qd-ic" aria-hidden="true">${ic}</span><h2>${t}</h2><span class="sp"></span><button type="button" class="btn sm" data-act="go" data-b="${v}">Open ${t.toLowerCase()} →</button></div>
      <div class="panel"><div class="qkp hkp">${kp}</div>
      <table class="qdt hlist"><tbody>${rows||`<tr><td class="empty">${empty}</td></tr>`}</tbody></table>${more?`<div class="hmore">${more}</div>`:''}</div></section>`;
  const recent=[...done].sort(byNewest).slice(0,5);
  const qRows=recent.map(q=>`<tr class="row" data-qid="${q.id}"><td class="mono">${esc(q.no)}</td><td class="tw">${esc(q.company||'Cash sale')}</td><td class="num">${money(q.net)}</td><td><span class="pill ${esc(q.status)}">${esc(stLabel(q.status))}</span></td></tr>`).join('');
  const jRows=open.slice(0,5).map(j=>`<tr class="row" data-go="jobs"><td class="mono">${esc(j.no)}</td><td class="tw">${esc(j.customer)}</td><td>${j.due<td?`<span class="pill Overdue">${fmtDate(j.due)}</span>`:fmtDate(j.due)}</td><td><span class="pill ${esc(j.status)}">${esc(j.status)}</span></td></tr>`).join('');
  const iRows=[...unpaid].sort((a,b)=>String(a.due||'').localeCompare(String(b.due||''))).slice(0,5).map(i=>{const st=i.due<td?'Overdue':'Unpaid';
    return `<tr class="row" data-go="invoices"><td class="mono">${esc(i.no)}</td><td class="tw">${esc(i.cust.company)}</td><td class="num">${money(i.total)}</td><td><span class="pill ${st}">${fmtDate(i.due)}</span></td></tr>`}).join('');
  const nm=(c,w)=>c+' '+w+(c===1?'':'s');
  main.innerHTML=`<div class="head"><div><h1>Home</h1><div class="sub">A summary of your quotes, jobs and invoices. Click a card's button or a row to open it.</div></div></div>
  <div class="hgrid">
    ${card('quotes',QI.quote,'Quotes',k('Waiting on customer',money(sumBy(pend,'net')),nm(pend.length,'quote')+' pending')+k('Drafts to finish',drafts.length,drafts.length?'saved to finish later':'none')+k('Quoted this month',money(sumBy(qMon,'net')),nm(qMon.length,'quote')+', ex '+esc(TX())),
      qRows,'No completed quotes yet.',done.length>5?`Latest 5 of ${done.length}`:'')}
    ${card('jobs',HI.job,'Jobs',k('Open jobs',open.length,fmtMin(sumBy(open,'laserMin'))+' laser time')+k('Overdue',late.length,late.length?'past their due date':'all on time',late.length)+k('Accepted, no job',wait.length,wait.length?'need a job made':'none waiting',wait.length),
      jRows,'No open jobs.',open.length>5?`Top 5 of ${open.length} in cutting order`:open.length?'In cutting order':'')}
    ${card('invoices',HI.inv,'Invoices',k('Owed to you',money(sumBy(unpaid,'total')),nm(unpaid.length,'unpaid invoice'))+k('Overdue',money(sumBy(over,'total')),nm(over.length,'invoice'),over.length)+k('Invoiced this month',money(sumBy(iMon,'net')),'ex '+esc(TX())),
      iRows,'Nothing owed. Every invoice is paid.',unpaid.length>5?`Next 5 of ${unpaid.length} due`:unpaid.length?'Unpaid, soonest due first':'')}
  </div>
  <div class="qdash all hbottom">
    <section class="qd"><div class="qd-h"><span class="qd-ic" aria-hidden="true">${QI.stats}</span><h2>Sales performance</h2><span class="sp"></span><label class="qd-per">Show<select id="q-months">${PERIODS.map(([v,t])=>`<option value="${v}" ${qMonths===v?'selected':''}>${t}</option>`).join('')}</select></label><button type="button" class="btn sm" data-act="q-report">Report</button></div>
      <div class="panel">${quoteStats()}</div></section>
    <section class="qd"><div class="qd-h"><span class="qd-ic" aria-hidden="true">${QI.tasks}</span><h2>Tasks</h2></div><div class="panel">${tasksHTML()}</div></section>
  </div>`;
  $('#q-months').onchange=e=>{qMonths=e.target.value;renderHome()};
  const ti=$('#task-in');ti.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addTask()}};
  main.querySelectorAll('[data-task]').forEach(c=>c.onchange=()=>{const t=S.tasks.find(x=>x.id===c.dataset.task);if(t){t.done=c.checked;t.doneAt=c.checked?today():'';save();renderHome()}})}

/* Monthly value of completed quotes against the ones won, as an SVG bar chart. */
function quoteStats(){
  const pr=perRange();
  const done=S.quotes.filter(q=>q.status!=='Draft'&&inPer(q.date,pr)),isWon=q=>['Accepted','Invoiced'].includes(q.status);
  const data=pr.keys.map(m=>{const qs=done.filter(q=>String(q.date||'').slice(0,pr.cut)===m);return {m,quoted:qs.reduce((s,q)=>s+n(q.net),0),won:qs.filter(isWon).reduce((s,q)=>s+n(q.net),0)}});
  const won=done.filter(isWon),lost=done.filter(q=>q.status==='Lost'),pend=done.filter(q=>q.status==='Pending'||q.status==='Modified');
  const avgM=done.length?done.reduce((s,q)=>s+n(q.margin),0)/done.length:0;
  const kp=(l,v,s)=>`<div><span>${l}</span><b>${v}</b><em>${s}</em></div>`;
  const kpis=`<div class="qkp">${kp('Waiting on customer',money(pend.reduce((s,q)=>s+n(q.net),0)),pend.length+' pending')}${kp('Won',money(won.reduce((s,q)=>s+n(q.net),0)),won.length+' accepted')}${kp('Win rate',won.length+lost.length?pc(won.length/(won.length+lost.length)*100):'–','won ÷ decided')}${kp('Average margin',done.length?pc(avgM):'–','target '+pc(n(S.set.minMargin)))}</div>`;
  const max=Math.max(0,...data.map(d=>d.quoted));
  if(!max)return kpis+`<div class="empty">No completed quotes in ${pr.name}. The chart fills in as you save quotes.</div>`;
  const step=(()=>{const raw=max/4,p=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/p;return (f<=1?1:f<=2?2:f<=2.5?2.5:f<=5?5:10)*p})(),top=Math.ceil(max/step)*step;
  const W=640,H=250,L=64,R=10,T=12,B=30,cw=(W-L-R)/data.length,bw=Math.min(26,cw*.34),y=v=>T+(H-T-B)*(1-v/top);
  const short=v=>{const a=Math.abs(v);return CS()+(a>=1e6?r2(v/1e6)+'M':a>=1e3?r2(v/1e3)+'k':Math.round(v))};
  const mon=pr.tip,every=Math.ceil(data.length/(pr.cut===10?11:8));
  let g='';for(let v=0;v<=top+1e-9;v+=step)g+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end">${short(v)}</text>`;
  const bars=data.map((d,i)=>{const x=L+cw*i+cw/2;return `<g><title>${mon(d.m)}: quoted ${money(d.quoted)}, won ${money(d.won)}</title>
    <rect x="${x-bw-1}" y="${y(d.quoted)}" width="${bw}" height="${Math.max(0,y(0)-y(d.quoted))}" rx="2" class="b1"/><rect x="${x+1}" y="${y(d.won)}" width="${bw}" height="${Math.max(0,y(0)-y(d.won))}" rx="2" class="b2"/>
    ${i%every===0||i===data.length-1?`<text x="${x}" y="${H-10}" text-anchor="middle">${pr.tick(d.m)}</text>`:''}</g>`}).join('');
  return kpis+`<div class="chart"><div class="lg2"><span><i class="b1"></i>Quoted</span><span><i class="b2"></i>Won</span><em>ex ${esc(TX())}</em></div>
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Quoted and won value by month">${g}<line x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}" class="ax"/>${bars}</svg></div>`}

function tasksHTML(){const open=S.tasks.filter(t=>!t.done),done=S.tasks.filter(t=>t.done);
  const row=t=>`<li class="${t.done?'done':''}"><label><input type="checkbox" data-task="${t.id}" ${t.done?'checked':''}> <span>${esc(t.text)}</span></label>${t.done&&t.doneAt?`<em>${fmtDate(t.doneAt)}</em>`:''}<button type="button" class="iconx" data-act="task-del" data-id="${t.id}" aria-label="Delete task">×</button></li>`;
  return `<div class="tasks"><h3>My tasks</h3>
    <div class="task-add"><input id="task-in" placeholder="Add a task, e.g. Call the customer about MD2355" aria-label="New task"><button type="button" class="btn sm" data-act="task-add">+ Add</button></div>
    <ul>${open.length?open.map(row).join(''):'<li class="none">Nothing on your list.</li>'}</ul>
    <div class="task-dh"><h3>Completed tasks</h3>${done.length?'<button type="button" class="linkbtn" data-act="task-clear">Clear completed</button>':''}</div>
    <ul>${done.length?done.map(row).join(''):'<li class="none">Ticked tasks move here.</li>'}</ul></div>`}
function addTask(){const el=$('#task-in'),t=el?el.value.trim():'';if(!t){if(el)el.focus();return}
  S.tasks.unshift({id:uid(),text:t,done:false,at:today()});save();renderHome();$('#task-in').focus()}

/* Small action menu beside each quote row. */
function quoteMenu(btn){closeMenus();const q=S.quotes.find(x=>x.id===btn.dataset.id);if(!q)return;
  const it=(act,t,extra='',cls='')=>`<button type="button" role="menuitem" class="${cls}" data-act="${act}" data-id="${q.id}" ${extra}>${t}</button>`;
  const m=document.createElement('div');m.className='popmenu';m.setAttribute('role','menu');
  m.innerHTML=it('q-open',q.status==='Draft'?'Continue editing':'Open')+it('q-print','Print')+
    (q.status==='Draft'?it('q-mark','Mark complete','data-b="Pending"'):it('q-job','Accept → job')+it('q-inv','Create invoice')+it('q-mark','Move back to incomplete','data-b="Draft"'))+
    it('q-dup','Copy as new quote')+'<hr>'+it('q-del','Delete','','danger');
  main.appendChild(m);const r=btn.getBoundingClientRect(),h=m.offsetHeight,w=m.offsetWidth;
  m.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+'px';m.style.top=(r.bottom+h+8>innerHeight?Math.max(8,r.top-h-4):r.bottom+4)+'px';
  m.querySelector('button').focus();
  m.onkeydown=e=>{const bs=[...m.querySelectorAll('button')],i=bs.indexOf(document.activeElement);
    if(e.key==='Escape'){closeMenus();btn.focus()}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();bs[(i+(e.key==='ArrowDown'?1:-1)+bs.length)%bs.length].focus()}}}
function closeMenus(){$$('.popmenu').forEach(m=>m.remove())}
document.addEventListener('click',e=>{if(!e.target.closest('[data-act=q-menu]'))closeMenus()});
addEventListener('scroll',closeMenus,true);addEventListener('resize',closeMenus);

/* ---------- jobs ---------- */
/* Job board ladder: open jobs (Queued, Cutting) carry prio 1..n, 1 = cut first. A new or reopened job is slotted
 * in by due date; ▲ ▼, "to top" and drag move it by hand. Finished and Delivered jobs drop off the ladder and sink
 * below it, most recently finished first. Runs before every render, so every status path is covered. */
const jobOpen=j=>!['Finished','Delivered'].includes(j.status);
function jobLadder(){const open=S.jobs.filter(jobOpen),ranked=open.filter(j=>j.prio>0).sort((a,b)=>a.prio-b.prio);
  open.filter(j=>!(j.prio>0)).sort((a,b)=>(a.due||'').localeCompare(b.due||'')||String(a.no).localeCompare(String(b.no))).forEach(j=>{
    const at=ranked.findIndex(x=>(x.due||'')>(j.due||''));ranked.splice(at<0?ranked.length:at,0,j)});
  let ch=false;ranked.forEach((j,i)=>{if(j.prio!==i+1){j.prio=i+1;ch=true}if(j.doneAt){delete j.doneAt;ch=true}});
  const done=S.jobs.filter(j=>!jobOpen(j));done.forEach(j=>{if(j.prio){delete j.prio;ch=true}if(!j.doneAt){j.doneAt=Date.now();ch=true}});
  done.sort((a,b)=>(b.doneAt-a.doneAt)||String(b.no).localeCompare(String(a.no)));
  if(ch)save();return {open:ranked,done}}
function jobMove(id,to){const {open}=jobLadder(),i=open.findIndex(j=>j.id===id);if(i<0)return;
  const [j]=open.splice(i,1);open.splice(Math.max(0,Math.min(open.length,to)),0,j);open.forEach((x,k)=>x.prio=k+1);save();renderJobs()}
/* ---------- laser cutting list ----------
 * Every line of every open job, in job-board order, grouped by material and thickness. Pick one to list its files;
 * tick files to download them together (a ZIP of the original drawings) or lay them out as one DXF, and mark them done.
 * "Booked until" and "late" run the to-cut lines through the laser in board order, S.set.lcDay hours a working day. */
let jtab='board',lcSel={mat:'',t:''},lcShowDone=false;const lcTick=new Set();
const jobTabs=()=>`<div class="seg jtabs"><button type="button" data-act="j-tab" data-b="board" aria-pressed="${jtab==='board'}">Job board</button><button type="button" data-act="j-tab" data-b="laser" aria-pressed="${jtab==='laser'}">Laser cutting</button></div>`;
const lcDay=()=>Math.max(1,n(S.set.lcDay)||8);
function workDay(k){const d=new Date(today()+'T00:00');while(d.getDay()===0||d.getDay()===6)d.setDate(d.getDate()+1);
  while(k>0){d.setDate(d.getDate()+1);if(d.getDay()!==0&&d.getDay()!==6)k--}return ymd(d)}
function jlSrc(j,i){const l=j.lines[i]||{};if(l.file||l.did)return {file:l.file||'',did:l.did||''};
  const q=S.quotes.find(x=>x.id===j.quoteId),ql=q&&q.lines[i];return {file:ql&&ql.file||'',did:ql&&ql.did||''}}
function lcItems(){const {open}=jobLadder(),out=[];let cum=0;
  open.forEach(j=>j.lines.forEach((l,i)=>{const it={j,i,l,key:j.id+':'+i,mat:l.mat||'(no material)',t:l.t===''||l.t==null?'':+l.t,qty:n(l.qty),min:n(l.laserMin),...jlSrc(j,i)};
    if(!l.done){cum+=it.min;it.end=workDay(Math.floor(cum/60/lcDay()-1e-9));it.late=!!j.due&&it.end>j.due}out.push(it)}));return out}
const lcThk=t=>t===''?'–':fmtL(t);
function lcLineDone(j,i,v){const l=j.lines[i];if(!l)return;l.done=v;
  if(j.lines.every(x=>x.done)){if(['Queued','Cutting'].includes(j.status))j.status='Finished'}
  else if(v&&j.status==='Queued')j.status='Cutting';else if(!v&&j.status==='Finished')j.status='Cutting'}
function renderLaser(){const all=lcItems(),todo=all.filter(x=>!x.l.done),grp=a=>{const G=Object.create(null);a.forEach(x=>{const g=G[x.mat]||(G[x.mat]=Object.create(null));const r=g[x.t]||(g[x.t]={t:x.t,files:0,qty:0,min:0});r.files++;r.qty+=x.qty;r.min+=x.min});return G};
  /* Cards count what is left to cut; with Show done, the pickers also offer materials whose lines are all done. */
  const groups=grp(todo),pick=lcShowDone?grp(all):groups,keysOf=G=>Object.keys(G).sort((a,b)=>a.localeCompare(b)),mats=keysOf(groups),pmats=keysOf(pick),
    byT=(a,b)=>(a.t===''?-1:a.t)-(b.t===''?-1:b.t),thks=m=>Object.values(groups[m]||{}).sort(byT),pthks=m=>Object.values(pick[m]||{}).sort(byT);
  if(!pick[lcSel.mat]||!pick[lcSel.mat][lcSel.t]){const m=pick[lcSel.mat]?lcSel.mat:pmats[0]||'';lcSel={mat:m,t:m?pthks(m)[0].t:''}}
  const list=all.filter(x=>x.mat===lcSel.mat&&x.t===lcSel.t&&(lcShowDone||!x.l.done)).sort((a,b)=>(a.l.done?1:0)-(b.l.done?1:0));
  const keys=new Set(list.map(x=>x.key));[...lcTick].forEach(k=>{if(!keys.has(k))lcTick.delete(k)});
  const sel=list.filter(x=>!x.l.done),tot=todo.reduce((s,x)=>s+x.min,0),last=todo.length?todo[todo.length-1].end:'',late=todo.filter(x=>x.late).length,
    jobsN=new Set(todo.map(x=>x.j.id)).size,ticked=list.filter(x=>lcTick.has(x.key)).length,sum=(a,f)=>a.reduce((s,x)=>s+f(x),0);
  main.innerHTML=`<div class="head"><div><h1>Jobs</h1><div class="sub">Laser cutting, live from open jobs in job-board order. Pick a material and thickness to list the files to cut, tick them, then download them together and mark them done.</div></div>
    <div class="toolbar"><button class="btn" data-act="lc-csv" ${list.length?'':'disabled'}>Download CSV</button></div></div>${jobTabs()}
  <div class="lc-top">
    <div class="kpi"><span>Active jobs</span><b>${jobsN}</b><em>${todo.length} file${todo.length===1?'':'s'} to cut</em></div>
    <div class="kpi"><span>Total qty</span><b>${sum(todo,x=>x.qty)}</b><em>parts</em></div>
    <div class="kpi"><span>Laser hours</span><b>${tot?fmtMin(tot):'0 min'}</b><em>${(tot/60/lcDay()).toFixed(1)} days at <input type="number" min="1" max="24" step="0.5" data-lc="day" value="${lcDay()}" style="width:58px;padding:1px 4px;font-size:12px"> h</em></div>
    <div class="kpi"><span>Booked until</span><b>${last?fmtDate(last):'Free now'}</b><em>finish of the last file</em></div>
    <div class="kpi ${late?'alert':''}"><span>Files late</span><b>${late}</b><em>planned after the job's due date</em></div>
  </div>
  <div class="lc-grid">
    <div class="lc-cards">${mats.length?mats.map(m=>`<div class="lc-card"><h3>${esc(m)}</h3><table><thead><tr><th>Thk</th><th class="num">Files</th><th class="num">Units</th><th class="num">Cut time</th></tr></thead><tbody>
      ${thks(m).map(r=>`<tr class="pick ${m===lcSel.mat&&r.t===lcSel.t?'on':''}" data-act="lc-pick" data-m="${esc(m)}" data-t="${r.t}"><td>${lcThk(r.t)}</td><td class="num">${r.files}</td><td class="num">${r.qty}</td><td class="num">${fmtMin(r.min)}</td></tr>`).join('')}
      </tbody></table></div>`).join(''):'<div class="panel empty">Nothing to cut. Lines of open jobs appear here until they are marked done.</div>'}</div>
    <div class="panel">
      <div class="lc-bar">
        <div class="toolbar" style="align-items:end"><label class="f">Material<select data-lc="mat">${(pmats.length?pmats:['']).map(m=>`<option ${m===lcSel.mat?'selected':''}>${esc(m)}</option>`).join('')}</select></label>
          <label class="f">Thickness<select data-lc="t">${pthks(lcSel.mat).map(r=>`<option value="${r.t}" ${r.t===lcSel.t?'selected':''}>${lcThk(r.t)}</option>`).join('')}</select></label></div>
        <div class="lc-mini"><div>Active jobs<b>${new Set(sel.map(x=>x.j.id)).size}</b></div><div>Line items<b>${sel.length}</b></div><div>Total qty<b>${sum(sel,x=>x.qty)}</b></div><div>Cut time<b>${fmtMin(sum(sel,x=>x.min))||'0 min'}</b></div></div>
      </div>
      <div class="toolbar" style="margin:12px 0 4px"><span class="sub" style="margin-right:auto">${ticked} of ${list.length} ticked</span>
        <label class="sub" style="display:flex;gap:6px;align-items:center"><input type="checkbox" data-lc="showdone" ${lcShowDone?'checked':''}> Show done</label>
        <button class="btn sm" data-act="lc-done" ${ticked?'':'disabled'}>Mark done</button>
        <button class="btn sm" data-act="lc-zip" ${ticked?'':'disabled'} title="One ZIP with the original drawing of each ticked line, named job, quantity and file">Download files</button>
        <button class="btn sm primary" data-act="lc-dxf" ${ticked?'':'disabled'} title="All ticked parts, each repeated for its quantity, laid out in rows on sheets in one DXF (bounding boxes, not true-shape nesting)">Lay out as one DXF</button>
        <label class="sub" style="display:flex;gap:4px;align-items:center">Sheet <input data-lc="sheet" value="${esc(S.set.lcSheet||'2440x1220')}" style="width:96px;padding:4px 6px;font-size:12px" title="Sheet length × width in mm, for Lay out as one DXF"></label></div>
      <div class="scroll"><table id="lclist"><thead><tr><th><input type="checkbox" data-lc="all" ${sel.length&&sel.every(x=>lcTick.has(x.key))?'checked':''} ${sel.length?'':'disabled'}></th><th>Job #</th><th>Customer</th><th>Customer ref</th><th>File</th><th class="num">Qty</th><th>File location</th><th>Laser due</th><th class="num">Time</th><th>Cutting status</th></tr></thead><tbody>
      ${list.length?list.map(x=>`<tr class="${x.l.done?'done-line':''}"><td><input type="checkbox" data-lc="tick" data-k="${x.key}" ${lcTick.has(x.key)?'checked':''} ${x.l.done?'disabled':''}></td>
        <td class="mono">${esc(x.j.no)}</td><td class="tw">${esc(x.j.customer)}</td><td>${esc(x.j.ref||'')}</td>
        <td class="fn">${x.file?esc(x.file):'<span class="sub">no drawing</span>'}<div class="sub">${esc(x.l.desc||'')}${x.l.size?' · '+esc(x.l.size):''}</div></td>
        <td class="num">${x.qty}</td><td class="loc">${esc(x.j.folder||'')}</td>
        <td>${x.l.done?fmtDate(x.j.due):x.late?`<span class="pill Overdue" title="Planned to finish ${fmtDate(x.end)}">${fmtDate(x.j.due)}</span>`:fmtDate(x.j.due)}</td><td class="num">${fmtMin(x.min)}</td>
        <td><button class="lc-st" data-act="lc-toggle" data-k="${x.key}" title="Click to mark ${x.l.done?'not done':'done'}"><span class="pill ${x.l.done?'Finished':'Queued'}">${x.l.done?'Done':'To cut'}</span></button></td></tr>`).join('')
        :`<tr><td colspan="10" class="empty">${mats.length?'Nothing to cut in '+esc(lcSel.mat)+' '+lcThk(lcSel.t)+'.':'Nothing to cut.'}</td></tr>`}
      </tbody></table></div>
    </div>
  </div>`}
const lcFind=k=>{const [jid,i]=String(k).split(':'),j=S.jobs.find(x=>x.id===jid);return j&&{j,i:+i}};
const lcTicked=()=>lcItems().filter(x=>lcTick.has(x.key)&&!x.l.done);
const safeName=s=>String(s).replace(/[\\/:*?"<>|]+/g,'_').replace(/\s+/g,' ').trim();
const lcName=()=>safeName(`${lcSel.mat} ${lcSel.t===''?'':lcSel.t+'mm'}`.trim())+' '+today();
/* A line's drawing file: the copy kept in this browser, otherwise the file of that name in the job's folder (or a folder
 * inside it), read through the desktop app or Chrome/Edge folder access. The copy found in the folder is then kept too. */
async function lcFile(x){const f=await drGet(x.did);if(f&&f.blob)return f;
  if(!x.file||!x.j.folder||!FSH)return null;
  const r=await fsCall('readfile',{path:x.j.folder,name:x.file});if(!r||!r.ok||r.missing)return null;
  let blob=r.blob;if(!blob&&r.data){const b=atob(r.data),u=new Uint8Array(b.length);for(let k=0;k<b.length;k++)u[k]=b.charCodeAt(k);blob=new Blob([u])}
  if(!blob)return null;const out={name:r.name||x.file,blob};if(x.did)drPut(x.did,out).catch(()=>{});return out}
async function lcZip(){const its=lcTicked();if(!its.length)return;const files=[],missing=[],used=new Set(),enc=new TextEncoder();
  toast(`Collecting ${its.length} drawing${its.length===1?'':'s'}…`);
  for(const x of its){const f=await lcFile(x);if(!f){missing.push(x);continue}
    let nm=safeName(`${x.j.no} x${x.qty} ${f.name||x.file}`),k=2;while(used.has(nm.toLowerCase()))nm=nm.replace(/(\.[^.]*)?$/,m=>` (${k++})`+m);used.add(nm.toLowerCase());
    files.push({name:nm,data:new Uint8Array(await f.blob.arrayBuffer())})}
  files.push({name:'cut list.csv',data:enc.encode('\ufeff'+lcCsv(its))});
  if(missing.length)files.push({name:'missing drawings.txt',data:enc.encode('These drawings were not found. A line needs a drawing file name and a job folder that holds that file (or a folder inside it):\r\n\r\n'+missing.map(x=>`${x.j.no}  x${x.qty}  ${x.file||'(no drawing: '+(x.l.desc||'line')+')'}  ${x.j.folder||'(no job folder set)'}`).join('\r\n'))});
  download(new Blob([zipStore(files)],{type:'application/zip'}),lcName()+'.zip');
  toast(`${its.length-missing.length} of ${its.length} drawings downloaded.`+(missing.length?` ${missing.length} not found: listed in "missing drawings.txt".`:''))}
function lcCsv(its){const q=v=>{const text=typeof v==='string';v=String(v??'');if(text&&/^[\s]*[=+@-]|^[\t\r\n]/.test(v))v="'"+v;return /[",\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
  return [['Job','Customer','Customer ref','Material','Thickness','File','Line','Size','Qty','File location','Due','Laser min','Status'],
    ...its.map(x=>[x.j.no,x.j.customer,x.j.ref||'',x.mat,x.t,x.file,x.l.desc,x.l.size||'',x.qty,x.j.folder||'',x.j.due,Math.round(x.min*10)/10,x.l.done?'Done':'To cut'])].map(r=>r.map(q).join(',')).join('\r\n')}
/* Shapes in mm, y up: the drawing in memory (keeps sketch edits made this session) or the stored file read again. */
async function lcPolys(x){const g=x.did&&drawMem.get(x.did);if(g&&g.polys&&g.polys.length)return g.polys;
  const f=await lcFile(x);if(!f)return null;const ext=(String(f.name).split('.').pop()||'').toLowerCase();if(!['dxf','lbrn','lbrn2','plt','hpgl'].includes(ext))return null;
  try{const r=await drawingSize(new File([f.blob],f.name)),k=r.k||1;return r.polys&&r.polys.map(p=>p.map(([a,b])=>[a*k,b*k]))}catch(e){return null}}
/* Rows of parts on sheets by bounding box, largest first, 5 mm apart and 10 mm in from the edge; sheets side by side. */
async function lcDxf(){const its=lcTicked();if(!its.length)return;const m=String(S.set.lcSheet||'2440x1220').match(/([\d.]+)\s*[x×*]\s*([\d.]+)/i),SL=m?+m[1]:2440,SW=m?+m[2]:1220,G=5,E=10;
  const parts=[],skip=[];
  for(const x of its){const P=await lcPolys(x);if(!P||!P.length){skip.push(x);continue}const b=bbox();P.forEach(p=>p.forEach(([a,c])=>b.add(a,c)));
    const w=b.x1-b.x0,h=b.y1-b.y0,norm=P.map(p=>p.map(([a,c])=>[a-b.x0,c-b.y0]));for(let k=0;k<Math.max(1,Math.round(x.qty));k++)parts.push({w,h,P:norm,x})}
  if(!parts.length){toast('None of the ticked lines has a stored DXF, LBRN or PLT drawing to lay out. Use Download files instead.');return}
  parts.sort((a,b)=>b.h-a.h||b.w-a.w);let sh=0,cx=E,cy=E,rowH=0;const out=[];
  for(const p of parts){if(cx>E&&cx+p.w>SL-E){cx=E;cy+=rowH+G;rowH=0}if(cy>E&&cy+p.h>SW-E){sh++;cx=E;cy=E;rowH=0}
    const ox=sh*(SL+200)+cx,oy=cy;p.P.forEach(poly=>out.push(poly.map(([a,c])=>[a+ox,c+oy])));cx+=p.w+G;rowH=Math.max(rowH,p.h)}
  const f6=v=>(Math.round(v*1e4)/1e4).toString(),L=['0','SECTION','2','HEADER','9','$INSUNITS','70','4','0','ENDSEC','0','SECTION','2','ENTITIES'];
  const pl=(pts,layer,col)=>{const cl=pts.length>2&&Math.hypot(pts[0][0]-pts[pts.length-1][0],pts[0][1]-pts[pts.length-1][1])<1e-3,v=cl?pts.slice(0,-1):pts;
    L.push('0','POLYLINE','8',layer,'62',col,'66','1','70',cl?'1':'0','10','0','20','0','30','0');v.forEach(([a,c])=>L.push('0','VERTEX','8',layer,'10',f6(a),'20',f6(c),'30','0'));L.push('0','SEQEND','8',layer)};
  for(let k=0;k<=sh;k++){const x0=k*(SL+200);pl([[x0,0],[x0+SL,0],[x0+SL,SW],[x0,SW],[x0,0]],'SHEET_NOCUT','8')}
  out.forEach(p=>pl(p,'CUT','7'));L.push('0','ENDSEC','0','EOF');
  download(new Blob([L.join('\r\n')+'\r\n'],{type:'application/dxf'}),lcName()+'.dxf');
  toast(`${parts.length} part${parts.length===1?'':'s'} on ${sh+1} sheet${sh?'s':''} of ${SL}×${SW}.`+(skip.length?` ${skip.length} line${skip.length===1?'':'s'} left out (no stored DXF/LBRN/PLT drawing).`:'')+' The sheet outline is on layer SHEET_NOCUT.')}
const acceptedNoJob=()=>S.quotes.filter(q=>q.status==='Accepted'&&!S.jobs.some(j=>j.quoteId===q.id));
function renderJobs(){if(jtab==='laser'){renderLaser();return}const lad=jobLadder(),list=[...lad.open,...lad.done],open=lad.open,late=open.filter(j=>j.due<today()),wait=acceptedNoJob();
  main.innerHTML=`<div class="head"><div><h1>Jobs</h1><div class="sub">Accepted quotes become jobs. Open jobs are listed in cutting order, top first: use ⤒ ▲ ▼ or drag a row to change priority. Finished jobs drop to the bottom.</div></div></div>${jobTabs()}
  <div class="kpis"><div class="kpi"><span>Open jobs</span><b>${open.length}</b></div><div class="kpi"><span>Laser time queued</span><b>${fmtMin(open.reduce((s,j)=>s+n(j.laserMin),0))}</b></div><div class="kpi ${late.length?'alert':''}"><span>Overdue</span><b>${late.length}</b></div></div>
  ${wait.length?`<div class="panel scroll"><h2>Accepted, no job yet</h2><div class="sub">These quotes are accepted but have no job, so they are not in the list below. Create the job to schedule and cut them.</div>
    <table style="margin-top:10px"><thead><tr><th>Quote</th><th>Date</th><th>Customer</th><th class="num">Amount ex ${esc(TX())}</th><th></th></tr></thead><tbody>
    ${wait.map(q=>`<tr><td class="mono">${esc(q.no)}</td><td>${fmtDate(q.date)}</td><td class="tw">${esc(q.company||'Cash sale')}</td><td class="num mono">${money(n(q.net))}</td>
      <td><div class="toolbar" style="flex-wrap:nowrap;justify-content:flex-end">${wait.length>1&&q===wait[0]?'<button class="btn sm" data-act="j-make-all">Create all '+wait.length+'</button>':''}<button class="btn sm primary" data-act="j-make" data-id="${q.id}">Create job</button></div></td></tr>`).join('')}
    </tbody></table></div>`:''}
  <div class="panel scroll"><table id="jboard"><thead><tr><th>Priority</th><th>Job</th><th>Quote</th><th>Customer</th><th>Due</th><th>Laser time</th><th>Lines done</th><th>Status</th><th></th></tr></thead><tbody>
  ${list.length?list.map((j,ix)=>{const d=j.lines.filter(l=>l.done).length,op=jobOpen(j),od=j.due<today()&&op,N=open.length;
    const pr=op?`<td class="jprio"><b>${j.prio}</b><button class="jmv" data-act="j-top" data-id="${j.id}" title="Move to top" ${ix?'':'disabled'}>⤒</button><button class="jmv" data-act="j-up" data-id="${j.id}" title="Move up" ${ix?'':'disabled'}>▲</button><button class="jmv" data-act="j-down" data-id="${j.id}" title="Move down" ${ix<N-1?'':'disabled'}>▼</button></td>`:'<td class="jprio">–</td>';
    return `${!op&&ix===N?`<tr class="jsep"><td colspan="9">Finished and delivered</td></tr>`:''}<tr class="jrow ${op?'open':'closed'}" data-jid="${j.id}" ${op?'draggable="true"':''}>${pr}<td class="mono">${esc(j.no)}</td><td class="mono">${esc(j.quoteNo)}</td><td class="tw">${esc(j.customer)}</td><td>${od?'<span class="pill Overdue">'+fmtDate(j.due)+'</span>':fmtDate(j.due)}</td><td>${fmtMin(j.laserMin)}</td><td>${d} / ${j.lines.length}</td>
    <td><select class="pillsel" data-jstatus="${j.id}">${['Queued','Cutting','Finished','Delivered'].map(s=>`<option ${j.status===s?'selected':''}>${s}</option>`).join('')}</select></td>
    <td><div class="toolbar" style="flex-wrap:nowrap"><button class="btn sm" data-act="j-print" data-id="${j.id}">Job sheet</button><button class="btn sm" data-act="j-pack" data-id="${j.id}">Packing slip</button><button class="btn sm" data-act="j-inv" data-id="${j.id}">Invoice</button><button class="btn sm ghost danger" data-act="j-del" data-id="${j.id}">Delete</button></div></td></tr>`}).join('')
    :'<tr><td colspan="9" class="empty">No jobs yet. Set a quote’s status to Accepted, or use “Accept → job” in its ⋮ menu.</td></tr>'}
  </tbody></table></div>`}
function openJob(id,o={}){const j=S.jobs.find(x=>x.id===id);if(!j)return;const acc=o.accepted;
  drawer(`<div class="dh"><div><h2>${acc?'Accept ':''}Job ${esc(j.no)} · ${esc(j.customer)}</h2><div class="sub">From quote ${esc(j.quoteNo)} · ${fmtMin(j.laserMin)} laser time</div></div>${acc?'':'<button class="btn ghost" id="d-close">Close</button>'}</div>
    ${acc?`<div class="jd-acc">Quote ${esc(j.quoteNo)} becomes job ${esc(j.no)}. Set the due date and add the customer's PO, then press Accept job.</div>`:''}
    <div class="fields"><label class="f">Status<select id="jd-status">${['Queued','Cutting','Finished','Delivered'].map(s=>`<option ${j.status===s?'selected':''}>${s}</option>`).join('')}</select></label><label class="f">Due<input type="date" id="jd-due" value="${esc(j.due)}"></label><label class="f">Customer PO / ref<input id="jd-ref" value="${esc(j.ref||'')}" placeholder="PO number, if received"></label><label class="f">Workshop notes<input id="jd-notes" value="${esc(j.notes)}"></label></div>
    <div class="scroll"><table><thead><tr><th>Done</th><th>Line</th><th>Material</th><th>Qty</th><th>Laser settings</th><th>Time</th></tr></thead><tbody>
    ${j.lines.map((l,i)=>`<tr class="${l.done?'done-line':''}"><td><input type="checkbox" data-jl="${i}" ${l.done?'checked':''}></td><td class="tw">${esc(l.desc)}<div class="sub">${esc(l.size)}${l.extra?' · '+esc(l.extra):''}</div></td><td>${esc(l.mat)}${l.t!==''?' '+fmtL(l.t):''}</td><td>${esc(l.qty)}</td><td class="tw mono" style="font-size:12px">${esc(l.lb)||'–'}</td><td>${fmtMin(l.laserMin)}</td></tr>`).join('')}
    </tbody></table></div>
    <div class="panel">${wfPanel('job:'+j.id,{cat:'Purchase orders'})}</div>
    <div class="toolbar"><button class="btn primary" id="jd-print">Print job sheet</button><button class="btn" id="jd-pack">Print packing slip</button><button class="btn" id="jd-inv"${acc?' disabled':''}>Create invoice</button>${acc?'<span style="flex:1"></span><button class="btn ghost" id="jd-undo">Cancel</button><button class="btn primary" id="jd-accept">✓ Accept job</button>':''}</div>`,!!acc);
  wfFill($('#drawer-root'));
  const rr=()=>{if(view==='jobs')renderJobs()},close=()=>{closeDrawer();if(o.after)o.after();else rr()};
  /* While accepting, the window only closes through Accept job or Cancel. */
  if(!acc){$('#d-close').onclick=close;$('#veil').onclick=e=>{if(e.target.id==='veil')close()}}
  $('#jd-status').onchange=e=>{j.status=e.target.value;save();rr();updateCounts()};
  $('#jd-due').onchange=e=>{j.due=e.target.value;save();rr()};
  $('#jd-ref').oninput=e=>{const v=e.target.value.trim(),q=S.quotes.find(x=>x.id===j.quoteId);j.ref=v;if(q)q.ref=v;if(S.draft&&q&&S.draft.id===q.id)S.draft.ref=v;save()};
  $('#jd-notes').oninput=e=>{j.notes=e.target.value;save()};
  if(acc)$('#jd-undo').onclick=()=>{S.jobs=S.jobs.filter(x=>x.id!==j.id);if(S.set.nextJob===bump(j.no))S.set.nextJob=j.no;
    const q=S.quotes.find(r=>r.id===acc.quoteId);if(q)q.ref=acc.ref;if(S.draft?.id===acc.quoteId)S.draft.ref=acc.draftRef;pendingJob=null;setQuoteStatus(acc.quoteId,acc.prev);close();updateCounts();toast(`Not accepted: ${j.quoteNo} is ${stLabel(acc.prev)} again.`)};
  if(acc)$('#jd-accept').onclick=()=>{pendingJob=null;save();close();updateCounts();toast(`${j.quoteNo} accepted. Job ${j.no} is on the Jobs page, due ${fmtDate(j.due)}.`)};
  $$('#drawer-root [data-jl]').forEach(c=>c.onchange=()=>{j.lines[+c.dataset.jl].done=c.checked;c.closest('tr').classList.toggle('done-line',c.checked);
    if(j.lines.every(l=>l.done)&&['Queued','Cutting'].includes(j.status)){j.status='Finished';$('#jd-status').value='Finished'}else if(j.status==='Queued'&&c.checked){j.status='Cutting';$('#jd-status').value='Cutting'}save();rr()});
  $('#jd-print').onclick=()=>printJobSheet(j);
  $('#jd-pack').onclick=()=>printDoc(packDoc(j),'Packing slip '+j.no);
  $('#jd-inv').onclick=()=>{closeDrawer();jobInvoice(j)}}
function jobInvoice(j){const q=S.quotes.find(x=>x.id===j.quoteId);if(!q){toast('The quote for this job was deleted, so it cannot be invoiced from here.');return}
  const ex=S.invoices.find(i=>i.quoteId===q.id);if(ex&&!confirm(`Invoice ${ex.no} already exists for this quote. Make another one?`))return;
  const inv=makeInvoice(q,j.no);toast('Invoice '+inv.no+' created.');show('invoices')}

/* ---------- invoices ---------- */
function renderInvoices(){const L=S.invoices,unpaid=L.filter(i=>!i.paid),over=unpaid.filter(i=>i.due<today());
  const m0=today().slice(0,7),month=L.filter(i=>(i.date||'').startsWith(m0));
  main.innerHTML=`<div class="head"><div><h1>Invoices</h1><div class="sub">Tax invoices made from quotes or jobs. Print one to send it, and mark it paid when the money arrives.</div></div>
    <div class="toolbar"><button class="btn" data-act="xlsx">Export report to Excel</button><button class="btn primary" data-act="i-new">+ New invoice</button></div></div>
  <div class="kpis"><div class="kpi"><span>Owed to you</span><b>${money(unpaid.reduce((s,i)=>s+n(i.total),0))}</b><em>${unpaid.length} unpaid, inc ${esc(TX())}</em></div>
    <div class="kpi ${over.length?'alert':''}"><span>Overdue</span><b>${money(over.reduce((s,i)=>s+n(i.total),0))}</b><em>${over.length} invoice${over.length===1?'':'s'}</em></div>
    <div class="kpi"><span>Invoiced this month</span><b>${money(month.reduce((s,i)=>s+n(i.net),0))}</b><em>ex ${esc(TX())}</em></div>
    <div class="kpi"><span>Profit this month</span><b>${money(month.reduce((s,i)=>s+n(i.net)-n(i.cost),0))}</b><em>ex ${esc(TX())}</em></div></div>
  <div class="panel scroll"><table><thead><tr><th>Invoice</th><th>Date</th><th>Due</th><th>Customer</th><th>Quote / job</th><th class="num">Total inc ${esc(TX())}</th><th>Status</th><th></th></tr></thead><tbody>
  ${L.length?L.map(i=>{const st=i.paid?'Paid':i.due<today()?'Overdue':'Unpaid';return `<tr><td class="mono">${esc(i.no)}</td><td>${fmtDate(i.date)}</td><td>${fmtDate(i.due)}</td><td class="tw">${esc(i.cust.company)}</td><td class="mono">${i.manual?'<span class="sub">direct</span>':esc(i.quoteNo)+(i.jobNo?' / '+esc(i.jobNo):'')}</td><td class="num">${money(i.total)}</td><td><span class="pill ${st}">${st}${i.paid&&i.paidDate?' '+fmtDate(i.paidDate):''}</span></td>
    <td><div class="toolbar" style="flex-wrap:nowrap"><button class="btn sm" data-act="i-print" data-id="${i.id}">Print</button>${i.manual?`<button class="btn sm" data-act="i-edit" data-id="${i.id}">Edit</button>`:''}<button class="btn sm" data-act="i-paid" data-id="${i.id}">${i.paid?'Mark unpaid':'Mark paid'}</button><button class="btn sm ghost danger" data-act="i-del" data-id="${i.id}">Delete</button></div></td></tr>`}).join('')
    :'<tr><td colspan="8" class="empty">No invoices yet. Press “+ New invoice”, or use “Create invoice” on a quote or job.</td></tr>'}
  </tbody></table></div>`}

/* ---------- Excel export ----------
 * Writes a real .xlsx (zip of XML parts, stored without compression) so it works offline with no library.
 * Cells: number, string, {d:'YYYY-MM-DD'}, {n,s}, {f,n,s} formula with cached value, {t,s} styled text. */
const XS={head:1,money:2,date:3,bmoney:4,bold:5,title:6,pct:7,note:8};
function xlsxBlob(sheets){
  const enc=new TextEncoder(),xe=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
  const col=i=>{let s='';i++;while(i){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=(i-m-1)/26}return s};
  const serial=d=>{const [y,m,dd]=d.split('-').map(Number);return (Date.UTC(y,m-1,dd)-Date.UTC(1899,11,30))/864e5};
  const cell=(v,r,c)=>{const ref=col(c)+r;if(v==null||v==='')return '';
    if(typeof v==='number')return isFinite(v)?`<c r="${ref}"><v>${v}</v></c>`:'';
    if(typeof v==='string')return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
    const s=v.s?` s="${XS[v.s]}"`:'';
    if(v.d)return /^\d{4}-\d\d-\d\d$/.test(v.d)?`<c r="${ref}" s="${XS.date}"><v>${serial(v.d)}</v></c>`:'';
    if(v.f)return `<c r="${ref}"${s}><f>${xe(v.f)}</f><v>${r2(n(v.n))}</v></c>`;
    if(v.n!=null)return `<c r="${ref}"${s}><v>${r2(n(v.n))}</v></c>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xe(v.t)}</t></is></c>`};
  const sheetXml=sh=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">`+
    (sh.freeze?`<sheetViews><sheetView workbookViewId="0"><pane ySplit="${sh.freeze}" topLeftCell="A${sh.freeze+1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`:'')+
    `<cols>${sh.widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>`+
    sh.rows.map((row,ri)=>`<row r="${ri+1}">${(row||[]).map((v,ci)=>cell(v,ri+1,ci)).join('')}</row>`).join('')+`</sheetData>`+
    (sh.filter?`<autoFilter ref="${sh.filter}"/>`:'')+`</worksheet>`;
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="dd mmm yyyy"/><numFmt numFmtId="166" formatCode="0.0%"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF666666"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE2EEF9"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top style="thin"/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="9"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const files=[
    ['[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xe(s.name.replace(/[\\\/?*\[\]:]/g,' ').slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml',styles],
    ...sheets.map((s,i)=>[`xl/worksheets/sheet${i+1}.xml`,sheetXml(s)])];
  return new Blob([zipStore(files.map(([name,x])=>({name,data:enc.encode(x)})))],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})}
function crc32(b){let t=crc32.t;if(!t){t=crc32.t=new Uint32Array(256);for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[i]=c>>>0}}
  let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=t[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function zipStore(files){const enc=new TextEncoder(),parts=[],cd=[];let off=0;
  const h=(sz)=>{const a=new Uint8Array(sz);return [a,new DataView(a.buffer)]};
  files.forEach(f=>{const nm=enc.encode(f.name),crc=crc32(f.data),[a,v]=h(30);
    v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(8,0,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,f.data.length,true);v.setUint32(22,f.data.length,true);v.setUint16(26,nm.length,true);
    parts.push(a,nm,f.data);
    const [c,w]=h(46);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint16(14,33,true);w.setUint32(16,crc,true);w.setUint32(20,f.data.length,true);w.setUint32(24,f.data.length,true);w.setUint16(28,nm.length,true);w.setUint32(42,off,true);
    cd.push(c,nm);off+=30+nm.length+f.data.length});
  const cdSize=cd.reduce((s,x)=>s+x.length,0),[e,v]=h(22);v.setUint32(0,0x06054b50,true);v.setUint16(8,files.length,true);v.setUint16(10,files.length,true);v.setUint32(12,cdSize,true);v.setUint32(16,off,true);
  const all=[...parts,...cd,e],out=new Uint8Array(all.reduce((s,x)=>s+x.length,0));let p=0;all.forEach(x=>{out.set(x,p);p+=x.length});return out}
function download(blob,name){const u=URL.createObjectURL(blob),el=document.createElement('a');el.href=u;el.download=name;document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(u),2000)}

/* Financial years run from S.set.fyStart (MM-DD); a year that starts on 1 Jan is named by its year, others as FY 2025–26. */
function fyOf(d){const fs=/^\d\d-\d\d$/.test(S.set.fyStart||'')?S.set.fyStart:'01-01',y=+d.slice(0,4),sy=d.slice(5)>=fs?y:y-1;
  const from=`${sy}-${fs}`,to=addDays(`${sy+1}-${fs}`,-1);return {from,to,label:fs==='01-01'?String(sy):`FY ${sy}–${String(sy+1).slice(2)}`}}
function fyList(){const m=new Map();[today(),...S.invoices.map(i=>i.date),...S.invoices.map(i=>i.paidDate)].filter(Boolean).forEach(d=>{const f=fyOf(d);m.set(f.from,f)});return [...m.values()].sort((a,b)=>b.from.localeCompare(a.from))}
function reportData(from,to){const inR=d=>d&&d>=from&&d<=to;
  const inv=S.invoices.filter(i=>inR(i.date)).sort((a,b)=>a.date.localeCompare(b.date)||String(a.no).localeCompare(String(b.no)));
  const paid=S.invoices.filter(i=>i.paid&&inR(i.paidDate)).sort((a,b)=>a.paidDate.localeCompare(b.paidDate));
  const sum=(a,k)=>r2(a.reduce((s,i)=>s+n(i[k]),0));return {inv,paid,sum}}
function accountantReport(from,to,label){const st=S.set,b=st.biz,T=TX(),{inv,paid,sum}=reportData(from,to),money2=v=>({n:v,s:'money'});
  const head=a=>a.map(t=>({t,s:'head'})),tot=(c,r1,r2,v)=>({f:`SUM(${c}${r1}:${c}${r2})`,n:v,s:'bmoney'});
  const status=i=>i.paid?(i.paidDate&&i.paidDate<=to?'Paid':'Paid after period'):'Unpaid';
  /* Sales invoices */
  const sh1=[head(['Invoice no','Date','Due','Customer',`Customer ${st.bizIdName||st.taxIdName||'tax no.'}`,'Quote','Job',`Ex ${T}`,T,`Total inc ${T}`,'Status','Paid date','Est. cost','Est. profit'])];
  inv.forEach(i=>sh1.push([i.no,{d:i.date},{d:i.due},i.cust.company,i.cust.taxId||'',i.quoteNo||'',i.jobNo||'',money2(i.net),money2(i.gst),money2(i.total),status(i),i.paid?{d:i.paidDate}:'',money2(i.cost),money2(n(i.net)-n(i.cost))]));
  const e1=sh1.length;if(inv.length)sh1.push([{t:'Total',s:'bold'},'','','','','','',tot('H',2,e1,sum(inv,'net')),tot('I',2,e1,sum(inv,'gst')),tot('J',2,e1,sum(inv,'total')),'','',tot('M',2,e1,sum(inv,'cost')),tot('N',2,e1,sum(inv,'net')-sum(inv,'cost'))]);
  /* Invoice lines */
  const sh2=[head(['Invoice no','Date','Customer','Description','Qty',`Unit ex ${T}`,`Amount ex ${T}`])];
  inv.forEach(i=>{(i.items||[]).forEach(it=>sh2.push([i.no,{d:i.date},i.cust.company,it.sub&&it.sub.startsWith(it.desc)?it.sub:it.desc+(it.sub?' – '+it.sub:''),it.qty,money2(it.unit),money2(it.amount)]));
    (i.sums||[]).filter(s=>s[0]!=='Subtotal').forEach(s=>sh2.push([i.no,{d:i.date},i.cust.company,s[0],'','',money2(s[1])]))});
  const e2=sh2.length;if(sh2.length>1)sh2.push([{t:'Total',s:'bold'},'','','','','',tot('G',2,e2,sh2.slice(1).reduce((s,r)=>s+n(r[6].n),0))]);
  /* Payments received (cash basis) */
  const sh3=[head(['Paid date','Invoice no','Invoice date','Customer',`Received inc ${T}`,`${T} included`,`Ex ${T}`])];
  paid.forEach(i=>sh3.push([{d:i.paidDate},i.no,{d:i.date},i.cust.company,money2(i.total),money2(i.gst),money2(i.net)]));
  const e3=sh3.length;if(paid.length)sh3.push([{t:'Total',s:'bold'},'','','',tot('E',2,e3,sum(paid,'total')),tot('F',2,e3,sum(paid,'gst')),tot('G',2,e3,sum(paid,'net'))]);
  /* Summary by month */
  const months=[];for(let d=from.slice(0,7);d<=to.slice(0,7);){months.push(d);const [y,m]=d.split('-').map(Number);d=m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`}
  const unpaid=inv.filter(i=>!(i.paid&&i.paidDate&&i.paidDate<=to));
  const sh0=[[{t:`${b.name} – sales report for ${T}`,s:'title'}],
    [[st.bizIdName,b.abn].filter(Boolean).join(' ')||''],[`Period: ${fmtDate(from)} to ${fmtDate(to)}${label?` (${label})`:''}`],[`Amounts in ${CUR()}. ${T} rate ${n(st.gst)}%. Made ${fmtDate(today())} by Ida Lume.`],[{t:TAX_NOTE,s:'note'}],[],
    head(['Totals for the period','Amount']),
    [`Sales invoiced, ex ${T}`,money2(sum(inv,'net'))],[`${T} on sales invoiced`,money2(sum(inv,'gst'))],[`Total invoiced, inc ${T}`,money2(sum(inv,'total'))],
    [`Payments received, inc ${T}`,money2(sum(paid,'total'))],[`${T} in payments received`,money2(sum(paid,'gst'))],
    [`Unpaid at ${fmtDate(to)}, inc ${T}`,money2(sum(unpaid,'total'))],
    ['Estimated job cost (from quotes)',money2(sum(inv,'cost'))],['Estimated gross profit',money2(sum(inv,'net')-sum(inv,'cost'))],
    ['Invoices raised',inv.length],[],
    head(['Month','Invoices',`Sales ex ${T}`,T,`Total inc ${T}`,`Received inc ${T}`,`${T} received`,'Est. cost','Est. profit'])];
  const m0=sh0.length+1;
  months.forEach(m=>{const a=inv.filter(i=>i.date.startsWith(m)),p=paid.filter(i=>i.paidDate.startsWith(m)),[y,mm]=m.split('-').map(Number);
    sh0.push([new Date(y,mm-1,1).toLocaleDateString(LOC(),{month:'short',year:'numeric'}),a.length,money2(sum(a,'net')),money2(sum(a,'gst')),money2(sum(a,'total')),money2(sum(p,'total')),money2(sum(p,'gst')),money2(sum(a,'cost')),money2(sum(a,'net')-sum(a,'cost'))])});
  const m1=sh0.length;
  sh0.push([{t:'Total',s:'bold'},{f:`SUM(B${m0}:B${m1})`,n:inv.length,s:'bold'},tot('C',m0,m1,sum(inv,'net')),tot('D',m0,m1,sum(inv,'gst')),tot('E',m0,m1,sum(inv,'total')),tot('F',m0,m1,sum(paid,'total')),tot('G',m0,m1,sum(paid,'gst')),tot('H',m0,m1,sum(inv,'cost')),tot('I',m0,m1,sum(inv,'net')-sum(inv,'cost'))],[],
    [{t:`“Sales invoiced” counts invoices by invoice date (accruals basis). “Payments received” counts them by the date marked paid (cash basis). Ask your accountant which one your ${T} return uses.`,s:'note'}],
    [{t:'Estimated cost and profit come from the quote calculator rates, not from your purchase records. Your expenses are not in this report.',s:'note'}],
    [{t:'Tax rates and rules built into the software are starting points and may be out of date. Have a registered tax agent or accountant check this report before lodging anything.',s:'note'}]);
  return [{name:'Summary',rows:sh0,widths:[38,14,16,14,16,18,16,14,14]},
    {name:'Sales invoices',rows:sh1,widths:[12,13,13,30,18,10,10,14,12,14,16,13,13,13],freeze:1,filter:inv.length?`A1:N${e1}`:''},
    {name:'Invoice lines',rows:sh2,widths:[12,13,28,60,7,14,16],freeze:1},
    {name:'Payments received',rows:sh3,widths:[13,12,13,30,18,16,14],freeze:1}]}
function openExport(){const fys=fyList(),cur=fyOf(today()),prev=fyOf(addDays(cur.from,-1)),def=S.invoices.some(i=>i.date>=prev.from&&i.date<=prev.to)?prev:cur;
  drawer(`<div class="dh"><div><h2>Export report to Excel</h2><div class="sub">An .xlsx workbook for your accountant: a summary by month, every sales invoice, the invoice lines and the payments received.</div></div><button class="btn ghost" id="d-close">Close</button></div>
    <div class="fields" style="grid-template-columns:1fr 1fr 1fr">
      <label class="f">Period<select id="x-per">${fys.map(f=>`<option value="${f.from}|${f.to}" ${f.from===def.from?'selected':''}>${f.label} (${fmtDate(f.from)} – ${fmtDate(f.to)})</option>`).join('')}<option value="custom">Custom dates…</option></select></label>
      <label class="f">From<input type="date" id="x-from"></label><label class="f">To<input type="date" id="x-to"></label></div>
    <div class="kpis" id="x-kpi"></div>
    <div class="sub">Financial year starts ${esc(S.set.fyStart||'01-01')} (MM-DD), set by the country in Settings › My company.</div>
    <div class="cnote">This report summarises the data you entered. You are responsible for checking it and for your tax returns and payments. Have your accountant or tax agent review it. It is not tax advice.</div>
    <div class="dfoot"><span style="flex:1"></span><button class="btn" id="x-cancel">Cancel</button><button class="btn primary" id="x-go">Download Excel file</button></div>`);
  const per=$('#x-per'),fr=$('#x-from'),to=$('#x-to');
  const sync=()=>{if(per.value!=='custom'){const [a,b]=per.value.split('|');fr.value=a;to.value=b}upd()};
  const upd=()=>{const a=fr.value,b=to.value;if(!a||!b||a>b){$('#x-kpi').innerHTML='<div class="notice">Pick a start date before the end date.</div>';return}
    const {inv,paid,sum}=reportData(a,b);
    $('#x-kpi').innerHTML=`<div class="kpi"><span>Invoices</span><b>${inv.length}</b></div><div class="kpi"><span>Sales ex ${esc(TX())}</span><b>${money(sum(inv,'net'))}</b></div><div class="kpi"><span>${esc(TX())} on sales</span><b>${money(sum(inv,'gst'))}</b></div><div class="kpi"><span>Received inc ${esc(TX())}</span><b>${money(sum(paid,'total'))}</b><em>${paid.length} payment${paid.length===1?'':'s'}</em></div>`};
  per.onchange=sync;fr.onchange=to.onchange=()=>{const o=[...per.options].find(o=>o.value===fr.value+'|'+to.value);per.value=o?o.value:'custom';upd()};sync();
  $('#x-cancel').onclick=closeDrawer;
  $('#x-go').onclick=()=>{const a=fr.value,b=to.value;if(!a||!b||a>b){toast('Pick a start date before the end date.');return}
    const o=per.value==='custom'?null:fys.find(f=>f.from===a),label=o?o.label:'';
    const nm=String(S.set.biz.name||'sales').replace(/[^\w\- ]+/g,'').trim().replace(/\s+/g,'-')||'sales';
    download(xlsxBlob(accountantReport(a,b,label)),`${nm}-sales-report-${label?label.replace(/[^\w]+/g,''):a+'-to-'+b}.xlsx`);toast('Excel report downloaded.');closeDrawer()}}

/* ---------- customers list ---------- */
let cSearch='';
function renderCustomers(){const t=cSearch.toLowerCase(),list=S.customers.filter(c=>!t||[c.company,c.contact,c.email,c.phone,c.suburb].join(' ').toLowerCase().includes(t)).sort((a,b)=>a.company.localeCompare(b.company));
  const stat=c=>{const nm=c.company.trim().toLowerCase(),qs=S.quotes.filter(q=>q.custId===c.id||String(q.company||'').trim().toLowerCase()===nm),ids=new Set(qs.map(q=>q.id)),inv=S.invoices.filter(i=>ids.has(i.quoteId));
    return {n:qs.length,won:qs.filter(q=>['Accepted','Invoiced'].includes(q.status)).reduce((s,q)=>s+n(q.net),0),owed:inv.filter(i=>!i.paid).reduce((s,i)=>s+n(i.total),0),last:qs.map(q=>q.date).sort().pop()||''}};
  main.innerHTML=`<div class="head"><div><h1>Customers</h1><div class="sub">Pick a customer on a quote and their details fill in. New names typed on a quote are added here when you save it.</div></div><div class="toolbar"><button class="btn primary" data-act="cust-new">+ New customer</button></div></div>
  <div class="panel"><div class="toolbar" style="margin-bottom:10px"><input id="c-search" placeholder="Search by name, contact, email or phone" value="${esc(cSearch)}" style="max-width:360px"></div>
  <div class="scroll"><table><thead><tr><th>Customer</th><th>Contact</th><th>Phone / email</th><th class="num">Quotes</th><th class="num">Won</th><th class="num">Owing</th><th>Last quote</th><th></th></tr></thead><tbody>
  ${list.length?list.map(c=>{const s=stat(c);return `<tr class="row" data-cid="${esc(c.id)}"><td class="tw"><b>${esc(c.company)}</b>${custAddr(c)?`<div class="sub">${esc(custAddr(c))}</div>`:''}</td><td>${esc(c.contact)}</td><td>${esc([c.phone,c.email].filter(Boolean).join(' · '))}</td>
    <td class="num">${s.n}</td><td class="num">${money(s.won)}</td><td class="num">${s.owed?money(s.owed):'–'}</td><td>${fmtDate(s.last)}</td>
    <td><div class="toolbar" style="flex-wrap:nowrap"><button class="btn sm" data-act="cust-quote" data-id="${esc(c.id)}">New quote</button><button class="btn sm ghost" data-act="cust-edit" data-id="${esc(c.id)}">Edit</button></div></td></tr>`}).join('')
    :`<tr><td colspan="8" class="empty">${S.customers.length?'No customers match.':'No customers yet. Add one here, or type a new name on a quote.'}</td></tr>`}
  </tbody></table></div></div>`;
  $('#c-search').oninput=e=>{cSearch=e.target.value;const p=e.target.selectionStart;renderCustomers();const s=$('#c-search');s.focus();s.setSelectionRange(p,p)}}

/* ---------- material library ---------- */
/* Categories live in S.cats so an empty one can exist; any category a material uses is added back in. */
function matCats(){if(!Array.isArray(S.cats))S.cats=[];S.mats.forEach(m=>{if(m.cat&&!S.cats.includes(m.cat))S.cats.push(m.cat)});return S.cats}
const perM2=r=>money(n(r.cost)/(n(r.L)*n(r.W)/1e6||1)/(INCH()?10.7639:1));
const blankRow=(m,last)=>({t:last?n(last.t)+1:3,L:m.L,W:m.W,cost:last?n(last.cost):0,speed:last?n(last.speed):10,pwr:last?n(last.pwr):50,passes:1,kerf:0,src:'Mine'});
let matSel=null,matQ='';
function renderMaterials(){matCats();if(!matSel||!matById(matSel))matSel=S.mats[0]?S.mats[0].id:null;
  const rowsN=S.mats.reduce((s,m)=>s+m.rows.length,0);
  main.innerHTML=`<div class="head"><div><h1>Material library</h1><div class="sub">${S.mats.length} materials in ${S.cats.length} categories, ${rowsN} thicknesses. Test cut settings on your machine before relying on them. Sheet prices drive the material cost on every quote.</div></div>
    <div class="toolbar"><button class="btn" data-act="mat-xlsx" title="Download every material and thickness as an Excel workbook">Export to Excel</button><label class="btn" title="Read materials back from an Excel workbook made by Export to Excel">Import from Excel…<input type="file" id="mat-imp" accept=".xlsx,.csv" hidden></label><button class="btn" data-act="cat-manage">Manage categories</button><button class="btn primary" data-act="mat-new">+ New material</button></div></div>
  <div class="mgrid"><div class="panel mlist"><div class="mtop"><input id="mat-q" type="search" placeholder="Search materials…" value="${esc(matQ)}" aria-label="Search materials"></div><div id="mlist-items"></div></div>
  <div class="panel" id="med"></div></div>`;
  renderMatList();renderMatEditor();
  $('#mat-imp').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)matImport(f)};
  $('#mat-q').oninput=e=>{matQ=e.target.value;renderMatList()};
  $('#mat-q').onkeydown=e=>{if(e.key==='Enter'){const f=$('#mlist-items .mitem:not(.mnew)')||$('#mlist-items .mnew');if(f)f.click()}}}
/* ---- Material library to and from Excel ----
 * One row per thickness; a material's details repeat on each of its rows. Sizes are always in mm.
 * Import matches materials by name: a material in the file replaces the one with the same name (its thicknesses too),
 * a new name is added, and materials not in the file are left as they are. */
const MAT_COLS=['Category','Material','Notes shown on quotes','Safety warning','Default sheet length mm','Default sheet width mm','Engrave speed mm/s','Engrave power %','Engrave line interval mm','Thickness mm','Sheet length mm','Sheet width mm','Sheet price','Cut speed mm/s','Power %','Passes','Kerf mm','Source'];
function matExport(){const H=MAT_COLS.map(t=>({t,s:'head'})),rows=[H];
  matCats().forEach(c=>S.mats.filter(m=>m.cat===c).forEach(m=>{const e=m.eng,base=[m.cat,m.name,m.note||'',m.hazard||'',n(m.L),n(m.W),e?n(e.speed):'',e?n(e.pwr):'',e?n(e.interval):''];
    if(!m.rows.length)rows.push(base);else m.rows.forEach(x=>rows.push([...base,n(x.t),n(x.L),n(x.W),{n:x.cost,s:'money'},n(x.speed),n(x.pwr),n(x.passes),n(x.kerf),x.src||'']))}));
  const help=[[{t:'Material library',s:'title'}],[],['One row per thickness. Change prices and settings, add rows or materials, then use Import from Excel in Ida Lume.'],
    ['A material is matched by its name. Its rows in the file replace its thicknesses; a new name adds a material; materials not in the file are kept.'],
    ['Leave Thickness mm blank for a material that is only engraved. Leave the engrave columns blank for no engrave settings.'],['All sizes are in mm. Keep the column headings as they are.']];
  const nm=String(S.set.biz.name&&S.set.biz.name!=='Your business name'?S.set.biz.name:'lumen-quote').replace(/[^\w]+/g,'-').toLowerCase();
  download(xlsxBlob([{name:'Materials',rows,freeze:1,widths:[20,26,30,24,12,12,11,11,12,11,11,11,11,11,9,8,9,10],filter:'A1:R'+rows.length},{name:'How to use',rows:help,widths:[120]}]),`${nm}-materials-${today()}.xlsx`);
  toast(`Exported ${S.mats.length} materials to Excel.`)}
/* Reads the first sheet of an .xlsx (or a .csv) into rows of strings. */
async function sheetRows(file){
  if(/\.csv$/i.test(file.name)){const t=await file.text(),out=[];let row=[],f='',q=false;
    for(let i=0;i<t.length;i++){const c=t[i];if(q){if(c==='"'){if(t[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
      else if(c==='"')q=true;else if(c===','){row.push(f);f=''}else if(c==='\n'||c==='\r'){if(c==='\r'&&t[i+1]==='\n')i++;row.push(f);out.push(row);row=[];f=''}else f+=c}
    if(f||row.length){row.push(f);out.push(row)}return out}
  const b=new Uint8Array(await file.arrayBuffer()),dv=new DataView(b.buffer),files={};
  let e=b.length-22;while(e>=0&&dv.getUint32(e,true)!==0x06054b50)e--;if(e<0)throw new Error('This is not an Excel .xlsx file.');
  let p=dv.getUint32(e+16,true);const cnt=dv.getUint16(e+10,true),dec=new TextDecoder();
  for(let k=0;k<cnt;k++){const meth=dv.getUint16(p+10,true),csz=dv.getUint32(p+20,true),nl=dv.getUint16(p+28,true),xl=dv.getUint16(p+30,true),cl=dv.getUint16(p+32,true),lo=dv.getUint32(p+42,true),name=dec.decode(b.subarray(p+46,p+46+nl));
    files[name]={meth,csz,lo};p+=46+nl+xl+cl}
  const read=async nm=>{const f=files[nm];if(!f)return null;const o=f.lo+30+dv.getUint16(f.lo+26,true)+dv.getUint16(f.lo+28,true),raw=b.subarray(o,o+f.csz);
    if(f.meth===0)return dec.decode(raw);const s=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return await new Response(s).text()};
  const P=x=>new DOMParser().parseFromString(x,'application/xml'),wb=P(await read('xl/workbook.xml')||''),rels=P(await read('xl/_rels/workbook.xml.rels')||'');
  const first=wb.getElementsByTagName('sheet')[0];if(!first)throw new Error('The workbook has no sheets.');
  const rid=first.getAttribute('r:id')||first.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id');
  let tgt=[...rels.getElementsByTagName('Relationship')].find(x=>x.getAttribute('Id')===rid)?.getAttribute('Target')||'worksheets/sheet1.xml';
  tgt=tgt.replace(/^\//,'');if(!tgt.startsWith('xl/'))tgt='xl/'+tgt;
  const ssx=await read('xl/sharedStrings.xml'),ss=ssx?[...P(ssx).getElementsByTagName('si')].map(si=>[...si.getElementsByTagName('t')].map(t=>t.textContent).join('')):[];
  const sh=P(await read(tgt)||''),out=[];
  for(const row of sh.getElementsByTagName('row')){const r=[];for(const c of row.getElementsByTagName('c')){const ref=c.getAttribute('r')||'',L=ref.replace(/\d+/g,'');let ci=0;for(const ch of L)ci=ci*26+ch.charCodeAt(0)-64;ci=ci?ci-1:r.length;
      const t=c.getAttribute('t'),v=c.getElementsByTagName('v')[0];r[ci]=t==='s'?ss[+v?.textContent]||'':t==='inlineStr'?[...c.getElementsByTagName('t')].map(x=>x.textContent).join(''):v?v.textContent:''}
    out[(+row.getAttribute('r')||out.length+1)-1]=r}
  return out.filter(Boolean).map(r=>Array.from(r,x=>x==null?'':String(x)))}
async function matImport(file){let rows;
  try{rows=await sheetRows(file)}catch(err){toast(err.message||'The file could not be read.');return}
  const hi=rows.findIndex(r=>r.some(c=>c.trim().toLowerCase()==='material'));if(hi<0){toast('No “Material” column found. Use a file made by Export to Excel.');return}
  const H=rows[hi].map(c=>c.trim().toLowerCase()),col=k=>H.indexOf(k.toLowerCase());
  const get=(r,k)=>{const i=col(k);return i<0?'':String(r[i]??'').trim()},num=(r,k)=>{const v=get(r,k).replace(/[$,\s]/g,'');return v===''?null:+v};
  const found=new Map();let bad=0;
  rows.slice(hi+1).forEach(r=>{const name=get(r,'Material');if(!name)return;const key=name.toLowerCase();
    let m=found.get(key);if(!m){const L=num(r,'Default sheet length mm')||2440,W=num(r,'Default sheet width mm')||1220,es=num(r,'Engrave speed mm/s');
      m={name,cat:get(r,'Category')||'My materials',note:get(r,'Notes shown on quotes'),hazard:get(r,'Safety warning'),L,W,
        eng:es!=null?{speed:es,pwr:num(r,'Engrave power %')??20,interval:num(r,'Engrave line interval mm')??0.08,src:'Mine'}:null,rows:[]};found.set(key,m)}
    const t=num(r,'Thickness mm');if(t==null)return;if(!(t>0)){bad++;return}
    m.rows.push({t,L:num(r,'Sheet length mm')||m.L,W:num(r,'Sheet width mm')||m.W,cost:num(r,'Sheet price')??0,speed:num(r,'Cut speed mm/s')??10,pwr:num(r,'Power %')??50,passes:num(r,'Passes')||1,kerf:num(r,'Kerf mm')??0,src:get(r,'Source')||'Mine'})});
  if(!found.size){toast('No materials found in the file.');return}
  const list=[...found.values()],upd=list.filter(m=>S.mats.some(x=>x.name.toLowerCase()===m.name.toLowerCase())).length,add=list.length-upd;
  if(!confirm(`Import ${list.length} material${list.length===1?'':'s'} from ${file.name}?\n\n${upd} will be replaced with the version in the file, thicknesses included.\n${add} new one${add===1?'':'s'} will be added.\nMaterials not in the file stay as they are.${bad?`\n\n${bad} row${bad===1?' has':'s have'} a thickness that is not a number above 0 and will be skipped.`:''}`))return;
  list.forEach(m=>{m.rows.sort((a,b)=>a.t-b.t);const ex=S.mats.find(x=>x.name.toLowerCase()===m.name.toLowerCase());
    if(ex)Object.assign(ex,{cat:m.cat,note:m.note,hazard:m.hazard,L:m.L,W:m.W,eng:m.eng,rows:m.rows});else S.mats.push({id:'m-'+uid(),lb:'',...m})});
  matCats();save();renderMaterials();toast(`Imported: ${upd} updated, ${add} added.`)}
function renderMatList(){const q=matQ.trim(),t=q.toLowerCase(),list=S.mats.filter(m=>!t||(m.name+' '+m.cat).toLowerCase().includes(t));
  $('#mlist-items').innerHTML=matCats().filter(c=>list.some(m=>m.cat===c)).map(c=>{const ms=list.filter(m=>m.cat===c);
    return `<h3><span>${esc(c)}</span><em>${ms.length}</em></h3>`+ms.map(m=>`<button class="mitem" data-act="mat-sel" data-id="${esc(m.id)}" aria-current="${m.id===matSel}"><span>${esc(m.name)}${m.hazard?' <span class="haztag">⚠</span>':''}</span></button>`).join('')}).join('')+
    (list.length?'':'<div class="empty">No materials match.</div>')+
    (t&&!S.mats.some(m=>m.name.toLowerCase()===t)?`<button class="mitem mnew" data-act="mat-new" data-name="${esc(q)}">+ New material “${esc(q)}”</button>`:'')}
function matMeta(m){const k=m.rows.length;
  return `<span class="chip cat">${esc(m.cat||'No category')}</span><span class="chip">${k?k+' thickness'+(k===1?'':'es'):'Engrave only'}</span>${m.eng?'<span class="chip">Engrave settings</span>':''}${m.hazard?'<span class="chip bad">⚠ Safety warning</span>':''}`}
function renderMatEditor(){const m=matById(matSel),box=$('#med');
  if(!m){box.innerHTML='<div class="empty">No materials yet. Press New material to add one.</div>';return}
  box.innerHTML=`<div class="medit"><div class="mhead"><div><h2 id="med-name">${esc(m.name)}</h2><div class="mmeta" id="med-meta">${matMeta(m)}</div></div>
    <div class="toolbar"><button class="btn sm" data-act="mat-dup">Duplicate</button><button class="btn sm ghost danger" data-act="mat-del">Delete</button></div></div>
    <div id="med-form">${matFormHTML(m)}</div></div>`;
  bindMatForm($('#med-form'),m,k=>{
    if(k==='name'||k==='cat'){$('#med-name').textContent=m.name;renderMatList()}
    $('#med-meta').innerHTML=matMeta(m)})}
/* The same form edits a library material (saved as you type) and a new one in the dialog (saved on Create). */
function catPickHTML(cat){const cs=matCats().slice();if(cat&&!cs.includes(cat))cs.push(cat);
  return `<select data-mf="cat" aria-label="Category">${cs.map(c=>`<option ${c===cat?'selected':''}>${esc(c)}</option>`).join('')}<option value="__new">+ New category…</option></select>`}
function matFormHTML(m){
  return `<section class="msec"><div class="msec-h"><h3>Details</h3></div>
    <div class="fields">
      <label class="f span2">Material name<input data-mf="name" value="${esc(m.name)}" placeholder="e.g. Acrylic (cast)"></label>
      <div class="f span2"><span>Category</span><div class="catpick">${catPickHTML(m.cat)}</div></div>
      <label class="f span2">Notes shown on quotes<input data-mf="note" value="${esc(m.note)}" placeholder="Optional"></label>
      <label class="f span2">Safety warning, shown in red on quotes<input data-mf="hazard" value="${esc(m.hazard)}" placeholder="Leave blank if the material is safe to laser"></label>
    </div></section>
  <section class="msec"><div class="msec-h"><div><h3>Thicknesses and cut settings</h3><div class="sub">One row per thickness. The sheet price sets the material cost; speed, power and passes set the laser time.</div></div></div>
    <div class="fields" style="margin-bottom:14px">
      <label class="f">Default sheet length, ${UL()}<input type="number" step="any" data-mf="L" data-u value="${esc(toU(m.L))}"></label>
      <label class="f">Default sheet width, ${UL()}<input type="number" step="any" data-mf="W" data-u value="${esc(toU(m.W))}"></label>
      <div class="f span2 hint">New thickness rows start with this sheet size.</div></div>
    <div class="scroll mtab-wrap"><table class="mtab"><thead>
      <tr class="grp"><th colspan="5">Sheet</th><th colspan="4" class="cutg">Cut settings</th><th></th></tr>
      <tr><th>Thick, ${UL()}</th><th>Length</th><th>Width</th><th>Price ${CS()}</th><th class="num">${CS()} / ${INCH()?'ft²':'m²'}</th><th class="cutg">Speed mm/s</th><th>Power %</th><th>Passes</th><th>Kerf ${UL()}</th><th></th></tr></thead><tbody>
    ${m.rows.map((r,i)=>`<tr data-r="${i}">${['t','L','W','cost'].map(k=>`<td><input type="number" step="any" min="0" data-rf="${k}" ${k==='cost'?'':'data-u'} value="${esc(k==='cost'?r[k]:toU(r[k]))}" style="width:${k==='cost'?84:72}px"></td>`).join('')}<td class="num" data-psm>${perM2(r)}</td>
      ${['speed','pwr','passes','kerf'].map((k,j)=>`<td${j?'':' class="cutg"'}><input type="number" step="any" min="0" data-rf="${k}" ${k==='kerf'?'data-u':''} value="${esc(k==='kerf'?toU(r[k]):r[k])}" style="width:66px"></td>`).join('')}<td><button type="button" class="btn sm ghost danger" data-mact="row-del" data-i="${i}" title="Remove this thickness" aria-label="Remove ${esc(fmtL(r.t))}">✕</button></td></tr>`).join('')||'<tr><td colspan="10" class="empty">No thicknesses yet. Without one, this material can only be engraved.</td></tr>'}
    </tbody></table></div>
    <button type="button" class="btn sm" data-mact="row-add" style="margin-top:10px">+ Add thickness</button></section>
  <section class="msec"><div class="msec-h"><div><h3>Engrave settings</h3><div class="sub">Turn on if this material can be engraved.</div></div><label class="switch"><input type="checkbox" data-mact="eng-toggle" ${m.eng?'checked':''}>Engraving</label></div>
    ${m.eng?`<div class="fields"><label class="f">Speed, mm/s<input type="number" step="any" data-ef="speed" value="${esc(m.eng.speed)}"></label><label class="f">Power %<input type="number" step="any" data-ef="pwr" value="${esc(m.eng.pwr)}"></label><label class="f">Line interval, ${UL()}<input type="number" step="any" data-ef="interval" data-u value="${esc(INCH()?+(n(m.eng.interval)/25.4).toFixed(5):m.eng.interval)}"></label></div>`:''}</section>`}
function bindMatForm(root,m,onChange){const redraw=()=>{root.innerHTML=matFormHTML(m)};
  const catPick=()=>root.querySelector('.catpick');
  root.oninput=e=>{const t=e.target,d=t.dataset,num=t.type==='number';if(t.tagName==='SELECT'||t.type==='checkbox'||d.catnew!==undefined)return;
    const v=d.u!==undefined?fromU(t.value):n(t.value);
    if(d.mf!==undefined){m[d.mf]=num?v:t.value;onChange(d.mf);return}
    if(d.rf!==undefined){const tr=t.closest('tr'),r=m.rows[+tr.dataset.r];r[d.rf]=v;tr.querySelector('[data-psm]').textContent=perM2(r);onChange('row');return}
    if(d.ef!==undefined){m.eng[d.ef]=v;onChange('eng')}};
  root.onchange=e=>{const t=e.target,d=t.dataset;
    if(d.mf==='cat'){if(t.value!=='__new'){m.cat=t.value;onChange('cat');return}
      catPick().innerHTML='<div class="catnew"><input data-catnew placeholder="New category name" aria-label="New category name"><button type="button" class="btn sm primary" data-mact="cat-add">Add</button><button type="button" class="btn sm ghost" data-mact="cat-cancel">Cancel</button></div>';
      catPick().querySelector('input').focus();return}
    if(d.rf==='t'){m.rows.sort((a,b)=>n(a.t)-n(b.t));redraw();onChange('row');return}
    if(d.mact==='eng-toggle'){m.eng=t.checked?{speed:500,pwr:20,interval:0.08,src:'Mine'}:null;redraw();onChange('eng')}};
  root.onclick=e=>{const b=e.target.closest('button[data-mact]');if(!b)return;
    switch(b.dataset.mact){
      case 'row-add':m.rows.push(blankRow(m,m.rows[m.rows.length-1]));redraw();onChange('row');root.querySelector(`tr[data-r="${m.rows.length-1}"] input`).focus();break;
      case 'row-del':m.rows.splice(+b.dataset.i,1);redraw();onChange('row');break;
      case 'cat-add':{const inp=root.querySelector('[data-catnew]'),nm=inp.value.trim();if(!nm){inp.focus();return}
        const ex=matCats().find(c=>c.toLowerCase()===nm.toLowerCase());if(!ex)S.cats.push(nm);m.cat=ex||nm;save();
        catPick().innerHTML=catPickHTML(m.cat);onChange('cat');toast(ex?`${ex} already exists, so the material uses it.`:`Category ${nm} added.`);break}
      case 'cat-cancel':catPick().innerHTML=catPickHTML(m.cat);break}};
  root.onkeydown=e=>{if(e.target.dataset.catnew===undefined)return;
    if(e.key==='Enter'){e.preventDefault();root.querySelector('[data-mact=cat-add]').click()}
    else if(e.key==='Escape'){e.stopPropagation();root.querySelector('[data-mact=cat-cancel]').click()}}}
/* New material (or a copy of one) is built in a dialog and only joins the library on Create material. */
function newMaterial(o){const from=o.from,cur=matById(matSel);
  const m=from?{...structuredClone(from),id:'m-'+uid(),name:from.name+' (copy)'}
    :{id:'m-'+uid(),name:o.name||'',cat:(cur&&cur.cat)||matCats()[0]||'My materials',lb:'',L:2440,W:1220,hazard:'',note:'',eng:null,rows:[{t:3,L:2440,W:1220,cost:0,speed:10,pwr:50,passes:1,kerf:0,src:'Mine'}]};
  drawer(`<div class="dh"><div><h2>${from?'Duplicate material':'New material'}</h2><div class="sub">Fill in the details, then press Create material. Nothing is saved until then.</div></div><button class="btn ghost" id="d-close">Close</button></div>
    <div id="nm-form" class="medit">${matFormHTML(m)}</div>
    <div class="dfoot"><span class="sub" id="nm-msg"></span><span style="flex:1"></span><button class="btn ghost" id="nm-cancel">Cancel</button><button class="btn primary" id="nm-create">Create material</button></div>`);
  bindMatForm($('#nm-form'),m,()=>{$('#nm-msg').textContent=''});
  const nameIn=()=>$('#nm-form [data-mf=name]'),err=t=>{$('#nm-msg').innerHTML=`<span style="color:var(--bad)">${esc(t)}</span>`;nameIn().focus()};
  $('#nm-cancel').onclick=closeDrawer;
  $('#nm-create').onclick=()=>{const nm=String(m.name||'').trim();
    if(!nm)return err('Give the material a name.');
    if(S.mats.some(x=>x.name.toLowerCase()===nm.toLowerCase()))return err(`${nm} is already in the library. Pick another name.`);
    m.name=nm;S.mats.push(m);matCats();matSel=m.id;matQ='';closeDrawer();renderMaterials();updateSetBar();toast(`${nm} added. Press Save changes to keep it.`)};
  nameIn().focus();nameIn().select()}
/* Add, rename and delete categories. Deleting one moves its materials to another category first. */
function manageCats(){
  const draw=()=>{const cs=matCats(),cnt=c=>S.mats.filter(m=>m.cat===c).length;
    drawer(`<div class="dh"><div><h2>Material categories</h2><div class="sub">Edit a name to rename it everywhere. Deleting a category moves its materials into another one.</div></div><button class="btn ghost" id="d-close">Close</button></div>
      <div class="catlist">${cs.map((c,i)=>{const k=cnt(c);return `<div class="catrow"><input data-cren="${i}" value="${esc(c)}" aria-label="Category name"><span class="ccnt">${k} material${k===1?'':'s'}</span><button type="button" class="btn sm ghost danger" data-cdel="${i}">Delete</button></div>`}).join('')||'<div class="empty">No categories yet.</div>'}</div>
      <div class="catadd"><input id="cat-new" placeholder="New category name" aria-label="New category name"><button class="btn primary" id="cat-add">Add category</button></div>`);
    const d=$('#drawer-root .drawer');
    const add=()=>{const inp=$('#cat-new'),nm=inp.value.trim();if(!nm){inp.focus();return}
      if(cs.some(c=>c.toLowerCase()===nm.toLowerCase())){toast(`${nm} already exists.`);inp.select();return}
      S.cats.push(nm);save();renderMaterials();draw();toast(`Category ${nm} added.`);$('#cat-new').focus()};
    $('#cat-add').onclick=add;$('#cat-new').onkeydown=e=>{if(e.key==='Enter')add()};
    d.onkeydown=e=>{if(e.key==='Enter'&&e.target.dataset.cren!==undefined)e.target.blur()};
    d.onchange=e=>{const t=e.target;if(t.dataset.cren===undefined)return;const i=+t.dataset.cren,old=cs[i],nw=t.value.trim();
      if(!nw||nw===old){t.value=old;return}
      if(cs.some((c,j)=>j!==i&&c.toLowerCase()===nw.toLowerCase())){toast(`${nw} already exists.`);t.value=old;return}
      S.mats.forEach(m=>{if(m.cat===old)m.cat=nw});S.cats[i]=nw;save();renderMaterials();draw();toast(`Renamed to ${nw}.`)};
    d.onclick=e=>{const b=e.target.closest('button');if(!b)return;
      if(b.dataset.cdel!==undefined){const i=+b.dataset.cdel,c=cs[i],k=cnt(c);
        if(!k){S.cats.splice(i,1);save();renderMaterials();draw();toast(`Category ${c} deleted.`);return}
        const others=cs.filter(x=>x!==c);
        b.closest('.catrow').outerHTML=`<div class="catrow del"><span>Move the ${k} material${k===1?'':'s'} in <b>${esc(c)}</b> to</span><select id="cat-move">${(others.length?others:['Uncategorised']).map(x=>`<option>${esc(x)}</option>`).join('')}</select><button type="button" class="btn sm danger" data-cdo="${i}">Move and delete</button><button type="button" class="btn sm ghost" data-cno>Cancel</button></div>`;return}
      if(b.dataset.cdo!==undefined){const c=cs[+b.dataset.cdo],to=$('#cat-move').value;
        S.mats.forEach(m=>{if(m.cat===c)m.cat=to});S.cats=S.cats.filter(x=>x!==c);if(!S.cats.includes(to))S.cats.push(to);
        save();renderMaterials();draw();toast(`Category ${c} deleted. Its materials are now in ${to}.`);return}
      if(b.dataset.cno!==undefined)draw()}};
  draw()}

/* ---------- settings ---------- */
/* Settings home: the gist of each settings page, with anything missing called out, and a link to change it. */
function renderSettingsHome(){const st=S.set,b=st.biz,C=CTY(),mr=machineRate(),cats=matCats();
  const rows=S.mats.reduce((s,m)=>s+m.rows.length,0),haz=S.mats.filter(m=>m.hazard).length;
  const kv=(k,v,warn)=>`<div class="kv${warn?' miss':''}"><span>${k}</span><b>${v}</b></div>`;
  const miss=t=>`<span class="lwarn">${t}</span>`;
  const bizName=b.name&&b.name!=='Your business name'?esc(b.name):miss('Not set');
  const bank=b.bank||b.acct?esc([b.bank,b.bsb&&(st.bankCode||'')+' '+b.bsb,b.acct].filter(Boolean).join(' · ')):miss('Missing, needed on invoices');
  const recent=S.customers.slice(-3).reverse().map(c=>esc(c.company)).join(', ');
  const todo=[!(b.name&&b.name!=='Your business name')&&'business name',st.bizIdName&&!b.abn&&esc(st.bizIdName),!(b.bank||b.acct)&&'bank details',!(b.phone||b.email)&&'phone or email'].filter(Boolean);
  const card=(icon,title,v,tab,body)=>`<div class="panel scard"><div class="scard-h"><span class="scard-ic">${icon}</span><h2>${title}</h2><button class="btn sm" data-act="set-go" data-v="${v}" ${tab?`data-tab="${tab}"`:''}>Open →</button></div>${body}</div>`;
  main.innerHTML=`<div class="head"><div><h1>Settings</h1><div class="sub">The main settings at a glance. Open a section to change it; changes are used once you press Save changes.</div></div></div>
  ${todo.length?`<div class="notice">To finish setting up, add your ${todo.join(', ').replace(/, ([^,]*)$/,' and $1')} in My company. They print on every quote and invoice.</div>`:''}
  <div class="sgrid">
    ${card('🏢','My company','settings','company',
      kv('Business',bizName)+kv('Country',`${esc(C.name)} · ${esc(CUR())} · ${esc(TX()||'tax')} ${n(st.gst)}%`)+
      (st.bizIdName?kv(esc(st.bizIdName),b.abn?esc(b.abn):miss('Not set')):'')+kv('Contact',[b.phone,b.email].filter(Boolean).map(esc).join(' · ')||miss('Not set'))+kv('Bank',bank))}
    ${card('💲','Costing','settings','costing',
      kv('Laser hour costs',`${money(mr.total)} <em>sells at ${money(mr.total*(1+n(st.procMk)/100))} / h</em>`)+kv('Machine',esc(st.machine.name||'—'))+
      kv('Markups',`material ${n(st.matMk)}% · processing ${n(st.procMk)}%`)+kv('Minimum order',`${money(n(st.minCharge))} ex ${esc(TX())}`)+
      kv('Quotes and invoices',`valid ${n(st.quoteValid)} days · paid within ${n(st.payDays)} days`))}
    ${card('🧱','Material library','materials','',
      kv('Materials',`${S.mats.length} in ${cats.length} categories`)+kv('Thicknesses',rows)+(haz?kv('Safety warnings',`${haz} material${haz===1?'':'s'}`):'')+
      `<div class="chips">${cats.map(c=>`<span class="chip">${esc(c)}</span>`).join('')}</div>`)}
    ${card('👥','Customers','customers','',
      kv('Saved customers',S.customers.length)+(recent?kv('Latest',recent):'<div class="sub">Customers you add on a quote are saved here.</div>'))}
    <div class="panel scard"><div class="scard-h"><span class="scard-ic">🎨</span><h2>Appearance</h2></div>
      <div class="kv"><span>Background</span><div class="seg sm">${['light','dark'].map(t=>`<button type="button" data-act="set-theme" data-b="${t}" aria-pressed="${(st.theme||'light')===t}">${t==='light'?'White':'Dark'}</button>`).join('')}</div></div>
      <div class="sub">Changes straight away. Printed quotes and invoices stay white.</div></div>
    <div class="panel scard"><div class="scard-h"><span class="scard-ic">📏</span><h2>Units</h2></div>
      <div class="kv"><span>Sizes in</span><div class="seg sm">${[['mm','Millimetres (mm)'],['in','Inches (in)']].map(([u,t])=>`<button type="button" data-act="set-units" data-b="${u}" aria-pressed="${(st.units||'mm')===u}">${t}</button>`).join('')}</div></div>
      <div class="sub">Part sizes, thicknesses, sheet sizes and kerf, on screen and on quotes, invoices and job sheets. Laser speeds stay in mm/s.</div></div>
    <div class="panel scard"><div class="scard-h"><span class="scard-ic">📄</span><h2>Quote PDFs</h2></div>
      ${webHost?`<div class="kv"><span>Save to</span><b id="pdfdir">${esc(pdfDirPath||'Downloads')}</b></div>
      <div class="toolbar"><button class="btn sm" data-act="pdfdir-pick">Change folder…</button><button class="btn sm ghost" data-act="pdfdir-open">Open folder</button><button class="btn sm ghost" data-act="pdfdir-reset">Use Downloads</button></div>
      <div class="sub">Create PDF saves the quote here and opens it.</div>`
      :`<div class="sub">In the desktop app, Create PDF saves straight to a folder you choose here. In a browser it opens the print window, where you pick Save as PDF.</div>`}</div>
    <div class="panel scard"><div class="scard-h"><span class="scard-ic">📁</span><h2>Job folders</h2></div>
      ${FSH?`<div class="kv"><span>Jobs folder</span><b id="wfroot">${esc(wfRoot||(FSH==='fsa'?'Not chosen yet':'…'))}</b></div>
      <div class="toolbar"><button class="btn sm wf-pickbtn" data-act="wfroot-pick" title="Choose the jobs folder">${WFI} Choose folder…</button>${FSH==='desk'?'<button class="btn sm ghost" data-act="wfroot-open">Open folder</button><button class="btn sm ghost" data-act="wfroot-reset">Use Documents</button>':'<button class="btn sm ghost" data-act="wfroot-where">Set its location…</button><button class="btn sm ghost" data-act="wfroot-reset">Forget</button>'}</div>
      ${FSH==='fsa'?`<div class="kv"><span>Work folder</span><b id="wftop">${esc(wfTop||'Not chosen yet')}</b></div>
      <div class="toolbar"><button class="btn sm wf-pickbtn" data-act="wftop-pick" title="Choose the folder that holds all your customers' folders">${WFI} Choose folder…</button><button class="btn sm ghost" data-act="wftop-reset">Forget</button></div>
      <div class="sub">The top folder that holds all your customers' folders, such as D:\\Laserfold. A browser does not say which drive a folder is on, so you paste its location once, from File Explorer's address bar. After that, any job folder you pick inside it shows its full location, such as D:\\Laserfold\\GK Welding\\10mm ms hatband, on the job sheet. The desktop app always knows the full location.</div>
      <div class="sub">The browser may ask once per visit to let Ida Lume use the folder.</div>`:''}
      <div class="sub">Each quote gets a working folder in here, named after its number and customer, for its drawings, quote PDF, purchase order, payment receipts and other documents. Use any drive (C:, D:, a USB or network drive) or a cloud-synced folder such as OneDrive, Dropbox or Google Drive. Folders already made stay where they are.</div>`
      :`<div class="sub">In the desktop app each quote gets a working folder for its drawings and documents, on any drive or in a cloud-synced folder. This browser cannot open folders, so type a job's folder on the quote to print it on the job sheet, or use Chrome or Edge.</div>`}</div>
    <div class="panel scard"><div class="scard-h"><span class="scard-ic">🛟</span><h2>Backup &amp; restore</h2></div>
      <div class="kv"><span>Last backup</span><b id="bk-last">…</b></div>
      ${webHost?`<div class="kv"><span>Backup folder</span><b id="bkdir">…</b></div>
      <label class="f chk" style="margin:8px 0 4px"><input type="checkbox" id="bk-auto" ${bkInfo().auto?'checked':''}> Back up automatically each time Ida Lume closes (keeps the latest 20)</label>`:''}
      <div class="toolbar" style="margin-top:10px"><button type="button" class="btn primary sm" data-act="bk-now">Back up now</button><label class="btn sm">Restore from backup…<input type="file" id="bk-restore" accept=".json,application/json" hidden></label>
        ${webHost?'<button type="button" class="btn sm ghost" data-act="bkdir-pick">Change folder…</button><button type="button" class="btn sm ghost" data-act="bkdir-open">Open folder</button>':''}</div>
      <div class="sub">A backup holds every quote, job, invoice, customer, material and setting. Keep a copy off this computer too, for example on a USB drive or in OneDrive.</div></div>
  </div>`;
  refreshBk();$('#bk-restore').onchange=e=>{const f=e.target.files[0];if(f)restoreFrom(f)};
  const ba=$('#bk-auto');if(ba)ba.onchange=()=>{bkSet({auto:ba.checked});toast(ba.checked?'Ida Lume will back up each time it closes.':'Automatic backup turned off.')}}
const getPath=(o,p)=>p.split('.').reduce((a,k)=>a==null?a:a[k],o);
function setPath(o,p,v){const k=p.split('.');let a=o;for(let i=0;i<k.length-1;i++)a=a[k[i]];a[k[k.length-1]]=v}
function renderSettings(){const st=S.set,b=st.biz;
  const fld=(p,label,type)=>`<label class="f">${withCS(label).replace(/\bGST\b/g,esc(TX()))}<input ${type==='text'?'':'type="number" step="any"'} data-s="${p}" value="${esc(getPath(st,p))}"></label>`,C=CTY();
  const tab=S.setTab||'home';if(tab==='home'){renderSettingsHome();return}
  const company=tab==='company';
  main.innerHTML=company?`<div class="head"><div><h1>My company</h1><div class="sub">Your country, tax registration and business details. These are printed on every quote and invoice.</div></div></div>
  <div class="sgrid">
    <div class="panel span-all"><h2>Country &amp; registration</h2><div class="fields" style="grid-template-columns:1fr 1fr;margin-top:12px">
      <label class="f">Country<select id="country">${Object.entries(COUNTRIES).map(([k,c])=>`<option value="${k}" ${st.country===k?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
      <div class="f"><span>Currency</span><div class="mono" style="padding-top:8px">${esc(CUR())} · ${money(1234.5)}</div></div>
      <div class="cnote span4">${esc(C.note)}</div>
      ${st.bizIdName?fld('biz.abn',esc(st.bizIdName),'text'):''}${st.taxIdName?fld('biz.taxId',esc(st.taxIdName),'text'):''}
      <details class="span4" ${renderSettings.open?'open':''} ontoggle="renderSettings.open=this.open"><summary>Rename these numbers, or change the currency and tax</summary><div class="fields" style="grid-template-columns:1fr 1fr 1fr;margin-top:10px">
        ${fld('currency','Currency code (e.g. AUD, USD, EUR)','text')}${fld('taxName','Tax name (e.g. VAT, sales tax)','text')}${fld('gst','Tax rate, %')}
        ${fld('bizIdName','Business number name','text')}${fld('taxIdName','Tax number name','text')}${fld('bankCode','Bank code name (e.g. BSB, sort code)','text')}
        ${fld('lang','Number and date style (e.g. en-AU, de-DE)','text')}${fld('fyStart','Financial year starts (MM-DD, e.g. 07-01)','text')}</div></details>
      <div class="sub span4">Changing the country fills in its currency, tax rate and number names. You can still change any of them. These are starting points only and may be out of date: check the tax rate and rules with your accountant or tax office. You are responsible for the tax you charge and pay. <button type="button" class="linkbtn" data-act="licence">Read the licence &amp; tax disclaimer</button></div></div></div>
    <div class="panel"><h2>Business details (printed on quotes and invoices)</h2><div class="fields" style="grid-template-columns:1fr 1fr">
      ${[['biz.name','Business name'],['biz.phone','Phone'],['biz.email','Email'],['biz.web','Website'],['biz.bank','Bank'],...(st.bankCode?[['biz.bsb',esc(st.bankCode)]]:[]),['biz.acct','Account number']].map(([p,l])=>fld(p,l,'text')).join('')}
      <label class="f span4">Address<input data-s="biz.address" value="${esc(b.address)}"></label></div></div>
    <div class="panel"><h2>Logo (printed on documents)</h2><div class="sub" style="margin:4px 0 12px">Shown at the top of quotes, invoices, job sheets, packing slips and reports. PNG, JPG, SVG or WebP; a wide logo on a white or clear background works best.</div>
      <div class="logobox">${b.logo?`<img src="${b.logo}" alt="Your logo">`:'<span>No logo yet</span>'}</div>
      <div class="toolbar" style="margin-top:12px"><label class="btn">${b.logo?'Replace logo…':'Upload logo…'}<input type="file" id="logo-in" accept="image/png,image/jpeg,image/svg+xml,image/webp" hidden></label>${b.logo?'<button type="button" class="btn ghost danger" data-act="logo-del">Remove logo</button>':''}</div></div>
  </div>`:`<div class="head"><div><h1>Costing</h1><div class="sub">Work out what an hour on the laser really costs, then set your markups. Every quote uses these numbers, and each quote can still change its own markups.</div></div></div>
  <div class="sgrid">
    <div class="panel"><h2>${RATE_FIELDS[0][0]}</h2>
      <div class="seg" style="margin:12px 0"><button type="button" data-act="mr-mode" data-b="calc" aria-pressed="${st.machine.mode!=='own'}">Work it out for me</button><button type="button" data-act="mr-mode" data-b="own" aria-pressed="${st.machine.mode==='own'}">Enter my own hourly rate</button></div>
      ${st.machine.mode==='own'?`<div class="fields" style="grid-template-columns:1fr 1fr">${fld('machine.name','Machine','text')}${fld('machine.ownRate','Machine cost, $ per laser hour')}
        <label class="f chk span4"><input type="checkbox" data-s="machine.ownInclOp" ${st.machine.ownInclOp?'checked':''}> My rate already includes the operator’s wages</label></div>
        <div class="sub" style="margin-top:8px">Use the rate your accountant gave you, or what an hour on the laser costs you to run. This is your cost; your processing markup is added on top when quoting.</div>`
      :`<div class="fields" style="grid-template-columns:1fr 1fr">${RATE_FIELDS[0][1].map(f=>fld(...f)).join('')}</div>`}
      <div class="mrbox" id="mrbox" style="margin-top:12px"></div></div>
    <div class="panel"><h2>${RATE_FIELDS[1][0]}</h2><div class="fields" style="grid-template-columns:1fr 1fr">${RATE_FIELDS[1][1].map(f=>fld(...f)).join('')}</div></div>
    <div class="panel"><h2>Quantity breaks</h2><div class="sub" style="margin:4px 0 10px">Discount on a line when its quantity falls in the range.</div>
      <table><thead><tr><th>From qty</th><th>To qty</th><th>Discount %</th><th></th></tr></thead><tbody>
      ${st.discounts.map((d,i)=>`<tr>${[0,1,2].map(j=>`<td><input type="number" step="any" min="0" data-d="${i},${j}" value="${esc(d[j])}"></td>`).join('')}<td><button class="btn sm ghost danger" data-act="disc-del" data-i="${i}">✕</button></td></tr>`).join('')}
      </tbody></table><div style="margin-top:8px"><button class="btn sm" data-act="disc-add">+ Break</button></div></div>
    <div class="panel"><h2>Documents</h2><div class="fields" style="grid-template-columns:1fr 1fr 1fr">
      ${fld('user','Your name or initials (Created by on quotes)','text')}${fld('nextQuote','Next quote no','text')}${fld('nextJob','Next job no','text')}${fld('nextInv','Next invoice no','text')}${fld('quoteValid','Quote valid, days')}${fld('payDays','Invoice terms, days')}${fld('leadDays','Job lead time, days')}
      <label class="f span4">Default notes on quotes<textarea rows="2" data-s="notes">${esc(st.notes)}</textarea></label>
      <label class="f span4">Terms (use {valid}, {min}, {bank})<textarea rows="5" data-s="terms">${esc(st.terms)}</textarea></label></div></div>
    <div class="panel"><h2>Your data</h2><div class="sub" style="margin:4px 0 12px">Everything is saved in this browser on this computer. Export a backup now and then, or to move to another computer.</div>
      <div class="toolbar"><button class="btn" data-act="xlsx">Export report to Excel</button><button class="btn" data-act="export">Export backup</button><label class="btn">Import backup<input type="file" id="imp" accept=".json" hidden></label><button class="btn" data-act="sample-add">Add sample data</button><button class="btn ghost" data-act="sample-del">Remove sample data</button><button class="btn danger" data-act="reset-mats">Reset material library</button><button class="btn danger" data-act="reset-all">Erase everything</button></div></div>
  </div>`;
  renderMR();
  if(company){$('#country').onchange=e=>setCountry(e.target.value);$('#logo-in').onchange=e=>{const f=e.target.files[0];if(f)setLogo(f)};return}
  $('#imp').onchange=e=>{const f=e.target.files[0];if(f)restoreFrom(f)}}
/* ---------- backup and restore ----------
 * A backup is the whole saved data as one JSON file. The desktop app writes it into the backup folder
 * (and, if switched on, once more each time the window closes); a browser downloads it.
 * When the last backup was made, and the automatic setting, are kept apart from settings so they never need Save. */
const BK_KEY='co2cultist.backup';
function bkInfo(){try{return JSON.parse(localStorage.getItem(BK_KEY)||'{}')||{}}catch(e){return {}}}
function bkSet(o){try{localStorage.setItem(BK_KEY,JSON.stringify({...bkInfo(),...o}))}catch(e){}}
const backupJSON=()=>JSON.stringify(persisted(),null,1);
let bkDirPath='';
function backupNow(){const json=backupJSON();
  if(webHost){webHost.postMessage('backup|'+json);return}
  const blob=new Blob([json],{type:'application/json'}),u=URL.createObjectURL(blob),el=document.createElement('a');el.href=u;el.download='lumen-quote-backup-'+today()+'.json';
  document.body.appendChild(el);el.click();el.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);bkSet({last:new Date().toISOString()});refreshBk()}
function autoBackupPost(){if(!webHost||!bkInfo().auto)return false;webHost.postMessage('autobackup|'+backupJSON());bkSet({last:new Date().toISOString()});return true}
function restoreFrom(f){f.text().then(t=>{let d;try{d=JSON.parse(t);if(!d.set||!d.mats)throw 0}catch(err){toast('That file is not a Ida Lume backup.');return}
  const cnt=k=>(d[k]||[]).length;
  if(!confirm(`Restore this backup?\n\n${f.name}\n${cnt('quotes')} quotes, ${cnt('jobs')} jobs, ${cnt('invoices')} invoices, ${cnt('customers')} customers.\n\nEverything now in Ida Lume is replaced by it. Back up first if you might need what is here now.`))return;
  SAVED=null;S={set:mergeSet(d.set),mats:d.mats,cats:d.cats||null,customers:d.customers||custsFromQuotes(d.quotes||[]),quotes:d.quotes||[],jobs:d.jobs||[],invoices:d.invoices||[],tasks:d.tasks||[],draft:d.draft||null,view:'settings'};
  save();applyTheme();settingsStart();toast('Backup loaded. Wait for the cloud save confirmation.');render();updateSetBar()})}
function refreshBk(){const el=$('#bk-last');if(el){const l=bkInfo().last;el.textContent=l?fmtDate(ymd(new Date(l)))+', '+new Date(l).toLocaleTimeString(LOC(),{hour:'2-digit',minute:'2-digit'}):'Never'}
  const dir=$('#bkdir');if(dir)dir.textContent=bkDirPath||'Documents\\Lumen Quote Backups'}
/* The logo is kept with the settings as a small PNG (at most 800 × 300 px), so it never crowds the app's storage.
 * SVG is drawn onto the canvas too, which also drops any script inside it. Like other company details it needs Save changes. */
function setLogo(f){if(!/^image\/(png|jpeg|svg\+xml|webp)$/.test(f.type)){toast('Choose a PNG, JPG, SVG or WebP image.');return}
  const url=URL.createObjectURL(f),img=new Image();
  img.onload=()=>{const w=img.naturalWidth||800,h=img.naturalHeight||300,k=Math.min(1,800/w,300/h),c=document.createElement('canvas');
    c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));c.getContext('2d').drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);
    S.set.biz.logo=c.toDataURL('image/png');save();renderSettings();updateSetBar();toast('Logo added. Press Save changes to keep it.')};
  img.onerror=()=>{URL.revokeObjectURL(url);toast('That image could not be read.')};img.src=url}
/* Fill in everything that follows from the country. Old currency and tax words in the terms are swapped for the new ones. */
function setCountry(k){const st=S.set,C=COUNTRIES[k]||COUNTRIES.XX,oldCur=st.currency,oldTax=st.taxName;st.country=k;
  if(C.currency)st.currency=C.currency;if(C.lang)st.lang=C.lang;if(k!=='XX')st.fyStart=C.fy;if(C.taxName)st.taxName=C.taxName;if(C.rate!=null)st.gst=C.rate;
  if(k!=='XX'){st.bizIdName=C.bizIdName;st.taxIdName=C.taxIdName;st.bankCode=C.bankCode}
  const sw=(s,a,b)=>a&&b&&a!==b?s.replace(new RegExp('\\b'+a.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\b','g'),b):s;
  st.terms=sw(sw(String(st.terms||''),oldCur,st.currency),oldTax,st.taxName);
  document.documentElement.lang=st.lang||'en';save();renderSettings();updateCounts();toast(`Set up for ${C.name}: ${CUR()}, ${esc(TX())} ${n(st.gst)}%.`)}
function renderMR(){const box=$('#mrbox');if(!box)return;const mr=machineRate(),pm=1+n(S.set.procMk)/100;
  box.innerHTML=(mr.own?'':mr.parts.map(p=>`<div><span>${p[0]}</span><b>${money(p[1])} / h</b></div>`).join(''))+`<div class="big"><span>Machine${mr.own?' (your rate)':''}</span><b>${money(mr.machine)} / h</b></div>`+
    (mr.own&&S.set.machine.ownInclOp?'<div><span>Operator</span><b>included in your rate</b></div>':`<div><span>Operator (${n(S.set.attend)}% of ${money(n(S.set.operatorHr))})</span><b>${money(mr.operator)} / h</b></div>`)+`
    <div class="big"><span>Cost of one laser hour</span><b>${money(mr.total)}</b></div><div><span>Charged at ${n(S.set.procMk)}% processing markup</span><b>${money(mr.total*pm)} / h</b></div>`;updateCounts()}

/* ================= printed documents ================= */
function terms(){const st=S.set,b=st.biz;return String(st.terms||'').replace(/\{cur\}/g,CUR()).replace(/\{tax\}/g,TX()).replace(/\{valid\}/g,st.quoteValid).replace(/\{min\}/g,money(n(st.minCharge))).replace(/\{bank\}/g,[b.bank,b.bsb&&(S.set.bankCode||'')+' '+b.bsb,b.acct&&'Acc '+b.acct].filter(Boolean).join(', ')||'details on request')}
function docHead(title,meta){const b=S.set.biz;
  return `<div class="dtop"><div class="dbiz">${b.logo&&/^data:image\/png;base64,/.test(b.logo)?`<img class="dlogo" src="${b.logo}" alt="">`:''}<b>${esc(b.name)}</b>${b.abn?`<div>${esc(S.set.bizIdName)} ${esc(b.abn)}</div>`:''}${b.taxId?`<div>${esc(S.set.taxIdName)} ${esc(b.taxId)}</div>`:''}${b.address?`<div>${esc(b.address)}</div>`:''}<div>${[b.phone,b.email,b.web].filter(Boolean).map(esc).join(' · ')}</div></div>
    <div class="dtitle"><h1>${title}</h1><div class="dmeta">${meta.filter(m=>m[1]).map(m=>`<span>${m[0]}</span><b>${esc(m[1])}</b>`).join('')}</div></div></div>`}
function custBlock(c,label){return `<div><h4>${label}</h4><b>${esc(c.company||'Cash sale')}</b>${c.contact?`<div>${esc(c.contact)}</div>`:''}${c.addr?`<div>${esc(c.addr)}</div>`:''}${c.taxId?`<div>${esc(S.set.bizIdName||S.set.taxIdName||'Tax no.')} ${esc(c.taxId)}</div>`:''}${[c.phone,c.email].filter(Boolean).map(esc).join(' · ')?`<div>${[c.phone,c.email].filter(Boolean).map(esc).join(' · ')}</div>`:''}</div>`}
function itemsTable(d){const gst=n(S.set.gst);
  return `<table><thead><tr><th>Description</th><th class="num">Qty</th><th class="num">Unit ex ${esc(TX())}</th><th class="num">Amount</th></tr></thead><tbody>${d.items.map(i=>`<tr><td>${esc(i.desc)}${i.sub?`<small>${esc(i.sub)}</small>`:''}</td><td class="num">${esc(i.qty)}${i.unitName&&i.unitName!=='ea'?' '+esc(i.unitName):''}</td><td class="num">${money(i.unit)}</td><td class="num">${money(i.amount)}</td></tr>`).join('')}</tbody></table>
  <div class="dsum">${d.sums.map(s=>`<div><span>${esc(s[0])}</span><span>${money(s[1])}</span></div>`).join('')}<div><span><b>Total ex ${esc(TX())}</b></span><b>${money(d.net)}</b></div><div><span>${esc(TX())} ${gst}%</span><span>${money(d.gst)}</span></div><div class="tot"><span>Total inc ${esc(TX())}</span><span>${money(d.total)}</span></div></div>`}
/* Footer at the foot of the page: who the document is from, and how to reach them. */
function docFoot(){const b=S.set.biz;
  return `<div class="dgap"></div><div class="dfooter"><div>${esc(b.name)}${b.abn?` · ${esc(S.set.bizIdName)} ${esc(b.abn)}`:''}</div><div>${[b.phone,b.email,b.web].filter(Boolean).map(esc).join(' · ')||'Thank you for your business'}</div></div>`}
function documentSettings(){const {biz,gst,currency,lang,bizIdName,taxIdName,taxName,bankCode,terms,quoteValid,minCharge}=S.set;return structuredClone({biz,gst,currency,lang,bizIdName,taxIdName,taxName,bankCode,terms,quoteValid,minCharge})}
function withDocumentSettings(settings,render){if(!settings)return render();const current=S.set;S.set={...current,...settings};try{return render()}finally{S.set=current}}
function quoteDoc(q){return withDocumentSettings(q.status==='Draft'?null:q.issue?.settings,()=>renderQuoteDocument(q))}
function renderQuoteDocument(q){const d=docRows(q),valid=fmtDate(addDays(q.date||today(),q.valid));
  return `<div class="doc">${docHead('QUOTATION',[['Quote no',q.no||'Draft'],['Date',fmtDate(q.date)],['Valid until',valid],['Your ref',q.ref]])}
    <div class="dto">${custBlock(q,'Prepared for')}<div class="dbig"><h4>Quote total inc ${esc(TX())}</h4><b>${money(d.total)}</b><small>Valid until ${valid}</small></div></div>
    ${itemsTable(d)}${q.notes?`<div class="dnotes">${esc(q.notes)}</div>`:''}<div class="dterms"><h4>Terms</h4>${esc(terms())}</div>${docFoot()}</div>`}
function invoiceDoc(i){return withDocumentSettings(i.documentSettings,()=>renderInvoiceDocument(i))}
function renderInvoiceDocument(i){const b=S.set.biz;
  return `<div class="doc">${docHead(n(S.set.gst)>0?'TAX INVOICE':'INVOICE',[['Invoice no',i.no],['Date',fmtDate(i.date)],['Due',fmtDate(i.due)],['Quote',i.quoteNo],['Job',i.jobNo],['Your ref',i.cust.ref]])}
    <div class="dto">${custBlock(i.cust,'Bill to')}${i.paid?`<div class="dbig paid"><h4>Paid</h4><b>${money(i.total)}</b><small>${i.paidDate?'Received '+fmtDate(i.paidDate)+' · ':''}thank you</small></div>`
      :`<div class="dbig"><h4>Amount due</h4><b>${money(i.total)}</b><small>Due by ${fmtDate(i.due)}</small></div>`}</div>
    ${itemsTable(i)}${i.notes?`<div class="dnotes">${esc(i.notes)}</div>`:''}
    <div class="dpay"><h4>How to pay</h4><div>${[b.bank&&'Bank: '+esc(b.bank),b.bsb&&esc(S.set.bankCode||'Bank code')+': '+esc(b.bsb),b.acct&&'Account: '+esc(b.acct)].filter(Boolean).join(' · ')||'Bank details: add them in Settings › My company.'}</div><div>Please use <b>${esc(i.no)}</b> as the payment reference. Due by ${fmtDate(i.due)}.</div></div>
    ${docFoot()}</div>`}
/* Sample data for trying the app: 5 made-up customers, 20 quotes still open or lost, and 20 more accepted into jobs
 * (the older jobs delivered and invoiced, some paid), spread over the last six weeks. Every record carries sample:true
 * so Remove sample data takes out exactly these. The same set is made each time (seeded random). */
const SAMPLE_CUSTS=[
  ['Brightline Signage','Priya Nair','07 3000 1101','priya@brightline.example','14 Bay Rd, Wynnum QLD 4178'],
  ['Harbour Lane Café','Tom Becker','07 3000 1102','tom@harbourlane.example','2/88 Esplanade, Manly QLD 4179'],
  ['Oakridge Primary School','Helen Ward','07 3000 1103','office@oakridge.example','5 School St, Oakridge QLD 4120'],
  ['Nova Events & Weddings','Lily Tran','0400 000 104','lily@novaevents.example','31 Market Lane, Fortitude Valley QLD 4006'],
  ['Redgum Joinery','Sam O’Connell','07 3000 1105','sam@redgum.example','Unit 4, 19 Trade Pl, Yatala QLD 4207']];
const SAMPLE_ITEMS=[['Shop sign letters','acrylic',6,600,300,1,18,0],['Menu boards','birch',3,420,300,6,4,3],['Table numbers','acrylic-col',3,100,100,20,1.5,.5],
  ['Wedding place names','birch',3,90,40,80,.4,.3],['Name badges','laminate',1.5,75,25,30,.3,.4],['Engraved coasters','bamboo',3,95,95,24,.5,1],
  ['Cabinet door inlays','mdf',6,400,250,4,6,0],['Classroom labels','acrylic',3,150,50,40,.5,.3],['Display stand','acrylic',5,250,180,3,5,0],['Gift boxes','mdf',3,300,200,10,4,1]];
function addSampleData(){if(S.quotes.some(q=>q.sample)){toast('Sample data is already loaded.');return}
  let seed=20261103;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,pick=a=>a[Math.floor(rnd()*a.length)];
  const cs=SAMPLE_CUSTS.map(([company,contact,phone,email,street])=>blankCust({company,contact,phone,email,street,sample:true}));S.customers.push(...cs);
  const days=Array.from({length:40},()=>1+Math.floor(rnd()*42)).sort((a,b)=>b-a);
  days.forEach((back,k)=>{const c=cs[k%5],date=addDays(today(),-back),st=S.set;
    const lines=Array.from({length:rnd()<.35?2:1},()=>{const [desc,mat,t,L,W,qty,cut,eng]=pick(SAMPLE_ITEMS),m=matById(mat)||S.mats[0],
      r=m.rows.length?m.rows.reduce((b,x)=>Math.abs(n(x.t)-t)<Math.abs(n(b.t)-t)?x:b):{t:0};
      return {...blankLine(),desc,mat:m.id,t:r.t,qty:Math.max(1,Math.round(qty*(.6+rnd()*.8))),sz:'manual',L,W,cutMin:cut,engMin:eng}});
    const q={id:uid(),no:takeNo('nextQuote'),status:'Pending',date,valid:st.quoteValid,custId:c.id,company:c.company,contact:c.contact,email:c.email,phone:c.phone,addr:c.street,ref:rnd()<.5?'PO-'+(4000+k*7):'',
      notes:st.notes,matMk:st.matMk,procMk:st.procMk,manDisc:0,rush:rnd()<.15,delivery:rnd()<.3?25:0,lines,createdBy:userTag(),sample:true};
    const cc=quoteCalc(q);Object.assign(q,{saved:new Date(date+'T10:00').toISOString(),net:cc.net,total:cc.total,cost:cc.cost,margin:cc.margin});S.quotes.unshift(q);
    if(k%2){q.status=back>18&&rnd()<.6?'Lost':'Pending';return}
    const j=makeJob(q).job,made=addDays(date,1+Math.floor(rnd()*2)),jd=made>today()?today():made;
    Object.assign(j,{created:jd,due:addDays(jd,st.leadDays),sample:true,status:back>20?'Delivered':back>12?'Finished':back>5?'Cutting':'Queued'});
    if(['Delivered','Finished'].includes(j.status))j.lines.forEach(l=>l.done=true);
    if(j.status==='Delivered'){const inv=makeInvoice(q,j.no),idt=addDays(j.due,1);
      Object.assign(inv,{date:idt,due:addDays(idt,st.payDays),sample:true});if(back>30){inv.paid=true;inv.paidDate=addDays(idt,5+Math.floor(rnd()*8))}}});
  if(SAVED){const s=JSON.parse(SAVED.set);['nextQuote','nextJob','nextInv'].forEach(k=>s[k]=S.set[k]);SAVED.set=JSON.stringify(s)}
  save();updateCounts();toast('Sample data added: 5 customers, 40 quotes (20 became jobs) and their invoices.')}
function removeSampleData(){if(!confirm('Remove the sample customers, quotes, jobs and invoices? Your own records stay.'))return;
  ['customers','quotes','jobs','invoices'].forEach(k=>S[k]=S[k].filter(x=>!x.sample));save();updateCounts();toast('Sample data removed.')}
/* Sales report for the period picked under Sales performance: totals, then by customer, quotes, jobs and invoices. */
function reportDoc(pr){const isWon=q=>['Accepted','Invoiced'].includes(q.status),sum=(a,k)=>a.reduce((s,x)=>s+n(x[k]),0);
  const qs=S.quotes.filter(q=>q.status!=='Draft'&&inPer(q.date,pr)).sort((a,b)=>String(a.date).localeCompare(b.date)||String(a.no).localeCompare(b.no));
  const js=S.jobs.filter(j=>inPer(j.created,pr)).sort((a,b)=>String(a.created).localeCompare(b.created)),iv=S.invoices.filter(i=>inPer(i.date,pr));
  const won=qs.filter(isWon),lost=qs.filter(q=>q.status==='Lost'),paid=iv.filter(i=>i.paid),T=esc(TX());
  const kp=(l,v,s)=>`<div><h4>${l}</h4><b>${v}</b><small>${s}</small></div>`;
  const custs=[...new Set([...qs.map(q=>q.company||'Cash sale'),...iv.map(i=>i.cust.company)])].sort();
  const byC=custs.map(c=>{const cq=qs.filter(q=>(q.company||'Cash sale')===c),ci=iv.filter(i=>i.cust.company===c);
    return `<tr><td>${esc(c)}</td><td class="num">${cq.length}</td><td class="num">${money(sum(cq,'net'))}</td><td class="num">${money(sum(cq.filter(isWon),'net'))}</td><td class="num">${js.filter(j=>j.customer===c).length}</td><td class="num">${money(sum(ci,'total'))}</td></tr>`}).join('');
  const none=c=>`<tr><td colspan="${c}" style="color:#5d6b7e">None in this period.</td></tr>`;
  return `<div class="doc">${docHead('SALES REPORT',[['Period',fmtDate(pr.from)+' – '+fmtDate(pr.to)],['Made',fmtDate(today())]])}
  <div class="dkp">${kp('Quoted',money(sum(qs,'net')),`${qs.length} quote${qs.length===1?'':'s'} ex ${T}`)}${kp('Won',money(sum(won,'net')),`${won.length} accepted · ${won.length+lost.length?pc(won.length/(won.length+lost.length)*100):'–'} win rate`)}
    ${kp('Average margin',qs.length?pc(sum(qs,'margin')/qs.length):'–','target '+pc(n(S.set.minMargin)))}${kp('Invoiced',money(sum(iv,'total')),`${iv.length} invoice${iv.length===1?'':'s'} inc ${T} · ${money(sum(paid,'total'))} paid`)}
    ${kp('Jobs',js.length,`${fmtMin(sum(js,'laserMin'))} laser time`)}${kp('Waiting on customer',money(sum(qs.filter(q=>q.status==='Pending'||q.status==='Modified'),'net')),qs.filter(q=>q.status==='Pending'||q.status==='Modified').length+' pending')}</div>
  <h4 class="dsec">By customer</h4><table><thead><tr><th>Customer</th><th class="num">Quotes</th><th class="num">Quoted ex ${T}</th><th class="num">Won ex ${T}</th><th class="num">Jobs</th><th class="num">Invoiced inc ${T}</th></tr></thead><tbody>${byC||none(6)}</tbody></table>
  <h4 class="dsec">Quotes</h4><table><thead><tr><th>Date</th><th>Quote</th><th>Customer</th><th>Status</th><th class="num">Margin</th><th class="num">Amount ex ${T}</th></tr></thead><tbody>
  ${qs.map(q=>`<tr><td>${fmtDate(q.date)}</td><td>${esc(q.no)}</td><td>${esc(q.company||'Cash sale')}</td><td>${esc(q.status)}</td><td class="num">${pc(n(q.margin))}</td><td class="num">${money(q.net)}</td></tr>`).join('')||none(6)}</tbody></table>
  <h4 class="dsec">Jobs</h4><table><thead><tr><th>Created</th><th>Job</th><th>Quote</th><th>Customer</th><th>Status</th><th class="num">Laser time</th></tr></thead><tbody>
  ${js.map(j=>`<tr><td>${fmtDate(j.created)}</td><td>${esc(j.no)}</td><td>${esc(j.quoteNo)}</td><td>${esc(j.customer)}</td><td>${esc(j.status)}</td><td class="num">${fmtMin(j.laserMin)}</td></tr>`).join('')||none(6)}</tbody></table>
  ${docFoot()}</div>`}
/* Packing slip: goes in the box with the parts. No prices; the customer signs the receipt section on delivery. */
function packDoc(j){const q=S.quotes.find(x=>x.id===j.quoteId)||{},qty=j.lines.reduce((s,l)=>s+n(l.qty),0);
  return `<div class="doc">${docHead('PACKING SLIP',[['Job no',j.no],['Date',fmtDate(today())],['Quote',j.quoteNo],['Your ref',j.ref]])}
  <div class="dto">${custBlock({company:j.customer,contact:j.contact,phone:j.phone,addr:q.addr,email:q.email},'Deliver to')}<div class="dbig"><h4>Items in this delivery</h4><b>${qty}</b><small>${j.lines.length} line${j.lines.length===1?'':'s'}</small></div></div>
  <table><thead><tr><th style="width:28px">✓</th><th>Item</th><th>Material</th><th class="num">Qty ordered</th><th class="num">Qty supplied</th></tr></thead><tbody>
  ${j.lines.map(l=>`<tr><td><span class="box"></span></td><td>${esc(l.desc)}<small>${esc(l.size)}${l.extra?' · '+esc(l.extra):''}</small></td><td>${esc(l.mat)}${l.t!==''?' '+fmtL(l.t):''}</td><td class="num">${esc(l.qty)}</td><td class="num">${esc(l.qty)}</td></tr>`).join('')}
  </tbody></table>${j.notes?`<div class="dnotes"><b>Notes:</b> ${esc(j.notes)}</div>`:''}
  <div class="dsign"><h4>Delivery receipt</h4><div>Received the goods listed above in good order and condition.</div>
    <div class="sl"><div>Name</div><div>Signature</div><div>Date</div></div></div>${docFoot()}</div>`}
/* The sheet shows the folder set when the quote was made, as saved: printing never asks for it or changes it. */
async function printJobSheet(j){if(FSH==='fsa'&&j.folder&&!isFullPath(j.folder))await fsCall('upgrade');printDoc(jobDoc(j),'Job sheet '+j.no)}
function jobDoc(j){return `<div class="doc">${docHead('JOB SHEET',[['Job no',j.no],['Quote',j.quoteNo],['Created',fmtDate(j.created)],['Due',fmtDate(j.due)],['Status',j.status]])}
  <div class="dto">${custBlock({company:j.customer,contact:j.contact,phone:j.phone},'Customer')}<div style="text-align:right"><h4>Laser time</h4><b style="font-size:16px">${fmtMin(j.laserMin)}</b>${j.ref?`<div>Ref ${esc(j.ref)}</div>`:''}</div></div>
  <div class="dfolder"><h4>Job folder · drawings &amp; documents</h4>${wfRecs('job:'+j.id).folder?`<span>${esc(wfRecs('job:'+j.id).folder)}</span>`:'<span class="none"></span>'}</div>
  <table><thead><tr><th>✓</th><th>Line</th><th>Material</th><th class="num">Qty</th><th>Laser settings</th><th class="num">Time</th></tr></thead><tbody>
  ${j.lines.map(l=>`<tr><td><span class="box"></span></td><td>${esc(l.desc)}<small>${esc(l.size)}${l.extra?' · '+esc(l.extra):''}</small></td><td>${esc(l.mat)}${l.t!==''?' '+fmtL(l.t):''}</td><td class="num">${esc(l.qty)}</td><td style="font-family:'IBM Plex Mono',monospace;font-size:10.5px">${esc(l.lb)||'–'}</td><td class="num">${fmtMin(l.laserMin)}${l.per&&l.qty>1?`<small>${fmtMin(l.cutMin+l.engMin)} each</small>`:''}</td></tr>`).join('')}
  </tbody></table>${j.notes?`<div class="dnotes"><b>Notes:</b> ${esc(j.notes)}</div>`:''}
  <div class="dnotes">Cut by: ______________________ &nbsp;&nbsp; Checked by: ______________________ &nbsp;&nbsp; Date: ____________</div>${docFoot()}</div>`}
/* Print preview: documents open in Ida Lume's own preview first, with Back, Save as PDF and Print… in one bar,
 * so nobody reaches for the window's close button to leave the print screen. Print… opens the small Windows
 * print dialog (in the desktop app) or the browser's print window. pv.done marks it printed or saved. */
const pv={open:false,done:false};
function printDoc(html,name){name=String(name||'Document').replace(/[\\/:*?"<>|]+/g,' ').trim();
  pv.open=true;pv.done=false;$('#print-root').innerHTML=html;
  $('#preview-root').innerHTML=`<div class="pv" role="dialog" aria-modal="true" aria-label="Print preview">
    <div class="pv-bar"><button type="button" class="btn" id="pv-back">← Back</button>
      <div class="pv-t"><b>Print preview</b><span>${esc(name)}</span></div><span style="flex:1"></span>
      <button type="button" class="btn" id="pv-pdf">Save as PDF</button><button type="button" class="btn primary" id="pv-print">Print…</button></div>
    <div class="pv-body"><div class="pv-page">${html}</div></div></div>`;
  $('#pv-back').onclick=closePreview;$('#pv-back').focus();
  $('#pv-print').onclick=()=>{pv.done=true;if(webHost)webHost.postMessage('print');else window.print()};
  $('#pv-pdf').onclick=()=>{if(!webHost){pv.done=true;const old=document.title;document.title=name;window.print();document.title=old;return}
    pdfDone=(ok,path)=>{pdfDone=null;if(ok){pv.done=true;toast(`PDF saved to ${path}.`)}};webHost.postMessage('pdf|'+name+'.pdf')}}
function closePreview(){pv.open=false;$('#preview-root').innerHTML='';$('#print-root').innerHTML=''}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&pv.open){e.stopImmediatePropagation();closePreview()}},true);
/* Asked by the desktop app when its window is closed: what, if anything, would be lost. */
function closeState(){return pendingJob?'job':settingsDirty()?'settings':pv.open&&!pv.done?'preview':''}
/* Create PDF: the quote is kept as it is until the PDF is made, then it is marked complete
 * (moves from Drafts to finish to the Quote register). The desktop app writes the PDF itself;
 * a browser opens its print window, where the person picks Save as PDF. */
const webHost=window.chrome&&window.chrome.webview;
let pdfDone=null;
function createPdf(){const q=S.draft;if(!q||!q.lines.length){toast('Add a line first.');return}
  if(!window.lumenCloud.canPublish()){toast('Reconnect to issue this quote as a PDF.');return}
  const r=saveQuote(true,q.status==='Draft'||!q.status);if(!r)return;
  const name=('Quote '+r.no+(r.company&&!isCash(r.company)?' - '+r.company:'')).replace(/[\\/:*?"<>|]+/g,' ').trim()+'.pdf';
  const finish=(ok,path)=>{pdfDone=null;$('#print-root').innerHTML='';if(!ok)return;
    if(S.draft.status==='Draft')S.draft.status='Pending';const rec=saveQuote(true);renderQuote();
    toast(path?`PDF saved to ${path}. Quote ${rec.no} is complete and in the Quote register.`:`PDF created. Quote ${rec.no} is complete and in the Quote register.`)};
  $('#print-root').innerHTML=quoteDoc(r);renderQuote();
  if(webHost){pdfDone=finish;webHost.postMessage('pdf|'+name);return}
  const old=document.title;document.title=name.replace(/\.pdf$/,'');window.print();document.title=old;
  finish(confirm(`Did you save the PDF of quote ${r.no}?\n\nOK marks the quote complete. Cancel leaves it as it is.`))}
/* The desktop app saves PDFs straight into one folder (Downloads unless changed in Settings) and keeps that choice itself. */
let pdfDirPath='';
if(webHost){webHost.addEventListener('message',e=>{if(e.data&&typeof e.data==='object')return;
  const m=String(e.data||'');
  if(m.startsWith('pdfdir|')){pdfDirPath=m.slice(7);const el=$('#pdfdir');if(el)el.textContent=pdfDirPath}
  else if(m.startsWith('bkdir|')){bkDirPath=m.slice(6);refreshBk()}
  else if(m.startsWith('backup-done|')){bkSet({last:new Date().toISOString()});refreshBk();toast('Backup saved to '+m.slice(12))}
  else if(m.startsWith('backup-error|'))toast('The backup could not be saved: '+m.slice(13));
  else if(pdfDone&&m.startsWith('pdf-done'))pdfDone(true,m.slice(9));
  else if(pdfDone&&m==='pdf-cancel')pdfDone(false);
  else if(m.startsWith('pdf-error|')){if(pdfDone)pdfDone(false);toast('The PDF could not be saved: '+m.slice(10))}});
  webHost.postMessage('pdfdir?');webHost.postMessage('bkdir?')}
window.addEventListener('afterprint',()=>{if(!pv.open&&!pdfDone)$('#print-root').innerHTML=''});

/* ================= job folders =================
 * Each job has one working folder for its drawings, quote PDF, purchase order, payment receipts and other documents.
 * The quote, its job and its invoices share it (each keeps the path as .folder). It is made inside the jobs folder
 * from Settings, named after the quote number and customer; clicking the folder icon picks any other folder.
 * FSH says what can reach folders: 'desk' is the desktop app (Windows folder and file windows, full paths);
 * 'fsa' is Chrome or Edge, which can open, read and write folders the person picks (the browser shows only the
 * folder's name, not its drive; the folders are remembered in IndexedDB); '' is any other browser, where the
 * folder can only be typed in so it still prints on the job sheet. */
const FSH=window.showDirectoryPicker&&window.showOpenFilePicker&&window.indexedDB?'fsa':'';
let wfRoot='',wfTop='';
const WFI='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" width="15" height="15" aria-hidden="true"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6h4l2 2h9A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>';
const WF_CATS=[['Purchase orders','Purchase order (PO)'],['Payments','Payment / remittance'],['Customer files','Customer files & artwork'],['Correspondence','Emails & letters'],['','Other (job folder itself)']];
const BSL=String.fromCharCode(92);
function fsCall(op,args){args=args||{};
  if(FSH==='fsa')return fsaCall(op,args).catch(e=>e&&e.name==='AbortError'?{ok:true,cancel:true}:{ok:false,error:e&&e.message||String(e)});
  return Promise.resolve({ok:false,error:'Use Chrome or Edge to select and manage local job folders.'})}

/* ---- Chrome / Edge: folders the person picked, kept by their shown path ('__root' is the jobs folder). */
const wfDB=()=>new Promise((res,rej)=>{const r=indexedDB.open('lumen-quote-folders:'+window.lumenCloud.initial.workshopId,1);r.onupgradeneeded=()=>r.result.createObjectStore('h');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
async function wfIdb(mode,fn){const db=await wfDB();return new Promise((res,rej)=>{const t=db.transaction('h',mode),q=fn(t.objectStore('h'));t.oncomplete=()=>{db.close();res(q&&q.result)};t.onerror=()=>rej(t.error)})}
const hGet=k=>wfIdb('readonly',s=>s.get(k)),hSet=(k,v)=>wfIdb('readwrite',s=>s.put(v,k)),hDel=k=>wfIdb('readwrite',s=>s.delete(k));
/* Read and write access; asking shows the browser's own prompt and only works straight after a click. */
async function hPerm(h,ask){const o={mode:'readwrite'};if(await h.queryPermission(o)==='granted')return true;return ask?await h.requestPermission(o)==='granted':false}
async function hDir(path){const h=await hGet(path);if(!h)throw new Error('This browser has not been given this folder yet. Click the folder icon and choose it.');return h}
/* A folder inside the jobs folder shows as "Jobs\Q-1001 Acme"; any other folder by its own name. */
/* Browsers never say which drive a folder is on, so the jobs folder's full location (D:\Jobs) is typed once and kept
 * as '__rootPath'; job folders inside it show as that location plus their name. A folder picked elsewhere is asked for. */
async function hRootPath(root){return (await hGet('__rootPath'))||(root?root.name:'')}
async function hAskRootPath(root){const cur=await hGet('__rootPath'),
    g=prompt(`Your browser does not tell Ida Lume which drive the folder "${root.name}" is on.\n\nType its full location so job sheets show where each job's files are:`,cur||'D:'+BSL+root.name);
  if(g==null||!g.trim())return cur||root.name;
  const path=g.trim().replace(/[\\/]+$/,''),old=cur||root.name;await hSet('__rootPath',path);
  /* Job folders already chosen move to the new name, so their saved folder and the job sheet agree. */
  if(old!==path){const recs=[S.draft,...S.quotes,...S.jobs,...S.invoices].filter(r=>r&&r.folder&&(r.folder===old||r.folder.startsWith(old+BSL)));
    for(const r of recs){const np=path+r.folder.slice(old.length),h=await hGet(r.folder);if(h){await hSet(np,h)}r.folder=np}if(recs.length)save()}
  return path}
/* A full location starts with a drive (D:\...) or a network share (\\server\...). */
const isFullPath=p=>/^[A-Za-z]:[\\/]|^\\\\/.test(String(p||''));
const parentOf=p=>{const i=String(p).lastIndexOf(BSL);return i>2?p.slice(0,i):''};
/* Asks for a folder's full location, the way File Explorer's address bar gives it when copied (D:\Laserfold\Claude\<name>).
 * Nothing is guessed: the box is empty unless the location was given before, so a wrong drive is never accepted by just
 * pressing OK. The answer must start with a drive or network share and end with the folder's own name; otherwise it asks
 * again. Gives null if cancelled. */
const cleanPath=g=>String(g||'').trim().replace(/^"+|"+$/g,'').replace(/\//g,BSL).replace(/[\\]+$/,'');
async function hAskPath(name,cur){
  const how=`In File Explorer, open the folder "${name}", click the address bar, press Ctrl+C, then paste it here with Ctrl+V.`;
  let msg=`Where is the folder "${name}"?\n\nYour browser does not tell Ida Lume the drive or the folders above it.\n${how}`;
  for(let t=0;t<3;t++){const g0=prompt(msg,t===0&&isFullPath(cur)?cur:'');if(g0==null)return null;const g=cleanPath(g0);if(!g)return null;
    const last=g.split(BSL).pop();
    if(!isFullPath(g))msg=`"${g}" is not a full location: it must start with the drive, such as D:\\.\n\n${how}`;
    else if(last.toLowerCase()!==name.toLowerCase())msg=`"${g}" ends in "${last}", but the folder you chose is "${name}".\n\n${how}`;
    else{await hSet('__lastParent',parentOf(g));return g}}
  return null}
/* Where a picked folder is: inside the jobs folder or inside any folder already known by its full location, it is
 * worked out; otherwise only its name is kept. */
async function hFull(h){if(!h)return null;const root=await hGet('__root');let rel=null;try{rel=root&&await root.resolve(h)}catch(e){}
  if(rel)return [await hRootPath(root),...rel].join(BSL);
  /* The work folder (such as D:\Laserfold) holds every customer's folders, so any folder inside it gets its full location. */
  const top=await hGet('__top'),tp=await hGet('__topPath');
  if(top&&tp){let r=null;try{r=await top.resolve(h)}catch(e){}if(r)return [tp,...r].join(BSL)}
  const keys=(await wfIdb('readonly',st=>st.getAllKeys()))||[];
  for(const k of keys){if(!isFullPath(k))continue;const d=await hGet(k);if(!d||d.kind!=='directory')continue;
    let r=null;try{r=await d.resolve(h)}catch(e){}if(r)return [k,...r].join(BSL)}
  return null}
/* Not asked when picking: a folder outside the work folder keeps its own name until "Set full location" is used. */
async function hShown(h){return (await hFull(h))||h.name}
/* Folders saved by name only get their full location once it can be worked out, on every record that uses them. */
async function hUpgradeAll(){let n=0;const recs=[S.draft,...S.quotes,...S.jobs,...S.invoices].filter(r=>r&&r.folder&&!isFullPath(r.folder));
  for(const r of recs){const h=await hGet(r.folder),full=await hFull(h);if(full){await hSet(full,h);r.folder=full;n++}}
  if(n)save();return n}
async function hSame(a,b){if(a.size!==b.size)return false;const [x,y]=await Promise.all([a.arrayBuffer(),b.arrayBuffer()]);const u=new Uint8Array(x),v=new Uint8Array(y);for(let i=0;i<u.length;i++)if(u[i]!==v[i])return false;return true}
/* Writes a file into a folder: reuses the same file if it is there, otherwise "name (2).ext" when the name is taken. */
async function hWrite(dir,file){const dot=file.name.lastIndexOf('.'),stem=dot>0?file.name.slice(0,dot):file.name,ext=dot>0?file.name.slice(dot):'';
  for(let i=1;;i++){const nm=i===1?file.name:`${stem} (${i})${ext}`;let fh=null;try{fh=await dir.getFileHandle(nm)}catch(e){}
    if(fh){if(await hSame(await fh.getFile(),file))return {name:nm,copied:false};continue}
    fh=await dir.getFileHandle(nm,{create:true});const w=await fh.createWritable();await w.write(file);await w.close();return {name:nm,copied:true}}}
async function hInside(dir,fh){try{return !!(await dir.resolve(fh))}catch(e){return false}}
async function fsaRoot(ask){let root=await hGet('__root');
  if(!root&&ask){toast('First choose the folder that will hold your job folders, for example D:\\Jobs.');root=await showDirectoryPicker({id:'lq-jobs',mode:'readwrite'});await hSet('__root',root);wfRoot=await hAskRootPath(root)}
  return root}
async function fsaCall(op,a){
  switch(op){
    case 'root':{const r=await hGet('__root');return {ok:true,path:r?await hRootPath(r):''}}
    case 'root-pick':{const cur=await hGet('__root'),h=await showDirectoryPicker({id:'lq-jobs',mode:'readwrite',...(cur?{startIn:cur}:{})});
      if(!cur||!await cur.isSameEntry(h))await hDel('__rootPath');await hSet('__root',h);return {ok:true,path:await hAskRootPath(h)}}
    case 'root-where':{const r=await hGet('__root');if(!r)throw new Error('Choose the jobs folder first.');return {ok:true,path:await hAskRootPath(r)}}
    case 'root-reset':await hDel('__root');await hDel('__rootPath');return {ok:true,path:''};
    case 'top':return {ok:true,path:(await hGet('__topPath'))||''};
    case 'top-pick':{const cur=await hGet('__top'),h=await showDirectoryPicker({id:'lq-top',mode:'read',...(cur?{startIn:cur}:{})});
      const same=cur&&await cur.isSameEntry(h),path=await hAskPath(h.name,same?await hGet('__topPath'):'D:'+BSL+h.name);if(!path)return {ok:true,cancel:true};
      await hSet('__top',h);await hSet('__topPath',path);return {ok:true,path,fixed:await hUpgradeAll()}}
    case 'top-reset':await hDel('__top');await hDel('__topPath');return {ok:true,path:''};
    case 'upgrade':return {ok:true,n:await hUpgradeAll()};
    case 'mkjob':{const root=await fsaRoot(true);if(!await hPerm(root,true))throw new Error('the browser was not allowed to use the jobs folder');
      const d=await root.getDirectoryHandle(a.name,{create:true}),path=(await hRootPath(root))+BSL+a.name;await hSet(path,d);return {ok:true,path}}
    case 'mkdir':{const root=await fsaRoot(false),pre=root?(await hRootPath(root))+BSL:'';
      if(!root||!a.path.startsWith(pre))throw new Error('Click the folder icon and choose the folder again.');
      if(!await hPerm(root,true))throw new Error('the browser was not allowed to use the jobs folder');
      let d=root;for(const part of a.path.slice(pre.length).split(BSL))d=await d.getDirectoryHandle(part,{create:true});await hSet(a.path,d);return {ok:true,path:a.path}}
    case 'pick':{let start=null;try{start=a.path&&await hGet(a.path)}catch(e){}if(!start)start=await hGet('__root');
      const h=await showDirectoryPicker({id:'lq-job',mode:'readwrite',...(start?{startIn:start}:{})}),path=await hShown(h);await hSet(path,h);return {ok:true,path}}
    case 'allow':{const h=await hDir(a.path);return {ok:await hPerm(h,true)}}
    case 'where':{const h=await hDir(a.path),np=await hAskPath(h.name,a.path);if(!np||np===a.path)return {ok:true,cancel:true};await hSet(np,h);return {ok:true,path:np}}
    case 'list':{let h;try{h=await hDir(a.path)}catch(e){return {ok:true,files:[],unknown:true}}
      if(!await hPerm(h,false))return {ok:true,files:[],needsPerm:true};
      const files=[];
      try{const walk=async(d,pre)=>{for await(const [nm,x] of d.entries()){if(files.length>=500)return;if(nm.startsWith('.')||nm.startsWith('~$'))continue;
          if(x.kind==='directory')await walk(x,pre+nm+BSL);else{const f=await x.getFile();files.push({rel:pre+nm,size:f.size,t:f.lastModified})}}};
        await walk(h,'')}catch(e){if(e&&e.name==='NotFoundError')return {ok:true,files:[],missing:true};throw e}
      files.sort((x,y)=>y.t-x.t);const p2=v=>String(v).padStart(2,'0');
      files.forEach(f=>{const d=new Date(f.t);f.mtime=`${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`});
      return {ok:true,files}}
    case 'openfile':{let d=await hDir(a.folder);if(!await hPerm(d,true))throw new Error('the browser was not allowed to open the folder');
      const parts=a.rel.split(BSL),nm=parts.pop();for(const part of parts)d=await d.getDirectoryHandle(part);
      const f=await (await d.getFileHandle(nm)).getFile(),u=URL.createObjectURL(f);
      if(!webHost&&/\.(pdf|png|jpe?g|gif|webp|txt)$/i.test(nm))window.open(u,'_blank','noopener,noreferrer');else{const l=document.createElement('a');l.href=u;l.download=nm;l.click()}
      setTimeout(()=>URL.revokeObjectURL(u),60000);return {ok:true}}
    case 'readfile':{const h=await hDir(a.path);if(!await hPerm(h,false)&&!await hPerm(h,true))throw new Error('the browser was not allowed to read the job folder');
      const want=String(a.name).toLowerCase(),find=async(d,depth)=>{const subs=[];
        for await(const [nm,x] of d.entries()){if(x.kind==='file'&&nm.toLowerCase()===want)return x;if(x.kind==='directory'&&depth<4&&!nm.startsWith('.'))subs.push(x)}
        for(const sd of subs){const f=await find(sd,depth+1);if(f)return f}return null};
      const fh=await find(h,0);if(!fh)return {ok:true,missing:true};const f=await fh.getFile();return {ok:true,name:f.name,blob:f}}
    case 'pickdraw':case 'adddocs':{const draw=op==='pickdraw',h=await hDir(a.path);if(!await hPerm(h,true))throw new Error('the browser was not allowed to use the job folder');
      const exts=String(a.filter||'').split(',').filter(Boolean);
      const fhs=await showOpenFilePicker({multiple:true,id:draw?'lq-draw':'lq-docs',startIn:draw?h:'downloads',
        ...(draw&&exts.length?{types:[{description:'Drawings',accept:{'application/octet-stream':exts}}]}:{})});
      const dest=!draw&&a.sub?await h.getDirectoryHandle(a.sub,{create:true}):h,files=[];
      for(const fh of fhs){const file=await fh.getFile();
        if(await hInside(h,fh))files.push({name:file.name,file,copied:false});
        else{const r=await hWrite(dest,file);files.push({name:r.name,file,copied:r.copied})}}
      return {ok:true,files}}
    case 'save':{const h=await hDir(a.path);if(!await hPerm(h,true))throw new Error('the browser was not allowed to use the job folder');
      const r=await hWrite(h,a.file);return {ok:true,...r}}
    default:throw new Error('That cannot be done in a browser.')}}

function wfRootLoad(){fsCall('root').then(r=>{if(!r||!r.ok)return;wfRoot=r.path;const el=$('#wfroot');if(el)el.textContent=wfRoot||'Not chosen yet';$$('[data-wf]').forEach(el=>{if(!wfRecs(el.dataset.wf).folder)wfRedraw(el)})})}
if(FSH)wfRootLoad();
if(FSH==='fsa')fsCall('top').then(r=>{if(r&&r.ok)wfTop=r.path;fsCall('upgrade').then(u=>{if(u&&u.n)$$('[data-wf]').forEach(wfRedraw)})});
/* key: 'draft' (the quote being edited), 'quote:<id>', 'job:<id>' or 'inv:<id>'. Gives every record that shares the folder. */
function wfRecs(key){const [k,id]=String(key).split(':');let q=null,j=null,v=null;
  if(k==='draft')q=S.draft;
  else if(k==='quote')q=S.quotes.find(x=>x.id===id)||null;
  else if(k==='job'){j=S.jobs.find(x=>x.id===id)||null;q=j&&S.quotes.find(x=>x.id===j.quoteId)||null}
  else if(k==='inv'){v=S.invoices.find(x=>x.id===id)||null;q=v&&v.quoteId&&S.quotes.find(x=>x.id===v.quoteId)||null;
    j=v&&(S.jobs.find(x=>v.jobNo&&x.no===v.jobNo)||(q&&S.jobs.find(x=>x.quoteId===q.id)))||null}
  const qid=q&&q.id,recs=[...new Set([q,qid&&S.quotes.find(x=>x.id===qid),qid&&S.draft&&S.draft.id===qid&&S.draft,j,
    ...(qid?S.jobs.filter(x=>x.quoteId===qid):[]),...(qid?S.invoices.filter(x=>x.quoteId===qid):[]),v].filter(Boolean))];
  const folder=[v,j,q,...recs].filter(Boolean).map(r=>r.folder).find(Boolean)||'';
  return {recs,folder,q,j,v}}
function wfName(w){const no=w.q?w.q.no||S.set.nextQuote:w.j?w.j.quoteNo||w.j.no:w.v?w.v.no:'',
    who=w.q?w.q.company:w.j?w.j.customer:w.v?w.v.cust&&w.v.cust.company:'';
  return [no,who&&!isCash(who)?who:''].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim().replace(/[. ]+$/,'')||'Job'}
function wfSet(key,path){wfRecs(key).recs.forEach(r=>r.folder=path);save()}
/* The folder, made now if this job has none yet. A new quote takes its number here so the folder can be named. */
async function wfEnsure(key){let w=wfRecs(key);if(w.folder)return w.folder;if(!FSH)return '';
  let numbered=false;if(w.q&&!w.q.no){w.q.no=takeNo('nextQuote');numbered=true;save();w=wfRecs(key)}
  const r=await fsCall('mkjob',{name:wfName(w)});
  if(!r||r.cancel)return '';
  if(!r.ok){toast('The job folder could not be made'+(r.error?': '+r.error:'')+'. Check the jobs folder in Settings.');return ''}
  wfSet(key,r.path);if(numbered&&view==='quote')renderQuote();return r.path}
const fmtBytes=b=>b<1024?b+' B':b<1048576?Math.round(b/1024)+' KB':(b/1048576).toFixed(1)+' MB';
const WFK_SVG=d=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
/* Documents in a type's subfolder get that type's own icon and label, so a PO and a payment don't look alike. */
const WF_KIND={'Purchase orders':['k-po','Purchase order',WFK_SVG('<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>')],
  'Payments':['k-pay','Payment',WFK_SVG('<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6.5v11"/>')],
  'Customer files':['k-cf','Customer file',WFK_SVG('<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>')],
  'Correspondence':['k-mail','Email / letter',WFK_SVG('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>')]};
const wfFileRow=x=>{const i=x.rel.search(/[\\/]/),dir=i>0?x.rel.slice(0,i):'',k=WF_KIND[dir],nm=k?x.rel.slice(i+1):x.rel;
  return `<button type="button" class="wf-file" data-wfa="file" data-rel="${esc(x.rel)}" title="Open ${esc(x.rel)}">${k?`<span class="ic k ${k[0]}">${k[2]}</span>`:`<span class="ic">${wfIcon(x.rel)}</span>`}<span class="nm">${k?`<span class="tag ${k[0]}">${k[1]}</span>`:''}${esc(nm)}</span><span class="sz">${esc(x.mtime)} · ${fmtBytes(x.size)}</span></button>`};
const wfIcon=nm=>{const x=(nm.split('.').pop()||'').toLowerCase();return x==='pdf'?'📕':DRAW_EXT.split(',').includes('.'+x)?'📐':/^(png|jpe?g|gif|bmp|webp|heic)$/.test(x)?'🖼':/^(xlsx?|csv)$/.test(x)?'📊':/^(docx?|rtf|txt)$/.test(x)?'📝':/^(eml|msg)$/.test(x)?'✉':'📄'};
/* The folder box. The folder icon is a button that opens the folder window to choose where the job's files go;
 * beside it the folder's path. Then: open it, add documents by type, and the files in it.
 * o.strip: one line only (step 2). o.cat: the document type picked to start with. o.hint: a line above the path. */
function wfPanel(key,o={}){const w=wfRecs(key),f=w.folder,nm=wfName(w);
  if(!FSH)return o.strip?'':`<div class="wf"><div class="wf-h">${WFI}<b>Job folder</b></div>
    <label class="f">Where this job's drawings and documents are kept<input data-wfin="${esc(key)}" value="${esc(f)}" placeholder="for example D:${BSL}Jobs${BSL}${esc(nm)}"></label>
    <div class="sub">Printed on the job sheet. Open Ida Lume in Chrome or Edge to select a local folder and add documents.</div></div>`;
  const where=f?esc(f):wfRoot?`Not chosen yet. Click the folder icon to choose one, or it is made as <b>${esc(wfRoot+BSL+nm)}</b> when you add drawings or documents.`
    :`Not chosen yet. Click the folder icon to choose where this job's drawings and documents go.`;
  const pick=`<button type="button" class="wf-pick" data-wfa="pick" title="Choose the job folder${f?' (now '+esc(f)+')':''}" aria-label="Choose the job folder">${WFI}</button>`,
    row=`<div class="wf-row">${pick}<div class="wf-path mono" data-wfa="pick" role="button" tabindex="-1" style="cursor:pointer" title="${esc(f||'Choose the job folder')}">${where}</div></div>`,
    btns=f?'<button type="button" class="btn sm ghost" data-wfa="copy" title="Copy the location, to paste into File Explorer\'s address bar">⧉ Copy location</button>'+(FSH==='desk'?'<button type="button" class="btn sm" data-wfa="open">Open folder</button>':(!isFullPath(f)&&!wfTop?`<button type="button" class="btn sm" data-wfa="top" title="Choose the top folder that holds all your customers' folders, such as Laserfold. Done once.">${WFI} Show full location</button>`:`<button type="button" class="btn sm${isFullPath(f)?' ghost':''}" data-wfa="where" title="Paste the location from File Explorer's address bar">✎ ${isFullPath(f)?'Correct location':'Set full location'}</button>`)):(wfRoot?'<button type="button" class="btn sm ghost" data-wfa="make">Create folder</button>':'');
  if(o.strip)return `<div class="wf strip" data-wf="${esc(key)}"><span>Job folder</span>${row}${btns}</div>`;
  const cat=o.cat!=null?o.cat:'Purchase orders';
  return `<div class="wf" data-wf="${esc(key)}" data-cat="${esc(cat)}"${o.only?' data-only="1"':''}>
    <div class="wf-h"><b>Job folder</b><span class="sp"></span>${btns}</div>
    ${o.hint?`<div class="sub">${esc(o.hint)}</div>`:''}
    ${row}${o.only?'</div>':`
    <div class="wf-add"><select data-wfcat aria-label="Document type">${WF_CATS.map(([v,t])=>`<option value="${esc(v)}" ${v===cat?'selected':''}>${esc(t)}</option>`).join('')}</select><button type="button" class="btn sm primary" data-wfa="docs">+ Add documents…</button></div>
    <div class="wf-list" data-wflist>${f?'<div class="sub">Reading the folder…</div>':''}</div></div>`}`}
async function wfFill(root){if(!FSH||!root)return;
  for(const el of root.querySelectorAll('[data-wf]')){const box=el.querySelector('[data-wflist]'),w=wfRecs(el.dataset.wf);if(!box||!w.folder)continue;
    const r=await fsCall('list',{path:w.folder});if(!r||!el.isConnected)continue;
    box.innerHTML=!r.ok?`<div class="sub">${esc(r.error||'The folder could not be read.')}</div>`
      :r.unknown?'<div class="sub">This browser has not been given this folder. Click the folder icon and choose it to see and add its files.</div>'
      :r.needsPerm?'<div class="sub"><button type="button" class="btn sm" data-wfa="allow">Allow access to this folder</button> The browser asks once per visit before Ida Lume can read the folder.</div>'
      :r.missing?'<div class="sub">This folder is not there: it was moved or renamed, or its drive is not connected. <button type="button" class="linkbtn" data-wfa="remake">Make it again</button> or click the folder icon to choose another.</div>'
      :r.files.length?r.files.map(wfFileRow).join('')
      :'<div class="sub">Nothing in the folder yet.</div>'}}
function wfRedraw(el){const t=document.createElement('div'),sel=el.querySelector('[data-wfcat]');
  t.innerHTML=wfPanel(el.dataset.wf,{strip:el.classList.contains('strip'),only:!!el.dataset.only,cat:sel?sel.value:el.dataset.cat});const n=t.firstElementChild;el.replaceWith(n);wfFill(n.parentNode)}
const wfRefresh=key=>$$('[data-wf]').filter(x=>x.dataset.wf===key).forEach(wfRedraw);
/* Add drawings: the file window opens in the job folder; drawings picked anywhere else are copied in. */
async function pickDrawings(i){const folder=await wfEnsure('draft');if(!folder)return;
  const r=await fsCall('pickdraw',{path:folder,filter:DRAW_EXT});if(!r||r.cancel)return;
  if(!r.ok){toast('The drawings could not be opened: '+r.error);return}
  const bytes=s=>{const b=atob(s),u=new Uint8Array(b.length);for(let k=0;k<b.length;k++)u[k]=b.charCodeAt(k);return u};
  const c=r.files.filter(x=>x.copied).length;
  await useDrawings(i,r.files.map(x=>x.file||new File([bytes(x.data)],x.name)),c?`${c===1?'It was':c+' were'} copied into the job folder.`:'');
  wfFill(main)}
/* Dropped drawings: a copy is kept in the job folder unless the same file is already there. Gives a note for the toast. */
async function wfKeepDropped(files){files=files.filter(f=>DRAW_EXT.split(',').includes('.'+(f.name.split('.').pop()||'').toLowerCase()));if(!files.length)return '';
  const folder=await wfEnsure('draft');if(!folder)return '';let c=0;
  for(const f of files){const args={path:folder,name:f.name};
    if(FSH==='fsa')args.file=f;else args.data=await new Promise(res=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]||'');fr.onerror=()=>res('');fr.readAsDataURL(f)});
    const r=await fsCall('save',args);if(r&&r.ok&&r.copied)c++}
  return c?`${c===1?'A copy is':c+' copies are'} in the job folder.`:''}
document.addEventListener('click',async e=>{const b=e.target.closest('[data-wfa]');if(!b)return;e.preventDefault();const a=b.dataset.wfa;
  if(a==='drawings'){pickDrawings(+b.dataset.i);return}
  const el=b.closest('[data-wf]');if(!el)return;const key=el.dataset.wf,w=wfRecs(key);
  if(a==='make'){if(await wfEnsure(key))wfRefresh(key);return}
  if(a==='remake'){const r=await fsCall('mkdir',{path:w.folder});if(r&&!r.ok)toast(r.error);else wfRefresh(key);return}
  if(a==='copy'){try{await navigator.clipboard.writeText(w.folder);toast('Copied '+w.folder+'. Paste it into File Explorer\'s address bar to open the folder.')}catch(e){prompt('Copy this location (Ctrl+C):',w.folder)}return}
  if(a==='top'){toast('Choose your work folder: the top folder that holds all your customers\' folders, such as Laserfold.');
    const r=await fsCall('top-pick');if(r&&r.ok&&!r.cancel){wfTop=r.path;const n=wfRecs(key).folder;
      $$('[data-wf]').forEach(wfRedraw);toast(isFullPath(n)?'This job folder is '+n+'.':'Work folder set to '+r.path+'. This job folder is not inside it: use Set full location.')}
    else if(r&&!r.ok)toast(r.error);return}
  if(a==='where'){const r=await fsCall('where',{path:w.folder});if(r&&r.ok&&r.path){wfSet(key,r.path);wfRefresh(key);toast('Location set to '+r.path+'.')}else if(r&&!r.ok)toast(r.error);return}
  if(a==='allow'){const r=await fsCall('allow',{path:w.folder});if(r&&!r.ok&&r.error)toast(r.error);wfRefresh(key);return}
  if(a==='open'){fsCall('open',{path:w.folder});return}
  if(a==='pick'){const r=await fsCall('pick',{path:w.folder});
    if(r&&r.ok&&r.path){wfSet(key,r.path);wfRefresh(key);toast('Job folder set to '+r.path+'.')}else if(r&&!r.ok)toast('The folder could not be used: '+r.error);return}
  if(a==='file'){const r=await fsCall('openfile',{path:w.folder+BSL+b.dataset.rel,folder:w.folder,rel:b.dataset.rel});if(r&&!r.ok)toast(r.error);return}
  if(a==='docs'){const sel=el.querySelector('[data-wfcat]'),cat=sel?sel.value:'',folder=await wfEnsure(key);if(!folder)return;
    const r=await fsCall('adddocs',{path:folder,sub:cat});if(!r||r.cancel)return;if(!r.ok){toast('The documents could not be added: '+r.error);return}
    const n=r.files.length,c=r.files.filter(x=>x.copied).length;
    toast(`${n} document${n===1?'':'s'} ${c<n?`in the job folder (${c} copied in)`:'copied into the job folder'}${cat?', under '+cat:''}.`);
    wfRefresh(key)}});
document.addEventListener('input',e=>{const k=e.target.dataset&&e.target.dataset.wfin;if(k!==undefined)wfSet(k,e.target.value.trim())});

/* ================= drawer ================= */
function closeDrawer(){$('#drawer-root').innerHTML=''}
function drawer(html,lock){$('#drawer-root').innerHTML=`<div class="veil${lock?' locked':''}" id="veil"><div class="drawer" role="dialog" aria-modal="true">${html}</div></div>`;
  $('#veil').onclick=e=>{if(e.target.id==='veil'&&!lock)closeDrawer()};const c=$('#d-close');if(c)c.onclick=closeDrawer}
document.addEventListener('keydown',e=>{const v=$('#veil');if(e.key==='Escape'&&v&&!v.classList.contains('locked'))closeDrawer()});

/* ================= licence and disclaimer ================= */
/* Bump LICENCE_VER when the text changes; every user is asked to agree again. */
const LICENCE_VER='1.1';
const LICENCE=[
  ['Who this agreement is between','This agreement is between IDA (the “Author”), who owns the copyright in the Ida Lume software (the “Software”), and the person or business that uses it (“you”). By ticking the box and pressing “I agree” you accept these terms for yourself and for any business you use the Software for. If you do not agree, do not use the Software.'],
  ['What the Software is','The Software is a calculator and record-keeping aid. It helps you work out prices, prepare quotes, job sheets and invoices, and export your own records. It does not lodge anything with any government or tax authority, and the service stores your workshop records so you can access them on signed-in devices.'],
  ['You are responsible for your tax','You alone are responsible for your business, your sales, the quotes and invoices you issue, the prices you charge, and every tax obligation that comes with them. This includes registering for and charging GST, VAT, sales tax or any other tax; choosing the correct tax rate; issuing valid tax invoices; keeping the records the law requires; preparing, lodging and paying your tax returns and activity statements; and paying any tax, interest or penalty that is owed. The Author is not responsible for any of these, and is not a party to any sale or transaction you make using the Software.'],
  ['Not tax, legal or financial advice','Nothing in the Software is tax, accounting, legal or financial advice. Country settings, tax rates, tax names, financial-year dates, cost rates, material prices and laser settings are starting points only. They may be wrong, incomplete or out of date, and tax rules change. You must check every figure and setting yourself, and get advice from a registered tax agent, accountant or the tax authority before relying on them. Reports exported from the Software are a summary of the data you entered; you or your accountant must check them before using them for any tax return or other purpose.'],
  ['Your data','Your workshop records are stored by the service. Use Settings to export a backup. See the account portal for the current subscription terms and privacy policy.'],
  ['No warranty','To the extent the law allows, the Software is provided “as is” and “as available”, without any promise that it is accurate, complete, error-free, fit for any particular purpose or suitable for your business.'],
  ['Limit of liability','To the maximum extent permitted by law, the Author is not liable to you or anyone else for any loss, cost, damage, tax, interest, penalty, fine, audit, assessment, claim or expense of any kind, whether direct or indirect, including loss of profit, revenue, data or goodwill, that arises from or relates to the Software or its use, even if the Author was told it might happen. Some laws, including the Australian Consumer Law, give you rights that cannot be excluded. Where the Author is allowed to limit liability for a breach of those rights, the Author’s liability is limited, at the Author’s choice, to supplying the Software again or refunding the licence fee you paid.'],
  ['You protect the Author','You agree to indemnify and hold harmless the Author against any claim, demand, assessment, penalty, loss or cost (including legal costs) made against or suffered by the Author by any tax authority, government body, customer of yours or other person that arises from your use of the Software, your business, your sales, your invoices, your records or your tax affairs.'],
  ['Copyright and licence','The Software is © 2026 IDA. All rights reserved. You receive a non-exclusive, non-transferable licence to use it in your own business. You may not copy, resell, share, modify or claim the Software as your own without the Author’s written permission.'],
  ['General','These terms are governed by the laws of Victoria, Australia, and you submit to the courts of Victoria. If any part of these terms cannot be enforced, the rest still applies. The Author may update these terms; the Software will ask you to agree to new versions before you continue using it.']];
const licenceHTML=()=>LICENCE.map(([h,p],i)=>`<h3>${i+1}. ${esc(h)}</h3><p>${esc(p)}</p>`).join('');
const licenceOK=()=>true;
function licenceGate(){if(licenceOK())return;
  drawer(`<div class="dh"><div><h2>Licence agreement and tax disclaimer</h2><div class="sub">Ida Lume v1.0.0 · Please read and agree before using the software.</div></div></div>
    <div class="lic">${licenceHTML()}</div>
    <div class="fields" style="grid-template-columns:1fr 1fr">
      <label class="f">Your full name<input id="lic-name" autocomplete="name"></label>
      <label class="f">Business name<input id="lic-biz" autocomplete="organization" value="${esc(S.set.biz.name==='Your business name'?'':S.set.biz.name)}"></label>
      <label class="f chk span4"><input type="checkbox" id="lic-ok"> I have read and agree to this licence. I accept that I, not the author of this software, am solely responsible for my sales, invoices, records and all tax collected, reported and paid.</label></div>
    <div class="dfoot"><button class="btn ghost" id="lic-print">Print a copy</button><span style="flex:1"></span><button class="btn primary" id="lic-go" disabled>I agree</button></div>`,true);
  const chk=()=>{$('#lic-go').disabled=!($('#lic-ok').checked&&$('#lic-name').value.trim())};
  $('#lic-ok').onchange=chk;$('#lic-name').oninput=chk;
  $('#lic-print').onclick=()=>printDoc(licenceDoc(),'Ida Lume licence');
  $('#lic-go').onclick=()=>{const apply=st=>{st.licence={ver:LICENCE_VER,at:new Date().toISOString(),name:$('#lic-name').value.trim(),biz:$('#lic-biz').value.trim()};
      if($('#lic-biz').value.trim()&&st.biz.name==='Your business name')st.biz.name=$('#lic-biz').value.trim()};
    /* Agreeing is stored at once, even while other settings edits wait for Save. */
    apply(S.set);if(SAVED){const st=JSON.parse(SAVED.set);apply(st);SAVED.set=JSON.stringify(st)}save();closeDrawer();render()}}
function licenceAccepted(){return 'Subscription terms are managed in the account portal.'} function legacyLicenceAccepted(){const a=S.set.licence;return a&&a.at?`Agreed by ${a.name}${a.biz?' for '+a.biz:''} on ${fmtDate(ymd(new Date(a.at)))} at ${new Date(a.at).toLocaleTimeString(LOC(),{hour:'2-digit',minute:'2-digit'})} (version ${a.ver}).`:'Not yet agreed.'}
function showLicence(){drawer(`<div class="dh"><div><h2>Licence agreement and tax disclaimer</h2><div class="sub">${esc(licenceAccepted())}</div></div><button class="btn ghost" id="d-close">Close</button></div>
  <div class="lic">${licenceHTML()}</div><div class="dfoot"><span style="flex:1"></span><button class="btn" id="lic-print">Print a copy</button></div>`);$('#lic-print').onclick=()=>printDoc(licenceDoc(),'Ida Lume licence')}
function licenceDoc(){return `<div class="doc"><div class="dtitle" style="text-align:left"><h1 style="font-size:20px">Ida Lume – licence agreement and tax disclaimer</h1><div>Version ${LICENCE_VER} · © 2026 IDA. All rights reserved.</div></div>
  ${LICENCE.map(([h,p],i)=>`<h4 style="margin:14px 0 4px">${i+1}. ${esc(h)}</h4><div class="dnotes" style="margin:0">${esc(p)}</div>`).join('')}<div class="dnotes"><b>${esc(licenceAccepted())}</b></div></div>`}
const TAX_NOTE='Prepared by the business named above using Ida Lume software, from data that business entered. The business is solely responsible for checking these figures and for all tax collected, reported and paid. This report is not tax advice. The software author accepts no liability for its use.';

/* ================= events ================= */
main.addEventListener('input',e=>{const t=e.target,d=t.dataset;
  if(t.type==='checkbox'||t.tagName==='SELECT')return;
  if(t.id==='cust-in')return;
  const num=t.type==='number';
  if(d.q!==undefined){S.draft[d.q]=num?n(t.value):t.value;save();if(['matMk','procMk','manDisc'].includes(d.q))S.draft.lines.forEach((l,i)=>refreshLine(i));renderTotals();return}
  if(d.lk!==undefined){const i=+t.closest('.line').dataset.i;S.draft.lines[i][d.lk]=num?t.value===''?'':d.u!==undefined?fromU(t.value):n(t.value):t.value;save();refreshLine(i);renderTotals();return}
  if(d.s!==undefined){setPath(S.set,d.s,num?n(t.value):t.value);save();renderMR();return}
  if(d.d!==undefined){const [i,j]=d.d.split(',').map(Number);S.set.discounts[i][j]=n(t.value);save();return}});
main.addEventListener('change',e=>{const t=e.target,d=t.dataset;
  if(d.lc){const v=d.lc;
    if(v==='mat')lcSel={mat:t.value,t:null};else if(v==='t')lcSel.t=t.value===''?'':+t.value;
    else if(v==='tick'){t.checked?lcTick.add(d.k):lcTick.delete(d.k)}
    else if(v==='all'){lcItems().filter(x=>x.mat===lcSel.mat&&x.t===lcSel.t&&!x.l.done).forEach(x=>t.checked?lcTick.add(x.key):lcTick.delete(x.key))}
    else if(v==='showdone')lcShowDone=t.checked;else if(v==='day')S.set.lcDay=Math.max(1,n(t.value)||8);else if(v==='sheet')S.set.lcSheet=t.value.trim();
    if(v==='day'||v==='sheet')save();renderLaser();return}
  if(t.id==='cust-in')return;
  if(d.drawing!==undefined){const ln=t.closest('.line');useDrawings(ln?+ln.dataset.i:-1,t.files);t.value='';return}
  if(d.q==='rush'){S.draft.rush=t.checked;save();renderTotals();return}
  if(d.lk==='mat'){const i=+t.closest('.line').dataset.i,l=S.draft.lines[i],m=matById(t.value);l.mat=t.value;l.t=m&&m.rows.length?(rowOf(m,l.t)||m.rows[0]).t:0;
    if(m&&!m.rows.length){l.basis='customer';if(!n(l.engMin)){l.engMin=n(l.cutMin)||2;l.cutMin=0}}save();reLine(i);renderTotals();return}
  if(d.lk==='t'){const i=+t.closest('.line').dataset.i;S.draft.lines[i].t=parseFloat(t.value)||0;save();reLine(i);renderTotals();return}
  if(d.qstatus){qStatusChange(d.qstatus,t.value);return}
  if(d.jstatus){const j=S.jobs.find(x=>x.id===d.jstatus);if(j){j.status=t.value;save();renderJobs();updateCounts()}return}
  if(d.s&&t.type==='checkbox'){setPath(S.set,d.s,t.checked);save();renderMR();return}
  if(['currency','taxName','lang','bizIdName','taxIdName','bankCode','gst'].includes(d.s)){if(d.s==='currency')S.set.currency=t.value.trim().toUpperCase();save();renderSettings();updateCounts();return}
  if(d.s==='procMk'||d.s==='operatorHr'||d.s==='attend')updateCounts()});
/* Drag an open job row up or down the ladder. */
let jDrag=null;const jRowAt=e=>{const tr=e.target.closest&&e.target.closest('#jboard tr.jrow.open');return tr&&tr.dataset.jid!==jDrag?tr:null};
const jClr=()=>$$('#jboard tr.dropt,#jboard tr.dropb').forEach(t=>t.classList.remove('dropt','dropb'));
main.addEventListener('dragstart',e=>{const tr=e.target.closest&&e.target.closest('#jboard tr.jrow.open');if(!tr)return;jDrag=tr.dataset.jid;tr.classList.add('drag');e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',jDrag)});
main.addEventListener('dragover',e=>{if(!jDrag)return;const tr=jRowAt(e);jClr();if(!tr)return;e.preventDefault();const r=tr.getBoundingClientRect();tr.classList.add(e.clientY<r.top+r.height/2?'dropt':'dropb')});
main.addEventListener('drop',e=>{if(!jDrag)return;const tr=jRowAt(e);if(!tr)return;e.preventDefault();const below=tr.classList.contains('dropb'),id=jDrag;jDrag=null;
  const o=jobLadder().open.filter(j=>j.id!==id);let k=o.findIndex(j=>j.id===tr.dataset.jid)+(below?1:0);jobMove(id,k)});
main.addEventListener('dragend',()=>{jDrag=null;jClr();$$('#jboard tr.drag').forEach(t=>t.classList.remove('drag'))});
main.addEventListener('focusin',e=>{const pr=e.target.closest('.prow');if(pr&&+pr.dataset.i!==qsel){qsel=+pr.dataset.i;renderPreview()}});
main.addEventListener('click',e=>{
  if(e.target.closest('.cbox'))return;
  const b=e.target.closest('[data-act]');
  const pr=!b&&e.target.closest('.prow');if(pr&&!e.target.closest('input,label,button')){qsel=+pr.dataset.i;renderPreview();return}
  if(!b){const tr=e.target.closest('tr.row');if(!tr||e.target.closest('select,input,button'))return;
    if(tr.dataset.go){show(tr.dataset.go);return}
    if(tr.dataset.qid){const r=S.quotes.find(x=>x.id===tr.dataset.qid);if(r){S.draft=structuredClone(r);qstep=r.status==='Draft'?2:4;save();show('quote')}}
    else if(tr.dataset.cid){const c=custById(tr.dataset.cid);if(c)custForm(c,()=>render())}return}
  const a=b.dataset.act,id=b.dataset.id,line=b.closest('.line'),i=line?+line.dataset.i:-1,q=S.draft;
  const qrec=()=>S.quotes.find(x=>x.id===id);
  switch(a){
    case 'new-quote':{const go=()=>{newDraft();qstep=1;show('quote')};if(view==='quote'&&quoteUnsaved()){draftPrompt(go);return}go();break}
    case 'add-line':{const last=q.lines[q.lines.length-1],nl=blankLine();if(last){nl.mat=last.mat;nl.t=last.t;nl.basis=last.basis}q.lines.push(nl);qsel=q.lines.length-1;save();reLines();$$('.line').pop().scrollIntoView({behavior:'smooth',block:'center'});break}
    case 'dup-line':opOpen=null;q.lines.splice(i+1,0,structuredClone(q.lines[i]));save();reLines();break;
    case 'del-line':opOpen=null;if(q.lines.length===1){q.lines=[blankLine()]}else q.lines.splice(i,1);save();reLines();break;
    case 'op':{const k=b.dataset.b;if(OP_EDIT.includes(k)){opsDialog(i,k);break}
      const prev=opOpen;opOpen=opIsOpen(i,k)?null:{i,k};
      if(prev&&prev.i!==i&&q.lines[prev.i])reLine(prev.i);reLine(i);break}
    case 'basis':q.lines[i].basis=b.dataset.b;save();reLine(i);renderTotals();break;
    case 'lmore':q.lines[i].more=!q.lines[i].more;save();reLine(i);break;
    case 'lbd':q.lines[i].bd=!q.lines[i].bd;save();refreshLine(i);break;
    case 'sz':{const l=q.lines[i];l.sz=b.dataset.b;save();reLine(i);renderTotals();
      const el=$(`.line[data-i="${i}"]`);if(l.sz==='manual'){const f=el.querySelector('[data-lk=L]');if(f)f.focus()}else if(!l.file){if(FSH)pickDrawings(i);else el.querySelector('[data-drawing]').click()}break}
    case 'tb':q.lines[i].timeBasis=b.dataset.b;save();reLine(i);renderTotals();break;
    case 'set-margin':{const m=n($('#tm').value),c=quoteCalc(q);if(c.cost<=0){toast('Add material or laser time first.');return}if(m>=95){toast('Pick a margin under 95%.');return}
      const s=solveFor(q,c.cost/(1-m/100));if(!s){toast('Nothing to mark up yet.');return}q[s.key]=s.val;save();renderQuote();toast(`${s.key==='procMk'?'Processing':'Material'} markup set to ${s.val}% for a ${pc(m)} margin.`);break}
    case 'qstep':{const k=+b.dataset.b;if(k>=3&&!q.lines.length){toast('Add a line first.');return}qstep=k;renderQuote();window.scrollTo(0,0);break}
    case 'qedit':{qstep=3;renderQuote();const el=$(`.line[data-i="${b.dataset.b}"]`);if(el)el.scrollIntoView({block:'center'});break}
    case 'cust-edit':{const c=custById(id);if(c)custForm(c,c=>{if(view==='quote'){if(S.draft.custId===c.id)useCustomer(c);renderQuote()}else render()});break}
    case 'cust-new':newCustomer('',false);break;
    case 'cust-quote':{const c=custById(id);if(!c)return;newDraft();qstep=2;useCustomer(c);show('quote');break}
    case 'analysis':openAnalysis();break;
    case 'save-quote':if(saveQuote())renderQuote();break;
    case 'save-draft':if(saveQuote(false,true))renderQuote();break;
    case 'go':show(b.dataset.b);break;
    case 'qfilter':qFilter=b.dataset.b;renderQuotes();break;
    case 'q-refresh':renderQuotes();toast('Quote list refreshed.');break;
    case 'q-menu':quoteMenu(b);break;
    case 'q-open':{const r=qrec();if(r){S.draft=structuredClone(r);qstep=r.status==='Draft'?2:4;save();show('quote')}break}
    case 'q-mark':{const r=qrec();if(!r)return;setQuoteStatus(id,b.dataset.b);toast(`${r.no} marked ${b.dataset.b==='Draft'?'incomplete':'complete'}.`);renderQuotes();updateCounts();break}
    case 'task-add':addTask();break;
    case 'task-clear':S.tasks=S.tasks.filter(t=>!t.done);save();renderHome();break;
    case 'task-del':S.tasks=S.tasks.filter(t=>t.id!==id);save();renderHome();break;
    case 'print-quote':{const r=saveQuote(true);if(r){renderQuote();printDoc(quoteDoc(r),'Quote '+r.no)}break}
    case 'pdf-quote':createPdf();renderTotals();break;
    case 'to-job':{const r=saveQuote(true);if(!r)return;const {job,existed,synced}=makeJob(r);toast(synced?`Done. Job ${job.no} and its job sheet are updated with the changes to ${r.no}.`:existed?`Job ${job.no} already exists for this quote.`:`Job ${job.no} created.`);show('jobs');openJob(job.id);break}
    case 'to-invoice':{const r=saveQuote(true);if(!r)return;const ex=S.invoices.find(x=>x.quoteId===r.id);if(ex&&!confirm(`Invoice ${ex.no} already exists for this quote. Make another one?`)){renderQuote();return}
      const inv=makeInvoice(r);toast('Invoice '+inv.no+' created.');show('invoices');break}
    case 'q-print':{const r=qrec();if(r)printDoc(quoteDoc(r),'Quote '+r.no);break}
    case 'q-job':{const r=qrec();if(!r)return;const ex=S.jobs.find(x=>x.quoteId===r.id);if(ex){const {synced}=makeJob(r);toast(synced?`Done. Job ${ex.no} and its job sheet are updated with the changes to ${r.no}.`:`Job ${ex.no} already exists.`);show('jobs');openJob(ex.id);break}
      show('jobs');acceptDialog(r,()=>renderJobs());break}
    case 'q-inv':{const r=qrec();if(!r)return;const ex=S.invoices.find(x=>x.quoteId===r.id);if(ex&&!confirm(`Invoice ${ex.no} already exists for this quote. Make another one?`))return;const inv=makeInvoice(r);toast('Invoice '+inv.no+' created.');show('invoices');break}
    case 'q-dup':{const r=qrec();if(!r)return;S.draft={...structuredClone(r),id:null,no:'',status:'Draft',date:today(),folder:''};qstep=2;save();show('quote');toast('Copied. Save it to give it a new number.');break}
    case 'q-del':{const r=qrec();if(r&&confirm(`Delete quote ${r.no}? Jobs and invoices made from it stay.`)){S.quotes=S.quotes.filter(x=>x.id!==id);if(S.draft&&S.draft.id===id)S.draft.id=null;save();renderQuotes();updateCounts()}break}
    case 'j-print':openJob(id);break
    case 'q-report':{const pr=perRange();printDoc(reportDoc(pr),'Sales report '+(qMonths==='lm'||qMonths==='tm'?pr.name:fmtDate(pr.from)+' to '+fmtDate(pr.to)));break}
    case 'j-top':jobMove(id,0);break;
    case 'j-tab':jtab=b.dataset.b;renderJobs();break;
    case 'lc-pick':lcSel={mat:b.dataset.m,t:b.dataset.t===''?'':+b.dataset.t};renderLaser();break;
    case 'lc-toggle':{const f=lcFind(b.dataset.k);if(f){lcLineDone(f.j,f.i,!f.j.lines[f.i].done);lcTick.delete(b.dataset.k);save();renderLaser();updateCounts()}break}
    case 'lc-done':{const its=lcTicked();its.forEach(x=>{lcLineDone(x.j,x.i,true);lcTick.delete(x.key)});save();renderLaser();updateCounts();toast(`${its.length} file${its.length===1?'':'s'} marked done.`);break}
    case 'lc-zip':lcZip();break;
    case 'lc-dxf':lcDxf();break;
    case 'lc-csv':{const its=lcItems().filter(x=>x.mat===lcSel.mat&&x.t===lcSel.t&&(lcShowDone||!x.l.done));download(new Blob(['\ufeff'+lcCsv(its)],{type:'text/csv'}),lcName()+'.csv');break}
    case 'j-up':{const k=jobLadder().open.findIndex(j=>j.id===id);jobMove(id,k-1);break}
    case 'j-down':{const k=jobLadder().open.findIndex(j=>j.id===id);jobMove(id,k+1);break}
    case 'j-pack':{const j=S.jobs.find(x=>x.id===id);if(j)printDoc(packDoc(j),'Packing slip '+j.no);break}
    case 'j-make':{const r=qrec();if(!r)return;acceptDialog(r,()=>renderJobs());break}
    case 'j-make-all':{const w=acceptedNoJob();w.forEach(r=>makeJob(r));renderJobs();updateCounts();toast(`${w.length} jobs created.`);break}
    case 'j-inv':{const j=S.jobs.find(x=>x.id===id);if(j)jobInvoice(j);break}
    case 'j-del':{const j=S.jobs.find(x=>x.id===id),q=j&&S.quotes.find(x=>x.id===j.quoteId);if(j&&confirm(`Delete job ${j.no}?`+(q&&q.status==='Accepted'?`\n\nQuote ${q.no} stays accepted and is listed under “Accepted, no job yet”, so a new job can be made from it.`:''))){S.jobs=S.jobs.filter(x=>x.id!==id);save();renderJobs();updateCounts()}break}
    case 'i-new':newInvoiceMenu();break;
    case 'i-edit':{const v=S.invoices.find(x=>x.id===id);if(!v)return;if(v.paid&&!confirm(`Invoice ${v.no} is marked paid. Edit it anyway?`))return;quickInvoice(id);break}
    case 'i-print':{const v=S.invoices.find(x=>x.id===id);if(v)printDoc(invoiceDoc(v),'Invoice '+v.no);break}
    case 'i-paid':{const v=S.invoices.find(x=>x.id===id);if(v){v.paid=!v.paid;v.paidDate=v.paid?today():'';save();renderInvoices();updateCounts();toast(v.paid?`Invoice ${v.no} marked paid`:`Invoice ${v.no} marked unpaid`)}break}
    case 'wftop-pick':case 'wftop-reset':fsCall(a==='wftop-pick'?'top-pick':'top-reset').then(r=>{if(r&&r.ok&&!r.cancel){wfTop=r.path;const el=$('#wftop');if(el)el.textContent=wfTop||'Not chosen yet';
      if(r.fixed)toast(r.fixed+' job folder'+(r.fixed>1?'s':'')+' now show'+(r.fixed>1?'':'s')+' the full location.')}else if(r&&!r.ok)toast('Could not use that folder: '+r.error)});break;
    case 'wfroot-pick':case 'wfroot-reset':case 'wfroot-where':fsCall(a==='wfroot-pick'?'root-pick':a==='wfroot-where'?'root-where':'root-reset').then(r=>{if(r&&r.ok&&!r.cancel){wfRoot=r.path;const el=$('#wfroot');if(el)el.textContent=wfRoot||'Not chosen yet'}});break;
    case 'wfroot-open':fsCall('open',{path:wfRoot});break;
    case 'i-del':{const v=S.invoices.find(x=>x.id===id);if(v&&confirm(`Delete invoice ${v.no}? Its number will not be reused.`)){S.invoices=S.invoices.filter(x=>x.id!==id);save();renderInvoices();updateCounts()}break}
    case 'mat-sel':matSel=b.dataset.id;renderMatList();renderMatEditor();break;
    case 'mat-new':newMaterial({name:b.dataset.name||''});break;
    case 'mat-dup':{const m=matById(matSel);if(m)newMaterial({from:m});break}
    case 'cat-manage':manageCats();break;
    case 'set-go':show(b.dataset.v,b.dataset.tab);break;
    case 'pdfdir-pick':case 'pdfdir-open':case 'pdfdir-reset':case 'bkdir-pick':case 'bkdir-open':if(webHost)webHost.postMessage(a);break;
    case 'bk-now':backupNow();break;
    /* Saved at once, outside the Save changes flow, so switching never marks settings as unsaved. */
    case 'set-theme':case 'set-units':{const k=a==='set-theme'?'theme':'units';S.set[k]=b.dataset.b;if(SAVED){const s=JSON.parse(SAVED.set);s[k]=S.set[k];SAVED.set=JSON.stringify(s)}applyTheme();save();renderSettingsHome();break}
    case 'mat-del':{const m=matById(matSel);if(m&&confirm(`Delete ${m.name} from the library? It is removed for good when you press Save changes.`)){S.mats=S.mats.filter(x=>x.id!==m.id);matSel=null;renderMaterials()}break}
    case 'disc-add':S.set.discounts.push([0,0,0]);save();renderSettings();break;
    case 'disc-del':S.set.discounts.splice(+b.dataset.i,1);save();renderSettings();break;
    case 'xlsx':openExport();break;
    case 'mat-xlsx':matExport();break;
    case 'licence':showLicence();break;
    case 'mr-mode':S.set.machine.mode=b.dataset.b;save();renderSettings();updateCounts();break;
    case 'logo-del':delete S.set.biz.logo;save();renderSettings();updateSetBar();toast('Logo removed. Press Save changes to keep this.');break;
    case 'sample-add':addSampleData();break;
    case 'sample-del':removeSampleData();break;
    case 'export':backupNow();break;
    case 'reset-mats':if(confirm('Put the material library back to the original list? Your price and setting changes will be lost once you save.')){S.mats=structuredClone(DEFAULT_MATS);S.cats=null;matCats();toast('Material library reset. Press Save changes to keep it.')}break;
    case 'reset-all':if(confirm('Erase every quote, job, invoice, material change and setting in this browser? Export a backup first if you might need them.')){SAVED=null;S={set:mergeSet(),mats:structuredClone(DEFAULT_MATS),customers:[],quotes:[],jobs:[],invoices:[],tasks:[],draft:null,view:'quote'};save();show('quote')}break;
  }});

document.documentElement.lang=S.set.lang||'en';
if(window.lumenCloud.offlineShell){
  for(const button of $$('#nav button'))if(button.dataset.v!=='quote')button.disabled=true;
}
show(view);
/* The info button at the foot of the icon rail holds the laser hour rate, version and licence link. */
/* Placeholder licence for the info panel until real keys are issued. Shown only; nothing checks it. */

function licInfo(){
  const info=window.lumenCloud.initial;
  $('#lic-info').innerHTML='<dt>Subscription</dt><dd>'+esc(info.access.label)+'</dd>'+
    '<dt>Workshop</dt><dd>'+esc(info.workshop)+'</dd>'+
    '<dt>Account</dt><dd><a href="/portal">Manage subscription</a></dd>';
  const control=window.lumenCloud.offlineControl();
  if(control){const label=document.createElement('dt'),value=document.createElement('dd');
    label.textContent='Offline drafts';value.append(control);$('#lic-info').append(label,value)}
}
const infoOpen=on=>{if(on)licInfo();$('#info-pop').hidden=!on;$('#info-btn').setAttribute('aria-expanded',on)};
$('#info-btn').onclick=()=>infoOpen($('#info-pop').hidden);
document.addEventListener('click',e=>{if(!e.target.closest('.info'))infoOpen(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#info-pop').hidden)infoOpen(false)});
$('#lic-link').onclick=()=>{infoOpen(false);showLicence()};
// Current subscription terms are accepted in the account portal.

window.lumenCloud.closeSave = persistNow;
if(webHost)Object.assign(window,{closeState,settingsCommit,autoBackupPost});
