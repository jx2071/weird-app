import { createContext, useContext, useSyncExternalStore } from 'react';
import { MESSAGES, MAX_SECONDS, MIN_SECONDS, type ChessType, type EndReason, type GameId, type Message, type PieceType, type Side, type SeatAction, type HandCategory } from '@xiangqi/shared';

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
  side: enSide, spectator: 'Spectator', movePerson: (name: string) => `Move ${name}`, host: 'Host', disconnected: 'Disconnected', you: ' (you)', comma: ', ',
  rules: 'Room rules', start: 'Start game', needTwo: 'Waiting for two players', waitHost: 'Waiting for the host to start',
  undoRule: 'Allow undo', undoNote: 'Your opponent must agree each time', watchRule: 'Allow spectators', watchNote: 'Others can watch with the room code',
  watchSeat: 'Take a seat before turning this off', watchKick: (n: number) => `Turning this off removes ${n} ${n === 1 ? 'spectator' : 'spectators'}`,
  timerRule: 'Turn timer', timerNote: 'Run out of time and you lose', perTurn: 'Time per turn', custom: 'Custom', secondsRange: `Seconds (${MIN_SECONDS} to ${MAX_SECONDS})`,
  undo: 'Undo', undoAsked: 'Undo asked', spectators: 'Spectators', allowed: 'Allowed', notAllowed: 'Not allowed', off: 'Off',
  seconds: (s: number) => (s % 60 ? `${s} sec` : `${s / 60} min`), eachTurn: (time: string) => `${time} per turn`,
  win: 'You win', lose: 'You lose', draw: 'Draw', sideWins: (s: Side) => `${enSide(s)} wins`, yourTurn: 'Your turn', thinking: (name: string) => `${name} is thinking`,
  ended: (reason: EndReason, l: Loser): string => ({
    checkmate: 'Checkmate', stalemate: `${enLoser(l)} had no legal moves`, resign: `${enLoser(l)} resigned`, timeout: `${enLoser(l)} ran out of time`, left: `${enLoser(l)} left the game`, ...enDraws,
  })[reason],
  watching: 'You are watching', watchers: (names: string) => `Watching: ${names}`, watchTitle: 'Watching',
  asksUndo: ' asks to take back their last move.', allow: 'Allow', decline: 'Decline',
  wantsAgain: (name: string) => `${name} wants to play again.`, playAgain: 'Play again', waitOpponent: 'Waiting for opponent',
  resign: 'Resign', resignTitle: 'Resign this game?', resignNote: 'Your opponent wins.', resignYes: 'Resign', toMove: 'To move',
  hints: 'Piece hints', sound: 'Sound', viewBoard: 'View board', check: 'Check', captured: (n: number) => `Captured ${n}`,
  nowSide: (s: Side) => `You are now ${enSide(s)}`, nowWatching: 'You are now watching', nowHost: 'You are now the host',
  joined: (n: string) => `${n} joined`, dropped: (n: string) => `${n} lost connection`, back: (n: string) => `${n} is back`, left: (n: string) => `${n} left`,
  undoAllowed: 'Undo allowed, move taken back', undoDeclined: 'Undo declined',
  board: 'Chinese chess board', piece: (s: Side, p: PieceType) => `${enSide(s)} ${enPiece[p]}`, emptyPoint: 'empty point',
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
  betN: (n: number) => `Bet ${n.toLocaleString('en')}`, raiseToN: (n: number) => `Raise to ${n.toLocaleString('en')}`, amount: 'Amount', minBet: 'Min', halfPot: '½ pot', potSize: 'Pot',
  seatAction: { sb: 'Small blind', bb: 'Big blind', straddle: 'Straddle', fold: 'Fold', check: 'Check', call: 'Call', bet: 'Bet', raise: 'Raise', allIn: 'All in' } as Record<SeatAction, string>,
  handName: { high: 'High card', pair: 'Pair', twoPair: 'Two pair', trips: 'Three of a kind', straight: 'Straight', flush: 'Flush', fullHouse: 'Full house', quads: 'Four of a kind', straightFlush: 'Straight flush' } as Record<HandCategory, string>,
  yourCards: 'Your cards', yourHand: (name: string) => `You have ${name.toLowerCase()}`,
  runsAsk: 'You are ahead. How many times should the rest of the board be dealt?', runsN: (n: number) => (n === 1 ? 'Once' : n === 2 ? 'Twice' : `${n} times`),
  choosingRuns: (name: string) => `${name} is choosing how many times to deal the rest`, runN: (n: number) => `Run ${n}`,
  wonWith: (name: string, n: number, hand: string | null) => `${name} wins ${n.toLocaleString('en')}${hand ? ` with ${hand.toLowerCase()}` : ''}`,
  straddleMe: (n: number) => `You straddle ${n.toLocaleString('en')} when you are next after the big blind`, straddleOn: 'Straddle', straddleOff: 'Cancel straddle', rebuyN: (n: number) => `Buy back in +${n.toLocaleString('en')}`,
  away: 'Away', broke: 'No chips', dealer: 'Dealer', chipsLeft: (n: number) => `${n.toLocaleString('en')} chips`,
  nextHandIn: (n: number) => `Next hand in ${n}`, standAfter: 'You stand up when this hand ends', cancelStand: 'Stay seated',
  turnedOn: 'On', casualRule: 'Casual game', casualNote: 'No clock on turns. Each hand is dealt once the small and big blind are in',
  postSmall: (n: number) => `Post small blind ${n.toLocaleString('en')}`, postBig: (n: number) => `Post big blind ${n.toLocaleString('en')}`,
  blindPosted: 'Blind in, waiting for the other', waitBlinds: (names: string) => `Waiting for ${names} to post the blinds`, and: ' and ',
  scoreboard: 'Scoreboard', scorePlayer: 'Player', scoreChips: 'Chips', scoreBought: 'Bought in', scoreNet: 'Up or down', scoreLeft: 'Left',
  toActLine: (who: string) => `${who} to act`,
  seatName: (seat: number, name: string) => `Seat ${seat} ${name}`, winsPot: (who: string, n: number) => `${who} wins ${n.toLocaleString('en')}`,
  splitJoin: ' and ', splitPot: (who: string, n: number) => `${who} split ${n.toLocaleString('en')}`,
  lastHand: 'Last hand', lastHandN: (n: number) => `Hand ${n}`, notShown: 'Not shown', wonN: (n: number) => `Won ${n.toLocaleString('en')}`,
  point: (what: string, at: string) => `${what}, ${at}`, capture: ', capture', moveHere: ', move here',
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
  side: zhSide, spectator: '觀戰', movePerson: name => `調整 ${name} 的座位`, host: '房主', disconnected: '已斷線', you: '（你）', comma: '，',
  rules: '房間規則', start: '開始對局', needTwo: '等待兩位棋手', waitHost: '等待房主開始',
  undoRule: '允許悔棋', undoNote: '每次都須對手同意', watchRule: '允許觀戰', watchNote: '其他人可用房間號碼觀戰',
  watchSeat: '請先入座再關閉', watchKick: n => `關閉後將移除 ${n} 位觀戰者`,
  timerRule: '每步限時', timerNote: '超時判負', perTurn: '每步時間', custom: '自訂', secondsRange: `秒數（${MIN_SECONDS} 至 ${MAX_SECONDS}）`,
  undo: '悔棋', undoAsked: '已請求悔棋', spectators: '觀戰', allowed: '允許', notAllowed: '不允許', off: '關閉',
  seconds: s => (s % 60 ? `${s} 秒` : `${s / 60} 分鐘`), eachTurn: time => `每步 ${time}`,
  win: '你贏了', lose: '你輸了', draw: '和棋', sideWins: s => `${zhSide(s)}勝`, yourTurn: '輪到你了', thinking: name => `${name} 正在思考`,
  ended: (reason, l) => ({
    checkmate: '將死', stalemate: `${zhLoser(l)}無子可動，困斃`, resign: `${zhLoser(l)}投降`, timeout: `${zhLoser(l)}超時`, left: `${zhLoser(l)}離開了對局`, ...zhDraws,
  })[reason],
  watching: '你正在觀戰', watchers: names => `觀戰：${names}`, watchTitle: '觀戰',
  asksUndo: ' 請求悔棋，收回上一步。', allow: '同意', decline: '拒絕',
  wantsAgain: name => `${name} 想再來一局。`, playAgain: '再來一局', waitOpponent: '等待對手',
  resign: '投降', resignTitle: '確定投降？', resignNote: '本局由對手獲勝。', resignYes: '投降', toMove: '走棋',
  hints: '棋子圖示', sound: '音效', viewBoard: '查看棋盤', check: '將軍', captured: n => `已吃 ${n} 子`,
  nowSide: s => `你現在是${zhSide(s)}`, nowWatching: '你現在是觀戰者', nowHost: '你現在是房主',
  joined: n => `${n} 加入了`, dropped: n => `${n} 斷線了`, back: n => `${n} 回來了`, left: n => `${n} 離開了`,
  undoAllowed: '同意悔棋，已收回一步', undoDeclined: '悔棋被拒絕',
  board: '象棋棋盤', piece: (s, p) => `${zhSide(s)}${zhPiece[s][p]}`, emptyPoint: '空點',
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
  betN: n => `下注 ${n.toLocaleString('en')}`, raiseToN: n => `加注到 ${n.toLocaleString('en')}`, amount: '金額', minBet: '最小', halfPot: '半池', potSize: '底池',
  seatAction: { sb: '小盲', bb: '大盲', straddle: 'Straddle', fold: '棄牌', check: '過牌', call: '跟注', bet: '下注', raise: '加注', allIn: '全下' },
  handName: { high: '高牌', pair: '一對', twoPair: '兩對', trips: '三條', straight: '順子', flush: '同花', fullHouse: '葫蘆', quads: '四條', straightFlush: '同花順' },
  yourCards: '你的手牌', yourHand: name => `你的牌：${name}`,
  runsAsk: '你目前領先，剩下的牌要發幾次？', runsN: n => `${n} 次`,
  choosingRuns: name => `${name} 正在決定剩下的牌發幾次`, runN: n => `第 ${n} 次`,
  wonWith: (name, n, hand) => `${name} 贏得 ${n.toLocaleString('en')}${hand ? `（${hand}）` : ''}`,
  straddleMe: n => `輪到大盲下家時會 Straddle ${n.toLocaleString('en')}`, straddleOn: 'Straddle', straddleOff: '取消 Straddle', rebuyN: n => `補充籌碼 +${n.toLocaleString('en')}`,
  away: '暫離', broke: '沒有籌碼', dealer: '莊家', chipsLeft: n => `${n.toLocaleString('en')} 籌碼`,
  nextHandIn: n => `下一手 ${n}`, standAfter: '這手結束後起身', cancelStand: '取消起身',
  turnedOn: '開啟', casualRule: '休閒模式', casualNote: '行動不限時，每手等小盲和大盲下注後才發牌',
  postSmall: n => `下小盲 ${n.toLocaleString('en')}`, postBig: n => `下大盲 ${n.toLocaleString('en')}`,
  blindPosted: '已下盲注，等待另一位', waitBlinds: names => `等待 ${names} 下盲注`, and: '和',
  scoreboard: '記分板', scorePlayer: '玩家', scoreChips: '籌碼', scoreBought: '買入', scoreNet: '盈虧', scoreLeft: '已離開',
  toActLine: who => `輪到 ${who} 行動`,
  seatName: (seat, name) => `${seat} 號位 ${name}`, winsPot: (who, n) => `${who} 贏得底池 ${n.toLocaleString('en')}`,
  splitJoin: ' 和 ', splitPot: (who, n) => `${who} 平分底池 ${n.toLocaleString('en')}`,
  lastHand: '上一手', lastHandN: n => `第 ${n} 手`, notShown: '未亮牌', wonN: n => `贏得 ${n.toLocaleString('en')}`,
  point: (what, at) => `${what}，${at}`, capture: '，可吃', moveHere: '，可走',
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
export const text = (game: GameId = 'xiangqi'): Text => (game === 'chess' ? (lang === 'zh' ? zhChess : enChess) : lang === 'zh' ? zh : en);

/** Which game the page is about, so shared parts of a room say White or Red as they should. */
export const GameContext = createContext<GameId>('xiangqi');
/** The current wording. Components using it redraw when the language changes. */
export function useText() {
  useSyncExternalStore(fn => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => lang);
  return text(useContext(GameContext));
}
