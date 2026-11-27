// نسخة احتياطية آمنة من الداتابيز (حتى والسيرفر شغال): npm run backup
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from '../lib/db.js';

const dir = path.join(DATA_DIR, 'backups');
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const file = path.join(dir, `xeno-${stamp}.db`);
db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
// احتفظ بآخر 30 نسخة فقط
const all = fs.readdirSync(dir).filter((f) => f.endsWith('.db')).sort();
for (const f of all.slice(0, Math.max(0, all.length - 30))) fs.unlinkSync(path.join(dir, f));
console.log('تم عمل نسخة احتياطية:', file);
