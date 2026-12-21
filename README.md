# De Grote 2026 Show

Een gameshow voor oud en nieuw: het tv-scherm toont de show, iedereen speelt mee op zijn telefoon.

- `host.html` is het tv-scherm met de bediening van de presentator.
- `index.html` is het telefoonscherm waar spelers via de QR-code op uitkomen.
- `vragen.js` bevat de nieuwsfeiten van de tijdlijnronde.
- `config.js` bevat de titel, de tijd per vraag, de punten en de Firebase-configuratie.

## Uitproberen zonder iets in te stellen (demomodus)

Start in deze map een lokale server en open `http://localhost:8123/host.html`:

```bash
python3 -m http.server 8123
```

Klik op de link onder de QR-code om in een tweede tabblad als speler mee te doen.
In demomodus kunnen alleen tabbladen in dezelfde browser meedoen, telefoons dus nog niet.

## Live zetten voor telefoons

### 1. Firebase (voor de live verbinding)

1. Ga naar https://console.firebase.google.com en maak een project aan.
2. Kies **Build → Realtime Database → Create Database** (locatie: Europa, start in vergrendelde modus).
3. Zet onder **Rules** het volgende en klik op Publish:

   ```json
   { "rules": { "rooms": { ".read": true, ".write": true } } }
   ```

4. Ga naar **Project settings → Your apps → Web app (</>)**, registreer een app en kopieer het `firebaseConfig`-blok.
5. Plak dat blok in `config.js` als `window.FIREBASE_CONFIG = { ... };`. Controleer dat `databaseURL` erin staat.

Met deze regels kan iedereen die de link kent in de database schrijven. Voor één avond met vrienden is dat prima; zet de regels na afloop weer dicht.

### 2. GitHub Pages (voor de website)

1. Maak een nieuwe repository op GitHub en zet alle bestanden uit deze map erin.
2. Ga naar **Settings → Pages**, kies **Deploy from a branch**, branch `main`, map `/ (root)`.
3. Na een minuut staat de show op `https://<gebruikersnaam>.github.io/<repository>/host.html`.

## Bediening

| Toets | Actie |
|---|---|
| Spatiebalk of → | Volgende stap |
| S | Scorebord tonen of verbergen |
| F | Volledig scherm |
| M | Muziek aan of uit; de eerste keer kies je een bestand van je computer |

In de lobby verwijder je een speler door op zijn naam te tikken. In het scorebord geef je punten of pak je ze af door op een speler te tikken.
