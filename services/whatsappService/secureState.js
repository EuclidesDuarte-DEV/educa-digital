import { DatabaseSync } from 'node:sqlite';
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto';
import { BufferJSON, initAuthCreds, proto } from '@whiskeysockets/baileys';

// Apenas no host do gateway. Nem as chaves Signal nem os identificadores ficam em claro no volume.
export function openSecureState(path, secret) {
  if (!/^[0-9a-f]{64}$/i.test(secret)) throw Error('Chave da sessão inválida.');
  const key = Buffer.from(secret, 'hex');
  const db = new DatabaseSync(path);
  db.exec('PRAGMA secure_delete=ON; CREATE TABLE IF NOT EXISTS auth (k TEXT PRIMARY KEY, v BLOB NOT NULL)');
  const address = id => createHmac('sha256', key).update('index:'+id).digest('hex');
  function read(id) {
    const row = db.prepare('SELECT v FROM auth WHERE k=?').get(address(id));
    if (!row) return null;
    const blob = Buffer.from(row.v);
    const decipher = createDecipheriv('aes-256-gcm', key, blob.subarray(0,12));
    decipher.setAAD(Buffer.from(id));
    decipher.setAuthTag(blob.subarray(12,28));
    const clear = Buffer.concat([decipher.update(blob.subarray(28)),decipher.final()]);
    return JSON.parse(clear.toString(), BufferJSON.reviver);
  }
  function write(id,value) {
    if (value == null) return db.prepare('DELETE FROM auth WHERE k=?').run(address(id));
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm',key,iv);
    cipher.setAAD(Buffer.from(id));
    const encrypted = Buffer.concat([cipher.update(JSON.stringify(value,BufferJSON.replacer)),cipher.final()]);
    db.prepare('INSERT OR REPLACE INTO auth VALUES(?,?)').run(address(id),Buffer.concat([iv,cipher.getAuthTag(),encrypted]));
  }
  let creds;
  try {
    creds=read('creds');
    if (!creds && db.prepare('SELECT 1 FROM auth LIMIT 1').get()) throw Error('Não foi possível abrir a sessão existente.');
    if (!creds) { creds=initAuthCreds(); write('creds',creds); }
  } catch(error) { db.close(); throw error; }
  const keys = {
    async get(type,ids) {
      const results=Object.create(null);
      for (const id of ids) {
        const value=read(type+':'+id);
        results[id]=value && type==='app-state-sync-key' ? proto.Message.AppStateSyncKeyData.fromObject(value) : value;
      }
      return results;
    },
    async set(data) {
      db.exec('BEGIN IMMEDIATE');
      try {
        for (const [type,entries] of Object.entries(data))
          for (const [id,value] of Object.entries(entries)) write(type+':'+id,value);
        db.exec('COMMIT');
      } catch(error) { db.exec('ROLLBACK'); throw error; }
    }
  };
  return { state:{creds,keys}, saveCreds:async()=>write('creds',creds), close:()=>db.close() };
}
