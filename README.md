# Paschwerk

Würfelspiel im Browser mit Nuxt 4, Vue 3 und Tailwind 4. Als PWA installierbar,
lokale Partien laufen nach dem ersten Besuch auch offline.

## Starten

```sh
npm install
npm run dev        # http://localhost:3000
npm test
npm run typecheck
```

Ohne Supabase liegen Online-Räume im Arbeitsspeicher und sind nach einem Neustart weg.
Zum Testen mit dem Handy im selben WLAN: `npm run dev -- --host`.

## Online stellen

1. Supabase-Projekt in einer EU-Region anlegen und `supabase/migrations/0001_rooms.sql`
   im SQL-Editor ausführen.
2. Die drei Werte aus `.env.example` beim Hoster (z. B. Vercel) als Umgebungsvariablen
   eintragen. Sie müssen schon beim Build gesetzt sein.
3. Deployen. Vercel erkennt Nuxt automatisch.

`NUXT_SUPABASE_SECRET_KEY` umgeht alle Datenbankregeln und darf nie in den Browser.

Die Raum-Tests laufen auch gegen eine echte Datenbank. Sie legen dort Testräume an,
nimm also ein eigenes Testprojekt:

```sh
TEST_SUPABASE_URL=… TEST_SUPABASE_KEY=<Secret Key> npm test
```

## Aufbau

- `shared/engine/` – Regeln als reine Funktionen, für Browser und Server
- `shared/rooms.ts` – gemeinsame Typen für Räume
- `server/utils/roomService.ts` – Räume, Rechte, Würfeln
- `server/utils/roomStores.ts` – Speicher: RAM oder Supabase
- `app/transport/` – lokal oder online, gleiche Schnittstelle
- `app/composables/useRoom.ts` – Polling (1,5 s) und Realtime als Beschleuniger

Clients schicken nur Absichten samt Versionsnummer. Der Server würfelt, prüft mit
`reduce()` und speichert nur, wenn niemand dazwischenkam.

## KI-Gegner

Die Strategie steht in `shared/engine/bot.ts` und nutzt dieselben Absichten wie Menschen.

| Stufe | Vorgehen | Schnitt (Simulation) |
|---|---|---|
| Leicht | sammelt die häufigste Augenzahl, macht Fehler | ca. 145 |
| Mittel | maximiert die Punkte des laufenden Zugs | ca. 213 |
| Schwer | rechnet zusätzlich Bonus und Wert der offenen Felder ein | ca. 239 |

Online gibt ein Gerät den Takt vor, den Zug berechnet der Server. Der Gastgeber kann
die KI jederzeit für Abwesende einsetzen, Mitspieler nach 60 Sekunden Stillstand.

## Regeln

13 Felder, 3 Würfe pro Zug, 35 Bonus ab 63 Punkten oben, Full House 25,
Straßen 30 und 40, Fünferpasch 50. Ein Fünferpasch zählt nicht als Full House.

Weitere Fünferpasche (`rules.extraFives`, Standard: an) geben +50, wenn das Feld
Fünferpasch schon 50 Punkte hat. Ist auch das passende Zahlenfeld belegt, gilt der
Wurf unten als Joker für Full House und Straßen.
