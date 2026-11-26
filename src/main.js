import * as obd from './obd.js';
import { initNav } from './nav.js';
const $ = id => document.getElementById(id);

// Onglets
function showTab(name) {
  document.querySelectorAll('nav button,.tab').forEach(e => e.classList.remove('active'));
  document.querySelector(`nav [data-tab="${name}"]`).classList.add('active');
  $(name).classList.add('active');
  window.dispatchEvent(new Event('tabshown'));
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => showTab(b.dataset.tab));
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => showTab(b.dataset.go));

// Musique
let tracks = [], idx = 0;
$('mp3in').onchange = e => {
  tracks = tracks.concat([...e.target.files].map(f => ({ name: f.name, url: URL.createObjectURL(f) })));
  renderList(); if (!$('player').src) play(0);
};
function renderList() {
  $('playlist').innerHTML = '';
  tracks.forEach((t, i) => { const li = document.createElement('li'); li.textContent = t.name;
    if (i === idx) li.className = 'cur'; li.onclick = () => play(i); $('playlist').appendChild(li); });
}
function play(i) { idx = i; $('player').src = tracks[i].url; $('player').play(); renderList(); $('hNow').textContent = '🎵 ' + tracks[i].name; }
$('player').onended = () => { if (idx + 1 < tracks.length) play(idx + 1); };


// OBD
const log = t => $('obdOut').textContent = t;
$('obdConnect').onclick = async () => {
  try { log('Connexion…'); await obd.connect(); log('Connecté ✔'); $('hObd').textContent = '✔';
    $('obdRead').disabled = $('obdClear').disabled = false; } catch (e) { log('Erreur : ' + e.message); }
};
$('obdRead').onclick = async () => {
  try { const c = await obd.readDTC();
    log(c.length ? c.map(x => `${x.code} : ${x.desc}`).join('\n') : 'Aucun code défaut ✔'); $('hObd').textContent = c.length ? c.length + ' ⚠️' : '0 ✔'; } catch (e) { log('Erreur : ' + e.message); }
};
$('obdClear').onclick = async () => {
  if (confirm('Effacer les codes défaut ?')) { try { await obd.clearDTC(); log('Codes effacés.'); } catch (e) { log('Erreur : ' + e.message); } }
};

// Coût du trajet
function cost() {
  const d = +$('dist').value, c = +$('conso').value, p = +$('prix').value, t = +$('peage').value;
  const litres = d * c / 100, carb = litres * p;
  return { litres, carb, t, total: carb + t };
}
$('calc').onclick = () => {
  const k = cost();
  $('res').innerHTML = `Carburant : ${k.litres.toFixed(2)} L → <b>${k.carb.toFixed(2)} €</b><br>Péage : ${k.t.toFixed(2)} €<br>Total : <b>${k.total.toFixed(2)} €</b>`;
};

// Mode nuit / clair
let theme = localStorage.getItem('theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
function applyTheme() {
  document.documentElement.dataset.theme = theme;
  $('theme').textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem('theme', theme);
}
$('theme').onclick = () => { theme = theme === 'dark' ? 'light' : 'dark'; applyTheme(); };
applyTheme();

// Vitesse et coût du trajet en temps réel
const trip = { on: false, km: 0, last: null };
let lastFix = null;
const hav = (a, b) => {
  const r = x => x * Math.PI / 180, R = 6371;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const perKm = () => (+$('conso').value || 0) / 100 * (+$('prix').value || 0);

function onPos(p) {
  const cur = { lat: p.latitude, lng: p.longitude, t: p.timestamp || Date.now() };
  let kmh = p.speed != null && p.speed >= 0 ? p.speed * 3.6
    : lastFix ? hav(lastFix, cur) / Math.max((cur.t - lastFix.t) / 3.6e6, 1e-6) : 0;
  if (kmh < 2) kmh = 0; // bruit GPS à l'arrêt
  lastFix = cur;
  $('hSpeed').textContent = Math.round(kmh);
  $('mapSpeed').textContent = Math.round(kmh) + ' km/h';
  if (trip.on && (p.accuracy == null || p.accuracy <= 30) && kmh > 0) {
    if (trip.last) { const d = hav(trip.last, cur); if (d >= 0.005) { trip.km += d; trip.last = cur; } }
    else trip.last = cur;
    renderTrip();
  }
}
function renderTrip() {
  const fuel = trip.km * perKm(), toll = +$('peage').value || 0;
  $('tKm').textContent = trip.km.toFixed(1);
  $('tCost').textContent = fuel.toFixed(2);
  $('tPerKm').textContent = perKm().toFixed(2);
  $('tTotal').textContent = toll ? `Avec péage (${toll.toFixed(2)} €) : ${(fuel + toll).toFixed(2)} €` : '';
}
$('tStart').onclick = () => {
  trip.on = !trip.on; if (!trip.on) trip.last = null;
  $('tStart').textContent = trip.on ? '⏸ Pause' : '▶️ Reprendre le trajet';
};
$('tReset').onclick = () => { trip.km = 0; trip.last = null; renderTrip(); };
['conso', 'prix', 'peage'].forEach(id => $(id).addEventListener('input', renderTrip));
renderTrip();

// Navigation : l'itinéraire remplit la distance et calcule le coût
initNav(onPos, (km, min, estimated) => {
  $('dist').value = km.toFixed(1);
  const k = cost();
  $('calc').click();
  $('hTrip').textContent = km.toFixed(0) + ' km · ' + k.total.toFixed(2) + ' €';
  $('navInfo').innerHTML = `${estimated ? '⚠️ Estimation hors ligne (ligne droite × 1,3)<br>' : ''}` +
    `Distance : <b>${km.toFixed(1)} km</b>${min ? ` · Durée : <b>${Math.round(min)} min</b>` : ''}<br>` +
    `Coût : <b>${k.total.toFixed(2)} €</b> (carburant ${k.carb.toFixed(2)} € + péage ${k.t.toFixed(2)} €)`;
});

