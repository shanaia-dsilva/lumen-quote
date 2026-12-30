import { Problem, scope } from './workspace.mjs';

export const maxDrawingBytes = 8 * 1024 * 1024;
const workshopQuota = 256 * 1024 * 1024;

export function drawingName(header) {
  let name;
  try { name = decodeURIComponent(header || ''); }
  catch { throw new Problem(422, 'Invalid drawing filename.'); }
  if (!name || name.length > 240 || /^[.]{1,2}$|[\x00-\x1f\x7f/\\]/.test(name)) {
    throw new Problem(422, 'Invalid drawing filename.');
  }
  return name;
}

export async function readDrawing(client, workshop, id) {
  await scope(client, workshop);
  const { rows: [drawing] } = await client.query(
    'SELECT filename,contents FROM workshop_drawings WHERE workshop_id=$1 AND id=$2', [workshop, id]);
  if (!drawing) throw new Problem(404, 'Drawing not found.');
  return drawing;
}

// The caller locks the workshop while checking access and the quota.
export async function writeDrawing(client, workshop, id, filename, contents) {
  if (!contents.length) throw new Problem(422, 'The drawing file is empty.');
  await scope(client, workshop);
  const { rows: [existing] } = await client.query(`SELECT filename=$3 AND contents=$4 AS same
    FROM workshop_drawings WHERE workshop_id=$1 AND id=$2`, [workshop, id, filename, contents]);
  if (existing?.same) return;
  if (existing) throw new Problem(409, 'A different drawing already uses this ID.');
  const { rows: [usage] } = await client.query(`SELECT COALESCE(sum(octet_length(contents)), 0) AS bytes
    FROM workshop_drawings WHERE workshop_id=$1`, [workshop]);
  if (Number(usage.bytes) + contents.length > workshopQuota) throw new Problem(413, 'This workshop has reached its drawing storage limit.');
  await client.query('INSERT INTO workshop_drawings(workshop_id,id,filename,contents) VALUES($1,$2,$3,$4)', [workshop, id, filename, contents]);
}
