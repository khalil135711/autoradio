import { BleClient } from '@capacitor-community/bluetooth-le';

// Adaptateurs ELM327 BLE courants : service FFF0, notify FFF1, write FFF2 (varie selon le modèle)
const SERVICES = ['0000fff0-0000-1000-8000-00805f9b34fb', '0000ffe0-0000-1000-8000-00805f9b34fb'];
const CHARS = {
  '0000fff0-0000-1000-8000-00805f9b34fb': { n: '0000fff1-0000-1000-8000-00805f9b34fb', w: '0000fff2-0000-1000-8000-00805f9b34fb' },
  '0000ffe0-0000-1000-8000-00805f9b34fb': { n: '0000ffe1-0000-1000-8000-00805f9b34fb', w: '0000ffe1-0000-1000-8000-00805f9b34fb' },
};
const enc = new TextEncoder(), dec = new TextDecoder();
let dev, svc, buf = '', waiter = null;

export async function connect() {
  await BleClient.initialize();
  dev = await BleClient.requestDevice({ optionalServices: SERVICES });
  await BleClient.connect(dev.deviceId);
  const services = await BleClient.getServices(dev.deviceId);
  svc = SERVICES.find(s => services.some(x => x.uuid.toLowerCase() === s));
  if (!svc) throw new Error('Service ELM327 introuvable (adaptateur Bluetooth classique non supporté).');
  await BleClient.startNotifications(dev.deviceId, svc, CHARS[svc].n, v => {
    buf += dec.decode(v);
    if (buf.includes('>') && waiter) { waiter(buf); waiter = null; buf = ''; }
  });
  for (const c of ['ATZ', 'ATE0', 'ATL0', 'ATSP0']) await send(c);
}

export function send(cmd) {
  return new Promise(async (resolve, reject) => {
    buf = '';
    const t = setTimeout(() => reject(new Error('Timeout')), 8000);
    waiter = r => { clearTimeout(t); resolve(r.replace(/[>\r]/g, '\n').trim()); };
    await BleClient.write(dev.deviceId, svc, CHARS[svc].w, new DataView(enc.encode(cmd + '\r').buffer));
  });
}

const FR = {
  P0300: 'Ratés d\'allumage multiples', P0171: 'Mélange trop pauvre (banc 1)', P0172: 'Mélange trop riche (banc 1)',
  P0420: 'Rendement catalyseur insuffisant', P0401: 'Débit EGR insuffisant', P0113: 'Capteur température air admission (signal haut)',
  P0335: 'Capteur position vilebrequin (défaut)', P0101: 'Débitmètre d\'air (plage/performance)', P0133: 'Sonde lambda lente',
};

export async function readDTC() {
  const raw = (await send('03')).replace(/\s/g, '').toUpperCase();
  if (raw.includes('NODATA')) return [];
  const data = raw.replace(/^43/, '').replace(/[^0-9A-F]/g, '');
  const codes = [];
  for (let i = 0; i + 4 <= data.length; i += 4) {
    const b = parseInt(data.slice(i, i + 4), 16);
    if (!b) continue;
    const t = 'PCBU'[b >> 14];
    const code = t + ((b >> 12) & 3) + (b & 0xfff).toString(16).toUpperCase().padStart(3, '0');
    codes.push({ code, desc: FR[code] || 'Description non disponible, consultez la base OBD-II' });
  }
  return codes;
}

export const clearDTC = () => send('04');
