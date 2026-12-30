import { readFileSync } from 'node:fs';

const legacy = readFileSync(new URL('../public/original.html', import.meta.url), 'utf8');
const start = legacy.indexOf('<script>');
const end = legacy.lastIndexOf('</script>');
const markup = legacy.slice(0, start).replaceAll('Lumen Quote, part of IDA', 'Ida Lume').replaceAll('Lumen Quote', 'Ida Lume')
  .replace('<b>LQ</b><i', '<b>LUME</b><i');
export const workbenchHTML = markup +
  '<link rel="stylesheet" href="/assets/cloud.css"><script src="/assets/cloud.js" defer></script>' + legacy.slice(end + 9);

let script = legacy.slice(start + 8, end);
function change(from, to) {
  if (!script.includes(from)) throw new Error('Legacy source adapter could not find ' + from.slice(0, 90));
  script = script.replace(from, () => to);
}
change("let d={};try{d=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){d={}}", "let d=window.lumenCloud.initial.state||{};");
change("let saveT;", "let saveT,pendingJob=null;");
change("function persistNow(){clearTimeout(saveT);localStorage.setItem(KEY,JSON.stringify(persisted()))}",
  "function persistNow(){clearTimeout(saveT);if(pendingJob)return Promise.resolve(false);return window.lumenCloud.save(persisted())}");
change("function save(){clearTimeout(saveT);saveT=setTimeout(()=>{try{persistNow()}catch(e){if(!save.warned){save.warned=true;toast('Could not save: browser storage is blocked or full. Export a backup from Settings.')}}},150)}",
  "function save(){clearTimeout(saveT);window.lumenCloud.changed();saveT=setTimeout(persistNow,150)}");
change("const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);", "const uid=()=>crypto.randomUUID();");
change("the Author never sees, receives or stores your data.", "the service stores your workshop records so you can access them on signed-in devices.");
change("Your quotes, jobs, invoices, customers and settings are stored only in the web browser on your own device. You are responsible for keeping that data accurate, secure and backed up, for protecting your customers’ personal information, and for keeping records for as long as the law requires. Clearing the browser, changing devices or a device fault can delete the data. The Author cannot recover lost data.",
  "Your workshop records are stored by the service. Use Settings to export a backup. See the account portal for the current subscription terms and privacy policy.");
change("\nlicenceGate();", "\n// Current subscription terms are accepted in the account portal.");
change("const licenceOK=()=>{const a=S.set.licence;return !!(a&&a.ver===LICENCE_VER&&a.at)};",
  "const licenceOK=()=>true;");
const licencePanel = script.indexOf('const LIC_DEMO=');
const afterLicencePanel = script.indexOf('const infoOpen=', licencePanel);
if (licencePanel < 0 || afterLicencePanel < 0) throw new Error('Legacy licence panel missing');
script = script.slice(0, licencePanel) + `
function licInfo(){
  const info=window.lumenCloud.initial;
  $('#lic-info').innerHTML='<dt>Subscription</dt><dd>'+esc(info.access.label)+'</dd>'+
    '<dt>Workshop</dt><dd>'+esc(info.workshop)+'</dd>'+
    '<dt>Account</dt><dd><a href="/portal">Manage subscription</a></dd>';
}
` + script.slice(afterLicencePanel);
change("function licenceAccepted(){const a=S.set.licence;", "function licenceAccepted(){return 'Subscription terms are managed in the account portal.'} function legacyLicenceAccepted(){const a=S.set.licence;");
change("function docRows(q){const c=quoteCalc(q);", "function docRows(q){if(q.issue && q.status!=='Draft')return q.issue.document;const c=quoteCalc(q);");
// Issued snapshots are derived data, not a customer edit. Opening, printing or
// invoicing an unchanged quote must not reprice it using newer material rates.
change("['saved','net','total','cost','margin'].forEach", "['saved','net','total','cost','margin','issue'].forEach");
change("const c=quoteCalc(q),rec={...structuredClone(q),saved:new Date().toISOString()",
  "const issued=!asDraft&&old?.issue&&old.status!=='Draft'&&noSt(old)===noSt(q)?old:null;\n  const c=issued||quoteCalc(q),rec={...structuredClone(q),saved:issued?issued.saved:new Date().toISOString()");
change("const i=S.quotes.findIndex(x=>x.id===q.id);", "delete rec.issue;if(q.status!=='Draft')rec.issue=issued?.issue||{settings:documentSettings(),document:docRows(rec)};const i=S.quotes.findIndex(x=>x.id===q.id);");
change("function quoteDoc(q){const d=docRows(q),valid=", "function documentSettings(){const {biz,gst,currency,lang,bizIdName,taxIdName,taxName,bankCode,terms,quoteValid,minCharge}=S.set;return structuredClone({biz,gst,currency,lang,bizIdName,taxIdName,taxName,bankCode,terms,quoteValid,minCharge})}\nfunction withDocumentSettings(settings,render){if(!settings)return render();const current=S.set;S.set={...current,...settings};try{return render()}finally{S.set=current}}\nfunction quoteDoc(q){return withDocumentSettings(q.status==='Draft'?null:q.issue?.settings,()=>renderQuoteDocument(q))}\nfunction renderQuoteDocument(q){const d=docRows(q),valid=");
change("function invoiceDoc(i){const b=S.set.biz;", "function invoiceDoc(i){return withDocumentSettings(i.documentSettings,()=>renderInvoiceDocument(i))}\nfunction renderInvoiceDocument(i){const b=S.set.biz;");
change("S.invoices.unshift(inv);setQuoteStatus", "inv.documentSettings=rec.issue?.settings||documentSettings();S.invoices.unshift(inv);setQuoteStatus");
change("items:c.items,sums:[['Subtotal',c.net]],net:c.net,gst:c.gst,total:c.total});", "items:c.items,sums:[['Subtotal',c.net]],net:c.net,gst:c.gst,total:c.total,documentSettings:documentSettings()});");
change("save();applyTheme();settingsStart();toast('Backup restored.');render();updateSetBar()", "save();applyTheme();settingsStart();toast('Backup loaded. Wait for the cloud save confirmation.');render();updateSetBar()");
change("const userTag=()=>String(S.set.user||(S.set.licence&&S.set.licence.name)||'').trim();", "const userTag=()=>String(S.set.user||window.lumenCloud.initial.email).trim();");

// The standalone app can dispatch arbitrary Windows paths. The hosted app uses
// browser-granted folder handles scoped to the signed-in workshop instead.
change("const FSH=webHost?'desk':window.showDirectoryPicker&&window.showOpenFilePicker&&window.indexedDB?'fsa':'';",
  "const FSH=window.showDirectoryPicker&&window.showOpenFilePicker&&window.indexedDB?'fsa':'';");
change("indexedDB.open('lumen-quote-folders',1)", "indexedDB.open('lumen-quote-folders:'+window.lumenCloud.initial.workshopId,1)");
change("indexedDB.open('lumen-quote-drawings',1)", "indexedDB.open('lumen-quote-drawings:'+window.lumenCloud.initial.workshopId,1)");
change("return new Promise(res=>{if(!webHost){res(null);return}const rid=++wfN;wfCb[rid]=res;webHost.postMessage('fs|'+JSON.stringify({...args,op,rid}))})}",
  "return Promise.resolve({ok:false,error:'Use Chrome or Edge to select and manage local job folders.'})}");
change("let wfRoot='',wfTop='',wfN=0;const wfCb={};", "let wfRoot='',wfTop='';");
change("if(e.data&&typeof e.data==='object'){if(e.data.t==='fs'){const f=wfCb[e.data.rid];delete wfCb[e.data.rid];if(f)f(e.data)}return}",
  "if(e.data&&typeof e.data==='object')return;");
change("    if(webHost&&path)wfEnsure('draft').then(f=>f&&fsCall('copyin',{path:f,src:path}));\n", "");
change("if(/\\.(pdf|png|jpe?g|gif|webp|svg|txt)$/i.test(nm))window.open(u,'_blank');",
  "if(!webHost&&/\\.(pdf|png|jpe?g|gif|webp|txt)$/i.test(nm))window.open(u,'_blank','noopener,noreferrer');");
change("Printed on the job sheet. In the desktop app, or in Chrome or Edge, click a folder icon to choose the folder; drawings are copied into it and documents can be added.",
  "Printed on the job sheet. Open Ida Lume in Chrome or Edge to select a local folder and add documents.");

// Material names are user-supplied. Group them without inherited object keys.
change('grp=a=>{const G={};', 'grp=a=>{const G=Object.create(null);');
change('G[x.mat]||(G[x.mat]={})', 'G[x.mat]||(G[x.mat]=Object.create(null))');
change("+', ex '+TX()", "+', ex '+esc(TX())");
change("'ex '+TX()", "'ex '+esc(TX())");
change('return isNaN(d)?s:d.toLocaleDateString', "return isNaN(d)?'—':d.toLocaleDateString");
change("function lcCsv(its){const q=v=>{v=String(v??'');",
  "function lcCsv(its){const q=v=>{const text=typeof v==='string';v=String(v??'');if(text&&/^[\\s]*[=+@-]|^[\\t\\r\\n]/.test(v))v=\"'\"+v;");

// The acceptance drawer can be open across autosave ticks. Only commit its new
// job and status change after the customer confirms acceptance.
change("function acceptDialog(r,after){const prev=r.status,{job:j,existed}=makeJob(r);",
  "function acceptDialog(r,after){const prev=r.status,ref=r.ref,draftRef=S.draft?.ref;pendingJob=r.id;const {job:j,existed}=makeJob(r);if(existed)pendingJob=null;");
change("{quoteId:r.id,prev},after}", "{quoteId:r.id,prev,ref,draftRef},after}");
change("setQuoteStatus(acc.quoteId,acc.prev);close();", "const q=S.quotes.find(r=>r.id===acc.quoteId);if(q)q.ref=acc.ref;if(S.draft?.id===acc.quoteId)S.draft.ref=acc.draftRef;pendingJob=null;setQuoteStatus(acc.quoteId,acc.prev);close();");
change("if(acc)$('#jd-accept').onclick=()=>{close();", "if(acc)$('#jd-accept').onclick=()=>{pendingJob=null;save();close();");
change("<button class=\"btn\" id=\"jd-inv\">Create invoice</button>${acc?", "<button class=\"btn\" id=\"jd-inv\"${acc?' disabled':''}>Create invoice</button>${acc?");
change("function closeState(){return settingsDirty()?", "function closeState(){return pendingJob?'job':settingsDirty()?");

for (const name of ['TX()', 's[0]', 'i.qty', 'l.qty', 'j.status']) {
  // These values originate in workshop records, including records imported from older builds.
  script = script.replaceAll('${' + name + '}', '${esc(' + name + ')}');
}
export const workbenchJS = script.replace(/Lumen Quote(?! Backups)/g, 'Ida Lume') + '\nwindow.lumenCloud.closeSave = persistNow;\n';
const pricingStart = script.indexOf('const matById=');
const pricingEnd = script.indexOf('/* Change one markup', pricingStart);
if (pricingStart < 0 || pricingEnd < 0) throw new Error('Pricing source missing');
export const calculateQuote = new Function('q', 'S',
  'const n=v=>+v||0,r2=v=>Math.round((v+Number.EPSILON)*100)/100;' +
  script.slice(pricingStart, pricingEnd) + '\nreturn quoteCalc(q);');
