import { readFileSync } from 'node:fs';

const legacy = readFileSync(new URL('../public/original.html', import.meta.url), 'utf8');
const start = legacy.indexOf('<script>');
const end = legacy.lastIndexOf('</script>');
export const workbenchHTML = legacy.slice(0, start) +
  '<link rel="stylesheet" href="/assets/cloud.css"><script src="/assets/cloud.js" defer></script>' + legacy.slice(end + 9);

let script = legacy.slice(start + 8, end);
function change(from, to) {
  if (!script.includes(from)) throw new Error('Legacy source adapter could not find ' + from.slice(0, 90));
  script = script.replace(from, () => to);
}
change("let d={};try{d=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch(e){d={}}", "let d=window.lumenCloud.initial.state||{};");
change("function persistNow(){clearTimeout(saveT);localStorage.setItem(KEY,JSON.stringify(persisted()))}",
  "function persistNow(){clearTimeout(saveT);return window.lumenCloud.save(persisted())}");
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
change("const c=quoteCalc(q),rec={...structuredClone(q),saved:", "delete q.issue;const c=quoteCalc(q),rec={...structuredClone(q),saved:");
change("const i=S.quotes.findIndex(x=>x.id===q.id);", "if(q.status!=='Draft')rec.issue={settings:documentSettings(),document:docRows(rec)};const i=S.quotes.findIndex(x=>x.id===q.id);");
change("function quoteDoc(q){const d=docRows(q),valid=", "function documentSettings(){const {biz,gst,currency,lang,bizIdName,taxIdName,taxName,bankCode,terms,quoteValid,minCharge}=S.set;return structuredClone({biz,gst,currency,lang,bizIdName,taxIdName,taxName,bankCode,terms,quoteValid,minCharge})}\nfunction withDocumentSettings(settings,render){if(!settings)return render();const current=S.set;S.set={...current,...settings};try{return render()}finally{S.set=current}}\nfunction quoteDoc(q){return withDocumentSettings(q.status==='Draft'?null:q.issue?.settings,()=>renderQuoteDocument(q))}\nfunction renderQuoteDocument(q){const d=docRows(q),valid=");
change("function invoiceDoc(i){const b=S.set.biz;", "function invoiceDoc(i){return withDocumentSettings(i.documentSettings,()=>renderInvoiceDocument(i))}\nfunction renderInvoiceDocument(i){const b=S.set.biz;");
change("S.invoices.unshift(inv);setQuoteStatus", "inv.documentSettings=rec.issue?.settings||documentSettings();S.invoices.unshift(inv);setQuoteStatus");
change("items:c.items,sums:[['Subtotal',c.net]],net:c.net,gst:c.gst,total:c.total});", "items:c.items,sums:[['Subtotal',c.net]],net:c.net,gst:c.gst,total:c.total,documentSettings:documentSettings()});");
change("save();applyTheme();settingsStart();toast('Backup restored.');render();updateSetBar()", "save();applyTheme();settingsStart();toast('Backup loaded. Wait for the cloud save confirmation.');render();updateSetBar()");
change("const userTag=()=>String(S.set.user||(S.set.licence&&S.set.licence.name)||'').trim();", "const userTag=()=>String(S.set.user||window.lumenCloud.initial.email).trim();");
for (const name of ['TX()', 's[0]', 'i.qty', 'j.status']) {
  // These values originate in workshop records, including records imported from older builds.
  script = script.replaceAll('${' + name + '}', '${esc(' + name + ')}');
}
export const workbenchJS = script + '\nwindow.lumenCloud.closeSave = persistNow;\n';
const pricingStart = script.indexOf('const matById=');
const pricingEnd = script.indexOf('/* Change one markup', pricingStart);
if (pricingStart < 0 || pricingEnd < 0) throw new Error('Pricing source missing');
export const calculateQuote = new Function('q', 'S',
  'const n=v=>+v||0,r2=v=>Math.round((v+Number.EPSILON)*100)/100;' +
  script.slice(pricingStart, pricingEnd) + '\nreturn quoteCalc(q);');
