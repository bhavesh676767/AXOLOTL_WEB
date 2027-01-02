import { supabase } from './supabase.js';

export const registrationFields = [
  ['registered_at', 'Registered'], ['full_name', 'Name'], ['email', 'Email'],
  ['phone', 'Phone'], ['age', 'Age'], ['skills', 'Skills'],
  ['bio', 'Bio'], ['social_links', 'Social links'], ['avatar_path', 'Profile photo'],
  ['profile_color', 'Profile color'], ['email_confirmed_at', 'Email confirmed'],
  ['last_sign_in_at', 'Last sign-in'], ['profile_updated_at', 'Profile updated'],
  ['referral_code', 'Referral code'], ['referrer_name', 'Referred by'],
  ['referral_joined_at', 'Referral joined'], ['referred_count', 'Referrals joined'],
  ['is_admin', 'Admin'], ['id', 'User ID'],
];

export async function loadAdminRegistrations() {
  const all = [];
  for (;;) {
    const { data, error } = await supabase.rpc('admin_registrations', { page_offset: all.length, page_size: 200 });
    if (error) throw new Error(error.code === '42501' ? 'Admin access required.' : 'Registrations could not load. Please retry.');
    if (!data.length) return all;
    const { data: profiles, error: skillsError } = await supabase.from('member_profiles').select('id,skills').in('id', data.map((row) => row.id));
    if (skillsError) throw new Error('Registration skills could not load. Please retry.');
    const byId = new Map((profiles || []).map((item) => [item.id, item.skills || []]));
    all.push(...data.map((row) => ({ ...row, skills: byId.get(row.id) || [] })));
    if (data.length < 200) return all;
  }
}

export async function loadAdminModeration() {
  const { data, error } = await supabase.rpc('admin_moderation_status');
  if (error?.code === 'PGRST202') return { __unavailable: true };
  if (error) throw new Error('Moderation status could not load. Please retry.');
  return Object.fromEntries((data || []).map((row) => [row.user_id, row]));
}

export async function moderateMember({ targetId, action, reason, hours, fields }) {
  const { data, error } = await supabase.functions.invoke('admin-moderation', {
    body: { targetId, action, reason, ...(hours ? { hours } : {}), ...(fields ? { fields } : {}) },
  });
  if (error || !data?.ok) throw new Error(data?.error || 'Could not save that change. Please retry.');
}

function valueOf(row, key) {
  const value = row[key];
  return Array.isArray(value) ? value.join(' | ') : value == null ? '' : String(value);
}

function escapeXml(value) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]);
}

function columnName(index) {
  let name = '';
  for (let number = index + 1; number > 0; number = Math.floor((number - 1) / 26)) name = String.fromCharCode(65 + (number - 1) % 26) + name;
  return name;
}

async function xlsxBlob(rows) {
  const { zipSync, strToU8 } = await import('fflate');
  const values = [registrationFields.map(([, label]) => label), ...rows.map((row) => registrationFields.map(([key]) => valueOf(row, key)))];
  const sheetRows = values.map((cells, rowIndex) => `<row r="${rowIndex + 1}">${cells.map((value, columnIndex) => `<c r="${columnName(columnIndex)}${rowIndex + 1}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`).join('')}</row>`).join('');
  const end = `${columnName(registrationFields.length - 1)}${values.length}`;
  const files = {
    '[Content_Types].xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Registrations" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels': '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${end}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${sheetRows}</sheetData><autoFilter ref="A1:${end}"/></worksheet>`,
  };
  return new Blob([zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(xml)])), { level: 6 })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

function csvCell(value) {
  const safe = /^[\s\x00-\x1f]*[=+@-]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function downloadRegistrations(rows, format) {
  let blob;
  if (format === 'xlsx') blob = await xlsxBlob(rows);
  else if (format === 'json') blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8' });
  else {
    const lines = [registrationFields.map(([, label]) => csvCell(label)).join(','), ...rows.map((row) => registrationFields.map(([key]) => csvCell(valueOf(row, key))).join(','))];
    blob = new Blob(['\uFEFF', lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `axolotl-registrations-${new Date().toISOString().slice(0, 10)}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
