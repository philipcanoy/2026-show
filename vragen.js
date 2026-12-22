// Ronde "Op een rij!": nieuwsfeiten van het afgelopen jaar.
// maand = 1 t/m 12, dag bepaalt de volgorde binnen een maand.
// kort = de korte titel op de telefoon, titel = de kop van het bericht, bron = waar het stond (zonder datum).
// De foto's staan niet op de site: de presentator laadt ze op het tv-scherm
// met de knop "Foto's". Het bestand moet heten zoals de id, dus maduro.jpg.
window.TIJDLIJN = [
  { id: 'maduro',    maand: 1,  dag: 3,  emoji: '🇻🇪', kort: 'VS pakken Maduro op in Venezuela', bron: 'NOS Nieuws', titel: 'Trump claimt gevangenname van Venezolaanse president Maduro en bevestigt aanvallen' },
  { id: 'goud',      maand: 2,  dag: 21, emoji: '⛸️', kort: 'Tien keer goud op de Winterspelen', bron: 'NOS Sport', titel: 'Tien keer goud, nooit eerder deed Nederland het zo goed bij de Winterspelen' },
  { id: 'jetten',    maand: 2,  dag: 23, emoji: '🤝', kort: 'Kabinet-Jetten beëdigd', bron: 'NOS Nieuws', titel: 'Kabinet-Jetten officieel beëdigd en kan aan de slag' },
  { id: 'musk',      maand: 6,  dag: 12, emoji: '💰', kort: 'Musk eerste biljonair ooit', bron: 'NOS Nieuws', titel: 'SpaceX goed door eerste dag op de beurs, Musk eerste biljonair ooit' },
  { id: 'marokko',   maand: 6,  dag: 30, emoji: '😭', kort: 'Nederland ligt uit het WK', bron: 'NOS Voetbal', titel: 'WK voorbij voor Oranje, sterk Marokko wint zenuwslopend duel na strafschoppen' },
  { id: 'tour',      maand: 7,  dag: 26, emoji: '🚴', kort: 'Pogačar wint de Tour de France', bron: 'NOS Wielrennen', titel: 'Van der Poel wint zinderende slotetappe, vijfde eindzege voor Pogacar in Tour de France' },
  { id: 'eclips',    maand: 8,  dag: 12, emoji: '🌑', kort: 'Zonsverduistering boven Europa', bron: 'National Geographic', titel: 'Heel even verdween de zon boven Europa. Dit zijn de spectaculairste beelden van de eclips' },
  { id: 'prinsjes',  maand: 9,  dag: 15, emoji: '🎩', kort: 'Prinsjesdag', bron: 'NOS Nieuws', titel: 'Minderheidskabinet wacht spannende eerste Prinsjesdag' },
  { id: 'antonelli', maand: 11, dag: 1,  emoji: '🏎️', kort: 'Antonelli wereldkampioen Formule 1', bron: 'NOS Sport', titel: 'Antonelli jongste wereldkampioen Formule 1, Verstappen wint Grand Prix van Mexico' },
  { id: 'midterms',  maand: 11, dag: 4,  emoji: '🇺🇸', kort: 'Democraten winnen in Amerika', bron: 'NOS Nieuws', titel: 'Amerikaanse kiezer rekent af met Trump: Democratische meerderheid in Huis en Senaat' },
  { id: 'keijzer',   maand: 12, dag: 7,  emoji: '🙋‍♀️', kort: 'Mona Keijzer begint eigen partij', bron: 'NOS Nieuws', titel: 'Nieuwe partij Mona Keijzer heet Vooruit CVN: kleine overheid, minder migranten' },
  { id: 'euro',      maand: 12, dag: 14, emoji: '💶', kort: 'Nieuwe eurobiljetten onthuld', bron: 'NOS Nieuws', titel: 'Nieuwe eurobiljetten bekend: vanaf 2030 briefjes met vogels en rivieren' }
];

// Reserve: staat klaar, doet niet mee. Zet een regel in de lijst hierboven om hem te gebruiken.
window.RESERVE = [
  { id: 'raad',     maand: 3,  dag: 18, emoji: '🗳️', titel: 'Nederland stemt voor de gemeenteraad' },
  { id: 'artemis',  maand: 4,  dag: 1,  emoji: '🚀', titel: 'Voor het eerst sinds 1972 vliegen er weer mensen om de maan' },
  { id: 'dokkum',   maand: 4,  dag: 27, emoji: '👑', titel: 'De koninklijke familie viert Koningsdag in Dokkum' },
  { id: 'songfest', maand: 5,  dag: 16, emoji: '🎤', titel: 'Bulgarije wint het Songfestival met "Bangaranga"' },
  { id: 'spanje',   maand: 7,  dag: 19, emoji: '⚽', titel: 'Spanje wordt wereldkampioen voetbal' },
  { id: 'lula',     maand: 10, dag: 25, emoji: '🇧🇷', titel: 'Lula wint de Braziliaanse verkiezingen van Flávio Bolsonaro' },
  { id: 'gta',      maand: 11, dag: 19, emoji: '🎮', titel: 'GTA VI komt eindelijk uit en breekt alle verkooprecords' },
  { id: 'dune',     maand: 12, dag: 16, emoji: '🏜️', titel: 'Dune: Part Three gaat in première in de bioscoop' }
];

// Ronde "Wazig!": een foto die langzaam scherp wordt. De speler typt het antwoord zelf in.
// toon = wat er bij de onthulling staat.
// goed = alles wat goed gerekend wordt. Elke regel is één manier om het goed te hebben:
//   'korfbal'                          dit woord moet in het antwoord staan
//   [['konijn', 'rabbit'], ['cavia']]  uit elk groepje moet er één in het antwoord staan
// Hoofdletters, accenten, spaties en een tikfout maken niet uit, en er mag tekst omheen staan.
// bonus = extra punten als ook dit in het antwoord staat.
// De foto's staan niet op de site: de presentator laadt ze op het tv-scherm (toets D).
// Het bestand moet heten zoals de id, dus wazig-korfbal.jpg.
window.WAZIG = [
  { id: 'wazig-korfbal', vraag: 'Welke sport is dit?', toon: 'Korfbal', fout: ['Basketbal', 'Handbal', 'Netbal'],
    goed: ['korfbal', 'korfballen', 'korfbalwedstrijd', 'korfball', 'korf bal'] },
  { id: 'wazig-dieren', vraag: 'Welke twee dieren zie je hier?', toon: 'Konijn en cavia', fout: ['Hamster en konijn', 'Kat en cavia', 'Haas en rat'],
    goed: [[['konijn', 'konijntje', 'konijnen', 'rabbit', 'bunny', 'dwergkonijn'], ['cavia', 'caviaatje', "cavia's", 'guinea pig', 'guineapig', 'hamster']]] },
  { id: 'wazig-strip', vraag: 'Welke stripfiguren zijn dit?', toon: 'Kwik, Kwek en Kwak', fout: ['De Zware Jongens', 'Knabbel en Babbel', 'De Smurfen'],
    goed: [[['kwik'], ['kwek'], ['kwak']], [['huey'], ['dewey'], ['louie']], [['neefjes', 'neefje', 'nephews'], ['donald', 'duck']], 'de neefjes', 'kwikkwekkwak', 'kwik kwek en kwak',
      [['kwik', 'kwick', 'quick'], ['kwek', 'kweck'], ['kwak', 'kwack', 'quack']]] },
  { id: 'wazig-bn', vraag: "Welke BN'er is dit?", toon: 'Ewout Genemans', fout: ['Johnny de Mol', 'Tim Hofman', 'Art Rooijakkers'],
    goed: ['ewout', 'ewoud', 'genemans'],
    bonus: { vraag: 'Achternaam erbij', goed: ['genemans', 'gennemans', 'geenemans'], punten: 20 } },
  { id: 'wazig-attractie', vraag: 'Welke toeristische attractie is dit?', toon: 'Het Vrijheidsbeeld', fout: ['De Eiffeltoren', 'Christus de Verlosser', 'De Big Ben'],
    goed: ['vrijheidsbeeld', 'vrijheidsstandbeeld', 'vrijheidsbeeldje', 'vrijheid beeld', 'standbeeld van de vrijheid', 'statue of liberty', 'liberty statue', 'lady liberty', 'liberty island', 'freiheitsstatue', 'statue de la liberte', 'liberty'] }
];

// Ronde "Dichtst erbij!": een schatvraag met een getal. Wie er het dichtst bij zit krijgt de meeste punten.
// id = de naam van het fotobestand (schat-milka.jpg); laden met toets D, net als de andere foto's.
// antwoord = het juiste getal, eenheid = wat erachter staat, bron = waar het getal vandaan komt (alleen voor jezelf).
window.SCHAT = [
  { id: 'schat-londoneye', vraag: 'Hoe hoog is de London Eye?', antwoord: 135, eenheid: 'meter', bron: 'londoneye.com' },
  { id: 'schat-milka', vraag: 'Hoeveel gram suiker zit er in 100 gram Milka Alpenmelk?', antwoord: 55, eenheid: 'gram', bron: 'etiket, ah.nl en plus.nl' },
  { id: 'schat-domtoren', vraag: 'Hoeveel treden heeft de Domtoren in Utrecht?', antwoord: 465, eenheid: 'treden', bron: 'domtoren.nl' },
  { id: 'schat-vn', vraag: 'Hoeveel landen zijn lid van de Verenigde Naties?', antwoord: 193, eenheid: 'landen', bron: 'un.org' },
  { id: 'schat-piano', vraag: 'Hoeveel toetsen heeft een piano?', antwoord: 88, eenheid: 'toetsen', bron: 'standaard piano' }
];

// Ronde 5: de Top 10. Een echte lijst van tien, op volgorde van plek 1 naar plek 10.
// t = titel, a = artiest, hoes = adres van de albumhoes (wordt van Apple Music geladen, staat niet op deze site),
// ook = andere schrijfwijzen die ook goed zijn. bron = waar de lijst vandaan komt.
window.TOP10 = [
  {
    titel: 'Top 2000 van 2026',
    vraag: 'Welke nummers staan in de top 10 van de Top 2000?',
    bron: 'NPO Radio 2, bekendgemaakt op 7 december 2026',
    lijst: [
      { t: 'Bohemian Rhapsody', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/8b/0a/ea/8b0aea60-6f4a-195b-5958-cdf459c2333b/602527644271.jpg/400x400bb.jpg', a: 'Queen', ook: ['Bohemian'] },
      { t: 'Piano Man', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Features125/v4/67/f9/8d/67f98d03-7896-153f-4965-a92458c06965/dj.aiuntmgo.jpg/400x400bb.jpg', a: 'Billy Joel' },
      { t: 'Hotel California', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/88/16/2c/88162c3d-46db-8321-61f3-3a47404cfe76/075596050920.jpg/400x400bb.jpg', a: 'Eagles' },
      { t: 'Fix You', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/0c/82/48/0c8248a8-4a5b-d30d-8056-f32d650d2fc9/190295978068.jpg/400x400bb.jpg', a: 'Coldplay' },
      { t: 'Black', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/e0/e1/7c/e0e17cf0-62e5-6312-f3df-2462960cc8f1/884977724745.jpg/400x400bb.jpg', a: 'Pearl Jam' },
      { t: 'Avond', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music118/v4/2e/78/10/2e7810ab-ac17-b33c-7937-680e4a9ebc63/00602537842414.rgb.jpg/400x400bb.jpg', a: 'Boudewijn de Groot' },
      { t: 'Roller Coaster', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/fe/7c/ef/fe7cef40-344b-5508-a61e-866f0ad18ba7/8714374065443.jpg/400x400bb.jpg', a: 'Danny Vera' },
      { t: 'Stairway To Heaven', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/47/31/8e/47318e93-c0fa-35d1-8b84-809691955124/603497926121.jpg/400x400bb.jpg', a: 'Led Zeppelin', ook: ['Stairway'] },
      { t: 'Wish You Were Here', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/aa/e0/ab/aae0ab6a-d906-a189-81bf-70b56aa43f7a/886445635843.jpg/400x400bb.jpg', a: 'Pink Floyd' },
      { t: 'Jolene', hoes: 'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/0b/f8/1e/0bf81e88-de6e-aba3-9fd4-e7407bfbcc31/886445438048.jpg/400x400bb.jpg', a: 'Dolly Parton' },
    ],
  },
];
