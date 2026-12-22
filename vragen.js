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

// Ronde "Wazig!": een foto die langzaam scherp wordt, met vier antwoorden.
// goed = het juiste antwoord, fout = drie foute, volledig = wat er bij de onthulling staat. Een vraag zonder 'goed' wordt overgeslagen.
// De foto's staan niet op de site: de presentator laadt ze op het tv-scherm (toets D).
// Het bestand moet heten zoals de id, dus wazig-korfbal.jpg.
window.WAZIG = [
  { id: 'wazig-korfbal', vraag: 'Welke sport is dit?', goed: 'Korfbal', fout: ['Netbal', 'Basketbal', 'Handbal'] },
  { id: 'wazig-dieren', vraag: 'Welke twee dieren zie je hier?', goed: 'Konijn en cavia', fout: ['Haas en hamster', 'Konijn en hamster', 'Chinchilla en cavia'] },
  { id: 'wazig-strip', vraag: 'Welke stripfiguren zijn dit?', goed: 'Kwik, Kwek en Kwak', fout: ['Lizzy, Juultje en Babetje', 'Knabbel en Babbel', 'De Zware Jongens'] },
  // bonus: na het kiezen mag je iets intypen voor extra punten (hier de achternaam)
  { id: 'wazig-bn', vraag: "Welke BN'er is dit?", goed: 'Ewout', fout: ['Tim', 'Kaj', 'Ruben'], volledig: 'Ewout Genemans',
    bonus: { vraag: 'Weet je ook zijn achternaam?', goed: ['Genemans'], punten: 20 } },
  { id: 'wazig-attractie', vraag: 'Welke toeristische attractie is dit?', goed: 'Het Vrijheidsbeeld', fout: ['Christus de Verlosser', 'De Kleine Zeemeermin', 'Alcatraz'] }
];
