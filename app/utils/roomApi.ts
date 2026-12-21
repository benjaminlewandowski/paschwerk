import type { Credentials, RoomAction, RoomIntent, RoomView } from '#shared/rooms'

const MESSAGES: Record<string, string> = {
  ROOM_NOT_FOUND: 'Diesen Raum gibt es nicht. Stimmt der Code?',
  ROOM_FULL: 'Der Raum ist voll.',
  GAME_RUNNING: 'Hier läuft schon eine Partie. Warte, bis sie zu Ende ist.',
  NAME_REQUIRED: 'Bitte gib einen Namen ein.',
  ONLINE_NOT_CONFIGURED: 'Online-Räume sind auf diesem Server noch nicht eingerichtet.',
  TOO_EARLY: 'Gib deinem Mitspieler noch einen Moment.',
  TOO_FEW_PLAYERS: 'Ihr braucht mindestens zwei Spieler.',
}

export function errorCode(error: unknown): string {
  return (error as { data?: { data?: { code?: string } } })?.data?.data?.code ?? ''
}

export const errorMessage = (error: unknown) =>
  MESSAGES[errorCode(error)] ?? 'Keine Verbindung zum Server. Versuch es noch einmal.'

type Entry = { room: RoomView; credentials: Credentials }

export const roomApi = {
  create: (name: string) => $fetch<Entry>('/api/rooms', { method: 'POST', body: { name } }),
  join: (code: string, name: string) =>
    $fetch<Entry>(`/api/rooms/${code}/join`, { method: 'POST', body: { name } }),
  get: (code: string, rev?: number) =>
    $fetch<{ room: RoomView | null }>(`/api/rooms/${code}`, { query: { rev }, timeout: 8000 }),
  play: (code: string, token: string, body: RoomIntent) =>
    $fetch<{ room: RoomView }>(`/api/rooms/${code}/play`, { method: 'POST', body, headers: auth(token) }),
  act: (code: string, token: string, body: RoomAction) =>
    $fetch<{ room: RoomView }>(`/api/rooms/${code}/act`, { method: 'POST', body, headers: auth(token) }),
}

const auth = (token: string) => ({ authorization: `Bearer ${token}` })

const storageKey = (code: string) => `paschwerk.room.${code}`

export function loadCredentials(code: string): Credentials | null {
  try {
    return JSON.parse(localStorage.getItem(storageKey(code)) ?? 'null')
  } catch {
    return null
  }
}

export function saveCredentials(code: string, credentials: Credentials | null) {
  try {
    if (credentials) localStorage.setItem(storageKey(code), JSON.stringify(credentials))
    else localStorage.removeItem(storageKey(code))
  } catch {
    // Privater Modus: Der Platz geht dann beim Neuladen verloren.
  }
}

const NAME_KEY = 'paschwerk.name'
export function rememberedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}
export function rememberName(name: string) {
  try {
    localStorage.setItem(NAME_KEY, name)
  } catch {
    // unwichtig
  }
}
