// Every text of the game, German first, English second. Short and dry; no joke is explained.
export const TX = {
  title: ['Totengeläut', 'Totengeläut'],
  tag: ['Der Glocke fehlt ein Klöppel. Klapper hat einen Kopf.', 'The bell has no clapper. Klapper has a head.'],
  load: ['Gräber werden ausgehoben …', 'Digging the graves …'],
  start: ['Beliebige Taste: aufstehen', 'Press any key: get up'],
  startTouch: ['Tippen: aufstehen', 'Tap: get up'],
  cont: ['Beliebige Taste: weiterliegen, äh, weiterlaufen', 'Any key: carry on'],
  anew: ['{k}: von vorn sterben', '{k}: die from the start'],
  anewSure: ['Noch einmal {k}: alles vergessen', '{k} again: forget everything'],
  anewTap: ['Von vorn sterben', 'Die from the start'],
  anewTapSure: ['Noch einmal: alles vergessen', 'Again: forget everything'],
  bksp: ['Rücktaste', 'Backspace'], or: [' oder ', ' or '],
  keys: ['Laufen: Pfeile oder A/D · Springen: Leertaste · Kopf werfen und zurückrufen: X oder J · mit Hoch/Runter zielen', 'Run: arrows or A/D · Jump: Space · Throw and recall your head: X or J · aim with Up/Down'],
  keysTouch: ['◀ ▶ laufen · ⤒ springen · ☠ Kopf werfen und zurückrufen · ▲ ▼ zielen', '◀ ▶ run · ⤒ jump · ☠ throw and recall your head · ▲ ▼ aim'],
  credits: ['Choral: „Gregorian Chant“ von Kevin MacLeod (incompetech.com), CC BY 4.0, gekürzt und tiefer gestimmt', 'Chant: “Gregorian Chant” by Kevin MacLeod (incompetech.com), CC BY 4.0, shortened and pitched down'],
  keys2: ['M Ton · L English · F11 Vollbild · Esc Titel', 'M sound · L Deutsch · F11 full screen · Esc title'],
  demo: ['VORFÜHRUNG', 'DEMO'],
  mute: [['Ton aus', 'Ton an'], ['Sound off', 'Sound on']],
  lost: ['Die Grafikkarte hat zweimal aufgegeben. Seite neu laden, wenn sie sich erholt hat.', 'The graphics card gave up twice. Reload the page once it has recovered.'],
  weak: ['Hier rechnet eine schwache Grafikkarte, darum ruckelt es. Das Spiel über start.cmd öffnen: Das nimmt die schnelle.', 'A weak graphics card is at work, so this stutters. Open the game with start.cmd: it picks the fast one.'],
  soft: ['Hier rechnet gar keine Grafikkarte, darum ruckelt es. Das Spiel über start.cmd öffnen oder im Browser die Grafikbeschleunigung einschalten.', 'No graphics card is at work, so this stutters. Open the game with start.cmd or switch on graphics acceleration in the browser.'],
  slow: ['Die Grafikkarte kommt nicht nach. Andere Programme schließen hilft.', 'The graphics card cannot keep up. Closing other programs helps.'],
  noGL: ['Ohne Grafikbeschleunigung geht es nicht (WebGL2 fehlt). Das Spiel über start.cmd öffnen oder sie im Browser einschalten.', 'This needs graphics acceleration (WebGL2 is missing). Open the game with start.cmd or switch it on in the browser.'],
  broken: ['Die Grafik ist ausgefallen: {e}', 'The graphics failed: {e}'],
  throwHint: ['X wirft den Kopf. Noch einmal X holt ihn zurück.', 'X throws your head. X again brings it back.'],
  sneeze: ['Gesundheit.', 'Bless you.'],
  boot: ['Kopfsache. Mit Fuß.', 'Headwork. With a foot.'],
  secret: ['Beim Tee gestört.', 'Tea, interrupted.'],
  tooth: ['Ein Zahn. Irgendwer sammelt die.', 'A tooth. Somebody collects these.'],
  dark: ['Dunkel hier. X wirft Licht.', 'Dark in here. X throws some light.'],
  gate: ['Unter dem Gitter ist Platz für einen Kopf. Runter + X', 'There is room for a head under that gate. Down + X'],
  lift: ['Die Fahrt gilt nur für ganze Personen.', 'Rides are for complete persons only.'],
  pall: ['Von vorn ist der Sarg im Weg. Von hinten nicht.', 'From the front, the coffin is in the way. From behind, it is not.'],
  done: ['Die Trauerfeier ist beendet.', 'The service is over.'],
  // The Buffing Line's two, and the lines of the chicken chase (view/hints.js).
  buffing: ['Von vorn nur, während er aufzieht.', 'From the front, only while he winds up.'], buffed: ['Qualitätskontrolle bestanden.', 'Quality control passed.'],
  henFound: ['Gummihuhn gefunden. Goblins können nicht widerstehen.', 'Rubber chicken found. Goblins cannot resist.'],
  nib1: ['Nib hat deinen Kopf! X wirft das Gummihuhn.', 'Nib has your head! X throws the rubber chicken.'],
  nib2: ['Hundert Schädel, einer davon kitzlig.', 'A hundred skulls, one of them ticklish.'], occupied: ['Besetzt.', 'Occupied.'],
  nib3: ['Jetzt hat ihn ein Geist. Nib ist beleidigt und hilft.', 'Now a ghost has it. Nib is offended and helps.'],
  pressed: ['Passt jetzt unter jede Tür.', 'Now fits under any door.'], nibHelps: ['Nib kann das nicht mit ansehen.', 'Nib cannot watch this any longer.'],
  headBack: ['Kopf wieder drauf. Fast richtig herum.', 'Head back on. Almost the right way round.'],
  // What a grave says while it misses something (event plea, by the id of the good), and what it says when it has it (thanks).
  plea_dentures: ['Mir fehlen die Fähne.', 'I mithed my teeth.'],
  plea_eye: ['Ich hab dich im Auge. Leider nicht dabei.', 'I had my eye on you. It is elsewhere.'],
  plea_shoe: ['Links ist es kalt.', 'It is cold on the left.'],
  thanks: ['Nimm meine Rüstung. Ich geh nicht mehr aus.', 'Take my armour. I no longer go out.'],
  ring: ['Hoch + X', 'Up + X'],
  // Said once each, when he does not find it by himself (view/hints.js): the first ring, the first hang, the first post.
  biteHint: ['X halten: er beißt sich fest', 'Hold X: he bites'], climbHint: ['Hoch: klettern', 'Up: climb'],
  postHint: ['Hoch halten: ab mit der Post', 'Hold Up: off in the post'],
  // The quarter's one lesson, after two tries at the hoops that came to nothing.
  hoopHint: ['Vom Kopf springen, X halten, runter treten: er fliegt zum nächsten Ring', 'Jump off your head, hold X with Down: he flies to the next ring'],
  // The test mode ended where one cannot do without the chain (spot.js bequeath).
  keepChain: ['Die Kette darfst du behalten. Der Rest war nur Test.', 'Keep the chain. The rest was only a test.'],
  // The dark under the cemetery: three hints (view/hints.js), the ladder, and what its boards say (lines, as other signs).
  look: ['Hoch / Runter: Blick neigen', 'Up / Down: tilt your gaze'], sink: ['Der Kopf leuchtet auch unter Wasser.', 'The head shines under water too.'],
  leave: ['Genug gebadet? Esc, dann weiter ab der letzten Laterne.', 'Bathed enough? Esc, then on from the last lantern.'],
  ladderDown: ['Leiter ausgefahren. Bitte öfter fallen.', 'Ladder lowered. Do fall more often.'],
  'below.porter': [['Der Pförtner schläft.', 'Bitte ansehen.'], ['The porter is asleep.', 'Please look at him.']],
  'below.stones': [['Hier ruht niemand,', 'solange kein Licht brennt.'], ['No one rests here', 'until there is light.']],
  'below.exit': [['Bestattungen', 'nur von oben.'], ['Burials from', 'above only.']],
  // The safe and the offering box, late and only to one who has tried (view/hints.js riddles). {n} knocks, {s} seconds of
  // quiet, {p} coins: the numbers of the rules. safeEmpty: a blow on the safe once it is open.
  safeHint1: ['Die Uhr am Tresor steht auf {n}. Klopf mal an.', 'The clock on the safe says {n}. Try knocking.'],
  safeHint2: ['Genau {n}-mal den Kopf dagegen, ohne zu trödeln. Dann {s} Sekunden nichts.', 'Knock exactly {n} times with your head, no dawdling. Then nothing for {s} seconds.'],
  safeEmpty: ['Leer. Die Kette hast du schon.', 'Empty. You already have the chain.'],
  boxHint: ['Kopf gegen den Opferstock werfen: {p} Münzen. Gibt Rüstung, oder Gold auf die alte.', 'Throw your head at the offering box: {p} coins. Buys armour, or gold for the one you wear.'],
  // Escape on the title (quit.js), and the card for a window that would not close.
  quit: ['Escape: Spiel beenden', 'Escape: quit'], quitSure: ['Noch einmal Escape, dann ist Feierabend.', 'Escape once more and we call it a night.'],
  bye: ['Feierabend.', 'Closing time.'],
  byeHow: ['Das Fenster wollte nicht von selbst zugehen: Alt+F4 schließt es.', 'The window would not close by itself: Alt+F4 closes it.'],
  // In a browser tab (the game's own window has ?app, serve.mjs): there Alt+F4 would take all his tabs along.
  byeTab: ['Das ging nicht von selbst: Den Tab kannst du jetzt schließen.', 'That did not work by itself: you can close this tab now.'],
  quitServer: ['Das kleine schwarze Serverfenster bleibt offen und darf auch zu.', 'The small black server window stays open; close it too if you like.'],
  byeServer: ['Der Spielserver läuft weiter, bis auch sein Fenster zu ist.', 'The game server keeps running until its own window is closed.'],
  byeBack: ['Eine andere Taste: zurück zum Titel', 'Any other key: back to the title'],
  plea_hobnails: ['Auf dem Band rutsch ich immer weg.', 'I keep slipping off the belt.'], thanks_hobnails: ['Fester Stand. Behalt sie.', 'Firm footing. Keep them.'],
  // The graves of the quarter (plea_*, thanks_*: where a grave has no thanks of its own it says `thanks`).
  plea_peg: ['Mir fehlt der Halt.', 'I lack support.'], thanks_peg: ['Hält. Behalt sie.', 'That holds. Keep them.'],
  plea_horseshoe: ['Vier Hufe, drei Eisen. Sowas verfolgt einen.', 'Four hooves, three shoes. It haunts a man.'],
  thanks_horseshoe: ['Endlich Glück. Etwas spät.', 'Luck at last. A little late.'],
  // Nib's stall: its board, the two price tags ({p}), what he says of the skull (event valuation, by rank), why he sells nothing
  // (event sale) and the checkpoint behind the stall, which saves the place only.
  stall: ['Kostenlose Schädelbewertung!', 'Complimentary skull valuation!'],
  ware_repair: ['Rüstung flicken: {p}', 'Mend armour: {p}'], ware_cap: ['Nachtmütze: {p}', 'Nightcap: {p}'],
  valuation_0: ['Hm. Hohl.', 'Hm. Hollow.'], valuation_1: ['Hm. Gut erhalten, innen leer.', 'Hm. Well kept, empty inside.'],
  valuation_2: ['Sammlerstück. Leider bewohnt.', 'Collector\'s item. Sadly occupied.'],
  sale_poor: ['Anschreiben? Du bist doch schon tot.', 'On credit? You are already dead.'],
  sale_whole: ['Da ist nichts kaputt. Außer dir.', 'Nothing broken here. Except you.'],
  // The offering box (event offer): why it takes nothing, what it says of its gold, and the gold lost.
  offer_poor: ['Opfern ab 15 Münzen. Darunter ist es Trinkgeld.', 'Offerings start at 15 coins. Less is a tip.'],
  offer_gold: ['Schon vergoldet. Mehr wäre Angabe.', 'Already gilded. More would be showing off.'],
  offer_ask: ['{p} Münzen für Gold? Kurz warten, dann werfen.', '{p} coins for gold? Wait a moment, then throw.'],
  offer_gilded: ['Vergoldet. Hält genau einmal.', 'Gilded. Works exactly once.'],
  gold_lost: ['Das Gold war nur Auflage.', 'The gold was only plate.'],
  check_bare: ['Gespeichert. Rüstung kostet extra.', 'Saved. Armour costs extra.'],
  sold_repair: ['Hält. Vermutlich.', 'That will hold. Probably.'], sold_cap: ['Steht dir. Gute Nacht.', 'Suits you. Good night.'],
  // The crossings and Madame Splint: the hearse's board, and what she calls out as each act of the fight begins.
  hearse: ['Vorfahrt hat, wer liegt.', 'Whoever is lying down has right of way.'],
  splint1: ['Platz da, Leichenzug!', 'Make way, funeral!'], splint2: ['Ladung? Welche Ladung?', 'Cargo? What cargo?'], splint3: ['Dann eben Express.', 'Express it is.'],
  // After the blow of the bell (event bill), a coffin post that wants the whole of him (event post, ok false), the tomb that
  // minds footsteps (event egg, id quiet).
  bill: ['Rechnung. 1 Glockenschlag, unbefugt. Zahlbar sofort. S. Mord', 'Invoice. 1 toll of the bell, unauthorised. Due immediately. S. Mord'],
  parcel: ['Nur vollständige Sendungen.', 'Complete parcels only.'],
  quiet: ['Ruhezeit!', 'Quiet, please!'],
  end: ['Gute Nacht.', 'Good night.'],
  end_quarter: ['Madame Splint ruht. Die Pferde haben Feierabend.', 'Madame Splint rests. The horses have clocked off.'],
  end_works: ['Schichtende. Ein Kopf, ein Huhn, keine Beanstandung.', 'End of shift. One head, one chicken, no complaints.'],
  area_cemetery: ['Friedhof', 'Cemetery'], area_quarter: ['Totengräberviertel', 'Undertakers’ Quarter'], area_works: ['Knochenwerke', 'Ossuary Works'],
  move: ['Umzug. Bitte Kopf festhalten.', 'Moving house. Please hold on to your head.'],
  stats: ['Zeit {t} · auseinandergefallen: {d}× · Zähne {z} von {zn|3} · Münzen {c} von {n} · Tote bedient: {g} von {gn|3}', 'Time {t} · fell apart: {d}× · Teeth {z} of {zn|3} · Coins {c} of {n} · Dead served: {g} of {gn|3}'],
  again: ['Taste drücken: noch einmal sterben', 'Press a key: die another day'],
  againTouch: ['Tippen: noch einmal sterben', 'Tap: die another day'],
  // The tester's mode (key G) and its notes.
  godHint: ['N = Notiz', 'N = note'],
  noteAsk: ['Was ist dir aufgefallen? Auf dem Bild kann man mit der Maus zeichnen. Strg+Enter speichert, Esc verwirft.', 'What did you notice? Draw on the picture with the mouse. Ctrl+Enter saves, Esc discards.'],
  undo: ['Rückgängig', 'Undo'], save: ['Speichern', 'Save'], discard: ['Verwerfen', 'Discard'],
  noteSure: ['Noch einmal Esc verwirft Text und Zeichnung.', 'Press Esc again to discard text and drawing.'],
  noteSaving: ['Speichert …', 'Saving …'],
  noteSaved: ['Notiz gespeichert: {n}', 'Note saved: {n}'],
  noteFailed: ['NICHT GESPEICHERT: {e}. Alles ist noch hier.', 'NOT SAVED: {e}. Everything is still here.'],
  noteGone: ['der Spielserver antwortet nicht; start.cmd starten und noch einmal speichern', 'the game server does not answer; run start.cmd and save again'],
  noteOld: ['der Spielserver ist zu alt; sein Fenster schließen und start.cmd neu starten', 'the game server is too old; close its window and run start.cmd again'],
  // Carved into the masonry.
  blank: [['DIESE WAND', 'WURDE ABSICHTLICH', 'LEER GELASSEN'], ['THIS WALL', 'INTENTIONALLY', 'LEFT BLANK']],
  graveK: [['HIER LIEGT', 'KLAPPER', 'meistens'], ['HERE LIES', 'KLAPPER', 'mostly']],
  // Painted and carved for part 2a: the number being served, the door at the end, the second plate, his own stone, the bill.
  waitSign: [['JETZT DRAN: NR. 3', 'Sie haben: 4.812'], ['NOW SERVING: 3', 'your number: 4,812']],
  doorSign: [['Totengräberviertel'], ['Undertakers’ Quarter']],
  // the quarter's own signs
  q_workshop: [['Maßarbeit.', 'Umtausch ausgeschlossen.'], ['Made to measure.', 'No returns.']],
  q_cellar: [['Lager. Bitte', 'nicht probeliegen.'], ['Storage. Please', 'do not try them on.']],
  q_washing: [['Die Witwe wäscht.', 'Er tropft noch.'], ['The widow does her washing.', 'He is still dripping.']],
  q_break: [['Nachtschicht.', 'Pause seit 1743.'], ['Night shift.', 'On break since 1743.']],
  q_grave: [['Parken verboten.', 'Beerdigen erlaubt.'], ['No parking.', 'Burials permitted.']],
  q_epi1: [['ER KAM', 'Immer zu spät.', 'Nur einmal nicht.'], ['HE WAS', 'Always late.', 'Except once.']], q_epi2: [['FRAU MOLL', 'Endlich Ruhe.', 'Herr Moll auch.'], ['MRS MOLL', 'Peace at last.', 'So says Mr Moll.']], q_epi3: [['TISCHLER KURZ', 'Maß nur einmal.'], ['JOINER SHORT', 'Measured once.']], q_epi4: [['BIN GLEICH', 'ZURÜCK'], ['BACK IN', 'FIVE MINUTES']], q_measure: ['1,20 m', '4 ft'],
  q_angel: [['1,20 m.', 'Passt in jeden.'], ['Four foot.', 'Fits them all.']],
  plate: [['DIESE AUCH'], ['THIS ONE TOO']],
  ownGrave: [['HIER RUHST', 'DU', 'Tode: {n}'], ['HERE YOU', 'REST', 'deaths: {n}']],
  billPaper: [['RECHNUNG', '1 Glockenschlag,', 'unbefugt', 'zahlbar sofort', 'S. Mord'], ['INVOICE', '1 toll of the bell,', 'unauthorised', 'due immediately', 'S. Mord']],
  hit: [
    ['Kopf hoch. Falls du ihn findest.', 'Chin up. If you can find it.'], ['Rückgrat gezeigt. Leider einzeln.', 'You showed backbone. One piece at a time.'],
    ['Das ging durch Mark und Bein.', 'That went right to the marrow.'], ['206 Teile. Anleitung liegt nicht bei.', '206 parts. Instructions not included.'],
    ['Du warst schon tot. Jetzt ordentlich.', 'You were already dead. Now thoroughly.'], ['Sauber zerlegt, sagt der Totengräber.', 'Neatly sorted, says the gravedigger.'],
  ],
  fall: [['Unten war es auch nicht heller.', 'It was no brighter down there.'], ['Der Boden kam überraschend.', 'The floor came as a surprise.'], ['Ein Grab war schon ausgehoben.', 'A grave had already been dug.']],
};
// A touch screen has buttons, not keys: the names in a hint become their signs. Only the capitalised words are keys.
export const forTouch = s => s.replace(/\bX\b/g, '☠').replace(/\b(Hoch|Up)\b/g, '▲').replace(/\b(Runter|runter|Down)\b/g, '▼');
let de = true;
export const setLang = v => { de = v; };
export const isGerman = () => de;
// {k} or {k|what stands there if nothing is handed in}.
export const T = (v, o = {}) => { let s = (Array.isArray(v) ? v : TX[v])[de ? 0 : 1]; if (typeof s === 'string') s = s.replace(/\{(\w+)(?:\|([^{}]*))?\}/g, (all, k, alt) => (de && typeof o[k] === 'number' ? String(o[k]).replace('.', ',') : o[k] ?? alt ?? all)); return s; };
