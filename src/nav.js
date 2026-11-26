import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Geolocation } from '@capacitor/geolocation';

const $ = id => document.getElementById(id);
const info = t => ($('navInfo').textContent = t);
const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';

// Tuiles : cache d'abord (hors ligne), sinon réseau puis mise en cache
async function tileBlob(url) {
  const c = await caches.open('tiles');
  let r = await c.match(url);
  if (!r) { r = await fetch(url); await c.put(url, r.clone()); }
  return r.blob();
}
const CachedLayer = L.TileLayer.extend({
  createTile(coords, done) {
    const img = document.createElement('img');
    tileBlob(this.getTileUrl(coords)).then(b => { img.src = URL.createObjectURL(b); done(null, img); }).catch(e => done(e, img));
    return img;
  },
});

let map, me, destMarker, routeLayer, pos, dest, follow = true;

export function initNav(onPos, onRoute) {
  map = L.map('map', { zoomControl: true }).setView([48.5, 8], 5);
  new CachedLayer(TILES, { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
  window.addEventListener('tabshown', () => setTimeout(() => map.invalidateSize(), 50));
  map.on('dragstart', () => (follow = false));
  map.on('click', e => setDest(e.latlng));
  $('geo').onclick = () => { follow = true; if (pos) map.setView(pos, 16); };
  $('search').onclick = geocode;
  $('route').onclick = () => route(onRoute);
  $('dl').onclick = downloadArea;
  track(onPos);
}

async function track(onPos) {
  try { await Geolocation.requestPermissions(); } catch { /* web : pas nécessaire */ }
  try {
    await Geolocation.watchPosition({ enableHighAccuracy: true }, (p, err) => {
      if (!p) return info('GPS : ' + (err?.message || 'pas de signal'));
      pos = L.latLng(p.coords.latitude, p.coords.longitude);
      if (!me) { me = L.circleMarker(pos, { radius: 9, color: '#fff', weight: 3, fillColor: '#2b6', fillOpacity: 1 }).addTo(map); map.setView(pos, 15); }
      else me.setLatLng(pos);
      if (follow) map.panTo(pos);
      onPos({ ...p.coords, timestamp: p.timestamp });
      const kmh = p.coords.speed != null ? Math.round(p.coords.speed * 3.6) + ' km/h · ' : '';
      if (!routeLayer) info(`${kmh}Position : ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`);
    });
  } catch (e) { info('GPS indisponible : ' + e.message); }
}

function setDest(ll) {
  dest = ll;
  if (destMarker) destMarker.setLatLng(ll);
  else destMarker = L.circleMarker(ll, { radius: 9, color: '#fff', weight: 3, fillColor: '#e33', fillOpacity: 1 }).addTo(map);
}

async function geocode() {
  const q = $('dest').value.trim(); if (!q) return;
  try {
    const r = await (await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(q)}`)).json();
    if (!r.length) return info('Adresse introuvable.');
    setDest(L.latLng(+r[0].lat, +r[0].lon)); map.setView(dest, 14); follow = false;
  } catch { info('Recherche d\'adresse impossible hors ligne : touchez la carte pour choisir la destination.'); }
}

function draw(latlngs) {
  if (routeLayer) routeLayer.remove();
  routeLayer = L.polyline(latlngs, { color: '#39f', weight: 6 }).addTo(map);
  map.fitBounds(routeLayer.getBounds(), { padding: [30, 30] }); follow = false;
}

async function route(cb) {
  if (!pos) return info('Position GPS pas encore disponible.');
  if (!dest) return info('Choisissez une destination.');
  try {
    const u = `https://router.project-osrm.org/route/v1/driving/${pos.lng},${pos.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`;
    const rt = (await (await fetch(u)).json()).routes[0];
    draw(rt.geometry.coordinates.map(([x, y]) => [y, x]));
    cb(rt.distance / 1000, rt.duration / 60, false);
  } catch {
    draw([pos, dest]);
    cb(pos.distanceTo(dest) / 1000 * 1.3, null, true);
  }
}

// Téléchargement des tuiles de la zone visible (limité pour respecter la politique d'OSM)
const tx = (lng, z) => Math.floor((lng + 180) / 360 * 2 ** z);
const ty = (lat, z) => { const r = lat * Math.PI / 180; return Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * 2 ** z); };

async function downloadArea() {
  const b = map.getBounds().pad(0.3), urls = [], MAX = 400;
  for (let z = Math.max(map.getZoom() - 2, 8); z <= 16 && urls.length < MAX; z++) {
    const add = [];
    for (let x = tx(b.getWest(), z); x <= tx(b.getEast(), z); x++)
      for (let y = ty(b.getNorth(), z); y <= ty(b.getSouth(), z); y++) add.push(TILES.replace('{z}', z).replace('{x}', x).replace('{y}', y));
    if (urls.length + add.length > MAX) break;
    urls.push(...add);
  }
  let done = 0;
  for (let i = 0; i < urls.length; i += 4) {
    await Promise.all(urls.slice(i, i + 4).map(u => tileBlob(u).catch(() => {})));
    done = Math.min(i + 4, urls.length); info(`Téléchargement : ${done}/${urls.length} tuiles`);
  }
  info(`Zone enregistrée hors ligne (${urls.length} tuiles).`);
}
