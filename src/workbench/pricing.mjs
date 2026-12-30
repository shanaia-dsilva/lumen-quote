const n = value => +value || 0;
const r2 = value => Math.round((value + Number.EPSILON) * 100) / 100;

export function createPricing(getState) {
  const matById=id=>getState().mats.find(m=>m.id===id);
  const rowOf=(m,t)=>m?m.rows.find(r=>Math.abs(n(r.t)-n(t))<1e-6)||null:null;
  /* Machine cost per hour: worked out from the machine figures, or a rate the user types (mode 'own'). */
  function machineRate(st=getState().set){const m=st.machine,hrs=Math.max(1,n(m.hoursYr));
    if(m.mode==='own'){const machine=n(m.ownRate),operator=m.ownInclOp?0:n(st.operatorHr)*n(st.attend)/100;return {parts:[['Your hourly rate',machine]],machine,operator,total:machine+operator,own:true}}
    const parts=[['Depreciation',n(m.price)/Math.max(1,n(m.years))/hrs],['Power',n(m.kw)*n(m.kwh)],['Laser tube wear',n(m.tubeLife)>0?n(m.tubeCost)/n(m.tubeLife):0],['Consumables',n(m.consHr)],['Maintenance',n(m.maintYr)/hrs],['Shop overhead',n(m.overheadHr)]];
    const machine=parts.reduce((s,p)=>s+p[1],0),operator=n(st.operatorHr)*n(st.attend)/100;
    return {parts,machine,operator,total:machine+operator}}
  function discountFor(q){for(const d of getState().set.discounts||[])if(q>=n(d[0])&&q<=n(d[1]))return n(d[2]);return 0}
  function lineCalc(l,q){
    const st=getState().set,m=matById(l.mat),row=rowOf(m,l.t),qty=Math.max(1,Math.round(n(l.qty)||1)),mr=machineRate();
    let mat=0,area=0,sheets=0;
    if(row&&l.basis==='area'){area=n(l.L)*n(l.W)/1e6;const sa=n(row.L)*n(row.W)/1e6;sheets=sa>0?area*qty*(1+n(st.scrap)/100)/sa:0;mat=sheets*n(row.cost)}
    else if(row&&l.basis==='sheets'){sheets=n(l.sheets);mat=sheets*n(row.cost)}
    const laserMin=(n(l.cutMin)+n(l.engMin))*(l.timeBasis==='job'?1:qty);
    const machine=laserMin/60*mr.machine,operator=laserMin/60*mr.operator;
    const setup=n(l.setupMin)/60*n(st.operatorHr),design=n(l.designMin)/60*n(st.designHr),extra=n(l.extra);
    /* Bending: bends per part × the part's rate per bend (Settings' default unless changed for this part) × quantity. Marked up as processing. */
    const bend=n(l.bends)*(l.bendRate===undefined||l.bendRate===''?n(st.bendRate):n(l.bendRate))*qty;
    const cost=mat+machine+operator+setup+design+bend+extra;
    const mm=1+n(q.matMk)/100,pm=1+n(q.procMk)/100;
    const sell=r2(mat*mm+(machine+operator+setup+design+bend)*pm+extra*mm);
    return {m,row,qty,area,sheets,mat,laserMin,machine,operator,setup,design,bend,extra,cost,sell,each:sell/qty,qtyDisc:discountFor(qty)}}
  function quoteCalc(q){
    const st=getState().set,lines=(q.lines||[]).map(l=>lineCalc(l,q)),man=n(q.manDisc);
    const parts={mat:0,machine:0,operator:0,setup:0,design:0,bend:0,extra:0,delivery:0};
    let sub=0,disc=0,cost=0,laserMin=0,qty=0;
    for(const c of lines){sub+=c.sell;c.discPct=Math.min(100,c.qtyDisc+man);c.disc=r2(c.sell*c.discPct/100);disc+=c.disc;cost+=c.cost;laserMin+=c.laserMin;qty+=c.qty;for(const k in parts)if(k in c)parts[k]+=c[k]}
    const after=sub-disc,rushAmt=q.rush?r2(after*n(st.rush)/100):0,deliv=n(q.delivery);
    const raw=r2(after+rushAmt+deliv);let net=raw;const minApplied=lines.length>0&&raw<n(st.minCharge);if(minApplied)net=n(st.minCharge);
    parts.delivery=deliv;cost+=deliv;
    const gst=r2(net*n(st.gst)/100),total=r2(net+gst),profit=net-cost;
    return {lines,parts,sub:r2(sub),disc:r2(disc),rushAmt,deliv,raw,net,minApplied,gst,total,cost,profit,margin:net>0?profit/net*100:0,markup:cost>0?profit/cost*100:0,laserMin,qty}}
  return { matById, rowOf, machineRate, lineCalc, quoteCalc };
}

export function calculateQuote(quote, state) {
  return createPricing(() => state).quoteCalc(quote);
}
