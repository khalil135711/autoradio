# AutoRadio

An Android app for a car radio (head unit), built with web technologies (Vite + Capacitor). The interface is in French!.

<img width="1920" height="886" alt="Bildschirmfoto 2026-11-26 um 20 31 39" src="https://github.com/user-attachments/assets/4a205a1f-882e-44e3-a912-a332fb6a2d30" />

<img width="1920" height="944" alt="Bildschirmfoto 2026-11-26 um 20 31 51" src="https://github.com/user-attachments/assets/1ef0b522-2f4b-47c2-8005-afcaab38eb84" />


## Features

| Tab | What it does |
|---|---|
| 🏠 **Accueil** | Live speedometer (km/h), live trip meter (km, fuel cost, € per km), OBD status, now-playing track, shortcuts to all pages |
| 🎵 **Musique** | Pick MP3 files from the device, play them as a playlist with automatic next track |
| 🧭 **Navigation** | In-app map with your GPS position, address search or tap-to-set destination, route with distance and duration, trip cost, offline tile download |
| 🔧 **Diagnostic** | Connects to a BLE ELM327 OBD-II adapter over Bluetooth, reads and clears fault codes, shows French descriptions for common codes |
| ⛽ **Coût trajet** | Cost of a trip from distance, consumption (L/100 km), price per litre and highway toll |
| ☀️/🌙 | Night / light mode, remembered between launches (first launch follows the system setting) |

### Live trip cost
On the Home page press **Démarrer le trajet**. The app adds up the kilometres from the GPS and shows the fuel cost so far, the cost per km (consumption × price per litre), and the total including the toll if one is entered. GPS fixes less accurate than 30 m and movements under 5 m are ignored.

## Tech stack

- [Vite](https://vite.dev) for the web build
- [Capacitor 7](https://capacitorjs.com) to package it as an Android app
- [Leaflet](https://leafletjs.com) + OpenStreetMap tiles for the map
- `@capacitor/geolocation` for GPS
- `@capacitor-community/bluetooth-le` for the OBD adapter

## Getting started

Requirements: Node.js 18+ and, for Android, Android Studio.

```bash
npm install
npm run dev              # run in the browser (Chrome)
```

### Build for Android

```bash
npm run android:add      # once
npm run android:sync     # build web + copy into the Android project
npm run android:open     # open Android Studio, then press Run
```

Add these lines to `android/app/src/main/AndroidManifest.xml` (inside `<manifest>`):

```xml
<uses-permission android:name="android.permission.BLUETOOTH_SCAN" />
<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />
<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />
<uses-feature android:name="android.hardware.bluetooth_le" android:required="false" />
```

To get an APK: Android Studio → Build → Build APK(s). Install it on the radio with a USB stick or `adb install`.

## Testing

1. **Browser:** `npm run dev`, then use DevTools → Sensors to fake a GPS position and speed.
2. **Emulator:** Android Studio emulator → ⋯ → Location → Routes, to simulate driving.
3. **Real device:** debug via `chrome://inspect` in Chrome on your PC.
4. **OBD:** needs a real **BLE** ELM327 adapter plugged into the car with the ignition on.

## Project structure

```
index.html          tabs and layout
src/main.js         tabs, music, theme, live speed and trip cost, OBD buttons
src/nav.js          map, GPS tracking, routing, offline tile cache
src/obd.js          ELM327 BLE connection, fault code reading (mode 03) and clearing (mode 04)
src/style.css       styles with night / light themes
capacitor.config.json
```

## Limitations

- **OBD adapters:** only **BLE** ELM327 adapters work. Classic Bluetooth adapters need a different plugin. Only 9 common fault codes have French descriptions; others show a generic message.
- **Routing needs internet.** It uses the public OSRM demo server, which is for testing only. Offline, the app shows a straight-line estimate (× 1.3) instead. A production app needs its own routing server or an on-device engine (e.g. Valhalla, GraphHopper).
- **Offline map:** the tile download is capped at 400 tiles because the OpenStreetMap tile server does not allow bulk downloads. For a real product use your own tile source (e.g. MapTiler, PMTiles).
- **No turn-by-turn voice guidance.**
- **Music is not saved:** picked files must be selected again after restarting the app (a future version could store them in IndexedDB or the Capacitor Filesystem).
- **Address search** uses Nominatim and needs internet.
- Not tested on a real car radio yet. Safety: do not operate the app while driving.

## Ideas for next steps

- Voice turn-by-turn instructions
- Persistent playlists
- Live OBD dashboard (RPM, coolant temperature) and real consumption from OBD data
- Automatic night mode by time of day
- Offline routing
