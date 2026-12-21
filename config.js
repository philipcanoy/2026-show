// Instellingen van de show
window.SHOW = {
  titel: 'De Grote 2026 Show',
  tijdPerVraag: 30,   // seconden
  punten: 100,        // punten voor een goed antwoord
  snelheidsbonus: 50  // maximale extra punten voor snel antwoorden
};

// Plak hier de configuratie van je Firebase-project (zie README.md).
// Zolang dit null is, draait de show in demomodus: alleen tabbladen
// in dezelfde browser kunnen dan meedoen.
window.FIREBASE_CONFIG = null;
/* Voorbeeld:
window.FIREBASE_CONFIG = {
  apiKey: '...',
  authDomain: '...',
  databaseURL: 'https://jouw-project-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: '...',
  appId: '...'
};
*/
