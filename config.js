// Instellingen van de show
window.SHOW = {
  titel: 'De Grote 2026 Show',
  gif: 'https://media.giphy.com/media/v1.Y2lkPTc5MGI3NjExYXl0MTVpZXJjcmV3aTBvNG5idHpnOGlsZ3lhNW84bmU0aXRmcGZobSZlcD12MV9naWZzX3NlYXJjaCZjdD1n/K1oN6kACJnRlRwS54c/giphy.gif', // bewegend plaatje op de voorpagina
  // Bewegende plaatjes op de telefoon bij de uitslag. Per vraag krijgt elke speler er willekeurig
  // één uit de lijst die bij zijn plek op die vraag hoort. Bij 15 spelers: plek 1-3 top,
  // 4-7 matig, 8-12 slecht, 13-15 ergst. De snelste met een goed antwoord krijgt er één uit snelste.
  // Is een lijst leeg, dan staat er de gewone emoji.
  gifs: {
    snelste: [
      'https://media.giphy.com/media/Jp4dchTKX6BzGkZ5DL/200.gif',   // door Philip gekozen
    ],
    top: [
      'https://media.giphy.com/media/m2Q7FEc0bEr4I/200.gif',   // jongen achter de computer, duim omhoog
      'https://media.giphy.com/media/Od0QRnzwRBYmDU3eEO/200.gif',   // man in grijs pak, duimen omhoog
      'https://media.giphy.com/media/xaWgNxCJQNQjsX1lGJ/200.gif',   // oudere man, twee duimen omhoog
      'https://media.giphy.com/media/yJFeycRK2DB4c/200.gif',   // *click*
      'https://media.giphy.com/media/tIeCLkB8geYtW/200.gif',   // schaap
      'https://media.giphy.com/media/wZXOmCIaY6jdFQQbjl/200.gif',   // applaus op kantoor
      'https://media.giphy.com/media/lFHtqqh6orvAhbiGmy/200.gif',   // ster met Well done
    ],
    matig: [
      'https://media.giphy.com/media/elxJNlePcPeVQfsXUA/200.gif',   // Mid
      'https://media.giphy.com/media/jeLKZi2pyCjCQHgZ5U/200.gif',   // It's alright
      'https://media.giphy.com/media/yauj0905dM6iVWklcQ/200.gif',   // meh
      'https://media.giphy.com/media/lduwuz9ps2CB7yjDB9/200.gif',   // Not bad
    ],
    slecht: [
      'https://media.giphy.com/media/e5uyWolyR0y30Wo1ya/200.gif',   // blauw monster, hand voor ogen
      'https://media.giphy.com/media/vwI4mYEHP8k0w/200.gif',   // pop, geërgerd
      'https://media.giphy.com/media/tZiLOffTNGoak/200.gif',   // blauw stripfiguur, hand voor gezicht
      'https://media.giphy.com/media/3og0INyCmHlNylks9O/200.gif',   // hand voor gezicht
    ],
    ergst: [
      'https://media.giphy.com/media/10rdcggnkSSoDwxQSZ/200w_d.gif',   // peperkoekmannetje valt
      'https://media.giphy.com/media/yn7PQ4Ctb3QjRlynbe/200.gif',   // An epic failure
      'https://media.giphy.com/media/KGTTNpVuGVhN6/200.gif',   // voetballer mist
      'https://media.giphy.com/media/CLYlW2R6hYBBoSLByl/200.gif',   // Fail
    ]
  },
  aftellen: 5,
  schatTijd: 30,        // seconden voor een schatvraag
  topTijd: 120,          // seconden om de Top 10 in te vullen
  topPunten: 10,        // punten per plek: plek 10 is 10 keer zoveel, plek 1 één keer
  wrapTijd: 40,         // seconden waarin een Wrapped regel voor regel in beeld komt
  geluidTijd: 30,       // seconden om een geluid te raden; de laatste 10 seconden staat de categorie erbij
  emojiTijd: 30,        // seconden om een emoji-raadsel op te lossen; de laatste 10 seconden staat de categorie erbij
  wazigTijd: 30,        // seconden om een wazige foto te raden
  wazigScherp: 15,      // na zoveel seconden is de foto helemaal scherp
  startPunten: 0,       // niemand begint met punten: ronde 1 is zonder winkel
  boete: 50,            // met een verdubbelaar kost een misser dit aantal punten
  prijzen: { x2: 40, hint: 40, schild: 50, mc: 40 },   // gewone prijs (middenmoot); onderste derde de helft, bovenste derde het dubbele. x2 is per vraag in de ronde: bij 5 vragen dus 200
  wrappedAantal: 6,     // zoveel Wrappeds komen er per show langs, willekeurig gekozen uit alle geladen (0 = allemaal)
  bonus: { snel: 500, bloei: 500, slak: 500 },   // bonuspunten aan het eind: snelste vingers, laatbloeier, op z'n slakkengangetje (0 = die prijs niet). Eén prijs per persoon.
  // Gifjes die op het grote titelscherm langzaam achter de titel langs zweven (door Philip gekozen).
  // Alleen de code uit de Giphy-link; de tv haalt ze bij Giphy op. Leeg = geen zwevende gifjes.
  titelGifs: ['2gMF2DDk74at7B7DMK', 'Qf1glkIPvRMlXOO1Pv', 'blSTtZehjAZ8I', 'BPJmthQ3YRwD6QqcVD', 'DffShiJ47fPqM', '3o7qE2VAxuXWeyvJIY', 'ZqlvCTNHpqrio',
    'qrfzvc01Hoj2thorCs', 'K1oN6kACJnRlRwS54c', 'HIINnCqY3HpMYudYQn', 'BSSfrKSIhnLnQirVeY', 'MJs7EYwHyG8XC', '13Iu9mjLpXF0ek', 'lTGLOH7ml3poQ6JoFg'],
  bonusZoeklicht: true,          // true = elke bonusprijs met een zoeklicht onthullen; false = de drie tegels naast elkaar
  bonusZoekTijd: 8,              // hoeveel seconden het zoeklicht zoekt
  eindSlokken: [10, 5, 3],   // drankspel: zoveel slokken delen nummer 1, 2 en 3 van de hele show uit (eindstand)
  slokken: [5, 3, 2],   // drankspel: zoveel slokken delen nummer 1, 2 en 3 van een ronde uit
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
