import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import {
  BOT_LEVELS,
  botStep,
  createGame,
  cryptoRng,
  currentPlayer,
  isBotTurn,
  MAX_PLAYERS,
  reduce,
  resolveIntent,
  RuleError,
  setBot,
  type BotLevel,
  type Category,
  type GameState,
  type Intent,
  type Rng,
} from '#shared/engine'
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  freeBotName,
  isRoomCode,
  NAME_MAX,
  normalizeCode,
  STALLED_MS,
  type Credentials,
  type RoomView,
} from '#shared/rooms'

export interface StoredMember {
  id: string
  name: string
  /** Fehlt bei KI-Plätzen. */
  tokenHash?: string
  bot?: BotLevel
}

export interface StoredRoom {
  code: string
  rev: number
  hostId: string
  members: StoredMember[]
  game: GameState | null
  /** Zeitpunkt der letzten Änderung in Millisekunden. */
  changedAt: number
}

export interface RoomStore {
  /** false, wenn der Code schon vergeben ist. */
  create(room: StoredRoom): Promise<boolean>
  get(code: string): Promise<StoredRoom | null>
  /** Speichert nur, wenn der Raum noch auf expectedRev steht. */
  update(room: StoredRoom, expectedRev: number): Promise<boolean>
}

export class RoomError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
  ) {
    super(code)
  }
}

const hash = (token: string) => createHash('sha256').update(token).digest('hex')

function newMember(rawName: unknown): { member: StoredMember; credentials: Credentials } {
  const name = typeof rawName === 'string' ? rawName.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : ''
  if (!name) throw new RoomError('NAME_REQUIRED', 400)
  const token = randomBytes(24).toString('base64url')
  const id = randomUUID()
  return { member: { id, name, tokenHash: hash(token) }, credentials: { playerId: id, token } }
}

function toView({ code, rev, hostId, members, game }: StoredRoom): RoomView {
  return { code, rev, hostId, members: members.map(({ id, name, bot }) => ({ id, name, ...(bot && { bot }) })), game }
}

function authenticate(room: StoredRoom, token: string): StoredMember {
  const given = Buffer.from(hash(token))
  const member = room.members.find((m) => m.tokenHash && timingSafeEqual(Buffer.from(m.tokenHash), given))
  if (!member) throw new RoomError('NOT_A_MEMBER', 403)
  return member
}

function parseIntent(body: unknown, playerId: string): { intent: Intent | 'BOT'; version: number } {
  const { type, index, category, version } = (body ?? {}) as Record<string, unknown>
  if (typeof version === 'number') {
    if (type === 'BOT') return { intent: type, version }
    if (type === 'ROLL') return { intent: { type, playerId }, version }
    if (type === 'TOGGLE_HOLD' && typeof index === 'number') return { intent: { type, playerId, index }, version }
    // Ob es das Feld gibt, prüft reduce().
    if (type === 'SCORE' && typeof category === 'string') {
      return { intent: { type, playerId, category: category as Category }, version }
    }
  }
  throw new RoomError('BAD_REQUEST', 400)
}

export class RoomService {
  constructor(
    private store: RoomStore,
    private rng: Rng = cryptoRng,
    private now: () => number = Date.now,
  ) {}

  async create(name: unknown): Promise<{ room: RoomView; credentials: Credentials }> {
    const { member, credentials } = newMember(name)
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
      const room: StoredRoom = { code, rev: 1, hostId: member.id, members: [member], game: null, changedAt: this.now() }
      if (await this.store.create(room)) return { room: toView(room), credentials }
    }
    throw new RoomError('BUSY', 503)
  }

  async get(code: string): Promise<RoomView> {
    return toView(await this.load(code))
  }

  async join(code: string, name: unknown): Promise<{ room: RoomView; credentials: Credentials }> {
    const { member, credentials } = newMember(name)
    const room = await this.change(code, (current) => {
      if (current.game?.status === 'playing') throw new RoomError('GAME_RUNNING', 409)
      if (current.members.length >= MAX_PLAYERS) throw new RoomError('ROOM_FULL', 409)
      return {
        ...current,
        hostId: current.hostId || member.id,
        members: [...current.members, member],
      }
    })
    return { room, credentials }
  }

  async play(code: string, token: string, body: unknown): Promise<RoomView> {
    return this.change(code, (room) => {
      const me = authenticate(room, token)
      const { intent, version } = parseIntent(body, me.id)
      if (!room.game) throw new RoomError('NO_GAME', 409)
      if (room.game.version !== version) throw new RoomError('STALE', 409)
      // Vercel kennt keine Timer. Deshalb gibt ein Gerät den Takt vor, den Zug wählt der Server.
      if (intent === 'BOT' && !isBotTurn(room.game)) throw new RoomError('NOT_A_BOT', 409)
      if (intent !== 'BOT' && room.game.players.find((p) => p.id === me.id)?.kind === 'bot') {
        throw new RoomError('BOT_PLAYS', 409)
      }
      const intents = intent === 'BOT' ? botStep(room.game) : [intent]
      const game = intents.reduce((state, next) => reduce(state, resolveIntent(state, next, this.rng)), room.game)
      return { ...room, game }
    })
  }

  async act(code: string, token: string, body: unknown): Promise<RoomView> {
    const { type, memberId, level } = (body ?? {}) as Record<string, unknown>
    return this.change(code, (room) => {
      const me = authenticate(room, token)
      const isHost = me.id === room.hostId
      const running = room.game?.status === 'playing'

      if (type === 'remove') {
        if (!isHost && memberId !== me.id) throw new RoomError('HOST_ONLY', 403)
        if (running) throw new RoomError('GAME_RUNNING', 409)
        const members = room.members.filter((m) => m.id !== memberId)
        const hostId = members.some((m) => m.id === room.hostId) ? room.hostId : (members.find((m) => !m.bot)?.id ?? '')
        // Ein Endstand bleibt für die anderen sichtbar.
        return { ...room, members, hostId }
      }

      if (type === 'resume' || type === 'substitute') {
        const id = type === 'resume' ? me.id : memberId
        const player = room.game?.players.find((p) => p.id === id)
        if (!room.game || !running || !player || room.members.some((m) => m.id === id && m.bot)) {
          throw new RoomError('BAD_REQUEST', 400)
        }
        if (type === 'resume') return { ...room, game: setBot(room.game, player.id, null) }
        const stalled = currentPlayer(room.game).id === id && this.now() - room.changedAt >= STALLED_MS
        if (!isHost && id !== me.id && !stalled) throw new RoomError('TOO_EARLY', 409)
        return { ...room, game: setBot(room.game, player.id, 'medium') }
      }

      if (type !== 'start' && type !== 'abort' && type !== 'addBot') throw new RoomError('BAD_REQUEST', 400)
      if (!isHost) throw new RoomError('HOST_ONLY', 403)
      if (type === 'abort') return { ...room, game: null }
      if (running) throw new RoomError('GAME_RUNNING', 409)
      if (type === 'addBot') {
        if (!BOT_LEVELS.includes(level as BotLevel)) throw new RoomError('BAD_REQUEST', 400)
        if (room.members.length >= MAX_PLAYERS) throw new RoomError('ROOM_FULL', 409)
        const bot = { id: randomUUID(), name: freeBotName(room.members.map((m) => m.name)), bot: level as BotLevel }
        return { ...room, members: [...room.members, bot] }
      }
      if (room.members.length < 2) throw new RoomError('TOO_FEW_PLAYERS', 409)
      // Wer in der letzten Partie vertreten wurde, wird es weiter, bis er zurückkommt.
      const setup = room.members.map(({ id, name, bot }) => {
        const level = bot ?? room.game?.players.find((p) => p.id === id && p.kind === 'bot')?.level
        return level ? { id, name, kind: 'bot' as const, level } : { id, name, kind: 'human' as const }
      })
      return { ...room, game: createGame(setup) }
    })
  }

  private async load(rawCode: string): Promise<StoredRoom> {
    const code = normalizeCode(rawCode)
    const room = isRoomCode(code) ? await this.store.get(code) : null
    if (!room) throw new RoomError('ROOM_NOT_FOUND', 404)
    return room
  }

  /** Lesen, ändern, speichern. Kam jemand dazwischen, noch einmal auf dem neuen Stand. */
  private async change(code: string, fn: (room: StoredRoom) => StoredRoom): Promise<RoomView> {
    for (let attempt = 0; attempt < 8; attempt++) {
      const room = await this.load(code)
      let next: StoredRoom
      try {
        next = { ...fn(room), rev: room.rev + 1, changedAt: this.now() }
      } catch (error) {
        if (error instanceof RuleError) throw new RoomError(error.code, 409)
        throw error
      }
      if (await this.store.update(next, room.rev)) return toView(next)
    }
    throw new RoomError('BUSY', 503)
  }
}
