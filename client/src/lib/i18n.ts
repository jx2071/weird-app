import { createContext, useContext, useSyncExternalStore } from 'react';
import { MESSAGES, MAX_SECONDS, MIN_SECONDS, type ChessType, type EndReason, type GameId, type Message, type PieceType, type Side, type SeatAction, type HandCategory, type Token, type FanKey, type MultKey, type Position, type BotLevel } from '@xiangqi/shared';

export type Lang = 'en' | 'zh';
/** Who lost, from the reader's point of view. Spectators see the side. */
type Loser = 'you' | 'opponent' | Side;

const enSide = (s: Side): string => (s === 'red' ? 'Red' : 'Black');
const enLoser = (l: Loser) => (l === 'you' ? 'You' : l === 'opponent' ? 'Your opponent' : enSide(l));
const zhSide = (s: Side) => (s === 'red' ? '紅方' : '黑方');
const zhLoser = (l: Loser) => (l === 'you' ? '你' : l === 'opponent' ? '對手' : zhSide(l));
const enPiece: Record<PieceType, string> = { general: 'general', advisor: 'advisor', elephant: 'elephant', horse: 'horse', chariot: 'chariot', cannon: 'cannon', soldier: 'soldier' };
const zhPiece: Record<Side, Record<PieceType, string>> = {
  red: { general: '帥', advisor: '仕', elephant: '相', horse: '馬', chariot: '車', cannon: '砲', soldier: '兵' },
  black: { general: '將', advisor: '士', elephant: '象', horse: '馬', chariot: '車', cannon: '炮', soldier: '卒' },
};

const enDraws = { material: 'Neither side has enough pieces to checkmate', fifty: 'Fifty moves with no capture or pawn move', repetition: 'The same position came up three times' };
const zhDraws = { material: '雙方子力都不足以將死', fifty: '連續五十步沒有吃子或動兵', repetition: '同一局面出現三次' };
const enChessPiece: Record<ChessType, string> = { king: 'king', queen: 'queen', rook: 'rook', bishop: 'bishop', knight: 'knight', pawn: 'pawn' };
const zhChessPiece: Record<ChessType, string> = { king: '國王', queen: '皇后', rook: '城堡', bishop: '主教', knight: '騎士', pawn: '士兵' };

const en = {
  title: 'Chinese chess', tagline: 'Chinese chess with a friend', switchTo: '中文',
  homeTitle: 'Start a room or join one', homeNote: 'The first two people in a room play. Anyone after that watches.', or: 'or',
  yourName: 'Your name', createRoom: 'Create room', creating: 'Creating room', roomCode: 'Room code', sixDigits: '6 digits', join: 'Join',
  noServer: 'Cannot reach the game server. Try again.', retrying: 'Cannot reach the game server. Retrying.',
  joining: (code: string) => `Joining room ${code}`, backHome: 'Back to home', lost: 'Connection lost. Reconnecting.',
  room: 'Room', copyInvite: (code: string) => `Room ${code}, copy invite link`, linkCopied: 'Link copied', inviteLink: 'Invite link', close: 'Close',
  changeName: 'Change your name', nameLabel: 'Name everyone sees', save: 'Save', cancel: 'Cancel',
  leave: 'Leave', leaveTitle: 'Leave this game?', leaveNote: 'Leaving now counts as a loss.', leaveYes: 'Leave and lose', keepPlaying: 'Keep playing',
  shareCode: 'Share this code to play', players: 'Players', redFirst: 'Red moves first', takeSeat: 'Take the empty seat', emptySeat: 'Empty seat',
  side: enSide, spectator: 'Spectator', movePerson: (name: string) => `Move ${name}`, host: 'Host', disconnected: 'Disconnected', remove: 'Remove', removeWho: (name: string) => `Remove ${name}`, you: ' (you)', comma: ', ',
  rules: 'Room rules', start: 'Start game', needTwo: 'Waiting for two players', waitHost: 'Waiting for the host to start',
  undoRule: 'Allow undo', undoNote: 'Your opponent must agree each time', watchRule: 'Allow spectators', watchNote: 'Others can watch with the room code',
  watchSeat: 'Take a seat before turning this off', watchKick: (n: number) => `Turning this off removes ${n} ${n === 1 ? 'spectator' : 'spectators'}`,
  timerRule: 'Turn timer', timerNote: 'Run out of time and you lose', perTurn: 'Time per turn', custom: 'Custom', secondsRange: `Seconds (${MIN_SECONDS} to ${MAX_SECONDS})`,
  undo: 'Undo', undoAsked: 'Undo asked', spectators: 'Spectators', allowed: 'Allowed', notAllowed: 'Not allowed', off: 'Off',
  seconds: (s: number) => (s % 60 ? `${s} sec` : `${s / 60} min`), eachTurn: (time: string) => `${time} per turn`,
  win: 'You win', lose: 'You lose', draw: 'Draw', sideWins: (s: Side) => `${enSide(s)} wins`, yourTurn: 'Your turn', thinking: (name: string) => `${name} is thinking`,
  ended: (reason: EndReason, l: Loser): string => ({
    checkmate: 'Checkmate', five: 'Five in a row', full: 'The board is full', stalemate: `${enLoser(l)} had no legal moves`, resign: `${enLoser(l)} resigned`, timeout: `${enLoser(l)} ran out of time`, left: `${enLoser(l)} left the game`, ...enDraws,
  })[reason],
  watching: 'You are watching', watchers: (names: string) => `Watching: ${names}`, watchTitle: 'Watching',
  asksUndo: ' asks to take back their last move.', allow: 'Allow', decline: 'Decline',
  wantsAgain: (name: string) => `${name} wants to play again.`, playAgain: 'Play again', waitOpponent: 'Waiting for opponent',
  resign: 'Resign', resignTitle: 'Resign this game?', resignNote: 'Your opponent wins.', resignYes: 'Resign', toMove: 'To move',
  hints: 'Piece hints', sound: 'Sound', viewBoard: 'View board', check: 'Check', captured: (n: number) => `Captured ${n}`,
  nowSide: (s: Side) => `You are now ${enSide(s)}`, nowWatching: 'You are now watching', nowHost: 'You are now the host',
  joined: (n: string) => `${n} joined`, dropped: (n: string) => `${n} lost connection`, back: (n: string) => `${n} is back`, left: (n: string) => `${n} left`,
  undoAllowed: 'Undo allowed, move taken back', undoDeclined: 'Undo declined',
  board: 'Chinese chess board', piece: (s: Side, p: PieceType) => `${enSide(s)} ${enPiece[p]}`, emptyPoint: 'empty point', gomokuPoint: (p: number) => `${'ABCDEFGHJKLMNOP'[p % 15]}${15 - Math.floor(p / 15)}`,
  chessPiece: (s: Side, p: ChessType) => `${enSide(s)} ${enChessPiece[p]}`, emptySquare: 'empty square', promoteTitle: 'Promote to', promoteTo: (p: ChessType) => enChessPiece[p].replace(/^./, c => c.toUpperCase()),
  lobbyTitle: (game: string) => `${game} with a friend`, games: 'Games', play: 'Play', scrollMore: 'Scroll for more games', holdem: "Texas Hold'em",
  pokerTitle: 'Open a table or join one', pokerNote: 'Up to nine people sit at a table. Anyone after that watches.',
  createTable: 'Create table', creatingTable: 'Creating table', table: 'Table', copyTableInvite: (code: string) => `Table ${code}, copy invite link`,
  joiningTable: (code: string) => `Joining table ${code}`, shareTable: 'Share this code to sit down',
  seatsTitle: 'Seats', seatedCount: (n: number, of: number) => `${n} of ${of} seated`, sitHere: 'Sit here', sitAt: (n: number) => `Sit in seat ${n}`, standUp: 'Stand up and watch',
  tableTitle: 'Table settings', seatsLabel: 'Seats', stackLabel: 'Starting chips', blindsLabel: 'Blinds', blinds: (big: number) => `${(big / 2).toLocaleString('en')} / ${big.toLocaleString('en')}`,
  chips: (n: number) => n.toLocaleString('en'), seatN: (n: number) => `Seat ${n}`,
  rebuyRule: 'Allow buying back in', rebuyNote: 'Players can add the starting chips again',
  multiRunRule: 'Allow running it more than once', multiRunNote: 'When everyone is all-in, the player ahead at that moment picks how many times to deal the rest',
  straddleRule: 'Allow straddle', straddleNote: 'The player after the big blind may post twice the big blind before the deal',
  startGame: 'Start game', needTwoSeated: 'Waiting for two seated players', waitHostStart: 'Waiting for the host to start', paused: 'Waiting for another player',
  pot: (n: number) => `Pot ${n.toLocaleString('en')}`, yourAction: 'Your turn',
  fold: 'Fold', checkMove: 'Check', callN: (n: number) => `Call ${n.toLocaleString('en')}`, allIn: 'All in',
  betN: (n: number) => `Bet ${n.toLocaleString('en')}`, raiseToN: (n: number) => `Raise to ${n.toLocaleString('en')}`, amount: 'Amount', addChips: (n: number) => `Add ${n.toLocaleString('en')} to the amount`, minBet: 'Min', halfPot: '½ pot', potSize: 'Pot',
  seatAction: { sb: 'Small blind', bb: 'Big blind', straddle: 'Straddle', fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise', allIn: 'All in' } as Record<SeatAction, string>,
  handName: { high: 'High card', pair: 'Pair', twoPair: 'Two pair', trips: 'Three of a kind', straight: 'Straight', flush: 'Flush', fullHouse: 'Full house', quads: 'Four of a kind', straightFlush: 'Straight flush' } as Record<HandCategory, string>,
  yourCards: 'Your cards', boardCards: 'Board', youFolded: 'Folded', cardsBelow: 'Cards below the table', cardsBelowShow: 'Show the cards below the table', cardsBelowHide: 'Hide the cards below the table', yourHand: (name: string) => `You have ${name.toLowerCase()}`,
  runsAsk: 'You are ahead. How many times should the rest of the board be dealt?', runsN: (n: number) => (n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`),
  choosingRuns: (name: string) => `${name} is choosing how many times to deal the rest`, runN: (n: number) => `Run ${n}`,
  wonWith: (name: string, n: number, hand: string | null) => `${name} wins ${n.toLocaleString('en')}${hand ? ` with ${hand.toLowerCase()}` : ''}`,
  straddleMe: (n: number) => `You straddle ${n.toLocaleString('en')} when you are next after the big blind`, straddleOn: 'Straddle', straddleOff: 'Cancel straddle', rebuyN: (n: number) => `Buy back in +${n.toLocaleString('en')}`,
  away: 'Away', broke: 'No chips', dealer: 'Dealer',
  positionName: { D: 'Dealer', SB: 'Small blind', BB: 'Big blind', UTG: 'Under the gun', 'UTG+1': 'Under the gun +1', MP: 'Middle position', LJ: 'Lojack', HJ: 'Hijack', CO: 'Cutoff' } as Record<Position, string>, chipsLeft: (n: number) => `${n.toLocaleString('en')} chips`,
  nextHandIn: (n: number) => `Next hand in ${n}`, standAfter: 'You stand up when this hand ends', cancelStand: 'Stay seated',
  turnedOn: 'On', casualRule: 'Casual game', casualNote: 'No clock on turns. Each hand is dealt once the small and big blind are in',
  postSmall: (n: number) => `Post small blind ${n.toLocaleString('en')}`, postBig: (n: number) => `Post big blind ${n.toLocaleString('en')}`,
  blindPosted: 'Blind in, waiting for the other', waitBlinds: (names: string) => `Waiting for ${names} to post the blinds`, and: ' and ',
  scoreboard: 'Scoreboard', scorePlayer: 'Player', scoreChips: 'Chips', scoreBought: 'Bought in', scoreNet: 'Up or down', scoreLeft: 'Left',
  toActLine: (who: string) => `${who} to act`, soundOn: 'Sound on', soundOff: 'Sound off',
  seatName: (seat: number, name: string) => `Seat ${seat} ${name}`, winsPot: (who: string, n: number) => `${who} wins ${n.toLocaleString('en')}`,
  splitJoin: ' and ', splitPot: (who: string, n: number) => `${who} split ${n.toLocaleString('en')}`,
  lastHand: 'Last hand', lastHandN: (n: number) => `Hand ${n}`, notShown: 'Not shown', wonN: (n: number) => `Won ${n.toLocaleString('en')}`,
  point: (what: string, at: string) => `${what}, ${at}`, capture: ', capture', moveHere: ', move here',
  listedRule: 'Public room', listedNote: 'Shown on the open rooms page. Turn off so only people with the code can find it',
  homeView: 'Layout', viewShowcase: 'Showcase', viewGrid: 'Grid',
  visibility: 'Room', publicRoom: 'Public', privateRoom: 'Private', casualTag: 'Casual', timedTag: 'Timed',
  roomsLink: 'Open rooms', roomsTitle: 'Open rooms', roomsNote: 'Public rooms that are open right now. Join one with a tap',
  roomsEmpty: 'No public rooms are open right now', roomsLoading: 'Loading rooms…',
  joinRoom: 'Join', closeRoom: 'Close room', closeAsk: (code: string) => `Close room ${code}? Everyone in it is sent away`, closeYes: 'Close it', keepOpen: 'Keep it',
  seatedOf: (n: number, seats: number) => `${n}/${seats} players`, watchingN: (n: number) => `${n} watching`, hostedBy: (name: string) => `Host ${name}`,
  phaseName: { waiting: 'Waiting', playing: 'Playing', finished: 'Finished' } as Record<'waiting' | 'playing' | 'finished', string>,
  adminLogin: 'Admin', account: 'Account', password: 'Password', logIn: 'Log in', loggingIn: 'Logging in…', logOut: 'Log out',
  adminOn: 'Signed in as admin: private rooms are listed too, and any room can be closed',
  chat: {
    say: 'Say something', send: 'Send', history: 'Messages', historyNew: (n: number) => `Messages, ${n} new`,
    empty: 'Nothing said yet', you: 'You',
  },
  gems: {
    name: 'Gems', note: 'Two to four players collect gems, buy cards and win over patrons. Anyone after that watches.',
    settings: 'Game settings', players: 'Players', target: 'Points to win', pointsN: (n: number) => `${n} points`,
    gem: { diamond: 'Diamond', sapphire: 'Sapphire', emerald: 'Emerald', ruby: 'Ruby', onyx: 'Onyx', gold: 'Gold' } as Record<Token, string>,
    tier: (n: number) => `Tier ${n}`, left: (n: number) => `${n} left`, patrons: 'Patrons', bank: 'Gems',
    take: 'Take', clear: 'Clear', buy: 'Buy', reserve: 'Reserve', reserveTop: 'Reserve the top card',
    pickHint: 'Pick three different gems, or two of one from a pile of four or more',
    payWith: (what: string) => `Pay ${what}`, pay: 'Pay', missing: 'Missing', missingLabel: (what: string) => `Missing ${what}`, free: 'Free', previewHint: 'Tap a card to see what it would cost you',
    discardAsk: (n: number) => `You have more than 10. Give back ${n}`, giveBack: 'Give back',
    patronAsk: 'More than one patron wants to visit. Choose one',
    toAct: (name: string) => `${name} to play`, yourTurn: 'Your turn', finalRound: 'Final round',
    points: (n: number) => `${n} pts`, cards: 'Cards', reserved: 'Reserved', tokens: 'Tokens',
    wins: (names: string) => `${names} wins`, youWin: 'You win', playAgain: 'Play again', waitAgain: 'Waiting for the host to start another game',
    pass: 'Pass', stuck: 'Nothing is possible this turn', yourReserved: 'Your reserved cards',
    log: 'Log', turnN: (n: number) => `Turn ${n}`, logEmpty: 'No turns yet', logTook: 'took', logPassed: 'passed', logGaveBack: 'gave back',
    logReturned: (what: string) => `gave back ${what}`, logPatron: (n: number) => `· a patron visited, +${n}`,
    logBought: (gem: string, tier: number, pts: number) => `bought a tier ${tier} ${gem.toLowerCase()}${pts ? ` (${pts} ${pts === 1 ? 'pt' : 'pts'})` : ''}`, logFor: ' for', logFree: ' with bonuses only',
    logReserved: (gem: string, tier: number, pts: number, deck: boolean) => `reserved a tier ${tier} ${gem.toLowerCase()}${pts ? ` (${pts} ${pts === 1 ? 'pt' : 'pts'})` : ''}${deck ? ' from the deck' : ''}`,
    addBot: 'Bot', botLevelLabel: (name: string) => `How well ${name} plays`, botLevel: { easy: 'Easy', normal: 'Normal', hard: 'Hard' } as Record<BotLevel, string>,
    botTag: (level: string) => `Bot, ${level.toLowerCase()}`,
    took: (name: string) => `${name} took gems`, bought: (name: string) => `${name} bought a card`, reservedLine: (name: string) => `${name} reserved a card`,
    passed: (name: string) => `${name} passed`, visited: (name: string) => `A patron visits ${name}`, visitedYou: 'A patron visits you',
    cardLabel: (gem: string, points: number, cost: string) => `${gem} card${points ? `, ${points} points` : ''}, costs ${cost}`,
    patronLabel: (needs: string) => `Patron, 3 points, needs ${needs} cards`, deckLabel: (tier: number, n: number) => `Tier ${tier} deck, ${n} left`,
    tokenLabel: (gem: string, n: number) => `${gem}, ${n} left`, boughtLabel: (gem: string, n: number) => `${n} ${gem} ${n === 1 ? 'card' : 'cards'} bought, show them`, boughtTitle: (gem: string) => `${gem} cards, newest first`, rank: (n: number) => `#${n}`, gameOver: 'Game over',
  },
  fly: {
    name: 'Aeroplane Chess', note: 'Two to four players race four planes each round the board and home. Roll a six to take off. Anyone after that watches.',
    settings: 'Game settings', players: 'Players', colours: ['Yellow', 'Blue', 'Green', 'Red'],
    roll: 'Roll', rollAgain: 'Six, roll again', pick: 'Pick a plane to see where it goes', moveIt: 'Move', again: 'Or tap the plane again',
    lostWith: 'and went down with them',
    preview: { takeOff: 'Takes off to the runway', steps: (n: number) => `Moves ${n} ${n === 1 ? 'square' : 'squares'}`, jump: 'jumps on its colour', fly: 'flies the shortcut',
      home: 'lands home', bounce: 'overshoots and comes back', captures: (n: number) => `captures ${n} ${n === 1 ? 'plane' : 'planes'}`, lost: 'but goes down with them' }, toAct: (name: string) => `${name} to play`, yourTurn: 'Your turn',
    rolled: (name: string, n: number) => `${name} rolled ${n}`, noMove: 'no plane can move', needSix: 'a six takes a plane off',
    fuelOne: 'filled a fuel can', fuelTakeOff: 'took off on fuel', thirdSix: 'third six, no more rolls',
    fuelLabel: (n: number) => `${n} of 2 fuel cans: with none out, two 1s take a plane off`,
    knocked: (name: string, others: string) => `${name} sent ${others} back to the hangar`,
    jumped: 'jumped', flew: 'flew across', landed: 'landed home', bounced: 'bounced back',
    home: (n: number) => `${n} of 4 home`, wins: (name: string) => `${name} wins`, youWin: 'You win',
    playAgain: 'Play again', waitAgain: 'Waiting for the host to start another game',
    dieLabel: (n: number) => `Die showing ${n}`, boardLabel: 'The board',
    planeLabel: (colour: string, n: number, where: string) => `${colour} plane ${n + 1}, ${where}`,
    where: { hangar: 'in the hangar', pad: 'ready to take off', loop: (n: number) => `${n} squares along`, column: (n: number) => `${n} up its home column`, home: 'home' },
    sixes: (n: number) => `${n} sixes in a row: roll again, but a third ends the turn`,
  },
  mj: {
    name: 'Mahjong', note: 'Four players, Jiaxing rules: win on your own draw with a one-suit, all-pung or all-honour hand. Anyone after that watches.',
    settings: 'Match settings', length: 'Length', claimTime: 'Time to claim', claimSeconds: (n: number) => (n ? `${n} seconds` : 'No limit (casual)'), rounds: { 1: 'One round, East', 4: 'Four rounds, East to North' } as Record<1 | 4, string>,
    needFour: 'Waiting for four players', playAgain: 'Play again', waitAgain: 'Waiting for the host to start another match',
    winds: ['East', 'South', 'West', 'North'], roundOf: (w: string) => `${w} round`, handN: (n: number) => `Hand ${n}`, dealer: 'Dealer',
    roll: 'Roll the dice', nextHand: 'Roll for the next hand', rolls: (name: string) => `${name} rolls the dice`, youRoll: 'Your roll: you deal this hand',
    wild: 'Wild', wallLeft: (n: number) => `${n} left`, kongOnly: 'Kong only, no chow or pong', kongLeft: (n: number) => `${n} kong draws`, dice: (a: number, b: number) => `Dice ${a} and ${b}`,
    discard: 'Discard', pickTile: 'Pick a tile to discard', winFan: (n: number) => `Win · ${n}`, kongOf: (k: string) => `Kong ${k}`,
    pung: 'Pung', kong: 'Kong', chow: 'Chow', pass: 'Pass', claimAsk: (tile: string) => `Claim the ${tile}?`,
    toAct: (name: string) => `${name} to play`, yourTurn: 'Your turn', claiming: 'Waiting for claims',
    duelAsk: (a: string, b: string) => `${a} and ${b} are in a duel, played for ×5. Join it?`, join: 'Join', stayOut: 'Stay out',
    duelOn: (names: string) => `Duel ×5: ${names}`, duelWait: 'Waiting for answers to the duel', out: 'Sitting out', auto: 'Auto',
    points: (n: number) => `${n > 0 ? '+' : ''}${n}`,
    fan: { qingfeng: 'All honours 清風牌', qingyise: 'Full flush 清一色', hunyise: 'Half flush 混一色', pengpeng: 'All pungs 碰碰胡',
      dragon: 'Dragon pung', seatWind: 'Seat wind pung', roundWind: 'Round wind pung', noWild: 'No wild' } as Record<FanKey, string>,
    mult: { duel: 'Duel 決鬥', gangkai: 'Kong draw 杠開', haidi: 'Last tile 海底撈月', diaoche: 'Big crane 大吊車' } as Record<MultKey, string>,
    fanN: (n: number) => `${n} fan`, eachPays: (n: number) => `${n} from each`, wins: (name: string) => `${name} wins`, youWin: 'You win',
    drawn: 'Drawn hand: the wall ran out', matchOver: 'Match over', scores: 'Scores', finalScores: 'Final scores',
    pungs: (name: string) => `${name} pungs`, chows: (name: string) => `${name} chows`, kongs: (name: string) => `${name} kongs`,
    duelStarts: (a: string, b: string) => `${a} and ${b} start a duel`,
    askHand: 'See hand', asked: 'Asked', seeHandOf: (name: string) => `Ask ${name} to show you their hand`,
    wantsHand: (name: string) => `${name} wants to see your hand`, allow: 'Allow', refuse: "Don't allow",
    showingTo: 'Your hand is shown to', stopShowing: (name: string) => `Stop showing ${name} your hand`,
    you: 'You', seatOf: (wind: string) => `${wind} seat`, claimedFrom: (name: string) => `Claimed from ${name}`, concealedKong: (kind: string) => `Concealed kong of ${kind}`, robAsk: (name: string, tile: string) => `${name} is adding a ${tile} to make a kong. You win on it`, robFan: (n: number) => `Rob the kong · ${n}`, robPays: (name: string, n: number) => `Robbed kong: ${name} pays all ${n}`, hand: 'Your hand', wallLabel: 'The wall',
  },
  server: (m: Message): string => m,
};

export type Text = typeof en;

const zh: Text = {
  title: '象棋', tagline: '與朋友對弈', switchTo: 'English',
  homeTitle: '開房間，或加入房間', homeNote: '房間裡前兩位是棋手，之後加入的人觀戰。', or: '或',
  yourName: '你的名字', createRoom: '建立房間', creating: '正在建立房間', roomCode: '房間號碼', sixDigits: '6 位數字', join: '加入',
  noServer: '無法連線到伺服器，請再試一次。', retrying: '無法連線到伺服器，正在重試。',
  joining: code => `正在加入房間 ${code}`, backHome: '返回首頁', lost: '連線中斷，正在重新連線。',
  room: '房間', copyInvite: code => `房間 ${code}，複製邀請連結`, linkCopied: '已複製連結', inviteLink: '邀請連結', close: '關閉',
  changeName: '更改名字', nameLabel: '大家看到的名字', save: '儲存', cancel: '取消',
  leave: '離開', leaveTitle: '離開對局？', leaveNote: '現在離開將判負。', leaveYes: '離開並認輸', keepPlaying: '繼續下棋',
  shareCode: '分享號碼，一起對弈', players: '棋手', redFirst: '紅方先行', takeSeat: '坐入空位', emptySeat: '空位',
  side: zhSide, spectator: '觀戰', movePerson: name => `調整 ${name} 的座位`, host: '房主', disconnected: '已斷線', remove: '請離', removeWho: name => `請 ${name} 離開`, you: '（你）', comma: '，',
  rules: '房間規則', start: '開始對局', needTwo: '等待兩位棋手', waitHost: '等待房主開始',
  undoRule: '允許悔棋', undoNote: '每次都須對手同意', watchRule: '允許觀戰', watchNote: '其他人可用房間號碼觀戰',
  watchSeat: '請先入座再關閉', watchKick: n => `關閉後將移除 ${n} 位觀戰者`,
  timerRule: '每步限時', timerNote: '超時判負', perTurn: '每步時間', custom: '自訂', secondsRange: `秒數（${MIN_SECONDS} 至 ${MAX_SECONDS}）`,
  undo: '悔棋', undoAsked: '已請求悔棋', spectators: '觀戰', allowed: '允許', notAllowed: '不允許', off: '關閉',
  seconds: s => (s % 60 ? `${s} 秒` : `${s / 60} 分鐘`), eachTurn: time => `每步 ${time}`,
  win: '你贏了', lose: '你輸了', draw: '和棋', sideWins: s => `${zhSide(s)}勝`, yourTurn: '輪到你了', thinking: name => `${name} 正在思考`,
  ended: (reason, l) => ({
    checkmate: '將死', five: '五子連珠', full: '棋盤下滿了', stalemate: `${zhLoser(l)}無子可動，困斃`, resign: `${zhLoser(l)}投降`, timeout: `${zhLoser(l)}超時`, left: `${zhLoser(l)}離開了對局`, ...zhDraws,
  })[reason],
  watching: '你正在觀戰', watchers: names => `觀戰：${names}`, watchTitle: '觀戰',
  asksUndo: ' 請求悔棋，收回上一步。', allow: '同意', decline: '拒絕',
  wantsAgain: name => `${name} 想再來一局。`, playAgain: '再來一局', waitOpponent: '等待對手',
  resign: '投降', resignTitle: '確定投降？', resignNote: '本局由對手獲勝。', resignYes: '投降', toMove: '走棋',
  hints: '棋子圖示', sound: '音效', viewBoard: '查看棋盤', check: '將軍', captured: n => `已吃 ${n} 子`,
  nowSide: s => `你現在是${zhSide(s)}`, nowWatching: '你現在是觀戰者', nowHost: '你現在是房主',
  joined: n => `${n} 加入了`, dropped: n => `${n} 斷線了`, back: n => `${n} 回來了`, left: n => `${n} 離開了`,
  undoAllowed: '同意悔棋，已收回一步', undoDeclined: '悔棋被拒絕',
  board: '象棋棋盤', piece: (s, p) => `${zhSide(s)}${zhPiece[s][p]}`, emptyPoint: '空點', gomokuPoint: p => `${'ABCDEFGHJKLMNOP'[p % 15]}${15 - Math.floor(p / 15)}`,
  chessPiece: (s, p) => `${zhSide(s)}${zhChessPiece[p]}`, emptySquare: '空格', promoteTitle: '升變為', promoteTo: p => zhChessPiece[p],
  lobbyTitle: game => `與朋友下${game}`, games: '遊戲', play: '開始', scrollMore: '往下看更多遊戲', holdem: '德州撲克',
  pokerTitle: '開牌桌，或加入牌桌', pokerNote: '一桌最多坐九人，之後加入的人觀戰。',
  createTable: '建立牌桌', creatingTable: '正在建立牌桌', table: '牌桌', copyTableInvite: code => `牌桌 ${code}，複製邀請連結`,
  joiningTable: code => `正在加入牌桌 ${code}`, shareTable: '分享號碼，一起上桌',
  seatsTitle: '座位', seatedCount: (n, of) => `已入座 ${n} / ${of}`, sitHere: '坐這裡', sitAt: n => `坐 ${n} 號位`, standUp: '起身觀戰',
  tableTitle: '牌桌設定', seatsLabel: '座位數', stackLabel: '起始籌碼', blindsLabel: '盲注', blinds: big => `${(big / 2).toLocaleString('en')} / ${big.toLocaleString('en')}`,
  chips: n => n.toLocaleString('en'), seatN: n => `${n} 號位`,
  rebuyRule: '允許補充籌碼', rebuyNote: '玩家可再買入一次起始籌碼',
  multiRunRule: '允許全下後多次發牌', multiRunNote: '所有人全下時，當下領先的玩家決定剩下的牌發幾次',
  straddleRule: '允許 Straddle', straddleNote: '大盲的下家可在發牌前先下兩倍大盲',
  startGame: '開始牌局', needTwoSeated: '等待兩位玩家入座', waitHostStart: '等待房主開始', paused: '等待其他玩家入座',
  pot: n => `底池 ${n.toLocaleString('en')}`, yourAction: '輪到你',
  fold: '棄牌', checkMove: '過牌', callN: n => `跟注 ${n.toLocaleString('en')}`, allIn: '全下',
  betN: n => `下注 ${n.toLocaleString('en')}`, raiseToN: n => `加注到 ${n.toLocaleString('en')}`, amount: '金額', addChips: n => `金額加 ${n.toLocaleString('en')}`, minBet: '最小', halfPot: '半池', potSize: '底池',
  seatAction: { sb: '小盲', bb: '大盲', straddle: 'Straddle', fold: '棄牌', check: '過牌', call: '跟注', bet: '下注', raise: '加注', allIn: '全下' },
  handName: { high: '高牌', pair: '一對', twoPair: '兩對', trips: '三條', straight: '順子', flush: '同花', fullHouse: '葫蘆', quads: '四條', straightFlush: '同花順' },
  yourCards: '你的手牌', boardCards: '公共牌', youFolded: '已棄牌', cardsBelow: '桌子下方的牌', cardsBelowShow: '在桌子下方顯示牌', cardsBelowHide: '不在桌子下方顯示牌', yourHand: name => `你的牌：${name}`,
  runsAsk: '你目前領先，剩下的牌要發幾次？', runsN: n => `${n} 次`,
  choosingRuns: name => `${name} 正在決定剩下的牌發幾次`, runN: n => `第 ${n} 次`,
  wonWith: (name, n, hand) => `${name} 贏得 ${n.toLocaleString('en')}${hand ? `（${hand}）` : ''}`,
  straddleMe: n => `輪到大盲下家時會 Straddle ${n.toLocaleString('en')}`, straddleOn: 'Straddle', straddleOff: '取消 Straddle', rebuyN: n => `補充籌碼 +${n.toLocaleString('en')}`,
  away: '暫離', broke: '沒有籌碼', dealer: '莊家',
  positionName: { D: '莊家', SB: '小盲', BB: '大盲', UTG: '槍口', 'UTG+1': '槍口 +1', MP: '中位', LJ: '低位', HJ: '劫位', CO: '關煞位' }, chipsLeft: n => `${n.toLocaleString('en')} 籌碼`,
  nextHandIn: n => `下一手 ${n}`, standAfter: '這手結束後起身', cancelStand: '取消起身',
  turnedOn: '開啟', casualRule: '休閒模式', casualNote: '行動不限時，每手等小盲和大盲下注後才發牌',
  postSmall: n => `下小盲 ${n.toLocaleString('en')}`, postBig: n => `下大盲 ${n.toLocaleString('en')}`,
  blindPosted: '已下盲注，等待另一位', waitBlinds: names => `等待 ${names} 下盲注`, and: '和',
  scoreboard: '記分板', scorePlayer: '玩家', scoreChips: '籌碼', scoreBought: '買入', scoreNet: '盈虧', scoreLeft: '已離開',
  toActLine: who => `輪到 ${who} 行動`, soundOn: '音效：開', soundOff: '音效：關',
  seatName: (seat, name) => `${seat} 號位 ${name}`, winsPot: (who, n) => `${who} 贏得底池 ${n.toLocaleString('en')}`,
  splitJoin: ' 和 ', splitPot: (who, n) => `${who} 平分底池 ${n.toLocaleString('en')}`,
  lastHand: '上一手', lastHandN: n => `第 ${n} 手`, notShown: '未亮牌', wonN: n => `贏得 ${n.toLocaleString('en')}`,
  point: (what, at) => `${what}，${at}`, capture: '，可吃', moveHere: '，可走',
  listedRule: '公開房間', listedNote: '顯示在房間列表上。關閉後只有知道房間號碼的人能進入',
  homeView: '版面', viewShowcase: '動畫展示', viewGrid: '格狀列表',
  visibility: '房間', publicRoom: '公開', privateRoom: '私人', casualTag: '休閒', timedTag: '計時',
  roomsLink: '房間列表', roomsTitle: '開放中的房間', roomsNote: '目前開放的公開房間，點一下就能加入',
  roomsEmpty: '目前沒有開放的公開房間', roomsLoading: '正在載入房間…',
  joinRoom: '加入', closeRoom: '關閉房間', closeAsk: (code: string) => `關閉房間 ${code}？房間裡的人都會被請出`, closeYes: '關閉', keepOpen: '保留',
  seatedOf: (n: number, seats: number) => `${n}/${seats} 位玩家`, watchingN: (n: number) => `${n} 人觀戰`, hostedBy: (name: string) => `房主 ${name}`,
  phaseName: { waiting: '等待中', playing: '對局中', finished: '已結束' },
  adminLogin: '管理員', account: '帳號', password: '密碼', logIn: '登入', loggingIn: '正在登入…', logOut: '登出',
  adminOn: '已以管理員登入：私人房間也會列出，並可關閉任何房間',
  chat: {
    say: '說點什麼', send: '送出', history: '訊息', historyNew: n => `訊息，${n} 則新的`,
    empty: '還沒有人說話', you: '你',
  },
  gems: {
    name: '寶石', note: '兩到四人收集寶石、購買卡片、迎來貴客。之後加入的人觀戰。',
    settings: '遊戲設定', players: '玩家人數', target: '獲勝分數', pointsN: n => `${n} 分`,
    gem: { diamond: '鑽石', sapphire: '藍寶石', emerald: '祖母綠', ruby: '紅寶石', onyx: '黑瑪瑙', gold: '黃金' },
    tier: n => `${n} 級`, left: n => `剩 ${n} 張`, patrons: '貴客', bank: '寶石',
    take: '拿取', clear: '清除', buy: '購買', reserve: '保留', reserveTop: '保留牌堆頂的卡',
    pickHint: '選三種不同的寶石，或從四顆以上的一堆拿兩顆同色',
    payWith: what => `支付 ${what}`, pay: '支付', missing: '缺少', missingLabel: what => `缺少 ${what}`, free: '免費', previewHint: '點一張卡，看看需要付多少',
    discardAsk: n => `寶石超過 10 顆，請退回 ${n} 顆`, giveBack: '退回',
    patronAsk: '有多位貴客想來訪，請選一位',
    toAct: name => `輪到 ${name}`, yourTurn: '輪到你了', finalRound: '最後一輪',
    points: n => `${n} 分`, cards: '卡片', reserved: '保留', tokens: '寶石',
    wins: names => `${names} 獲勝`, youWin: '你贏了', playAgain: '再玩一局', waitAgain: '等待房主開始下一局',
    pass: '跳過', stuck: '這回合無法行動', yourReserved: '你保留的卡',
    log: '紀錄', turnN: n => `第 ${n} 輪`, logEmpty: '還沒有人行動', logTook: '拿了', logPassed: '跳過', logGaveBack: '退回',
    logReturned: what => `退回 ${what}`, logPatron: n => `・貴客來訪 +${n}`,
    logBought: (gem, tier, pts) => `買下 ${tier} 級${gem}${pts ? `（${pts} 分）` : ''}`, logFor: '，付', logFree: '，免費',
    logReserved: (gem, tier, pts, deck) => `${deck ? '從牌堆' : ''}保留 ${tier} 級${gem}${pts ? `（${pts} 分）` : ''}`,
    addBot: '電腦', botLevelLabel: name => `${name} 的程度`, botLevel: { easy: '簡單', normal: '普通', hard: '困難' },
    botTag: level => `電腦・${level}`,
    took: name => `${name} 拿了寶石`, bought: name => `${name} 買了一張卡`, reservedLine: name => `${name} 保留了一張卡`,
    passed: name => `${name} 跳過`, visited: name => `貴客來訪 ${name}`, visitedYou: '貴客來訪你',
    cardLabel: (gem, points, cost) => `${gem}卡${points ? `，${points} 分` : ''}，需要 ${cost}`,
    patronLabel: needs => `貴客，3 分，需要卡片 ${needs}`, deckLabel: (tier, n) => `${tier} 級牌堆，剩 ${n} 張`,
    tokenLabel: (gem, n) => `${gem}，剩 ${n} 顆`, boughtLabel: (gem, n) => `已買 ${n} 張${gem}卡，查看`, boughtTitle: gem => `${gem}卡，最新的在前`, rank: n => `第 ${n}`, gameOver: '遊戲結束',
  },
  fly: {
    name: '飛行棋', note: '兩到四人，每人四架飛機繞場一圈飛回終點。擲到六點才能起飛。其他人觀戰。',
    settings: '遊戲設定', players: '玩家人數', colours: ['黃', '藍', '綠', '紅'],
    roll: '擲骰子', rollAgain: '六點，再擲一次', pick: '點一架飛機，看看它會到哪裡', moveIt: '移動', again: '或再點一次這架飛機',
    lostWith: '並與對方同歸於盡',
    preview: { takeOff: '起飛到跑道', steps: n => `前進 ${n} 格`, jump: '同色跳一格', fly: '飛越捷徑',
      home: '到達終點', bounce: '超過終點後退回', captures: n => `打下 ${n} 架飛機`, lost: '但會同歸於盡' }, toAct: name => `輪到 ${name}`, yourTurn: '輪到你了',
    rolled: (name, n) => `${name} 擲出 ${n} 點`, noMove: '沒有飛機可以移動', needSix: '擲到六點才能起飛',
    fuelOne: '加了一罐燃料', fuelTakeOff: '靠燃料起飛', thirdSix: '第三個六，不再加擲',
    fuelLabel: n => `燃料 ${n}/2：沒有飛機在外時，擲兩次一點可起飛一架`,
    knocked: (name, others) => `${name} 把 ${others} 打回機庫`,
    jumped: '跳了一格同色', flew: '飛越了捷徑', landed: '到達終點', bounced: '退回',
    home: n => `${n} / 4 到達`, wins: name => `${name} 獲勝`, youWin: '你贏了',
    playAgain: '再來一局', waitAgain: '等待房主開始下一局',
    dieLabel: n => `骰子 ${n} 點`, boardLabel: '棋盤',
    planeLabel: (colour, n, where) => `${colour}色飛機 ${n + 1}，${where}`,
    where: { hangar: '在機庫', pad: '準備起飛', loop: n => `已走 ${n} 格`, column: n => `終點跑道第 ${n} 格`, home: '已到達' },
    sixes: n => `連續 ${n} 個六：再擲一次，第三個六走完就換人`,
  },
  mj: {
    name: '麻將', note: '四人嘉興麻將：只能自摸，胡清一色、混一色、碰碰胡或清風牌。之後加入的人觀戰。',
    settings: '牌局設定', length: '局數', claimTime: '吃碰槓時限', claimSeconds: n => (n ? `${n} 秒` : '不限時（休閒）'), rounds: { 1: '一圈（東風圈）', 4: '四圈（東南西北）' },
    needFour: '等待四位玩家', playAgain: '再來一場', waitAgain: '等待房主開始下一場',
    winds: ['東', '南', '西', '北'], roundOf: w => `${w}風圈`, handN: n => `第 ${n} 局`, dealer: '莊家',
    roll: '擲骰子', nextHand: '擲骰子開始下一局', rolls: name => `${name} 擲骰子`, youRoll: '輪到你擲骰子，這局你做莊',
    wild: '財神', wallLeft: n => `剩 ${n} 張`, kongOnly: '只能槓，不能吃碰', kongLeft: n => `槓牌剩 ${n} 張`, dice: (a, b) => `骰子 ${a} 和 ${b}`,
    discard: '打出', pickTile: '選一張牌打出', winFan: n => `自摸 · ${n}`, kongOf: k => `槓 ${k}`,
    pung: '碰', kong: '槓', chow: '吃', pass: '過', claimAsk: tile => `要這張${tile}嗎？`,
    toAct: name => `輪到 ${name}`, yourTurn: '輪到你了', claiming: '等待其他人吃碰',
    duelAsk: (a, b) => `${a} 和 ${b} 進入決鬥，番數 ×5。要加入嗎？`, join: '加入', stayOut: '不加入',
    duelOn: names => `決鬥 ×5：${names}`, duelWait: '等待決鬥的回覆', out: '不參加決鬥', auto: '自動',
    points: n => `${n > 0 ? '+' : ''}${n}`,
    fan: { qingfeng: '清風牌', qingyise: '清一色', hunyise: '混一色', pengpeng: '碰碰胡', dragon: '箭刻', seatWind: '門風刻', roundWind: '圈風刻', noWild: '無財神' },
    mult: { duel: '決鬥', gangkai: '杠開', haidi: '海底撈月', diaoche: '大吊車' },
    fanN: n => `${n} 番`, eachPays: n => `每家付 ${n}`, wins: name => `${name} 胡了`, youWin: '你胡了',
    drawn: '流局：牌摸完了', matchOver: '牌局結束', scores: '分數', finalScores: '最後分數',
    pungs: name => `${name} 碰`, chows: name => `${name} 吃`, kongs: name => `${name} 槓`,
    duelStarts: (a, b) => `${a} 和 ${b} 開始決鬥`,
    askHand: '請求看牌', asked: '已請求', seeHandOf: name => `請 ${name} 讓你看牌`,
    wantsHand: name => `${name} 想看你的牌`, allow: '允許', refuse: '不允許',
    showingTo: '你的牌正給這些觀眾看', stopShowing: name => `不再給 ${name} 看牌`,
    you: '你', seatOf: wind => `${wind}家`, claimedFrom: name => `吃碰自 ${name}`, concealedKong: kind => `暗槓 ${kind}`, robAsk: (name, tile) => `${name} 加槓 ${tile}，你可以胡這張`, robFan: n => `搶槓 · ${n}`, robPays: (name, n) => `搶槓：${name} 一人全付 ${n}`, hand: '你的牌', wallLabel: '牌牆',
  },
  server: m => MESSAGES[m] ?? m,
};

// Chess shares almost all of its wording. Its seats are White and Black, and it can end in a draw.
const enWhite = (s: Side) => (s === 'red' ? 'White' : 'Black');
const zhWhite = (s: Side) => (s === 'red' ? '白方' : '黑方');
const enChess: Text = {
  ...en, title: 'Chess', tagline: 'Chess with a friend', redFirst: 'White moves first', board: 'Chess board',
  side: enWhite, sideWins: s => `${enWhite(s)} wins`, nowSide: s => `You are now ${enWhite(s)}`,
  chessPiece: (s, p) => `${enWhite(s)} ${enChessPiece[p]}`,
  // The loser's side, when named, starts the sentence.
  ended: (reason, l) => (reason === 'stalemate' ? 'Stalemate' : en.ended(reason, l).replace(/^Red\b/, 'White')),
};
const zhChess: Text = {
  ...zh, title: '西洋棋', tagline: '與朋友下西洋棋', redFirst: '白方先行', board: '西洋棋棋盤',
  side: zhWhite, sideWins: s => `${zhWhite(s)}勝`, nowSide: s => `你現在是${zhWhite(s)}`,
  chessPiece: (s, p) => `${zhWhite(s)}${zhChessPiece[p]}`,
  ended: (reason, l) => (reason === 'stalemate' ? '逼和' : zh.ended(reason, l).replace(/^紅方/, '白方')),
};

// 五子棋: the first seat plays Black and moves first, the other White.
const enStone = (s: Side) => (s === 'red' ? 'Black' : 'White');
const zhStone = (s: Side) => (s === 'red' ? '黑方' : '白方');
const enGomoku: Text = {
  ...en, title: 'Gomoku', tagline: 'Five in a row with a friend', redFirst: 'Black moves first', board: 'Gomoku board',
  homeNote: 'Two players take turns placing stones. Five in a row wins. Anyone after that watches.',
  side: enStone, sideWins: s => `${enStone(s)} wins`, nowSide: s => `You are now ${enStone(s)}`,
  ended: (reason, l) => (l === 'red' || l === 'black' ? en.ended(reason, 'you').replace(/^You\b/, enStone(l)) : en.ended(reason, l)),
};
const zhGomoku: Text = {
  ...zh, title: '五子棋', tagline: '與朋友下五子棋', redFirst: '黑方先行', board: '五子棋棋盤',
  homeNote: '兩人輪流落子，先連成五子者勝。之後進來的人觀戰。',
  side: zhStone, sideWins: s => `${zhStone(s)}勝`, nowSide: s => `你現在是${zhStone(s)}`,
  ended: (reason, l) => (l === 'red' || l === 'black' ? zh.ended(reason, 'you').replace(/^你/, zhStone(l)) : zh.ended(reason, l)),
};

const KEY = 'xiangqi.lang';
const saved = localStorage.getItem(KEY);
let lang: Lang = saved === 'en' || saved === 'zh' ? saved : navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en';
const listeners = new Set<() => void>();
const markPage = () => { document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en'; };
markPage();

export function toggleLang() {
  lang = lang === 'en' ? 'zh' : 'en';
  localStorage.setItem(KEY, lang);
  markPage();
  listeners.forEach(fn => fn());
}
/** The current wording for a game, for code outside components. */
export const text = (game: GameId = 'xiangqi'): Text => {
  if (game === 'chess') return lang === 'zh' ? zhChess : enChess;
  if (game === 'gomoku') return lang === 'zh' ? zhGomoku : enGomoku;
  return lang === 'zh' ? zh : en;
};

/** Which game the page is about, so shared parts of a room say White or Red as they should. */
export const GameContext = createContext<GameId>('xiangqi');
/** The current wording. Components using it redraw when the language changes. */
export function useText() {
  useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => lang);
  return text(useContext(GameContext));
}
