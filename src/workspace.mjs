export const recordKinds = ['customers', 'mats', 'quotes', 'jobs', 'invoices', 'tasks'];
const recordID = /^[\w.-]{1,96}$/;
const object = value => value && typeof value === 'object' && !Array.isArray(value);
const documents = new Set(['quotes', 'jobs', 'invoices']);
const validViews = new Set(['home', 'quote', 'quotes', 'jobs', 'invoices', 'customers', 'materials', 'settings']);
export class Problem extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

export function validateState(state) {
  const invalid = () => { throw new Problem(422, 'The workshop data is invalid or exceeds the supported record limits.'); };
  function inspect(value, depth = 0) {
    if (depth > 16) invalid();
    if (typeof value === 'string' && value.length > 1_048_576) invalid();
    if (typeof value === 'number' && !Number.isFinite(value)) invalid();
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) invalid();
      if (['thumb', 'logo'].includes(key) && child && !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(child)) invalid();
      inspect(child, depth + 1);
    }
  }
  if (!object(state) || !object(state.set) || !object(state.set.biz) || !object(state.set.machine) ||
      !Array.isArray(state.set.discounts) || !validViews.has(state.view) ||
      (state.draft !== null && (!object(state.draft) || !Array.isArray(state.draft.lines))) ||
      (state.cats !== null && (!Array.isArray(state.cats) || state.cats.some(cat => typeof cat !== 'string')))) invalid();
  inspect(state);
  for (const kind of recordKinds) {
    const list = state[kind];
    if (!Array.isArray(list) || list.length > 5000) invalid();
    const ids = new Set(), numbers = new Set();
    for (const row of list) {
      if (!object(row) || typeof row.id !== 'string' || !recordID.test(row.id) || ids.has(row.id)) invalid();
      ids.add(row.id);
      if (documents.has(kind)) {
        if (typeof row.no !== 'string' || !row.no.trim() || row.no.length > 96 || numbers.has(row.no)) invalid();
        numbers.add(row.no);
      }
      const children = { mats: 'rows', quotes: 'lines', jobs: 'lines', invoices: 'items' }[kind];
      if (children && (!Array.isArray(row[children]) || row[children].length > 1000 || row[children].some(item => !object(item)))) invalid();
      if (kind === 'invoices' && (!object(row.cust) || !Array.isArray(row.sums) ||
        row.sums.some(item => !Array.isArray(item) || typeof item[0] !== 'string') ||
        ![row.net, row.gst, row.total].every(Number.isFinite) || Math.abs(row.net + row.gst - row.total) > 0.011)) invalid();
    }
  }
  return state;
}

export async function scope(client, workshopID) {
  await client.query("SELECT set_config('lumen.workshop_id', $1, true)", [workshopID]);
}
export async function readWorkspace(client, id) {
  const row = (await client.query('SELECT * FROM workshop_settings WHERE workshop_id=$1', [id])).rows[0];
  if (!row) return null;
  const state = { set: row.settings, cats: row.categories, draft: row.draft, view: row.view };
  for (const kind of recordKinds) state[kind] = [];
  const result = await client.query('SELECT kind,payload FROM workshop_records WHERE workshop_id=$1 ORDER BY kind,position', [id]);
  for (const item of result.rows) state[item.kind].push(item.payload);
  return state;
}

export async function saveWorkspace(client, id, state) {
  await client.query(
    `INSERT INTO workshop_settings VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT (workshop_id) DO UPDATE SET settings=$2,categories=$3,draft=$4,view=$5`,
    [id, JSON.stringify(state.set), state.cats === null ? null : JSON.stringify(state.cats), state.draft, state.view]
  );
  // Delete absent rows first, allowing a legacy backup to replace a record ID while preserving its number.
  const rows = recordKinds.flatMap(kind => state[kind].map((payload, position) => ({
    kind, record_id: payload.id, position, document_number: documents.has(kind) ? payload.no : null, payload
  })));
  const records = JSON.stringify(rows);
  await client.query(
    `DELETE FROM workshop_records r WHERE workshop_id=$1 AND NOT EXISTS (
       SELECT 1 FROM jsonb_to_recordset($2) AS x(kind text, record_id text)
       WHERE x.kind=r.kind AND x.record_id=r.record_id)`, [id, records]
  );
  await client.query(
    `INSERT INTO workshop_records (workshop_id,kind,record_id,position,document_number,payload)
     SELECT $1,x.* FROM jsonb_to_recordset($2) AS x(kind text,record_id text,position int,document_number text,payload jsonb)
     ON CONFLICT (workshop_id,kind,record_id) DO UPDATE SET
       position=excluded.position, document_number=excluded.document_number,payload=excluded.payload
     WHERE (workshop_records.position,workshop_records.document_number,workshop_records.payload)
       IS DISTINCT FROM (excluded.position,excluded.document_number,excluded.payload)`, [id, records]
  );
}
