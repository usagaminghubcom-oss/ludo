/* Boy Ludo — engine + UI. No external dependencies. */
(function () {
  'use strict';

  // <<ENGINE>>
  // 15x15 board, 52-cell shared track. Coordinates are [row, col], 0..14.
  var PATH = [
    [6,1],[6,2],[6,3],[6,4],[6,5],
    [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
    [0,7],
    [0,8],[1,8],[2,8],[3,8],[4,8],[5,8],
    [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
    [7,14],
    [8,14],[8,13],[8,12],[8,11],[8,10],[8,9],
    [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
    [14,7],
    [14,6],[13,6],[12,6],[11,6],[10,6],[9,6],
    [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
    [7,0],
    [6,0]
  ];
  var STARTS = [0, 13, 26, 39];
  var SAFE_SET = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
  var LANES = [
    [[7,1],[7,2],[7,3],[7,4],[7,5]],
    [[1,7],[2,7],[3,7],[4,7],[5,7]],
    [[7,13],[7,12],[7,11],[7,10],[7,9]],
    [[13,7],[12,7],[11,7],[10,7],[9,7]]
  ];
  var HOME_POS = 56;   // pos 0..50 track, 51..55 lane, 56 = home
  var TRACK_LAST = 50;

  function newGame(mode, perPlayer) {
    var n = perPlayer === 2 ? 2 : 4;
    var tokens = [];
    for (var p = 0; p < 4; p++) {
      var row = [];
      for (var i = 0; i < n; i++) row.push(-1);
      tokens.push(row);
    }
    return {
      mode: mode === 'pass' ? 'pass' : 'ai',
      tokens: tokens, cur: 0, die: 0, sixes: 0, winner: -1
    };
  }
  function trackIndex(p, pos) { return (STARTS[p] + pos) % 52; }
  function cellOf(p, pos) {
    if (pos >= 0 && pos <= TRACK_LAST) return PATH[trackIndex(p, pos)];
    if (pos > TRACK_LAST && pos < HOME_POS) return LANES[p][pos - TRACK_LAST - 1];
    return null;
  }
  function getMoves(g, p, die) {
    var out = [];
    var tk = g.tokens[p];
    for (var i = 0; i < tk.length; i++) {
      var pos = tk[i];
      if (pos === HOME_POS) continue;
      if (pos === -1) {
        if (die === 6) out.push({ t: i, from: -1, to: 0, capture: [], home: false });
        continue;
      }
      var to = pos + die;
      if (to > HOME_POS) continue;
      var capture = [];
      if (to <= TRACK_LAST) {
        var idx = trackIndex(p, to);
        if (!SAFE_SET.has(idx)) {
          for (var q = 0; q < 4; q++) {
            if (q === p) continue;
            var oq = g.tokens[q];
            for (var oi = 0; oi < oq.length; oi++) {
              var op = oq[oi];
              if (op >= 0 && op <= TRACK_LAST && trackIndex(q, op) === idx) {
                capture.push({ p: q, t: oi });
              }
            }
          }
        }
      }
      out.push({ t: i, from: pos, to: to, capture: capture, home: to === HOME_POS });
    }
    return out;
  }
  function applyMove(g, p, move) {
    g.tokens[p][move.t] = move.to;
    for (var i = 0; i < move.capture.length; i++) {
      g.tokens[move.capture[i].p][move.capture[i].t] = -1;
    }
  }
  function hasWon(g, p) {
    var tk = g.tokens[p];
    for (var i = 0; i < tk.length; i++) if (tk[i] !== HOME_POS) return false;
    return true;
  }
  function chooseAiMove(g, p, die, moves, rand) {
    if (!rand) rand = Math.random;
    var best = moves[0], bestScore = -Infinity;
    for (var mi = 0; mi < moves.length; mi++) {
      var m = moves[mi];
      var s = 0;
      if (m.capture.length) {
        s += 100;
        for (var ci = 0; ci < m.capture.length; ci++) {
          s += Math.max(0, g.tokens[m.capture[ci].p][m.capture[ci].t]) * 0.4;
        }
      }
      if (m.home) s += 85;
      if (m.from === -1) s += 45;
      if (m.to > TRACK_LAST && m.to < HOME_POS) s += 28;
      if (m.to <= TRACK_LAST && SAFE_SET.has(trackIndex(p, m.to))) s += 18;
      s += m.to * 0.12;
      if (m.from >= 0 && m.from <= TRACK_LAST && m.to <= TRACK_LAST &&
          SAFE_SET.has(trackIndex(p, m.from)) && !SAFE_SET.has(trackIndex(p, m.to)) &&
          !m.capture.length) {
        s -= 10;
      }
      s += rand() * 0.4;
      if (s > bestScore) { bestScore = s; best = m; }
    }
    return best;
  }
  // <<END ENGINE>>

  if (typeof document === 'undefined') return; // engine-only run (tests)

  // ===================== UI =====================

  function svg(inner) { return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' + inner + '</svg>'; }
  var I = {
    coin: svg('<circle cx="12" cy="12" r="9.5" fill="#ffd54a" stroke="#a16207" stroke-width="1.8"/><circle cx="12" cy="12" r="6" fill="none" stroke="#a16207" stroke-width="1.6"/><path d="M12 8.2l1.15 2.35 2.6.38-1.88 1.83.44 2.58L12 14.12l-2.31 1.22.44-2.58-1.88-1.83 2.6-.38z" fill="#a16207"/>'),
    gem: svg('<path d="M7 3.5h10l4 5.5-9 11.5L3 9z" fill="#38bdf8" stroke="#0e7490" stroke-width="1.6" stroke-linejoin="round"/><path d="M3 9h18M8.5 3.5L6.5 9l5.5 11.5L17.5 9l-2-5.5M12 3.5V9" fill="none" stroke="#e0f2fe" stroke-width="1.1"/>'),
    back: svg('<path d="M14.5 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>'),
    refresh: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4.2h-4.2" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'),
    home: svg('<path d="M4 11.2l8-7 8 7V19a1.2 1.2 0 0 1-1.2 1.2h-4V14h-5.6v6.2h-4A1.2 1.2 0 0 1 4 19z" fill="currentColor"/>'),
    shop: svg('<path d="M5.5 8h13l1.2 12.2H4.3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8.8 8a3.2 3.2 0 0 1 6.4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'),
    trophy: svg('<path d="M8 4h8v5.2a4 4 0 0 1-8 0z" fill="currentColor"/><path d="M8 5.5H4.8a3.2 3.2 0 0 0 3.2 3.2M16 5.5h3.2a3.2 3.2 0 0 1-3.2 3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M10.2 13h3.6v3.2h-3.6zM7.6 19.5h8.8" stroke="currentColor" stroke-width="2.2" fill="none" stroke-linecap="round"/>'),
    friends: svg('<circle cx="9" cy="8.4" r="3.2" fill="currentColor"/><path d="M2.8 19.5c0-3.2 2.7-5.3 6.2-5.3s6.2 2.1 6.2 5.3z" fill="currentColor"/><circle cx="17" cy="9.6" r="2.5" fill="currentColor"/><path d="M15.2 14.7c2.9.1 5 1.8 5 4.8h-2.6c0-1.7-.8-3.4-2.4-4.8z" fill="currentColor"/>'),
    user: svg('<circle cx="12" cy="8" r="4" fill="currentColor"/><path d="M4.2 20c0-4 3.5-6.2 7.8-6.2s7.8 2.2 7.8 6.2z" fill="currentColor"/>'),
    bolt: svg('<path d="M13.5 2.5L5.5 13.5h5l-1 8 9-12h-4.5z" fill="currentColor"/>'),
    lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/>'),
    ludo: svg('<rect x="3" y="3" width="8" height="8" rx="2" fill="currentColor" opacity=".9"/><rect x="13" y="3" width="8" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="3" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor" opacity=".9"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>'),
    x: svg('<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    plus: svg('<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>'),
    gear: svg('<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.8l1.3 2.1 2.4-.4.7 2.4 2.2 1-.9 2.3.9 2.3-2.2 1-.7 2.4-2.4-.4L12 21.2l-1.3-2.1-2.4.4-.7-2.4-2.2-1 .9-2.3-.9-2.3 2.2-1 .7-2.4 2.4.4z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'),
    sound: svg('<path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="wave" d="M15.5 8.5a5 5 0 0 1 0 7" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><path class="wave" d="M18.2 6a8.8 8.8 0 0 1 0 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/><path class="slash" d="M4 4l16 16" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/>')
  };

  var BOY = '<svg viewBox="0 0 120 120" aria-hidden="true">' +
    '<circle cx="60" cy="60" r="58" fill="#ffd54a"/><circle cx="60" cy="60" r="51" fill="#fff7e6"/>' +
    '<path d="M22 112c4-20 20-28 38-28s34 8 38 28z" fill="#22c55e"/>' +
    '<rect x="52" y="72" width="16" height="16" rx="8" fill="#f2b98a"/>' +
    '<circle cx="33" cy="58" r="5" fill="#f7bd8c"/><circle cx="87" cy="58" r="5" fill="#f7bd8c"/>' +
    '<circle cx="60" cy="55" r="26" fill="#ffd2a6"/>' +
    '<path d="M34 50c2-16 14-24 27-24 14 0 24 8 26 22-8-6-16-8-26-8s-19 3-27 10z" fill="#3b2416"/>' +
    '<path d="M30 44c2-16 14-26 30-26 15 0 27 9 30 24-18-8-42-8-60 2z" fill="#ef4444"/>' +
    '<path d="M88 42c10 1 16 4 20 8-6 2-14 2-22 0z" fill="#dc2626"/>' +
    '<circle cx="60" cy="15" r="4" fill="#ffd54a"/>' +
    '<path d="M45 50c3-2 7-2 10 0M65 50c3-2 7-2 10 0" stroke="#3b2416" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
    '<circle cx="50" cy="57" r="3.4" fill="#2b1a10"/><circle cx="70" cy="57" r="3.4" fill="#2b1a10"/>' +
    '<circle cx="51.2" cy="55.8" r="1.1" fill="#fff"/><circle cx="71.2" cy="55.8" r="1.1" fill="#fff"/>' +
    '<path d="M51 66c5 5 13 5 18 0" stroke="#8a3b1e" stroke-width="3" fill="none" stroke-linecap="round"/></svg>';

  var SKIN = [
    { base: '#e5484d', dark: '#9d1b21', lite: '#fbe4e3', glow: 'rgba(229,72,77,.7)' },
    { base: '#2f9e44', dark: '#156d2a', lite: '#dff3e3', glow: 'rgba(47,158,68,.7)' },
    { base: '#eab308', dark: '#96690a', lite: '#fff3c4', glow: 'rgba(234,179,8,.65)' },
    { base: '#1c7ed6', dark: '#0f559c', lite: '#dcecfb', glow: 'rgba(28,126,214,.7)' }
  ];
  var AVA_COLORS = ['#f472b6', '#fb923c', '#34d399', '#60a5fa', '#c084fc', '#facc15'];
  var YARD_ORIGIN = [[0,0],[0,9],[9,9],[9,0]];
  var YARD_SPOTS = [[1.875,1.875],[1.875,4.125],[4.125,1.875],[4.125,4.125]];
  var RED_HOME = [[7.315,6.72],[7.315,7.09],[7.685,6.72],[7.685,7.09]];
  function rotCW(pt) { return [pt[1], 15 - pt[0]]; }
  var HOME_SPOTS = (function () {
    var out = [], cur = RED_HOME;
    for (var p = 0; p < 4; p++) { out.push(cur); cur = cur.map(rotCW); }
    return out;
  })();
  var ARROWS = ['→', '↓', '←', '↑'];
  var DICE_FACES = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

  var CATALOG = {
    dice: [
      { id: 'classic', mr: 'क्लासिक फासा', en: 'Classic Dice', cost: 0, cur: '' },
      { id: 'neon', mr: 'निऑन फासा', en: 'Neon Dice', cost: 300, cur: 'coins' },
      { id: 'gold', mr: 'गोल्ड फासा', en: 'Gold Dice', cost: 500, cur: 'coins' },
      { id: 'diamond', mr: 'हिरा फासा', en: 'Diamond Dice', cost: 25, cur: 'gems' }
    ],
    tokens: [
      { id: 'classic', mr: 'क्लासिक सोंगटी', en: 'Classic Tokens', cost: 0, cur: '' },
      { id: 'candy', mr: 'कँडी सोंगटी', en: 'Candy Tokens', cost: 250, cur: 'coins' },
      { id: 'neon', mr: 'निऑन सोंगटी', en: 'Neon Tokens', cost: 400, cur: 'coins' },
      { id: 'gold', mr: 'गोल्ड सोंगटी', en: 'Gold Tokens', cost: 20, cur: 'gems' }
    ],
    boards: [
      { id: 'classic', mr: 'क्लासिक बोर्ड', en: 'Classic Board', cost: 0, cur: '' },
      { id: 'neon', mr: 'निऑन बोर्ड', en: 'Neon Board', cost: 350, cur: 'coins' },
      { id: 'nature', mr: 'निसर्ग बोर्ड', en: 'Nature Board', cost: 450, cur: 'coins' },
      { id: 'city', mr: 'सिटी बोर्ड', en: 'City Board', cost: 500, cur: 'coins' },
      { id: 'royal', mr: 'रॉयल बोर्ड', en: 'Royal Board', cost: 600, cur: 'coins' },
      { id: 'king', mr: 'किंग बोर्ड', en: 'King Board', cost: 60, cur: 'gems' }
    ]
  };
  var SPIN = [
    { type: 'coins', amt: 50 }, { type: 'gems', amt: 1 }, { type: 'coins', amt: 100 }, { type: 'coins', amt: 75 },
    { type: 'gems', amt: 2 }, { type: 'coins', amt: 150 }, { type: 'coins', amt: 60 }, { type: 'gems', amt: 3 }
  ];
  var APP_THEMES = [
    { id: 'purple', style: 'background:linear-gradient(135deg,#8b5cf6,#4c1d95)' },
    { id: 'candy', style: 'background:linear-gradient(135deg,#f472b6,#9d174d)' },
    { id: 'night', style: 'background:linear-gradient(135deg,#3730a3,#070514)' },
    { id: 'ocean', style: 'background:linear-gradient(135deg,#0ea5e9,#082f49)' }
  ];

  var I18N = {
    mr: {
      htmlLang: 'mr', appTitle: 'Boy Ludo',
      heroSub: 'खेळा, जिंका, नाणी आणि हिरे गोळा करा!',
      greet: 'हॅलो, {name}!',
      dailySpin: 'रोजची स्पिन', spinGo: 'फिरवा', spinReady: 'आजची मोफत स्पिन तयार आहे!', spinDoneToday: 'आज फिरवलं — उद्या पुन्हा!',
      spinNote: 'फिरवा आणि नाणी किंवा हिरे मिळवा. दिवसातून एक स्पिन.', spinBtn: 'फिरवा!', spinWait: 'उद्या पुन्हा', spinGot: 'तुम्हाला मिळालं:', spinHint: 'चाक फिरवून बक्षीस जिंका!',
      coinsWord: 'नाणी', gemsWord: 'हिरे',
      playModes: 'खेळाचे मोड',
      modeClassic: 'क्लासिक', modeClassicSub: '४ सोंगट्या · मित्र किंवा बॉट', modeClassicRw: 'जिंकल्यावर १०० नाणी + २ हिरे',
      modeQuick: 'झटपट सामना', modeQuickSub: '२ सोंगट्या · लवकर संपेल', modeQuickRw: 'जिंकल्यावर ६० नाणी + १ हिरा',
      modeMulti: 'मल्टीप्लेअर', modeMultiSub: '४ खेळाडू · तुम्ही, मित्र, बॉट', modeMultiRw: 'जिंकल्यावर १०० नाणी + २ हिरे',
      modeRoom: 'खाजगी रूम', modeRoomSub: 'रूम कोड · मित्रांसोबत', modeRoomRw: 'कोड टाका आणि खेळा',
      navHome: 'होम', navShop: 'शॉप', navRanks: 'रँकिंग', navFriends: 'मित्र', navProfile: 'प्रोफाइल',
      catDice: 'फासे', catTokens: 'सोंगट्या', catBoards: 'बोर्ड',
      buy: 'खरेदी', equip: 'लावा', equipped: 'लावलेलं', noCoins: 'पुरेशी नाणी नाहीत', noGems: 'पुरेसे हिरे नाहीत',
      bought: 'खरेदी झाली! लावलं गेलं', equippedToast: 'लावलं!', lockedItem: 'आधी शॉपमध्ये खरेदी करा',
      ranksNote: 'या फोनवर खेळलेल्या खेळाडूंची खरी क्रमवारी. जास्त जिंकणारा वर.', ranksEmpty: 'अजून फक्त तुम्ही आहात. खेळ जिंका किंवा मित्रांना खेळवा!',
      youTag: 'तुम्ही', gamesWord: 'सामने',
      friendsNote: 'मित्राचं नाव टाका. खेळ सुरू करताना बॉटच्या जागी मित्र निवडता येतो आणि त्याचे जिंकलेले सामने इथे दिसतात.',
      friendPh: 'मित्राचं नाव', add: 'जोडा', friendNoName: 'आधी नाव टाका', friendExists: 'हा मित्र आधीच आहे', friendSelf: 'स्वतःला मित्र म्हणून जोडता येत नाही',
      friendAdded: 'मित्र जोडला!', friendNone: 'अजून मित्र जोडलेले नाहीत.', friendPlay: 'खेळ', friendRemove: 'काढा', friendNoPlayed: 'अजून खेळले नाही',
      edit: 'बदला', save: 'सेव्ह', saved: 'सेव्ह झालं!', myChips: 'तुमच्या चिप्स', myStats: 'तुमची आकडेवारी',
      levelLbl: 'स्तर {n}', xpText: '{a}/{b} XP',
      badgeFirstWin: 'पहिला विजय', badgeGames: '५ सामने', badgeCaps: '५ कापण्या', badgeHomes: '१० घरी', badgeSpinner: 'रोजची स्पिन', badgeShopper: 'खरेदीदार', badgeNew: 'नवीन खेळाडू', badgeHint: 'आणखी खेळल्यावर नवीन चिप्स मिळतील!',
      statGames: 'सामने', statWins: 'विजय', statCaps: 'कापण्या', statHomes: 'सोंगट्या घरी', statEarned: 'कमावलेली नाणी', statGems: 'हिरे',
      privRoom: 'खाजगी रूम', roomNew: 'नवीन रूम बनवा', roomJoinPh: 'रूम कोड टाका', roomOpen: 'रूम उघडा', roomCodeLbl: 'रूम कोड', roomTell: 'हा कोड मित्रांना सांगा', roomSaved: 'तुमच्या रूम्स',
      roomNotFound: 'हा कोड नवा आहे — याच कोडने नवीन रूम तयार झाली!', roomBadCode: '४ ते ८ अक्षरांचा कोड टाका', roomNote: 'ही रूम एकाच फोनवर चालते — मित्रांना फोन द्या आणि पाळीपाळीने खेळा. वेगवेगळ्या फोनवर खेळायला ऑनलाइन सर्व्हर लागतो.',
      roomPlay: 'खेळा', roomDelete: 'हटवा', roomDeleted: 'रूम हटवली',
      setupTitleClassic: 'क्लासिक सेटअप', setupTitleQuick: 'झटपट सेटअप', setupTitleMulti: 'मल्टीप्लेअर सेटअप', setupTitleRoom: 'खाजगी रूम सेटअप',
      setupTokens: 'प्रत्येकाकडे सोंगट्या', setupSeats: 'खेळाडू निवडा (४ जागा)', setupPresets: 'झटपट निवड', presetBots: 'सगळे बॉट', presetMe: 'तुम्ही + ३ बॉट', presetFriends: 'तुम्ही + मित्र', setupAddFriendPh: 'नवीन मित्राचं नाव', setupStart: 'खेळ सुरू करा', setupStartRoom: 'रूम सुरू करा',
      seatYou: 'तुम्ही', seatBot: 'संगणक', seatLbl: 'जागा {n}', noFriendsHint: 'मित्र जोडल्यावर त्यांना इथे निवडता येईल.',
      computers: ['संगणक १', 'संगणक २', 'संगणक ३', 'संगणक ४'], seats: ['खेळाडू २', 'खेळाडू ३', 'खेळाडू ४'],
      settings: 'सेटिंग्ज', secGeneral: 'सामान्य', secLook: 'दिसणं', secOther: 'इतर',
      setSound: 'आवाज', setSoundSub: 'फासा, सोंगटी आणि जिंकण्याचे आवाज', setVib: 'कंप', setVibSub: 'फासा आणि कापणीवर फोन हलका कंपावा',
      setFast: 'वेगवान खेळ', setFastSub: 'सोंगटी आणि फासा लवकर हलतो', setHints: 'सूचना', setHintsSub: 'पाळीच्या खाली मदत दाखवा',
      setConfirm: 'नवीन खेळाची खात्री', setConfirmSub: 'नवीन खेळापूर्वी विचारा', setLarge: 'मोठं अक्षर', setLargeSub: 'मोठ्या अक्षरात वाचा',
      setAppTheme: 'अॅप रंग', setAppThemeSub: 'पार्श्वभूमीचा रंग', setBoard: 'बोर्ड थीम', setBoardSub: 'गेममधला बोर्ड', setDice: 'फासा स्किन', setDiceSub: 'गेममधला फासा', setTokens: 'सोंगटी स्किन', setTokensSub: 'गेममधल्या सोंगट्या',
      setRules: 'नियम', setRulesSub: 'लुडोचे नियम वाचा', setReset: 'प्रगती पुसा', resetBtn: 'पुसा', setResetSub: 'नाणी, हिरे, स्किन, मित्र सगळं सुरुवातीला', resetQ: 'सगळी प्रगती पुसायची? हे परत येणार नाही.', resetDone: 'सगळं सुरुवातीला आलं!',
      aboutText: 'Boy Ludo · आवृत्ती 1.0 · Made by Rohan Thakare',
      rules: 'नियम', close: 'बंद करा',
      rulesList: [
        'प्रत्येकाकडे २ किंवा ४ सोंगट्या असतात. फासा ६ पडल्यावर सोंगटी घरातून बाहेर येते.',
        'फासा टाका आणि आलेल्या आकड्याने सोंगटी पुढे सरकवा. हलू शकणाऱ्या सोंगट्या चमकतात.',
        'सहा आले, विरुद्धाची सोंगटी कापली गेली किंवा सोंगटी घरी पोहोचली, तर पुन्हा फासा टाकायची पाळी मिळते.',
        'सतत तीन वेळा सहा आले तर पाळी पुढच्याकडे जाते.',
        'सुरुवातीची रंगीत घरे आणि ताऱ्याची घरे सुरक्षित असतात; तिथे सोंगटी कापली जात नाही.',
        'घरी पोहोचायला फास्यावर अचूक आकडा लागतो. आधी सगळ्या सोंगट्या घरी पोहोचवा, तोच विजेता. प्रत्येक कापणीवर +५ नाणी आणि घरी पोहोचल्यावर +१० नाणी मिळतात.'
      ],
      tapDice: 'फासा टाका', rolling: 'फासा फिरत आहे…', pickToken: 'सोंगटी निवडा', thinking: 'विचार चालू आहे…',
      threeSixes: 'सतत तीन सहा — पाळी गेली', noMoves: 'हलवायला जागा नाही — पाळी पुढे',
      captured: 'सोंगटी कापली!', capturedPay: 'सोंगटी कापली! +{n} नाणी', homePlain: 'सोंगटी घरी पोहोचली!', homePay: 'सोंगटी घरी! +१० नाणी',
      yourTurn: 'तुमची पाळी', turnSuffix: 'ची पाळी', turnSuffixSp: ' ची पाळी', winSuffix: ' जिंकला!', youWin: 'तुम्ही जिंकलात!',
      winnerKicker: 'विजयी!', winBonusLbl: 'विजयाचं बक्षीस', earnBreak: 'या खेळात: कापणे {c} · घरी {h}', wonNothing: 'पुढच्या वेळी नक्की जिंकशील!',
      chipClassic: 'क्लासिक', chipQuick: 'झटपट सामना', chipMulti: 'मल्टीप्लेअर', chipRoom: 'खाजगी रूम · {code}',
      newGame: 'नवीन खेळ', newGameQ: 'नवीन खेळ सुरू करायचा?', leaveQ: 'खेळ सोडायचा? मिळालेली नाणी तुमच्याकडे राहतील.',
      yes: 'हो', no: 'नाही', soundLabel: 'आवाज', playAgain: 'पुन्हा खेळा', goHome: 'होम'
    },
    en: {
      htmlLang: 'en', appTitle: 'Boy Ludo',
      heroSub: 'Play, win and collect coins & gems!',
      greet: 'Hello, {name}!',
      dailySpin: 'Daily Spin', spinGo: 'Spin', spinReady: 'Your free spin is ready!', spinDoneToday: 'Spun today — back tomorrow!',
      spinNote: 'Spin to win coins or gems. One free spin a day.', spinBtn: 'SPIN!', spinWait: 'Back tomorrow', spinGot: 'You won:', spinHint: 'Spin the wheel and win a prize!',
      coinsWord: 'coins', gemsWord: 'gems',
      playModes: 'Game Modes',
      modeClassic: 'Classic', modeClassicSub: '4 tokens · friends or bots', modeClassicRw: 'Win: 100 coins + 2 gems',
      modeQuick: 'Quick Match', modeQuickSub: '2 tokens · quick finish', modeQuickRw: 'Win: 60 coins + 1 gem',
      modeMulti: 'Multiplayer', modeMultiSub: '4 players · you, friends, bots', modeMultiRw: 'Win: 100 coins + 2 gems',
      modeRoom: 'Private Room', modeRoomSub: 'Room code · play with friends', modeRoomRw: 'Enter a code and play',
      navHome: 'Home', navShop: 'Shop', navRanks: 'Leaderboard', navFriends: 'Friends', navProfile: 'Profile',
      catDice: 'Dice', catTokens: 'Tokens', catBoards: 'Boards',
      buy: 'Buy', equip: 'Use', equipped: 'In use', noCoins: 'Not enough coins', noGems: 'Not enough gems',
      bought: 'Bought! Equipped', equippedToast: 'Equipped!', lockedItem: 'Buy it in the Shop first',
      ranksNote: 'Real standings of players on this phone. Most wins on top.', ranksEmpty: 'Only you so far. Win games or let friends play!',
      youTag: 'you', gamesWord: 'games',
      friendsNote: 'Add a friend. Pick them instead of a bot in a game and their wins show here.',
      friendPh: "Friend's name", add: 'Add', friendNoName: 'Type a name first', friendExists: 'Friend already added', friendSelf: "You can't add yourself",
      friendAdded: 'Friend added!', friendNone: 'No friends added yet.', friendPlay: 'Play', friendRemove: 'Remove', friendNoPlayed: 'No games yet',
      edit: 'Edit', save: 'Save', saved: 'Saved!', myChips: 'Your Chips', myStats: 'Your Stats',
      levelLbl: 'Level {n}', xpText: '{a}/{b} XP',
      badgeFirstWin: 'First Win', badgeGames: '5 Games', badgeCaps: '5 Captures', badgeHomes: '10 Home', badgeSpinner: 'Daily Spinner', badgeShopper: 'Shopper', badgeNew: 'New Player', badgeHint: 'Play more to earn new chips!',
      statGames: 'Games', statWins: 'Wins', statCaps: 'Captures', statHomes: 'Tokens Home', statEarned: 'Coins Earned', statGems: 'Gems',
      privRoom: 'Private Room', roomNew: 'Create a New Room', roomJoinPh: 'Enter room code', roomOpen: 'Open Room', roomCodeLbl: 'Room code', roomTell: 'Share this code with friends', roomSaved: 'Your Rooms',
      roomNotFound: 'New code — a fresh room was made with this code!', roomBadCode: 'Enter a 4–8 character code', roomNote: 'This room runs on one phone — pass it around. Playing from different phones needs an online server.',
      roomPlay: 'Play', roomDelete: 'Delete', roomDeleted: 'Room deleted',
      setupTitleClassic: 'Classic Setup', setupTitleQuick: 'Quick Match Setup', setupTitleMulti: 'Multiplayer Setup', setupTitleRoom: 'Private Room Setup',
      setupTokens: 'Tokens per player', setupSeats: 'Choose players (4 seats)', setupPresets: 'Quick picks', presetBots: 'All bots', presetMe: 'You + 3 bots', presetFriends: 'You + friends', setupAddFriendPh: "New friend's name", setupStart: 'Start Game', setupStartRoom: 'Start Room',
      seatYou: 'You', seatBot: 'Bot', seatLbl: 'Seat {n}', noFriendsHint: 'Add friends and pick them here.',
      computers: ['Computer 1', 'Computer 2', 'Computer 3', 'Computer 4'], seats: ['Player 2', 'Player 3', 'Player 4'],
      settings: 'Settings', secGeneral: 'General', secLook: 'Look', secOther: 'Other',
      setSound: 'Sound', setSoundSub: 'Dice, tokens and win sounds', setVib: 'Vibration', setVibSub: 'Light buzz on roll and capture',
      setFast: 'Fast play', setFastSub: 'Faster dice and token moves', setHints: 'Hints', setHintsSub: 'Show help below the turn',
      setConfirm: 'Confirm new game', setConfirmSub: 'Ask before restarting', setLarge: 'Large text', setLargeSub: 'Read in bigger letters',
      setAppTheme: 'App colour', setAppThemeSub: 'Background colour', setBoard: 'Board theme', setBoardSub: 'The game board', setDice: 'Dice skin', setDiceSub: 'The dice in game', setTokens: 'Token skin', setTokensSub: 'Tokens in game',
      setRules: 'Rules', setRulesSub: 'Read the Ludo rules', setReset: 'Reset progress', resetBtn: 'Reset', setResetSub: 'Coins, gems, skins, friends — all back to start', resetQ: 'Erase all progress? This cannot be undone.', resetDone: 'Everything is back to start!',
      aboutText: 'Boy Ludo · v1.0 · Made by Rohan Thakare',
      rules: 'Rules', close: 'Close',
      rulesList: [
        'Each player has 2 or 4 tokens. You need a 6 to bring a token out of its yard.',
        'Roll the dice, then move a token forward by the number shown. Tokens you can move will glow.',
        'A 6, a capture, or a token reaching home earns another roll.',
        'Three sixes in a row and the turn passes on.',
        'Start squares and star squares are safe. Tokens on them cannot be captured.',
        'A token needs the exact number to get home. First to get all tokens home wins. Every capture pays +5 coins and every token home pays +10 coins.'
      ],
      tapDice: 'Tap the dice to roll', rolling: 'Rolling…', pickToken: 'Choose a token', thinking: 'Thinking…',
      threeSixes: 'Three sixes — turn passes', noMoves: 'No move — turn passes',
      captured: 'Token captured!', capturedPay: 'Captured! +{n} coins', homePlain: 'Token reached home!', homePay: 'Token home! +10 coins',
      yourTurn: 'Your turn', turnSuffix: "'s turn", turnSuffixSp: "'s turn", winSuffix: ' wins!', youWin: 'You win!',
      winnerKicker: 'WINNER!', winBonusLbl: 'Win bonus', earnBreak: 'This game: captures {c} · home {h}', wonNothing: 'Better luck next time!',
      chipClassic: 'Classic', chipQuick: 'Quick Match', chipMulti: 'Multiplayer', chipRoom: 'Private Room · {code}',
      newGame: 'New Game', newGameQ: 'Start a new game?', leaveQ: 'Leave this game? Coins you earned stay with you.',
      yes: 'Yes', no: 'No', soundLabel: 'Sound', playAgain: 'Play Again', goHome: 'Home'
    }
  };

  // ---------- profile & storage ----------
  var SKEY = 'boyludo_v1';
  function defaults() {
    return {
      name: 'रोहन', coins: 500, gems: 30, xp: 0, lang: 'mr', sound: true,
      lastSpin: '', spinIdx: -1, wheelRot: 0, spins: 0,
      owned: { dice: ['classic'], tokens: ['classic'], boards: ['classic'] },
      equipped: { dice: 'classic', tokens: 'classic', boards: 'classic' },
      stats: { games: 0, wins: 0, captures: 0, homes: 0, earned: 0 },
      friends: [], records: {}, rooms: {},
      settings: { vib: true, fast: false, hints: true, confirmRestart: true, large: false, appTheme: 'purple' }
    };
  }
  function load() {
    try {
      var raw = localStorage.getItem(SKEY);
      if (raw) {
        var d = defaults(), o = JSON.parse(raw);
        for (var k in d) if (!(k in o) || o[k] === null || o[k] === undefined) o[k] = d[k];
        ['owned', 'equipped', 'stats', 'settings'].forEach(function (g) {
          if (!o[g] || typeof o[g] !== 'object') { o[g] = d[g]; return; }
          for (var kk in d[g]) if (!(kk in o[g])) o[g][kk] = d[g][kk];
        });
        if (!o.records || typeof o.records !== 'object') o.records = {};
        if (!o.rooms || typeof o.rooms !== 'object') o.rooms = {};
        if (!Array.isArray(o.friends)) o.friends = [];
        return o;
      }
    } catch (e) {}
    return defaults();
  }
  function save() { try { localStorage.setItem(SKEY, JSON.stringify(P)); } catch (e) {} }

  var P = load();
  var lang = P.lang === 'en' ? 'en' : 'mr';
  var T = I18N[lang];

  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function delay(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function mod360(v) { return ((v % 360) + 360) % 360; }
  function todayStr() {
    var d = new Date(), m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }
  function cloneSeats(seats) {
    return seats.map(function (s) { return s.t === 'friend' ? { t: 'friend', name: s.name } : { t: s.t }; });
  }
  function normSeats(seats) {
    var out = [];
    for (var i = 0; i < 4; i++) {
      var s = seats && seats[i] ? seats[i] : { t: 'bot' };
      if (s.t === 'me' && i !== 0) s = { t: 'bot' };
      if (s.t === 'friend') {
        var nm = String(s.name || '').trim().slice(0, 16);
        s = nm ? { t: 'friend', name: nm } : { t: 'bot' };
      }
      if (s.t !== 'me' && s.t !== 'friend') s = { t: 'bot' };
      out.push(s);
    }
    return out;
  }
  function seatName(seat, idx) {
    if (seat.t === 'me') return P.name;
    if (seat.t === 'bot') return T.computers[idx];
    return seat.name;
  }
  function itemName(it) { return lang === 'mr' ? it.mr : it.en; }
  function itemById(cat, id) {
    var arr = CATALOG[cat];
    for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i];
    return null;
  }
  function fillIcons(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('[data-ico]'), function (el) {
      if (el.getAttribute('data-ico-done')) return;
      var k = el.getAttribute('data-ico');
      if (I[k]) { el.innerHTML = I[k]; el.setAttribute('data-ico-done', '1'); }
    });
  }

  // ---------- state ----------
  var view = 'home';
  var TABS = { home: 'tabHome', shop: 'tabShop', ranks: 'tabRanks', friends: 'tabFriends', profile: 'tabProfile' };
  var setup = null;
  var roomMsg = '';
  var shopCat = 'dice';
  var confirmCb = null;
  var toastTimer = null;
  var spinning = false;
  var wheelAngle = 0;

  // game state
  var G = null;
  var phase = 'home'; // home | rollable | rolling | choose | moving | busy | over
  var moves = [];
  var moveByToken = new Map();
  var runId = 0;
  var aiTimer = null;
  var tokenEls = [];
  var cubeX = 0, cubeY = 0;
  var FACE_ORI = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] };

  var appEl, boardEl, gridEl, tokensEl, yardsEl, diceBtn, dieCubeEl, toastEl, hintEl,
      turnTextEl, turnDotEl, playersRowEl, confettiEl, tabbarEl, backBtnEl;

  // ===================== HUD / THEME / SOUND =====================
  function updateHud(bump) {
    $('coinCount').textContent = P.coins;
    $('gemCount').textContent = P.gems;
    if (bump) {
      var pill = $(bump === 'gem' ? 'gemPill' : 'coinPill');
      pill.classList.remove('bump');
      pill.classList.add('bump');
    }
  }
  function applySkins() {
    boardEl.setAttribute('data-theme', P.equipped.boards);
    diceBtn.setAttribute('data-skin', P.equipped.dice);
    tokensEl.setAttribute('data-skin', P.equipped.tokens);
  }
  function applySettings() {
    appEl.setAttribute('data-apptheme', P.settings.appTheme || 'purple');
    appEl.classList.toggle('large-ui', !!P.settings.large);
    appEl.classList.toggle('fast-anim', !!P.settings.fast);
    updateSoundBtn();
    applySkins();
  }

  var actx = null;
  function ensureAudio() {
    if (!P.sound) return null;
    try {
      if (!actx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        actx = new AC();
      }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (e) { return null; }
  }
  function tone(freq, dur, type, vol, when) {
    if (!P.sound) return;
    var c = ensureAudio();
    if (!c) return;
    try {
      var t0 = c.currentTime + (when || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(vol || 0.04, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.08));
      o.connect(g); g.connect(c.destination);
      o.start(t0); o.stop(t0 + (dur || 0.08) + 0.03);
    } catch (e) {}
  }
  function sfx(kind) {
    if (!P.sound) return;
    var i;
    switch (kind) {
      case 'roll': for (i = 0; i < 4; i++) tone(170 + Math.random() * 140, 0.05, 'square', 0.018, i * 0.065); break;
      case 'step': tone(560, 0.045, 'triangle', 0.03); break;
      case 'spawn': tone(430, 0.08, 'triangle', 0.04); tone(640, 0.08, 'triangle', 0.04, 0.07); break;
      case 'capture': tone(340, 0.12, 'sawtooth', 0.045); tone(170, 0.2, 'sawtooth', 0.045, 0.1); break;
      case 'home': [523, 659, 784].forEach(function (f, j) { tone(f, 0.16, 'sine', 0.05, j * 0.09); }); break;
      case 'win': [523, 659, 784, 1047, 1319].forEach(function (f, j) { tone(f, 0.24, 'sine', 0.055, j * 0.13); }); break;
      case 'turn': tone(440, 0.06, 'sine', 0.022); break;
      case 'coin': tone(880, 0.07, 'sine', 0.05); tone(1320, 0.1, 'sine', 0.05, 0.06); break;
    }
  }
  function buzz(ms) {
    if (!P.settings.vib) return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
  }
  function updateSoundBtn() {
    var b = $('soundBtn');
    if (!b) return;
    b.innerHTML = I.sound;
    b.classList.toggle('muted', !P.sound);
  }
  function toast(msg) {
    if (!msg) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1700);
  }
  function askConfirm(text, cb) {
    $('confirmText').textContent = text;
    confirmCb = cb;
    show('confirmModal');
  }
  function show(id) { $(id).classList.remove('hidden'); }
  function hide(id) { $(id).classList.add('hidden'); }

  // ===================== VIEWS =====================
  function showView(v) {
    view = v;
    var isTab = !!TABS[v];
    Object.keys(TABS).forEach(function (t) { $(TABS[t]).classList.toggle('hidden', v !== t); });
    $('screenRoom').classList.toggle('hidden', v !== 'room');
    $('screenSetup').classList.toggle('hidden', v !== 'setup');
    $('screenSettings').classList.toggle('hidden', v !== 'settings');
    $('screenGame').classList.toggle('hidden', v !== 'game');
    tabbarEl.classList.toggle('hidden', !isTab);
    backBtnEl.classList.toggle('hidden', isTab);
    Array.prototype.forEach.call(tabbarEl.children, function (b) {
      b.classList.toggle('active', b.getAttribute('data-tab') === v);
    });
    if (v === 'home') renderHome();
    else if (v === 'shop') renderShop();
    else if (v === 'ranks') renderRanks();
    else if (v === 'friends') renderFriends();
    else if (v === 'profile') renderProfile();
    else if (v === 'room') renderRoom();
    else if (v === 'setup') renderSetup();
    else if (v === 'settings') renderSettings();
    fitBoard();
  }

  function applyLang() {
    T = I18N[lang];
    document.documentElement.lang = T.htmlLang;
    document.title = T.appTitle;
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n]'), function (el) {
      var k = el.getAttribute('data-i18n');
      if (typeof T[k] === 'string') el.textContent = T[k];
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-ph]'), function (el) {
      var k = el.getAttribute('data-i18n-ph');
      if (typeof T[k] === 'string') el.setAttribute('placeholder', T[k]);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-i18n-aria]'), function (el) {
      var k = el.getAttribute('data-i18n-aria');
      if (typeof T[k] === 'string') el.setAttribute('aria-label', T[k]);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.lang-toggle button'), function (b) {
      b.classList.toggle('active', b.getAttribute('data-lang') === lang);
    });
    $('rulesList').innerHTML = T.rulesList.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('');
    if (G && G.cfg) {
      for (var i = 0; i < 4; i++) {
        var st = G.cfg.seats[i];
        if (st.t === 'bot') G.names[i] = T.computers[i];
        else if (st.t === 'me') G.names[i] = P.name;
      }
      renderGameChip(); renderChips(); renderTurn(); refreshHint();
      if (phase === 'over' && G.winner >= 0) $('winnerName').textContent = winnerText(G.winner);
    }
    if (TABS[view]) showView(view);
    else if (view === 'room') renderRoom();
    else if (view === 'setup') renderSetup();
    else if (view === 'settings') renderSettings();
  }

  // ===================== HOME =====================
  function renderHome() {
    $('greetText').textContent = T.greet.replace('{name}', P.name);
    var done = P.lastSpin === todayStr();
    $('spinStatus').textContent = done ? T.spinDoneToday : T.spinReady;
  }

  // ===================== SPIN =====================
  function buildWheel() {
    var html = '';
    for (var i = 0; i < SPIN.length; i++) {
      var pr = SPIN[i];
      var a = i * 45 + 22.5;
      html += '<span class="wlbl" style="transform:translate(-50%,-50%) rotate(' + a + 'deg) translateY(-76px)">' +
        (pr.type === 'coins' ? I.coin : I.gem) + '<b>' + pr.amt + '</b></span>';
    }
    html += '<span class="whub">★</span>';
    $('wheelRot').innerHTML = html;
    wheelAngle = P.wheelRot || 0;
    $('wheelRot').style.transition = 'none';
    $('wheelRot').style.transform = 'rotate(' + wheelAngle + 'deg)';
  }
  function openSpin() {
    ensureAudio();
    show('spinOverlay');
    renderSpinState();
  }
  function renderSpinState() {
    var done = P.lastSpin === todayStr();
    var btn = $('spinBtn');
    btn.disabled = done || spinning;
    btn.textContent = done ? T.spinWait : T.spinBtn;
    if (done && P.spinIdx >= 0 && P.spinIdx < SPIN.length) {
      var pr = SPIN[P.spinIdx];
      $('spinResult').innerHTML = '<span class="sr-win">' + esc(T.spinGot) + ' ' +
        (pr.type === 'coins' ? I.coin : I.gem) + ' +' + pr.amt + ' ' + esc(pr.type === 'coins' ? T.coinsWord : T.gemsWord) + '</span>';
    } else {
      $('spinResult').innerHTML = '<span class="sr-hint">' + esc(T.spinHint) + '</span>';
    }
  }
  function doSpin() {
    if (spinning || P.lastSpin === todayStr()) { renderSpinState(); return; }
    spinning = true;
    var idx = Math.floor(Math.random() * SPIN.length);
    var a = idx * 45 + 22.5;
    var cur = wheelAngle;
    var target = cur + 360 * 5 + mod360(-a - cur);
    wheelAngle = target;
    var wr = $('wheelRot');
    wr.style.transition = 'transform 3.2s cubic-bezier(.17,.67,.18,1)';
    wr.style.transform = 'rotate(' + target + 'deg)';
    $('spinBtn').disabled = true;
    sfx('roll');
    buzz(20);
    setTimeout(function () {
      spinning = false;
      P.wheelRot = mod360(wheelAngle);
      P.lastSpin = todayStr();
      P.spinIdx = idx;
      P.spins += 1;
      var pr = SPIN[idx];
      if (pr.type === 'coins') { P.coins += pr.amt; P.stats.earned += pr.amt; }
      else P.gems += pr.amt;
      save();
      updateHud(pr.type === 'gems' ? 'gem' : 'coin');
      sfx('win');
      buzz(40);
      renderSpinState();
      if (view === 'home') renderHome();
    }, 3300);
  }

  // ===================== SHOP =====================
  function renderShop() {
    Array.prototype.forEach.call($('shopSeg').children, function (b) {
      b.classList.toggle('active', b.getAttribute('data-cat') === shopCat);
    });
    var html = '';
    CATALOG[shopCat].forEach(function (it) {
      var owned = P.owned[shopCat].indexOf(it.id) !== -1;
      var eq = P.equipped[shopCat] === it.id;
      var pv = '';
      if (shopCat === 'dice') {
        pv = '<span class="pv-die" data-skin="' + it.id + '"><span class="pips">' + pipsHtml(5) + '</span></span>';
      } else if (shopCat === 'tokens') {
        pv = '<span class="pv-tokens">' + [0, 1, 2, 3].map(function (p) {
          return '<i class="mini-tok" data-skin="' + it.id + '" style="--base:' + SKIN[p].base + ';--dark:' + SKIN[p].dark + ';--glow:' + SKIN[p].glow + '"></i>';
        }).join('') + '</span>';
      } else {
        pv = '<span class="pv-board" data-theme="' + it.id + '"><b></b><b></b><b></b><b></b></span>';
      }
      var btn;
      if (eq) btn = '<button type="button" class="buy-btn inuse" disabled>' + esc(T.equipped) + '</button>';
      else if (owned) btn = '<button type="button" class="buy-btn use" data-buy="' + shopCat + ':' + it.id + '">' + esc(T.equip) + '</button>';
      else btn = '<button type="button" class="buy-btn" data-buy="' + shopCat + ':' + it.id + '">' + esc(T.buy) + ' · ' + (it.cur === 'gems' ? I.gem : I.coin) + it.cost + '</button>';
      html += '<div class="shop-item' + (eq ? ' eq' : '') + '"><div class="shop-pv">' + pv + '</div>' +
        '<div class="shop-name">' + esc(itemName(it)) + '</div>' + btn + '</div>';
    });
    $('shopGrid').innerHTML = html;
    fillIcons($('shopGrid'));
  }
  function onBuy(cat, id) {
    var it = itemById(cat, id);
    if (!it) return;
    if (P.equipped[cat] === id) return;
    if (P.owned[cat].indexOf(id) === -1) {
      if (it.cur === 'gems') {
        if (P.gems < it.cost) { toast(T.noGems); return; }
        P.gems -= it.cost;
      } else {
        if (P.coins < it.cost) { toast(T.noCoins); return; }
        P.coins -= it.cost;
      }
      P.owned[cat].push(id);
      save();
      updateHud(it.cur === 'gems' ? 'gem' : 'coin');
      toast(T.bought);
      sfx('coin');
    } else {
      toast(T.equippedToast);
      sfx('turn');
    }
    P.equipped[cat] = id;
    save();
    applySkins();
    renderShop();
  }

  // ===================== RANKS / FRIENDS / PROFILE =====================
  function recFor(name) {
    if (!P.records[name]) P.records[name] = { w: 0, g: 0 };
    return P.records[name];
  }
  function bumpRec(name, win) {
    var r = recFor(name);
    r.g += 1;
    if (win) r.w += 1;
  }
  function sortedRecords() {
    var arr = [];
    for (var k in P.records) if (P.records[k] && P.records[k].g > 0) arr.push({ name: k, w: P.records[k].w, g: P.records[k].g });
    if (!P.records[P.name] || P.records[P.name].g === 0) arr.push({ name: P.name, w: 0, g: 0 });
    arr.sort(function (a, b) { return b.w - a.w || b.g - a.g || a.name.localeCompare(b.name); });
    return arr;
  }
  function renderRanks() {
    var list = sortedRecords();
    var html = list.map(function (r, i) {
      var me = r.name === P.name;
      var rank = i + 1;
      var medal = rank === 1 ? 'gold' : rank === 2 ? 'silver' : rank === 3 ? 'bronze' : '';
      return '<div class="rank-row' + (me ? ' me' : '') + '">' +
        '<span class="rank-no ' + medal + '">' + rank + '</span>' +
        '<span class="ava" style="background:' + AVA_COLORS[(r.name.length + i) % AVA_COLORS.length] + '">' + esc(r.name.slice(0, 1)) + '</span>' +
        '<span class="rank-info"><b>' + esc(r.name) + (me ? ' <em>(' + esc(T.youTag) + ')</em>' : '') + '</b><small>' + r.g + ' ' + esc(T.gamesWord) + '</small></span>' +
        '<span class="rank-wins">' + I.trophy + r.w + '</span></div>';
    }).join('');
    if (list.length <= 1) html += '<p class="empty-note">' + esc(T.ranksEmpty) + '</p>';
    $('rankList').innerHTML = html;
  }

  function addFriendFromInput(inp) {
    var nm = String(inp.value || '').trim().slice(0, 16);
    if (!nm) { toast(T.friendNoName); return false; }
    if (nm === P.name) { toast(T.friendSelf); return false; }
    if (P.friends.indexOf(nm) !== -1) { toast(T.friendExists); return false; }
    P.friends.push(nm);
    save();
    inp.value = '';
    toast(T.friendAdded);
    sfx('coin');
    return true;
  }
  function renderFriends() {
    if (!P.friends.length) {
      $('friendList').innerHTML = '<p class="empty-note">' + esc(T.friendNone) + '</p>';
      return;
    }
    var html = P.friends.map(function (f, i) {
      var r = P.records[f] || { w: 0, g: 0 };
      var sub = r.g > 0 ? (r.w + ' ' + T.statWins + ' · ' + r.g + ' ' + T.gamesWord) : T.friendNoPlayed;
      return '<div class="friend-row">' +
        '<span class="ava" style="background:' + AVA_COLORS[(f.length + i) % AVA_COLORS.length] + '">' + esc(f.slice(0, 1)) + '</span>' +
        '<span class="rank-info"><b>' + esc(f) + '</b><small>' + esc(sub) + '</small></span>' +
        '<span class="row-btns"><button type="button" class="mini-btn" data-fact="play" data-i="' + i + '">' + esc(T.friendPlay) + '</button>' +
        '<button type="button" class="mini-btn" data-fact="del" data-i="' + i + '">' + esc(T.friendRemove) + '</button></span></div>';
    }).join('');
    $('friendList').innerHTML = html;
  }

  function levelOf(xp) { return 1 + Math.floor(xp / 100); }
  function hasAnyOwned() {
    for (var cat in P.owned) {
      for (var i = 0; i < P.owned[cat].length; i++) if (P.owned[cat][i] !== 'classic') return true;
    }
    return false;
  }
  function renderProfile() {
    $('profileName').textContent = P.name;
    $('levelChip').textContent = T.levelLbl.replace('{n}', levelOf(P.xp));
    $('xpText').textContent = T.xpText.replace('{a}', P.xp % 100).replace('{b}', 100);
    $('xpFill').style.width = (P.xp % 100) + '%';
    $('nameEditRow').classList.add('hidden');
    var badges = [];
    if (P.stats.wins >= 1) badges.push(T.badgeFirstWin);
    if (P.stats.games >= 5) badges.push(T.badgeGames);
    if (P.stats.captures >= 5) badges.push(T.badgeCaps);
    if (P.stats.homes >= 10) badges.push(T.badgeHomes);
    if (P.spins >= 1) badges.push(T.badgeSpinner);
    if (hasAnyOwned()) badges.push(T.badgeShopper);
    var bh = badges.length ? badges.map(function (b) { return '<span class="chip gold">' + esc(b) + '</span>'; }).join('')
                           : '<span class="chip">' + esc(T.badgeNew) + '</span>';
    bh += '<span class="chip muted">' + esc(T.badgeHint) + '</span>';
    $('badgeChips').innerHTML = bh;
    var cells = [[P.stats.games, T.statGames], [P.stats.wins, T.statWins], [P.stats.captures, T.statCaps],
                 [P.stats.homes, T.statHomes], [P.stats.earned, T.statEarned], [P.gems, T.statGems]];
    $('statsGrid').innerHTML = cells.map(function (c) {
      return '<div class="stat-cell"><b>' + c[0] + '</b><span>' + esc(c[1]) + '</span></div>';
    }).join('');
  }
  function renameProfile(oldN, newN) {
    if (P.records[oldN]) {
      P.records[newN] = P.records[newN] || { w: 0, g: 0 };
      P.records[newN].w += P.records[oldN].w;
      P.records[newN].g += P.records[oldN].g;
      delete P.records[oldN];
    }
    P.name = newN;
    save();
  }

  // ===================== ROOM =====================
  var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function genCode() {
    var s = 'BL';
    for (var i = 0; i < 4; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return P.rooms[s] ? genCode() : s;
  }
  function normCode(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); }
  function defaultSeats(kind) {
    var seats = [{ t: 'me' }, { t: 'bot' }, { t: 'bot' }, { t: 'bot' }];
    if (kind !== 'classic' && kind !== 'quick') {
      for (var i = 1; i < 4; i++) if (P.friends[i - 1]) seats[i] = { t: 'friend', name: P.friends[i - 1] };
    }
    return seats;
  }
  function saveRoomSetup() {
    if (!setup || setup.kind !== 'room' || !setup.code) return;
    P.rooms[setup.code] = { code: setup.code, tokens: setup.tokens, seats: cloneSeats(setup.seats), ts: Date.now() };
    save();
  }
  function openSetup(kind, opts) {
    opts = opts || {};
    ensureAudio();
    if (kind === 'room') {
      var code = opts.code || genCode();
      if (P.rooms[code]) {
        var r = P.rooms[code];
        setup = { kind: 'room', code: code, tokens: r.tokens === 2 ? 2 : 4, seats: normSeats(cloneSeats(r.seats)) };
      } else {
        setup = { kind: 'room', code: code, tokens: 4, seats: defaultSeats('multi') };
        saveRoomSetup();
        if (opts.notice) toast(opts.notice);
      }
      showView('setup');
      return;
    }
    setup = { kind: kind, code: null, tokens: kind === 'quick' ? 2 : 4, seats: defaultSeats(kind) };
    showView('setup');
  }
  function renderRoom() {
    var codes = Object.keys(P.rooms).sort(function (a, b) { return (P.rooms[b].ts || 0) - (P.rooms[a].ts || 0); });
    var list = codes.map(function (c) {
      var r = P.rooms[c];
      var nm = normSeats(cloneSeats(r.seats)).map(function (s, i) { return seatName(s, i); }).join(' · ');
      return '<div class="room-row"><span class="ava" style="background:#7c3aed">' + esc(c.slice(0, 1)) + '</span>' +
        '<div class="room-row-info"><b>' + esc(c) + '</b><small>' + esc(nm) + '</small></div>' +
        '<button type="button" class="mini-btn" data-act="roomOpen" data-code="' + esc(c) + '">' + esc(T.roomPlay) + '</button>' +
        '<button type="button" class="icon-btn small" data-act="roomDel" data-code="' + esc(c) + '" aria-label="' + esc(T.roomDelete) + '" data-ico="x"></button></div>';
    }).join('');
    $('roomBody').innerHTML =
      '<button type="button" class="btn gold big-btn" data-act="roomNew"><i data-ico="plus"></i>' + esc(T.roomNew) + '</button>' +
      '<div class="join-row"><input id="roomCodeIn" class="txt-input" maxlength="8" placeholder="' + esc(T.roomJoinPh) + '" autocomplete="off">' +
      '<button type="button" class="btn small" data-act="roomJoin">' + esc(T.roomOpen) + '</button></div>' +
      (roomMsg ? '<p class="room-msg">' + esc(roomMsg) + '</p>' : '') +
      '<p class="tab-note" style="margin-top:10px">' + esc(T.roomNote) + '</p>' +
      (codes.length ? '<div class="section-title small">' + esc(T.roomSaved) + '</div><div class="room-list">' + list + '</div>' : '');
    fillIcons($('roomBody'));
  }

  // ===================== SETUP =====================
  function renderSetup() {
    if (!setup) return;
    var kind = setup.kind;
    $('setupTitle').textContent = kind === 'classic' ? T.setupTitleClassic : kind === 'quick' ? T.setupTitleQuick : kind === 'multi' ? T.setupTitleMulti : T.setupTitleRoom;
    var html = '';
    if (kind === 'room' && setup.code) {
      html += '<div class="room-code-card"><span class="small">' + esc(T.roomCodeLbl) + '</span><b class="room-code">' + esc(setup.code) + '</b><span class="small muted">' + esc(T.roomTell) + '</span></div>';
    }
    html += '<div class="setup-card"><div class="setup-lbl">' + esc(T.setupTokens) + '</div><div class="seg">' +
      '<button type="button" data-tokens="2" class="' + (setup.tokens === 2 ? 'active' : '') + '">2</button>' +
      '<button type="button" data-tokens="4" class="' + (setup.tokens === 4 ? 'active' : '') + '">4</button></div></div>';
    html += '<div class="setup-card"><div class="setup-lbl">' + esc(T.setupSeats) + '</div>';
    for (var i = 0; i < 4; i++) {
      var st = setup.seats[i];
      var val = st.t === 'me' ? 'me' : st.t === 'bot' ? 'bot' : 'f|' + st.name;
      var opts = '';
      if (i === 0) opts += '<option value="me"' + (val === 'me' ? ' selected' : '') + '>' + esc(T.seatYou + ' (' + P.name + ')') + '</option>';
      opts += '<option value="bot"' + (val === 'bot' ? ' selected' : '') + '>' + esc(T.seatBot + ' — ' + T.computers[i]) + '</option>';
      var names = P.friends.slice();
      if (st.t === 'friend' && names.indexOf(st.name) === -1) names.push(st.name);
      for (var f = 0; f < names.length; f++) {
        var fn = names[f];
        opts += '<option value="f|' + esc(fn) + '"' + (val === 'f|' + fn ? ' selected' : '') + '>' + esc(fn) + '</option>';
      }
      html += '<div class="seat-row"><span class="seat-dot" style="background:' + SKIN[i].base + '"></span>' +
        '<span class="seat-lbl">' + esc(T.seatLbl.replace('{n}', i + 1)) + '</span>' +
        '<select class="seat-sel" data-seat="' + i + '">' + opts + '</select></div>';
    }
    html += '<div class="add-row" style="margin:8px 0 0"><input id="setupFriendIn" class="txt-input" maxlength="16" placeholder="' + esc(T.setupAddFriendPh) + '" autocomplete="off">' +
      '<button type="button" class="btn gold small" data-act="setupAddFriend">' + esc(T.add) + '</button></div>';
    if (!P.friends.length) html += '<p class="tab-note" style="margin:8px 0 0">' + esc(T.noFriendsHint) + '</p>';
    html += '</div>';
    html += '<div class="setup-card"><div class="setup-lbl">' + esc(T.setupPresets) + '</div><div class="presets">' +
      '<button type="button" class="mini-btn" data-preset="me">' + esc(T.presetMe) + '</button>' +
      '<button type="button" class="mini-btn" data-preset="friends">' + esc(T.presetFriends) + '</button>' +
      '<button type="button" class="mini-btn" data-preset="bots">' + esc(T.presetBots) + '</button></div></div>';
    html += '<button type="button" class="btn gold big-btn setup-start" data-act="setupStart">' + esc(kind === 'room' ? T.setupStartRoom : T.setupStart) + '</button>';
    $('setupBody').innerHTML = html;
    fillIcons($('setupBody'));
  }
  function startFromSetup() {
    if (!setup) return;
    var seats = normSeats(cloneSeats(setup.seats));
    var cfg = { kind: setup.kind, code: setup.code || null, tokens: setup.tokens === 2 ? 2 : 4, seats: seats };
    setup.seats = seats;
    if (cfg.kind === 'room') saveRoomSetup();
    startGame(cfg);
  }

  // ===================== SETTINGS =====================
  function renderSettings() {
    function sw(label, sub, key, on) {
      return '<div class="set-row"><span>' + esc(label) + '<small>' + esc(sub) + '</small></span>' +
        '<button type="button" class="switch' + (on ? ' on' : '') + '" data-set="' + key + '" aria-label="' + esc(label) + '"><i></i></button></div>';
    }
    function swatches(group, items, cur, ownedFn) {
      var h = '<div class="swatches">';
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        var owned = ownedFn(it.id);
        var cls = it.cls + (owned ? '' : ' locked') + (cur === it.id ? ' active' : '');
        h += '<button type="button" class="swatch ' + cls + '" data-sw="' + group + ':' + it.id + '"' +
          (it.style ? ' style="' + it.style + '"' : '') + ' aria-label="' + esc(it.label) + '"></button>';
      }
      return h + '</div>';
    }
    var appItems = APP_THEMES.map(function (t) { return { id: t.id, cls: 'app-' + t.id, style: t.style, label: t.id }; });
    var boardItems = CATALOG.boards.map(function (it) { return { id: it.id, cls: 'theme-' + it.id, label: itemName(it) }; });
    var diceItems = CATALOG.dice.map(function (it) { return { id: it.id, cls: 'dice-' + it.id, label: itemName(it) }; });
    var tokItems = CATALOG.tokens.map(function (it) { return { id: it.id, cls: 'tok-' + it.id, label: itemName(it) }; });
    var html =
      '<div class="set-group"><div class="set-group-title">' + esc(T.secGeneral) + '</div>' +
      sw(T.setSound, T.setSoundSub, 'sound', P.sound) +
      sw(T.setVib, T.setVibSub, 'vib', P.settings.vib) +
      sw(T.setFast, T.setFastSub, 'fast', P.settings.fast) +
      sw(T.setHints, T.setHintsSub, 'hints', P.settings.hints) +
      sw(T.setConfirm, T.setConfirmSub, 'confirmRestart', P.settings.confirmRestart) +
      sw(T.setLarge, T.setLargeSub, 'large', P.settings.large) +
      '</div>' +
      '<div class="set-group"><div class="set-group-title">' + esc(T.secLook) + '</div>' +
      '<div class="set-row"><span>' + esc(T.setAppTheme) + '<small>' + esc(T.setAppThemeSub) + '</small></span>' +
      swatches('appTheme', appItems, P.settings.appTheme, function () { return true; }) + '</div>' +
      '<div class="set-row"><span>' + esc(T.setBoard) + '<small>' + esc(T.setBoardSub) + '</small></span>' +
      swatches('boards', boardItems, P.equipped.boards, function (id) { return P.owned.boards.indexOf(id) !== -1; }) + '</div>' +
      '<div class="set-row"><span>' + esc(T.setDice) + '<small>' + esc(T.setDiceSub) + '</small></span>' +
      swatches('dice', diceItems, P.equipped.dice, function (id) { return P.owned.dice.indexOf(id) !== -1; }) + '</div>' +
      '<div class="set-row"><span>' + esc(T.setTokens) + '<small>' + esc(T.setTokensSub) + '</small></span>' +
      swatches('tokens', tokItems, P.equipped.tokens, function (id) { return P.owned.tokens.indexOf(id) !== -1; }) + '</div>' +
      '</div>' +
      '<div class="set-group"><div class="set-group-title">' + esc(T.secOther) + '</div>' +
      '<div class="set-row"><span>' + esc(T.setRules) + '<small>' + esc(T.setRulesSub) + '</small></span>' +
      '<button type="button" class="mini-btn" data-act="rules">' + esc(T.rules) + '</button></div>' +
      '<div class="set-row"><span>' + esc(T.setReset) + '<small>' + esc(T.setResetSub) + '</small></span>' +
      '<button type="button" class="mini-btn" data-act="reset" style="background:linear-gradient(180deg,#fb7185,#e11d48);border-color:#fecdd3">' + esc(T.resetBtn) + '</button></div>' +
      '<div class="set-about">' + esc(T.aboutText) + '</div>' +
      '</div>';
    $('settingsBody').innerHTML = html;
    fillIcons($('settingsBody'));
  }
  function toggleSetting(key) {
    if (key === 'sound') {
      P.sound = !P.sound;
      save();
      updateSoundBtn();
      if (P.sound) { ensureAudio(); sfx('turn'); }
    } else if (P.settings[key] !== undefined) {
      P.settings[key] = !P.settings[key];
      save();
      if (key === 'vib' && P.settings.vib) buzz(30);
    } else return;
    applySettings();
    renderSettings();
  }
  function resetProgress() {
    var keepLang = lang, keepSound = P.sound;
    P = defaults();
    P.lang = keepLang;
    P.sound = keepSound;
    save();
    lang = P.lang;
    setup = null;
    roomMsg = '';
    buildWheel();
    updateHud();
    applySettings();
    applyLang();
    showView('home');
    toast(T.resetDone);
  }

  // ===================== BOARD / TOKENS =====================
  function buildBoard() {
    var map = {};
    function put(r, c, obj) {
      var k = r + ',' + c;
      map[k] = Object.assign(map[k] || {}, obj);
    }
    PATH.forEach(function (rc, i) {
      var o = map[rc[0] + ',' + rc[1]] || {};
      o.track = true;
      var si = STARTS.indexOf(i);
      if (si !== -1) o.start = si;
      else if (SAFE_SET.has(i)) o.safe = true;
      put(rc[0], rc[1], o);
    });
    LANES.forEach(function (lane, p) {
      lane.forEach(function (rc) { put(rc[0], rc[1], { lane: p }); });
    });
    for (var r = 6; r <= 8; r++) for (var c = 6; c <= 8; c++) put(r, c, { center: true });
    for (var p = 0; p < 4; p++) {
      var o = YARD_ORIGIN[p];
      for (var rr = o[0]; rr < o[0] + 6; rr++) for (var cc = o[1]; cc < o[1] + 6; cc++) put(rr, cc, { yard: p });
    }
    var html = '';
    for (var r2 = 0; r2 < 15; r2++) {
      for (var c2 = 0; c2 < 15; c2++) {
        var info = map[r2 + ',' + c2] || {};
        var cls = 'cell', style = '', content = '';
        if (info.track) cls += ' track';
        if (info.safe) { cls += ' safe'; content = '<span class="star">★</span>'; }
        if (info.start !== undefined) {
          cls += ' start p' + info.start;
          style = '--base:' + SKIN[info.start].base + ';--dark:' + SKIN[info.start].dark + ';';
          content = '<span class="arrow">' + ARROWS[info.start] + '</span>';
        } else if (info.lane !== undefined) {
          cls += ' lane p' + info.lane;
          style = '--base:' + SKIN[info.lane].base + ';--dark:' + SKIN[info.lane].dark + ';';
        }
        html += '<div class="' + cls + '"' + (style ? ' style="' + style + '"' : '') + '>' + content + '</div>';
      }
    }
    gridEl.innerHTML = html;

    yardsEl.innerHTML = YARD_ORIGIN.map(function (o, p2) {
      return '<div class="yard p' + p2 + '" style="left:' + (o[1] / 15 * 100) + '%;top:' + (o[0] / 15 * 100) +
        '%;--base:' + SKIN[p2].base + ';--dark:' + SKIN[p2].dark + ';--lite:' + SKIN[p2].lite + '">' +
        '<div class="yard-inner"><span class="slot"></span><span class="slot"></span><span class="slot"></span><span class="slot"></span></div></div>';
    }).join('');

    var th = '';
    for (var p3 = 0; p3 < 4; p3++) {
      for (var t = 0; t < 4; t++) {
        th += '<button type="button" class="token p' + p3 + '" data-p="' + p3 + '" data-t="' + t + '" style="--base:' +
          SKIN[p3].base + ';--dark:' + SKIN[p3].dark + ';--glow:' + SKIN[p3].glow + '" aria-label="' + (t + 1) + '"></button>';
      }
    }
    tokensEl.innerHTML = th;
    tokenEls = [];
    for (var p4 = 0; p4 < 4; p4++) {
      tokenEls.push([]);
      for (var t2 = 0; t2 < 4; t2++) {
        tokenEls[p4].push(tokensEl.querySelector('.token[data-p="' + p4 + '"][data-t="' + t2 + '"]'));
      }
    }
  }

  function stackOffset(i, n) {
    if (n <= 1) return [0, 0];
    var rad = n === 2 ? 0.20 : n <= 4 ? 0.21 : 0.27;
    var ang = -Math.PI / 2 + i * (2 * Math.PI / n);
    return [Math.sin(ang) * rad, Math.cos(ang) * rad];
  }

  function renderTokens() {
    if (!G) return;
    var occ = {};
    for (var p = 0; p < 4; p++) {
      for (var t = 0; t < G.tokens[p].length; t++) {
        var pos = G.tokens[p][t];
        if (pos >= 0 && pos < HOME_POS) {
          var rc = cellOf(p, pos);
          var k = rc[0] + ',' + rc[1];
          if (!occ[k]) occ[k] = [];
          occ[k].push(p + ':' + t);
        }
      }
    }
    for (var p2 = 0; p2 < 4; p2++) {
      var per = G.tokens[p2].length;
      for (var t2 = 0; t2 < 4; t2++) {
        var el = tokenEls[p2][t2];
        if (t2 >= per) { el.classList.add('off'); continue; }
        el.classList.remove('off');
        var pos2 = G.tokens[p2][t2];
        var gr, scale = 1;
        if (pos2 === -1) {
          var o = YARD_ORIGIN[p2];
          var sp = per === 2 ? YARD_SPOTS[t2 === 0 ? 0 : 3] : YARD_SPOTS[t2];
          gr = [o[0] + sp[0], o[1] + sp[1]];
        } else if (pos2 === HOME_POS) {
          gr = HOME_SPOTS[p2][per === 2 ? (t2 === 0 ? 0 : 3) : t2];
          scale = 0.46;
        } else {
          var rc2 = cellOf(p2, pos2);
          var list = occ[rc2[0] + ',' + rc2[1]];
          var idx = list.indexOf(p2 + ':' + t2);
          var n = list.length;
          var off = stackOffset(idx, n);
          gr = [rc2[0] + 0.5 + off[0], rc2[1] + 0.5 + off[1]];
          scale = n === 1 ? 1 : n === 2 ? 0.8 : n <= 4 ? 0.7 : 0.55;
        }
        el.style.left = (gr[1] / 15 * 100).toFixed(3) + '%';
        el.style.top = (gr[0] / 15 * 100).toFixed(3) + '%';
        el.style.setProperty('--s', String(scale));
      }
    }
  }

  // ===================== DICE =====================
  function pipsHtml(n) {
    var face = DICE_FACES[n] || [];
    var h = '';
    for (var i = 0; i < 9; i++) h += '<i' + (face.indexOf(i) !== -1 ? ' class="on"' : '') + '></i>';
    return h;
  }
  function buildDieFaces() {
    var faces = [[1, 'f1'], [6, 'f6'], [3, 'f3'], [4, 'f4'], [2, 'f2'], [5, 'f5']];
    dieCubeEl.innerHTML = faces.map(function (f) {
      return '<span class="face ' + f[1] + '">' + pipsHtml(f[0]) + '</span>';
    }).join('');
  }
  function setDieFace(n, spin) {
    var o = FACE_ORI[n] || [0, 0];
    var rx = spin ? 1 + Math.floor(Math.random() * 3) : 0;
    var ry = spin ? 1 + Math.floor(Math.random() * 3) : 0;
    var tx = cubeX + 360 * rx + mod360(o[0] - cubeX);
    var ty = cubeY + 360 * ry + mod360(o[1] - cubeY);
    cubeX = tx; cubeY = ty;
    dieCubeEl.style.transform = 'rotateX(' + tx + 'deg) rotateY(' + ty + 'deg)';
  }
  function setDiceEnabled(on) {
    diceBtn.disabled = !on;
    diceBtn.classList.toggle('ready', on);
  }
  function setPhase(ph) {
    phase = ph;
    setDiceEnabled(ph === 'rollable');
    if (ph !== 'choose') clearHighlights();
    refreshHint();
    if (G) renderChips();
  }
  function refreshHint() {
    if (!hintEl) return;
    if (!G || phase === 'over' || !P.settings.hints) { hintEl.textContent = ''; return; }
    var map = { rollable: 'tapDice', rolling: 'rolling', choose: 'pickToken', busy: 'thinking', moving: '' };
    hintEl.textContent = T[map[phase]] || '';
  }
  function highlightMoves(ms) {
    for (var i = 0; i < ms.length; i++) tokenEls[G.cur][ms[i].t].classList.add('movable');
  }
  function clearHighlights() {
    moveByToken.clear();
    for (var p = 0; p < 4; p++) for (var t = 0; t < 4; t++) {
      if (tokenEls[p] && tokenEls[p][t]) tokenEls[p][t].classList.remove('movable');
    }
  }

  // ===================== GAME FLOW =====================
  function renderGameChip() {
    if (!G || !G.cfg) return;
    var k = G.cfg.kind;
    var label = k === 'classic' ? T.chipClassic : k === 'quick' ? T.chipQuick : k === 'multi' ? T.chipMulti : T.chipRoom.replace('{code}', G.cfg.code || '');
    $('gameModeChip').textContent = label;
  }
  function turnLabel(p) {
    if (G.meSeat === p) return T.yourTurn;
    var nm = G.names[p];
    if (lang === 'mr') return nm + (/[0-9०-९]$/.test(nm) ? T.turnSuffixSp : T.turnSuffix);
    return nm + T.turnSuffix;
  }
  function winnerText(p) {
    if (G.meSeat === p) return T.youWin;
    return G.names[p] + T.winSuffix;
  }
  function shortName(s) { s = String(s); return s.length > 8 ? s.slice(0, 7) + '…' : s; }
  function renderChips() {
    if (!playersRowEl || !G) return;
    var h = '';
    for (var p = 0; p < 4; p++) {
      var per = G.tokens[p].length;
      var cnt = 0;
      for (var t = 0; t < per; t++) if (G.tokens[p][t] === HOME_POS) cnt++;
      var active = phase !== 'over' && G.cur === p;
      var nm = shortName(G.names[p]);
      h += '<span class="pchip' + (active ? ' active' : '') + '" aria-label="' + esc(G.names[p]) + ' ' + cnt + '/' + per + '">' +
        '<i class="dot" style="background:' + SKIN[p].base + '"></i><em>' + esc(nm) + '</em><b>' + cnt + '/' + per + '</b></span>';
    }
    playersRowEl.innerHTML = h;
  }
  function renderTurn() {
    if (!G) return;
    var p = G.cur;
    turnDotEl.style.background = SKIN[p].base;
    turnDotEl.style.boxShadow = '0 0 10px ' + SKIN[p].glow + ', 0 0 0 2px rgba(255,255,255,.8)';
    turnTextEl.textContent = turnLabel(p);
  }
  function fitBoard() {
    var wrap = $('boardWrap');
    if (!wrap) return;
    var w = wrap.clientWidth || 320, h = wrap.clientHeight || 420;
    var size = Math.max(200, Math.floor(Math.min(w, h) - 6));
    boardEl.style.width = size + 'px';
    boardEl.style.height = size + 'px';
    boardEl.style.setProperty('--bs', size + 'px');
  }

  function startGame(cfg) {
    runId++;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    var seats = normSeats(cloneSeats(cfg.seats || []));
    var ai = seats.map(function (x) { return x.t === 'bot'; });
    var names = seats.map(function (x, i) { return seatName(x, i); });
    var meSeat = -1;
    for (var i = 0; i < 4; i++) if (seats[i].t === 'me') meSeat = i;
    G = newGame(ai.indexOf(false) === -1 ? 'ai' : 'pass', cfg.tokens === 2 ? 2 : 4);
    G.cfg = { kind: cfg.kind, code: cfg.code || null, tokens: cfg.tokens === 2 ? 2 : 4, seats: seats };
    G.names = [names[0], names[1], names[2], names[3]];
    G.ai = ai;
    G.meSeat = meSeat;
    G.earn = { coins: 0, caps: 0, homes: 0, bonus: 0, gems: 0 };
    moves = [];
    clearHighlights();
    hide('winnerModal'); hide('confirmModal'); hide('rulesModal'); hide('spinOverlay');
    applySkins();
    setDieFace(1, false);
    showView('game');
    setPhase('busy');
    renderGameChip();
    renderChips();
    renderTurn();
    renderTokens();
    fitBoard();
    beginTurn();
  }

  function leaveGame() {
    runId++;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    G = null;
    phase = 'home';
    clearHighlights();
    hide('winnerModal'); hide('confirmModal');
    showView('home');
  }

  function beginTurn() {
    if (!G) return;
    renderTurn();
    if (!G.ai[G.cur]) {
      setPhase('rollable');
      sfx('turn');
    } else {
      setPhase('busy');
      var rid = runId;
      aiTimer = setTimeout(function () {
        if (rid === runId) rollAction(true);
      }, spd(700));
    }
  }
  function endTurn() {
    if (!G) return;
    G.sixes = 0;
    G.cur = (G.cur + 1) % 4;
    beginTurn();
  }
  function spd(n) { return P.settings.fast ? Math.max(40, Math.round(n * 0.55)) : n; }

  async function animateDice(val) {
    var rid = runId;
    diceBtn.classList.add('rolling');
    sfx('roll');
    buzz(15);
    setDieFace(val, true);
    await delay(P.settings.fast ? 380 : 640);
    diceBtn.classList.remove('rolling');
    if (rid !== runId) return;
    setDieFace(val, false); // snap exact orientation (no extra spin)
    diceBtn.classList.add('pop');
    setTimeout(function () { diceBtn.classList.remove('pop'); }, 240);
  }

  async function rollAction(isAi) {
    if (!G || phase === 'over') return;
    if (!isAi && phase !== 'rollable') return;
    if (isAi && phase !== 'busy') return;
    var rid = runId;
    var p = G.cur;
    setPhase('rolling');
    var val = 1 + Math.floor(Math.random() * 6);
    await animateDice(val);
    if (rid !== runId) return;

    G.die = val;
    if (val === 6) G.sixes += 1; else G.sixes = 0;
    if (val === 6 && G.sixes >= 3) {
      G.sixes = 0;
      toast(T.threeSixes);
      await delay(spd(900));
      if (rid !== runId) return;
      endTurn();
      return;
    }
    var ms = getMoves(G, p, val);
    if (ms.length === 0) {
      toast(T.noMoves);
      await delay(spd(900));
      if (rid !== runId) return;
      endTurn();
      return;
    }
    if (ms.length === 1) {
      setPhase('moving');
      await delay(isAi ? spd(320) : spd(260));
      if (rid !== runId) return;
      await performMove(ms[0]);
      return;
    }
    if (isAi) {
      setPhase('moving');
      await delay(spd(430));
      if (rid !== runId) return;
      await performMove(chooseAiMove(G, p, val, ms));
      return;
    }
    moves = ms;
    moveByToken = new Map(ms.map(function (m) { return [m.t, m]; }));
    setPhase('choose');
    highlightMoves(ms);
  }

  function earnCoins(n, caps, homes) {
    if (!n) return;
    P.coins += n;
    P.stats.earned += n;
    if (caps) P.stats.captures += caps;
    if (homes) P.stats.homes += homes;
    G.earn.coins += n;
    G.earn.caps += caps || 0;
    G.earn.homes += homes || 0;
    save();
    updateHud('coin');
  }

  async function performMove(move) {
    var rid = runId;
    var p = G.cur;
    setPhase('moving');
    var el = tokenEls[p][move.t];
    el.classList.add('lift');

    if (move.from === -1) {
      G.tokens[p][move.t] = 0;
      renderTokens();
      sfx('spawn');
      await delay(spd(220));
    } else {
      for (var s = move.from + 1; s <= move.to; s++) {
        if (rid !== runId) return;
        G.tokens[p][move.t] = s;
        renderTokens();
        sfx('step');
        await delay(spd(125));
      }
    }
    el.classList.remove('lift');
    if (rid !== runId) return;

    var captured = false;
    if (move.capture.length) {
      for (var i = 0; i < move.capture.length; i++) {
        G.tokens[move.capture[i].p][move.capture[i].t] = -1;
      }
      captured = true;
      sfx('capture');
      if (!G.ai[p]) {
        var pay = 5 * move.capture.length;
        earnCoins(pay, move.capture.length, 0);
        toast(T.capturedPay.replace('{n}', pay));
        buzz(30);
      } else {
        toast(T.captured);
      }
      renderTokens();
      renderChips();
      await delay(spd(380));
      if (rid !== runId) return;
    }
    if (move.to === HOME_POS) {
      sfx('home');
      if (!G.ai[p]) {
        earnCoins(10, 0, 1);
        toast(T.homePay);
        buzz(20);
      } else {
        toast(T.homePlain);
      }
      renderChips();
      await delay(spd(300));
      if (rid !== runId) return;
    }
    if (hasWon(G, p)) { declareWinner(p); return; }

    var extra = G.die === 6 || captured || move.to === HOME_POS;
    if (extra) {
      if (G.die !== 6) G.sixes = 0;
      if (!G.ai[p]) {
        setPhase('rollable');
      } else {
        setPhase('busy');
        var rid2 = runId;
        aiTimer = setTimeout(function () {
          if (rid2 === runId) rollAction(true);
        }, spd(650));
      }
    } else {
      endTurn();
    }
  }

  function declareWinner(p) {
    G.winner = p;
    runId++;
    if (aiTimer) { clearTimeout(aiTimer); aiTimer = null; }
    phase = 'over';
    setDiceEnabled(false);
    clearHighlights();
    hintEl.textContent = '';
    var humanWon = !G.ai[p];
    var bonusCoins = 0, bonusGems = 0;
    if (humanWon) {
      bonusCoins = G.cfg.tokens === 2 ? 60 : 100;
      bonusGems = G.cfg.tokens === 2 ? 1 : 2;
      P.coins += bonusCoins;
      P.gems += bonusGems;
      P.stats.earned += bonusCoins;
      G.earn.bonus = bonusCoins;
      G.earn.gems = bonusGems;
    }
    var humans = [];
    for (var q = 0; q < 4; q++) if (!G.ai[q]) humans.push(q);
    if (humans.length) {
      for (var h = 0; h < humans.length; h++) bumpRec(G.names[humans[h]], humans[h] === p);
      P.stats.games += 1;
      var meWon = (G.meSeat >= 0 && p === G.meSeat);
      if (meWon) P.stats.wins += 1;
      P.xp += 12 + (meWon ? 28 : 0);
    }
    save();
    updateHud(bonusGems ? 'gem' : 'coin');
    renderChips();
    sfx('win');
    buzz(60);
    $('winnerName').textContent = winnerText(p);
    var totalCoins = G.earn.coins + bonusCoins;
    $('winCoins').textContent = '+' + totalCoins;
    $('winGems').textContent = '+' + bonusGems;
    $('winGemWrap').classList.toggle('hidden', bonusGems === 0);
    var lines = [];
    if (humanWon) {
      lines.push('<b>' + esc(T.winBonusLbl) + ':</b> +' + bonusCoins + ' ' + esc(T.coinsWord) + (bonusGems ? ' + ' + bonusGems + ' ' + esc(T.gemsWord) : ''));
    }
    lines.push(esc(T.earnBreak.replace('{c}', G.earn.caps).replace('{h}', G.earn.homes)));
    if (!humanWon) lines.push(esc(T.wonNothing));
    $('winBreak').innerHTML = lines.join('<br>');
    spawnConfetti();
    show('winnerModal');
  }

  function spawnConfetti() {
    var cols = ['#ffd54a', '#f472b6', '#38bdf8', '#4ade80', '#f97316', '#a78bfa'];
    var h = '';
    for (var i = 0; i < 26; i++) {
      var left = (Math.random() * 100).toFixed(1);
      var dx = (Math.random() * 140 - 70).toFixed(0);
      var dur = (2 + Math.random() * 1.6).toFixed(2);
      var dly = (Math.random() * 0.9).toFixed(2);
      var rot = (Math.random() * 900 + 360).toFixed(0);
      h += '<span class="cf" style="left:' + left + '%;background:' + cols[i % cols.length] + ';--dx:' + dx +
        'px;--rot:' + rot + 'deg;animation-duration:' + dur + 's;animation-delay:' + dly + 's"></span>';
    }
    confettiEl.innerHTML = h;
  }

  // ===================== BIND =====================
  function onBack() {
    if (view === 'game') {
      if (phase === 'over') { leaveGame(); return; }
      askConfirm(T.leaveQ, leaveGame);
    } else if (view === 'setup') {
      if (setup && setup.kind === 'room') showView('room');
      else showView('home');
    } else if (view === 'settings' || view === 'room') {
      showView('home');
    }
  }

  function bind() {
    backBtnEl.addEventListener('click', onBack);
    $('settingsBtn').addEventListener('click', function () { showView('settings'); });
    $('soundBtn').addEventListener('click', function () { toggleSetting('sound'); });
    $('openSpin').addEventListener('click', openSpin);
    $('spinClose').addEventListener('click', function () { hide('spinOverlay'); if (view === 'home') renderHome(); });
    $('spinBtn').addEventListener('click', doSpin);

    Array.prototype.forEach.call(document.querySelectorAll('.lang-toggle button'), function (b) {
      b.addEventListener('click', function () {
        var l = b.getAttribute('data-lang');
        if (!l || l === lang) return;
        lang = l;
        P.lang = lang;
        save();
        applyLang();
      });
    });
    tabbarEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-tab]') : null;
      if (!b) return;
      showView(b.getAttribute('data-tab'));
    });
    $('tabHome').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-mode]') : null;
      if (!b) return;
      var m = b.getAttribute('data-mode');
      if (m === 'room') { roomMsg = ''; showView('room'); }
      else openSetup(m);
    });
    $('shopSeg').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-cat]') : null;
      if (!b) return;
      shopCat = b.getAttribute('data-cat');
      renderShop();
    });
    $('shopGrid').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-buy]') : null;
      if (!b) return;
      var parts = b.getAttribute('data-buy').split(':');
      onBuy(parts[0], parts[1]);
    });
    $('friendAdd').addEventListener('click', function () {
      ensureAudio();
      if (addFriendFromInput($('friendInput'))) renderFriends();
    });
    $('friendList').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-fact]') : null;
      if (!b) return;
      var i = +b.getAttribute('data-i');
      var f = P.friends[i];
      if (!f) return;
      if (b.getAttribute('data-fact') === 'del') {
        P.friends.splice(i, 1);
        save();
        renderFriends();
        toast(T.friendRemove);
      } else {
        setup = { kind: 'multi', code: null, tokens: 4, seats: [{ t: 'me' }, { t: 'friend', name: f }, { t: 'bot' }, { t: 'bot' }] };
        showView('setup');
      }
    });
    $('editNameBtn').addEventListener('click', function () {
      $('nameInput').value = P.name;
      $('nameEditRow').classList.remove('hidden');
    });
    $('nameSave').addEventListener('click', function () {
      var nm = String($('nameInput').value || '').trim().slice(0, 14);
      if (!nm) return;
      if (nm !== P.name) renameProfile(P.name, nm);
      renderProfile();
      toast(T.saved);
    });

    $('roomBody').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'roomNew') {
        openSetup('room', {});
      } else if (a === 'roomJoin') {
        var code = normCode($('roomCodeIn') ? $('roomCodeIn').value : '');
        if (code.length < 4) { roomMsg = T.roomBadCode; renderRoom(); return; }
        roomMsg = '';
        if (P.rooms[code]) openSetup('room', { code: code });
        else openSetup('room', { code: code, notice: T.roomNotFound });
      } else if (a === 'roomOpen') {
        openSetup('room', { code: b.getAttribute('data-code') });
      } else if (a === 'roomDel') {
        var c = b.getAttribute('data-code');
        delete P.rooms[c];
        save();
        renderRoom();
        toast(T.roomDeleted);
      }
    });

    $('setupBody').addEventListener('click', function (e) {
      var t = e.target;
      var tok = t.closest ? t.closest('[data-tokens]') : null;
      if (tok) {
        setup.tokens = tok.getAttribute('data-tokens') === '2' ? 2 : 4;
        if (setup.kind === 'room') saveRoomSetup();
        renderSetup();
        return;
      }
      var pre = t.closest ? t.closest('[data-preset]') : null;
      if (pre) {
        var pk = pre.getAttribute('data-preset');
        if (pk === 'me') setup.seats = [{ t: 'me' }, { t: 'bot' }, { t: 'bot' }, { t: 'bot' }];
        else if (pk === 'bots') setup.seats = [{ t: 'bot' }, { t: 'bot' }, { t: 'bot' }, { t: 'bot' }];
        else {
          setup.seats = [{ t: 'me' }];
          for (var i = 0; i < 3; i++) setup.seats.push(P.friends[i] ? { t: 'friend', name: P.friends[i] } : { t: 'bot' });
        }
        if (setup.kind === 'room') saveRoomSetup();
        renderSetup();
        return;
      }
      var act = t.closest ? t.closest('[data-act]') : null;
      if (!act) return;
      var a = act.getAttribute('data-act');
      if (a === 'setupAddFriend') {
        ensureAudio();
        var inp = $('setupFriendIn');
        if (addFriendFromInput(inp)) {
          var nm = P.friends[P.friends.length - 1];
          for (var s = 1; s < 4; s++) {
            if (setup.seats[s].t === 'bot') {
              setup.seats[s] = { t: 'friend', name: nm };
              break;
            }
          }
          if (setup.kind === 'room') saveRoomSetup();
          renderSetup();
        }
      } else if (a === 'setupStart') {
        ensureAudio();
        startFromSetup();
      }
    });
    $('setupBody').addEventListener('change', function (e) {
      var sel = e.target;
      if (!sel || !sel.getAttribute || sel.getAttribute('data-seat') === null) return;
      var idx = +sel.getAttribute('data-seat');
      var v = sel.value;
      if (v === 'me') setup.seats[idx] = { t: 'me' };
      else if (v === 'bot') setup.seats[idx] = { t: 'bot' };
      else if (String(v).indexOf('f|') === 0) setup.seats[idx] = { t: 'friend', name: String(v).slice(2) };
      if (setup.kind === 'room') saveRoomSetup();
      renderSetup();
    });

    $('settingsBody').addEventListener('click', function (e) {
      var t = e.target;
      var swEl = t.closest ? t.closest('[data-sw]') : null;
      if (swEl) {
        var parts = swEl.getAttribute('data-sw').split(':');
        var group = parts[0], id = parts[1];
        if (group === 'appTheme') {
          P.settings.appTheme = id;
          save();
          applySettings();
          renderSettings();
        } else {
          if (P.owned[group].indexOf(id) === -1) { toast(T.lockedItem); return; }
          P.equipped[group] = id;
          save();
          applySkins();
          toast(T.equippedToast);
          sfx('turn');
          renderSettings();
        }
        return;
      }
      var op = t.closest ? t.closest('[data-set]') : null;
      if (op) { toggleSetting(op.getAttribute('data-set')); return; }
      var act = t.closest ? t.closest('[data-act]') : null;
      if (act) {
        var a = act.getAttribute('data-act');
        if (a === 'rules') show('rulesModal');
        else if (a === 'reset') askConfirm(T.resetQ, resetProgress);
      }
    });

    $('rulesClose').addEventListener('click', function () { hide('rulesModal'); });
    $('confirmNo').addEventListener('click', function () { confirmCb = null; hide('confirmModal'); });
    $('confirmYes').addEventListener('click', function () {
      hide('confirmModal');
      var cb = confirmCb;
      confirmCb = null;
      if (cb) cb();
    });

    diceBtn.addEventListener('click', function () {
      if (phase === 'rollable') {
        ensureAudio();
        if (G && G.meSeat === G.cur) sfx('turn');
        rollAction(false);
      }
    });
    $('restartBtn').addEventListener('click', function () {
      if (!G || phase === 'over') return;
      if (P.settings.confirmRestart) {
        askConfirm(T.newGameQ, function () { if (G && G.cfg) startGame(G.cfg); });
      } else if (G.cfg) {
        startGame(G.cfg);
      }
    });
    $('btnAgain').addEventListener('click', function () {
      if (G && G.cfg) startGame(G.cfg);
    });
    $('btnHome').addEventListener('click', function () { leaveGame(); });

    tokensEl.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.token') : null;
      if (!btn) return;
      if (phase !== 'choose' || !G) return;
      var p = +btn.getAttribute('data-p');
      var t = +btn.getAttribute('data-t');
      if (p !== G.cur) return;
      var m = moveByToken.get(t);
      if (m) performMove(m);
    });
    window.addEventListener('resize', fitBoard);
    window.addEventListener('orientationchange', function () { setTimeout(fitBoard, 120); });
    if (window.ResizeObserver) {
      try { new ResizeObserver(function () { fitBoard(); }).observe($('boardWrap')); } catch (e) {}
    }
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
    document.addEventListener('dblclick', function (e) { e.preventDefault(); });
    var lastTouch = 0;
    document.addEventListener('touchend', function (e) {
      var now = Date.now();
      if (now - lastTouch < 300) e.preventDefault();
      lastTouch = now;
    }, { passive: false });
  }

  // ===================== INIT =====================
  function init() {
    appEl = $('app');
    boardEl = $('board');
    gridEl = $('grid');
    tokensEl = $('tokens');
    yardsEl = $('yards');
    diceBtn = $('diceBtn');
    dieCubeEl = $('dieCube');
    toastEl = $('toast');
    hintEl = $('hintText');
    turnTextEl = $('turnText');
    turnDotEl = $('turnDot');
    playersRowEl = $('playersRow');
    confettiEl = $('confetti');
    tabbarEl = $('tabbar');
    backBtnEl = $('backBtn');

    ['brandBoy', 'heroBoy', 'profileBoy', 'winnerAva'].forEach(function (id) { $(id).innerHTML = BOY; });
    fillIcons();
    buildBoard();
    buildDieFaces();
    buildWheel();
    bind();
    updateHud();
    applySettings();
    setDieFace(6, false);
    applyLang();
    showView('home');
    fitBoard();
    requestAnimationFrame(fitBoard);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
