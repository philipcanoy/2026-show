// Ronde "Op een rij!": nieuwsfeiten van het afgelopen jaar.
// maand = 1 t/m 12 en dag = de datum; die staat bij de onthulling voluit in beeld (3 januari).
// kort = de korte titel op de telefoon, titel = de kop van het bericht, bron = waar het stond (zonder datum).
// De foto's staan niet op de site: de presentator laadt ze op het tv-scherm
// met de knop "Foto's". Het bestand moet heten zoals de id, dus maduro.jpg.
window.TIJDLIJN = [
  { id: 'vondel',    maand: 1,  dag: 1,  emoji: '🔥', kort: 'Vondelkerk in Amsterdam brandt uit', bron: 'NOS Nieuws', titel: 'Brand verwoest Vondelkerk in Amsterdam, huizen ontruimd vanwege vonkenregen' },
  { id: 'maduro',    maand: 1,  dag: 3,  emoji: '🇻🇪', kort: 'VS pakken Maduro op in Venezuela', bron: 'NOS Nieuws', titel: 'Trump claimt gevangenname van Venezolaanse president Maduro en bevestigt aanvallen' },
  { id: 'badbunny',  maand: 2,  dag: 8,  emoji: '🐰', kort: 'Bad Bunny doet de Super Bowl', bron: 'NOS Nieuws', titel: "Bad Bunny eert Puerto Rico en liefde in halftime-show: 'Samen zijn we Amerika'" },
  { id: 'goud',      maand: 2,  dag: 21, emoji: '⛸️', kort: 'Tien keer goud op de Winterspelen', bron: 'NOS Sport', titel: 'Tien keer goud, nooit eerder deed Nederland het zo goed bij de Winterspelen' },
  { id: 'jetten',    maand: 2,  dag: 23, emoji: '🤝', kort: 'Kabinet-Jetten beëdigd', bron: 'NOS Nieuws', titel: 'Kabinet-Jetten officieel beëdigd en kan aan de slag' },
  { id: 'artemis',   maand: 4,  dag: 1,  emoji: '🚀', kort: 'Artemis II vertrekt naar de maan', bron: 'NOS Nieuws', titel: 'Astronauten Artemis II gelanceerd voor historisch rondje om de maan' },
  { id: 'psv',       maand: 4,  dag: 5,  emoji: '🏆', kort: 'PSV landskampioen', bron: 'NOS Voetbal', titel: 'PSV viert 27ste landstitel na misstap Feyenoord in Volendam' },
  { id: 'dokkum',    maand: 4,  dag: 27, emoji: '👑', kort: 'Koningsdag in Dokkum', bron: 'NOS Nieuws', titel: "Zo verliep Koningsdag in Dokkum: 'Ik zou eigenlijk niet meer weg willen'" },
  { id: 'songfest',  maand: 5,  dag: 16, emoji: '🎤', kort: 'Bulgarije wint het Songfestival', bron: 'NOS Nieuws', titel: 'Bangaranga! Bulgarije wint Eurovisie Songfestival voor het eerst, Israël tweede' },
  { id: 'musk',      maand: 6,  dag: 12, emoji: '💰', kort: 'Musk eerste biljonair ooit', bron: 'NOS Nieuws', titel: 'SpaceX goed door eerste dag op de beurs, Musk eerste biljonair ooit' },
  { id: 'marokko',   maand: 6,  dag: 30, emoji: '😭', kort: 'Nederland ligt uit het WK', bron: 'NOS Voetbal', titel: 'WK voorbij voor Oranje, sterk Marokko wint zenuwslopend duel na strafschoppen' },
  { id: 'tour',      maand: 7,  dag: 26, emoji: '🚴', kort: 'Pogačar wint de Tour de France', bron: 'NOS Wielrennen', titel: 'Van der Poel wint zinderende slotetappe, vijfde eindzege voor Pogacar in Tour de France' },
  { id: 'eclips',    maand: 8,  dag: 12, emoji: '🌑', kort: 'Zonsverduistering boven Europa', bron: 'National Geographic', titel: 'Heel even verdween de zon boven Europa. Dit zijn de spectaculairste beelden van de eclips' },
  { id: 'dolly',     maand: 8,  dag: 25, emoji: '🎸', kort: 'Dolly Parton overlijdt', bron: 'NOS Nieuws', titel: 'Country-icoon Dolly Parton (9 to 5, Jolene) op 80-jarige leeftijd overleden' },
  { id: 'prinsjes',  maand: 9,  dag: 15, emoji: '🎩', kort: 'Prinsjesdag', bron: 'NOS Nieuws', titel: 'Minderheidskabinet wacht spannende eerste Prinsjesdag' },
  { id: 'antonelli', maand: 11, dag: 1,  emoji: '🏎️', kort: 'Antonelli wereldkampioen Formule 1', bron: 'NOS Sport', titel: 'Antonelli jongste wereldkampioen Formule 1, Verstappen wint Grand Prix van Mexico' },
  { id: 'midterms',  maand: 11, dag: 4,  emoji: '🇺🇸', kort: 'Democraten winnen in Amerika', bron: 'NOS Nieuws', titel: 'Amerikaanse kiezer rekent af met Trump: Democratische meerderheid in Huis en Senaat' },
  { id: 'gta',       maand: 11, dag: 19, emoji: '🎮', kort: 'GTA VI komt uit', bron: 'NOS Nieuws', titel: 'GTA VI verschijnt na 13 jaar: hoe de game-reeks de wereld veroverde' },
  { id: 'keijzer',   maand: 12, dag: 7,  emoji: '🙋‍♀️', kort: 'Mona Keijzer begint eigen partij', bron: 'NOS Nieuws', titel: 'Nieuwe partij Mona Keijzer heet Vooruit CVN: kleine overheid, minder migranten' },
  { id: 'euro',      maand: 12, dag: 14, emoji: '💶', kort: 'Nieuwe eurobiljetten onthuld', bron: 'NOS Nieuws', titel: 'Nieuwe eurobiljetten bekend: vanaf 2030 briefjes met vogels en rivieren' }
];

// Reserve: staat klaar, doet niet mee. Zet een regel in de lijst hierboven om hem te gebruiken.
window.RESERVE = [
  { id: 'raad',     maand: 3,  dag: 18, emoji: '🗳️', titel: 'Nederland stemt voor de gemeenteraad' },
  { id: 'spanje',   maand: 7,  dag: 19, emoji: '⚽', titel: 'Spanje wordt wereldkampioen voetbal' },
  { id: 'lula',     maand: 10, dag: 25, emoji: '🇧🇷', titel: 'Lula wint de Braziliaanse verkiezingen van Flávio Bolsonaro' },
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
// De vaste foto's uit de testfase zijn eruit: de ronde bestaat nu uit de geladen kinderfoto's (kinderfoto-NAAM.jpg).
window.WAZIG = [];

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

// Ronde Emoji Decode: welke film, persoon, plaats of band wordt bedoeld? Je typt het antwoord; een tikfout is niet erg.
// toon = het antwoord zoals het op tv komt. goed = wat goed gerekend wordt (staat er een lijstje van lijstjes, dan moet
// uit elk lijstje iets in het antwoord staan). cat = de hint die in de laatste 10 seconden in beeld komt.
// beeld = plaatje dat bij het antwoord op tv komt; het wordt van Wikipedia geladen en staat niet op deze site.
// foto = naam van een eigen plaatje (bijvoorbeeld emoji-ferrari.png) dat de presentator met D laadt; dat gaat dan voor.
window.EMOJI = [
  { emoji: '🦁👑🌅', toon: 'The Lion King', foto: 'emoji-lion-king', beeld: 'https://upload.wikimedia.org/wikipedia/en/3/3d/The_Lion_King_poster.jpg', cat: 'Welke film zoeken we?', goed: ['The Lion King', 'Lion King', 'De Leeuwenkoning', 'Leeuwenkoning', 'Leeuwkoning'] },
  { emoji: '🧙‍♂️⚡👓', toon: 'Harry Potter', foto: 'emoji-harry-potter', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Harry_Potter_logo.svg/960px-Harry_Potter_logo.svg.png', cat: 'Welke film zoeken we?', goed: ['Harry Potter'] },
  { emoji: '🧽🍍🌊', toon: 'SpongeBob SquarePants', foto: 'emoji-spongebob', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a2/SpongeBob_character.svg/960px-SpongeBob_character.svg.png', cat: 'Welke kinderserie zoeken we?', goed: ['SpongeBob', 'SpongeBob SquarePants'] },
  { emoji: '🗽🍎🚕', toon: 'New York', foto: 'emoji-new-york', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7a/View_of_Empire_State_Building_from_Rockefeller_Center_New_York_City_dllu_%28cropped%29.jpg/960px-View_of_Empire_State_Building_from_Rockefeller_Center_New_York_City_dllu_%28cropped%29.jpg', cat: 'Welke stad zoeken we?', goed: ['New York', 'New York City', 'NYC', 'Big Apple'] },
  { emoji: '🎨🌻👂', toon: 'Vincent van Gogh', foto: 'emoji-van-gogh', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/Vincent_van_Gogh_-_Self-Portrait_-_Google_Art_Project_%28454045%29.jpg/960px-Vincent_van_Gogh_-_Self-Portrait_-_Google_Art_Project_%28454045%29.jpg', cat: 'Welke kunstenaar zoeken we?', goed: ['Van Gogh', 'Vincent van Gogh'] },
  { emoji: '🐎🏎️🇮🇹', toon: 'Ferrari', foto: 'emoji-ferrari', beeld: 'https://thumb.wikimedia.org/wikipedia/en/thumb/3/36/Prancing_horse.svg/960px-Prancing_horse.svg.png', cat: 'Welk merk zoeken we?', goed: ['Ferrari'] },
  { emoji: '🟡👻🍒', toon: 'Pac-Man', foto: 'emoji-pac-man', beeld: 'https://upload.wikimedia.org/wikipedia/commons/f/fb/Pac-Man_ingame_and_2D_alternative_design.png', cat: 'Welke game zoeken we?', goed: ['Pac-Man', 'Pacman'] },
  { emoji: '⚽🇦🇷🐐', toon: 'Lionel Messi', foto: 'emoji-messi', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c8/Leo_Messi_Argentina_v_Egypt_7_July_2026-1.jpg/960px-Leo_Messi_Argentina_v_Egypt_7_July_2026-1.jpg', cat: 'Welke voetballer zoeken we?', goed: ['Messi', 'Lionel Messi', 'Leo Messi'] },
  { emoji: '🎸🔫🌹', toon: "Guns N' Roses", foto: 'emoji-guns-n-roses', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a6/GUNS_N%27_ROSES_logo.png/960px-GUNS_N%27_ROSES_logo.png', cat: 'Welke rockband zoeken we?', goed: ["Guns N' Roses", 'Guns and Roses', 'Guns en Roses', 'Guns & Roses', 'GNR'] },
  { emoji: '🐍🍎👫', toon: 'Adam en Eva', foto: 'emoji-adam-en-eva', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/Peter_Paul_Rubens_-_Adam_and_Eve%2C_after_Titian%2C_between_1628_and_1629.jpg/960px-Peter_Paul_Rubens_-_Adam_and_Eve%2C_after_Titian%2C_between_1628_and_1629.jpg', cat: 'Welk verhaal zoeken we?', goed: [[['Adam'], ['Eva', 'Eve']]] },
];

// Ronde 6: de Top 10. Een echte lijst van tien, op volgorde van plek 1 naar plek 10.
// t = titel, a = artiest, hoes = adres van de albumhoes (wordt van Apple Music geladen, staat niet op deze site),
// ook = andere schrijfwijzen die ook goed zijn. bron = waar de lijst vandaan komt.
window.TOP10 = [
  {
    titel: 'Top 2000 van 2026',
    opties: 'top2000',   // keuzelijst op de telefoon, uit opties.js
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
  {
    titel: 'Netflix-series',
    opties: 'netflix',   // keuzelijst op de telefoon, uit opties.js
    soort: 'series',
    breed: true,   // liggende plaatjes, geladen van Netflix zelf
    vraag: 'Wat zijn de 10 meest bekeken Engelstalige Netflix-series ooit?',
    bron: 'Netflix (Tudum), meest bekeken Engelstalige series, bekeken op 22 december 2026',
    lijst: [
      { t: 'Wednesday (seizoen 1)', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABXw9iVR_OjmyVsspgYaGin51eFu2t8MYDosfZ87jlPgo4Ti5ilXeHQ6x0aK2uX52T6V1sdeAQp2WhLeXIipaYkC77ZwokHsPSh0.jpg?r=082', sub: '252,1 miljoen keer bekeken', ook: ['Wednesday'] },
      { t: 'Adolescence', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABYT4Wp-lHHK955QkLAqI8f1I3UshOFyMTaY4FaTaG43e35hh0QOI5b4wbew_rBzPkvzIaMWeDD5gqEE5Se20Iu1RW8fvukxjles.jpg?r=204', sub: '142,6 miljoen keer bekeken' },
      { t: 'Stranger Things 4', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABRdKm_osYlHlC45Li4jTlERl97D27Z3DpejZAhZ6d6y84-okbJiNIV801VrQ73Sp-sDaSa6iA74evWyLamj2FpT4zXMSMnH8xFg.jpg?r=c68', sub: '140,7 miljoen keer bekeken', ook: ['Stranger Things'] },
      { t: 'Stranger Things 5', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABYHeAChANa0LmwjKRCDRgJ2bFnimhh7EyR9Z1aYURerXdIb32z2a1LCiKv7aF_ElWiajpUTN16zN6F84JEt1K5FASRRczKfiCi8.jpg?r=dce', sub: '133,8 miljoen keer bekeken', ook: ['Stranger Things'] },
      { t: 'I Will Find You', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABRx4TDB-mR6Zf_kT0LuCBzj422G3Ij0u0BSzbRAOfqxnqn--prE-UIvI2ptBI07zOOnbHKqHRKRgrlnQ2hcn3VlCNlu-Z975_S8.jpg?r=33b', sub: '120,8 miljoen keer bekeken' },
      { t: 'Wednesday (seizoen 2)', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABWdoepD54PTh6P1DHolXOWknoZ1T--Z8HmRgIMPBB16E9En714-nzHwAbnOuXFO47KdmRL8c1ps1eHyCyzwrTx9zta1mqaVDcSE.jpg?r=433', sub: '119,3 miljoen keer bekeken', ook: ['Wednesday'] },
      { t: 'Dahmer', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABTUpXXsj4wnrI-M6XwxbRhsNFYTC5fMENu2ScLORZuPeUd7PmWPxW6xoDeh41-H9RD-rP3oeNimPQjdo5zw2za1D6nXnLakmFaE.jpg?r=385', sub: '115,6 miljoen keer bekeken', ook: ['Monster', 'Jeffrey Dahmer', 'Dahmer Monster', 'Monster Dahmer', 'Monster The Jeffrey Dahmer Story'] },
      { t: 'Bridgerton (seizoen 1)', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABdbGGiakhn2qpHSBpsLVcoN3fJKEPsBt4uKngw0Zmh0l1YbNEz5c_oNq-wZA_n2eYfn85_xSOkDwA4XTRfAgYNTDQhyY2OurxkM.jpg?r=3a0', sub: '113,3 miljoen keer bekeken', ook: ['Bridgerton'] },
      { t: "The Queen's Gambit", hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABSUPdbQ4BQ1f11NYy2-LwIrntiYubNDncHb2lfYq61zV8E7IJ39PrRkPlXEiKFeqF7Rjazmph6nRQmJ_U4Ysl5pwpftEU5Am1RE.jpg?r=069', sub: '112,8 miljoen keer bekeken', ook: ['Queens Gambit'] },
      { t: 'Bridgerton (seizoen 3)', hoes: 'https://dnm.nflximg.net/api/v6/0Eb3NfBIvubYFEExIfxGad4Rm2s/AAAABeGBv_iQZ3PPt_AE9m9IylRKpkEFlCS8ExuH37KMkYMzE9_b0RB6LtKTp-L6IvqHQGXN_bdN3UHcfhr6WRIC2TpqPz4gkq4ZYvM.jpg?r=5e5', sub: '106,0 miljoen keer bekeken', ook: ['Bridgerton'] },
    ],
  },
  {
    titel: 'Grootste steden',
    opties: 'steden',   // keuzelijst op de telefoon, uit opties.js
    soort: 'steden',
    breed: true,   // foto's van Wikimedia Commons
    vraag: 'Wat zijn de 10 grootste gemeenten van Nederland?',
    bron: 'CBS StatLine, inwoners per gemeente op 1 januari 2026',
    lijst: [
      { t: 'Amsterdam', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/5/57/Imagen_de_los_canales_conc%C3%A9ntricos_en_%C3%81msterdam.png/500px-Imagen_de_los_canales_conc%C3%A9ntricos_en_%C3%81msterdam.png', sub: '941.927 inwoners' },
      { t: 'Rotterdam', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e3/A_view_of_Rotterdam%2C_taken_from_the_roof_of_the_Maassilo%2C_Rotterdam%2C_The_Netherlands.jpg/500px-A_view_of_Rotterdam%2C_taken_from_the_roof_of_the_Maassilo%2C_Rotterdam%2C_The_Netherlands.jpg', sub: '673.804 inwoners' },
      { t: 'Den Haag', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/ce/Den_Haag_Skyline_1.jpg/500px-Den_Haag_Skyline_1.jpg', sub: '569.468 inwoners', ook: ["'s-Gravenhage", 'Gravenhage'] },
      { t: 'Utrecht', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fc/Utrecht_%2816295236803%29.jpg/500px-Utrecht_%2816295236803%29.jpg', sub: '378.121 inwoners' },
      { t: 'Eindhoven', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/0/07/Lichttoren_Eindhoven_1_-_Cropped.jpg/500px-Lichttoren_Eindhoven_1_-_Cropped.jpg', sub: '249.783 inwoners' },
      { t: 'Groningen', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2e/Hoge_der_A_met_op_de_achtergrond_de_A_kerk.jpg/500px-Hoge_der_A_met_op_de_achtergrond_de_A_kerk.jpg', sub: '244.427 inwoners' },
      { t: 'Almere', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/bc/Skyline_Almere.jpg/500px-Skyline_Almere.jpg', sub: '232.619 inwoners' },
      { t: 'Tilburg', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/7/73/Skyline_of_Tilburg.jpg/500px-Skyline_of_Tilburg.jpg', sub: '230.746 inwoners' },
      { t: 'Breda', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/2/2d/2010-05-21-breda-by-RalfR-06.jpg/500px-2010-05-21-breda-by-RalfR-06.jpg', sub: '190.204 inwoners' },
      { t: 'Nijmegen', hoes: 'https://upload.wikimedia.org/wikipedia/commons/thumb/6/68/Nijmegen_Waalbrug_R01.jpg/500px-Nijmegen_Waalbrug_R01.jpg', sub: '189.871 inwoners' },
    ],
  },
  {
    titel: 'Spotify-artiesten',
    opties: 'artiesten',   // keuzelijst op de telefoon, uit opties.js
    soort: 'namen',
    vraag: 'Wie zijn de 10 meest gestreamde artiesten van 2026 op Spotify in Nederland?',
    bron: 'Spotify Wrapped 2026, persbericht van Spotify Nederland van 2 december 2026',
    lijst: [
      // hoes = foto van de artiest; wordt van Deezer geladen en staat niet op deze site
      { t: 'Lil Kleine', hoes: 'https://cdn-images.dzcdn.net/images/artist/09f183f6aa4a98bbeb050800db2183fa/500x500-000000-80-0-0.jpg' },
      { t: 'Frenna', hoes: 'https://cdn-images.dzcdn.net/images/artist/f17eb3d89af6339454850862e7eb6b73/500x500-000000-80-0-0.jpg' },
      { t: 'Ronnie Flex', hoes: 'https://cdn-images.dzcdn.net/images/artist/30014f5d2749ff1bf4345288e7860d5f/500x500-000000-80-0-0.jpg' },
      { t: 'Bruno Mars', hoes: 'https://cdn-images.dzcdn.net/images/artist/90f0b5b11df4f87ee878f38569b5995b/500x500-000000-80-0-0.jpg' },
      { t: 'Drake', hoes: 'https://cdn-images.dzcdn.net/images/artist/eb0ed5b21d1ea5af021fc074ded0e91f/500x500-000000-80-0-0.jpg' },
      { t: 'Olivia Dean', hoes: 'https://cdn-images.dzcdn.net/images/artist/fed7c3b756cf6049da62988cb8e744be/500x500-000000-80-0-0.jpg' },
      { t: 'Michael Jackson', hoes: 'https://cdn-images.dzcdn.net/images/artist/97fae13b2b30e4aec2e8c9e0c7839d92/500x500-000000-80-0-0.jpg' },
      { t: 'Taylor Swift', hoes: 'https://cdn-images.dzcdn.net/images/artist/cc2495870fe1a792ad0cdb05501ad5ec/500x500-000000-80-0-0.jpg' },
      { t: 'KM', hoes: 'https://cdn-images.dzcdn.net/images/artist/e6ca4048cba06cdc16c421b2e9c368dc/500x500-000000-80-0-0.jpg' },
      { t: 'Justin Bieber', hoes: 'https://cdn-images.dzcdn.net/images/artist/fe097f693cebf1f882e3da79e99e3bf9/500x500-000000-80-0-0.jpg' },
    ],
  },
  {
    titel: 'Babynamen',
    opties: 'babynamen',   // keuzelijst op de telefoon: jongens- en meisjesnamen samen, uit opties.js
    soort: 'namen',
    helften: ['Jongens', 'Meisjes'],   // plek 1-5 is de top 5 van de jongens, plek 6-10 de top 5 van de meisjes
    vraag: 'Wat zijn de 5 populairste jongensnamen en de 5 populairste meisjesnamen voor baby\'s?',
    bron: 'Sociale Verzekeringsbank (SVB), kindernamen 2025, de nieuwste cijfers',
    lijst: [
      { t: 'Noah', sub: '883 jongens', precies: true }, { t: 'Liam', sub: '723 jongens', precies: true },
      { t: 'Luca', sub: '702 jongens', precies: true }, { t: 'Sem', sub: '674 jongens', precies: true },
      { t: 'Mees', sub: '664 jongens', precies: true },
      { t: 'Noor', sub: '705 meisjes', precies: true }, { t: 'Olivia', sub: '676 meisjes', precies: true },
      { t: 'Nora', sub: '640 meisjes', precies: true }, { t: 'Julia', sub: '634 meisjes', precies: true },
      { t: 'Mila', sub: '618 meisjes', precies: true },
    ],
  },
];

// Ronde 3, "Oren open!": welk geluid is dit? De geluiden zelf staan NIET op deze site (ze zijn van anderen):
// de presentator laadt ze met D uit de eigen map, als geluid-<id>.mp3. Hier staan alleen de antwoorden.
// goed = wat er goed gerekend wordt (het antwoord moet een van deze stukjes bevatten; een tikfout mag).
// cat = de hint die in de laatste 10 seconden in beeld komt. beeld = plaatje bij het antwoord (van Wikipedia geladen).
// foto = naam van een eigen plaatje (bijvoorbeeld plaatje-netflix.png) dat de presentator met D laadt; dat gaat dan voor.
window.GELUID = [
  { id: 'angry-birds', foto: 'plaatje-angry-birds', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/52/Angry_Birds_logo_2015.svg/960px-Angry_Birds_logo_2015.svg.png', toon: 'Angry Birds', cat: 'Welke game zoeken we?', goed: ['Angry Birds', 'Angry Bird', 'Angrybirds'] },
  { id: 'jeugdjournaal', foto: 'plaatje-jeugdjournaal', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f1/NOS_Jeugdjournaal_logo_2026.svg/960px-NOS_Jeugdjournaal_logo_2026.svg.png', toon: 'NOS Jeugdjournaal', cat: 'Welk tv-programma zoeken we?', goed: ['Jeugdjournaal', 'Jeugd journaal'] },
  { id: 'tokyo-drift', foto: 'plaatje-tokyo-drift', toon: 'The Fast and the Furious: Tokyo Drift', beeld: 'https://upload.wikimedia.org/wikipedia/en/4/4f/Poster_-_Fast_and_Furious_Tokyo_Drift.jpg', cat: 'Welke film zoeken we?', goed: ['Tokyo Drift', 'Tokio Drift', 'Fast and the Furious', 'Fast and Furious', 'Fast & Furious', 'Fast en Furious', 'Fast Furious'] },
  { id: 'netflix', foto: 'plaatje-netflix', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/08/Netflix_2015_logo.svg/960px-Netflix_2015_logo.svg.png', toon: 'Netflix', cat: 'Welk bedrijf zoeken we?', goed: ['Netflix'] },
  { id: 'ns', foto: 'plaatje-ns', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3d/Logo_NS.svg/960px-Logo_NS.svg.png', toon: 'In- en uitchecken bij de NS', cat: 'Wat gebeurt hier?', goed: ['inchecken', 'incheck', 'uitchecken', 'uitcheck', 'checken', 'ov-chipkaart', 'ov chipkaart', 'ovchipkaart', 'chipkaart', 'ov-chip', 'ov chip'] },
  { id: 'kruidvat', foto: 'plaatje-kruidvat', toon: 'Kruidvat', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/51/Kruidvat.jpg/960px-Kruidvat.jpg', cat: 'Welke winkel zoeken we?', goed: ['Kruidvat'] },
  { id: '20th-century-fox', foto: 'plaatje-20th-century-fox', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f9/20th_Century_Fox_logo.svg/960px-20th_Century_Fox_logo.svg.png', toon: '20th Century Fox', cat: 'Welk filmbedrijf zoeken we?', goed: ['20th Century', '20 Century', 'Twentieth Century', 'Century Fox', '20th Fox', 'Fox'] },
  { id: 'wilhelmus', foto: 'plaatje-wilhelmus', beeld: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/2/20/Flag_of_the_Netherlands.svg/960px-Flag_of_the_Netherlands.svg.png', toon: 'Het Wilhelmus', cat: 'Welk lied zoeken we?', goed: ['Wilhelmus', 'volkslied'] }
];
