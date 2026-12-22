// Instellingen van de show
window.SHOW = {
  titel: 'De Grote 2026 Show',
  gif: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExYXl0MTVpZXJjcmV3aTBvNG5idHpnOGlsZ3lhNW84bmU0aXRmcGZobSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/K1oN6kACJnRlRwS54c/giphy.gif', // bewegend plaatje op de voorpagina
  // Bewegende plaatjes op de telefoon bij de uitslag. Zet hier links naar gifjes neer (tussen
  // aanhalingstekens, met een komma ertussen). Per vraag krijgt elke speler er willekeurig één.
  // Is een lijst leeg, dan staat er de gewone emoji.
  gifsGoed: [],
  gifsFout: [],
  aftellen: 5,
  wazigTijd: 20,        // seconden waarin een wazige foto scherp wordt
  aftellenKort: 3,      // aftellen voor elke volgende vraag (0 = niet)       // tellen voor een ronde begint (0 = niet aftellen); bij 5 klinkt het aftelgeluid uit aftel.wav
  tijdPerVraag: 45,   // seconden
  punten: 100,        // punten voor een goed antwoord
  snelheidsbonus: 50  // maximale extra punten voor snel antwoorden
};

// Configuratie van het Firebase-project (zie README.md). Zet dit op null
// voor demomodus: dan kunnen alleen tabbladen in dezelfde browser meedoen.
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDx5eRSEZlLsCvWbkMkqRFyCn3FM4RBXTo',
  authDomain: 'show-2026.firebaseapp.com',
  databaseURL: 'https://show-2026-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'show-2026',
  storageBucket: 'show-2026.firebasestorage.app',
  messagingSenderId: '1083300035136',
  appId: '1:1083300035136:web:6589ccac717fdc1de8bda5'
};
