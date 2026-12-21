import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, type Die } from '#shared/engine'
import type { RoomView } from '#shared/rooms'
import { RoomService, type RoomStore } from './roomService'
import { MemoryRoomStore, SupabaseRoomStore } from './roomStores'

// Mit TEST_SUPABASE_URL und TEST_SUPABASE_KEY laufen dieselben Tests gegen eine echte Datenbank.
const { TEST_SUPABASE_URL: url, TEST_SUPABASE_KEY: key } = process.env
const stores: [string, () => RoomStore][] = [['memory', () => new MemoryRoomStore()]]
if (url && key) stores.push(['supabase', () => new SupabaseRoomStore(createClient(url, key))])

describe.each(stores)('Räume (%s)', (_, makeStore) => {
  let clock = 0
  async function setup(faces: Die[] = [6]) {
    let i = 0
    clock = Date.now()
    const rooms = new RoomService(makeStore(), () => faces[i++ % faces.length]!, () => clock)
    const host = await rooms.create('  Mia  ')
    const code = host.room.code
    const guest = await rooms.join(code.toLowerCase(), 'Tom')
    return { rooms, code, host: host.credentials, guest: guest.credentials, room: guest.room }
  }
  const fails = (promise: Promise<unknown>, code: string) => expect(promise).rejects.toMatchObject({ code })

  it('lässt beitreten und verrät keine Tokens', async () => {
    const { rooms, code, room, host } = await setup()
    expect(room.members.map((m) => m.name)).toEqual(['Mia', 'Tom'])
    expect(room.hostId).toBe(host.playerId)
    const json = JSON.stringify(await rooms.get(code))
    expect(json).not.toContain('token')
    expect(json).not.toContain(host.token)
  })

  it('würfelt auf dem Server und lehnt fremde oder doppelte Züge ab', async () => {
    const { rooms, code, host, guest } = await setup([1, 2, 3, 4, 5])
    await fails(rooms.play(code, host.token, { type: 'ROLL', version: 0 }), 'NO_GAME')
    await rooms.act(code, host.token, { type: 'start' })

    await fails(rooms.play(code, guest.token, { type: 'ROLL', version: 0 }), 'NOT_YOUR_TURN')
    await fails(rooms.play(code, 'falsch', { type: 'ROLL', version: 0 }), 'NOT_A_MEMBER')
    await fails(rooms.play(code, '', { type: 'ROLL', version: 0 }), 'NOT_A_MEMBER')

    // Mitgeschickte Würfelwerte werden ignoriert.
    const rolled = await rooms.play(code, host.token, { type: 'ROLL', version: 0, values: [6, 6, 6, 6, 6] })
    expect(rolled.game!.dice).toEqual([1, 2, 3, 4, 5])
    await fails(rooms.play(code, host.token, { type: 'ROLL', version: 0 }), 'STALE')
    await fails(rooms.play(code, host.token, { type: 'SCORE', version: 1, category: '__proto__' }), 'INVALID_CATEGORY')
    await fails(rooms.play(code, host.token, { type: 'HACK', version: 1 }), 'BAD_REQUEST')
  })

  it('lässt bei gleichzeitigen Würfen genau einen durch', async () => {
    const { rooms, code, host } = await setup()
    await rooms.act(code, host.token, { type: 'start' })
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => rooms.play(code, host.token, { type: 'ROLL', version: 0 })),
    )
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect((await rooms.get(code)).game!.rollsUsed).toBe(1)
  })

  it('verliert keine gleichzeitigen Beitritte und hält das Limit ein', async () => {
    const { rooms, code } = await setup()
    await Promise.all(['a', 'b', 'c', 'd'].map((name) => rooms.join(code, name)))
    expect((await rooms.get(code)).members).toHaveLength(6)
    await rooms.join(code, 'e')
    await rooms.join(code, 'f')
    await fails(rooms.join(code, 'g'), 'ROOM_FULL')
  })

  it('erlaubt Starten, Abbrechen und Entfernen nur dem Gastgeber', async () => {
    const { rooms, code, host, guest } = await setup()
    await fails(rooms.act(code, guest.token, { type: 'start' }), 'HOST_ONLY')
    await fails(rooms.act(code, guest.token, { type: 'remove', memberId: host.playerId }), 'HOST_ONLY')
    await rooms.act(code, host.token, { type: 'start' })
    await fails(rooms.act(code, guest.token, { type: 'abort' }), 'HOST_ONLY')
    await fails(rooms.act(code, guest.token, { type: 'remove', memberId: guest.playerId }), 'GAME_RUNNING')
    await fails(rooms.join(code, 'Spät'), 'GAME_RUNNING')
    expect((await rooms.act(code, host.token, { type: 'abort' })).game).toBeNull()
    const left = await rooms.act(code, host.token, { type: 'remove', memberId: host.playerId })
    expect(left.hostId).toBe(guest.playerId)
    await fails(rooms.act(code, guest.token, { type: 'start' }), 'TOO_FEW_PLAYERS')
  })

  it('spielt eine ganze Partie und erlaubt eine Revanche', async () => {
    const { rooms, code, host, guest } = await setup([2, 5, 1])
    let room: RoomView = await rooms.act(code, host.token, { type: 'start' })
    for (const category of CATEGORIES) {
      for (const { token } of [host, guest]) {
        room = await rooms.play(code, token, { type: 'ROLL', version: room.game!.version })
        room = await rooms.play(code, token, { type: 'SCORE', category, version: room.game!.version })
      }
    }
    expect(room.game!.status).toBe('finished')
    room = await rooms.act(code, host.token, { type: 'start' })
    expect(room.game).toMatchObject({ status: 'playing', version: 0 })
  })

  it('meldet unbekannte Räume und leere Namen', async () => {
    const { rooms, code } = await setup()
    await fails(rooms.get('ZZZZZZ'), 'ROOM_NOT_FOUND')
    await fails(rooms.get('../x'), 'ROOM_NOT_FOUND')
    await fails(rooms.join(code, '   '), 'NAME_REQUIRED')
  })

  it('füllt mit KI auf und spielt deren Züge auf dem Server', async () => {
    const { rooms, code, host, guest } = await setup([3, 3, 3, 1, 6, 2])
    await fails(rooms.act(code, guest.token, { type: 'addBot', level: 'hard' }), 'HOST_ONLY')
    await fails(rooms.act(code, host.token, { type: 'addBot', level: 'gott' }), 'BAD_REQUEST')
    await rooms.act(code, host.token, { type: 'remove', memberId: guest.playerId })
    let room = await rooms.act(code, host.token, { type: 'addBot', level: 'hard' })
    expect(room.members[1]).toMatchObject({ name: 'Amboss', bot: 'hard' })

    room = await rooms.act(code, host.token, { type: 'start' })
    await fails(rooms.play(code, host.token, { type: 'BOT', version: 0 }), 'NOT_A_BOT')
    room = await rooms.play(code, host.token, { type: 'ROLL', version: 0 })
    room = await rooms.play(code, host.token, { type: 'SCORE', category: 'chance', version: 1 })
    await fails(rooms.play(code, 'fremd', { type: 'BOT', version: 2 }), 'NOT_A_MEMBER')
    while (room.game!.current === 1) room = await rooms.play(code, host.token, { type: 'BOT', version: room.game!.version })
    expect(Object.keys(room.game!.players[1]!.card)).toHaveLength(1)
  })

  it('macht nie eine KI zum Gastgeber', async () => {
    const { rooms, code, host, guest } = await setup()
    await rooms.act(code, host.token, { type: 'addBot', level: 'easy' })
    await rooms.act(code, host.token, { type: 'remove', memberId: guest.playerId })
    expect((await rooms.act(code, host.token, { type: 'remove', memberId: host.playerId })).hostId).toBe('')
    const joined = await rooms.join(code, 'Neu')
    expect(joined.room.hostId).toBe(joined.credentials.playerId)
  })

  it('vertritt Abwesende und gibt den Platz zurück', async () => {
    const { rooms, code, host, guest } = await setup()
    await rooms.act(code, host.token, { type: 'start' })
    // Der Gast darf den wartenden Gastgeber erst nach einer Minute vertreten lassen.
    const replaceHost = { type: 'substitute', memberId: host.playerId }
    await fails(rooms.act(code, guest.token, replaceHost), 'TOO_EARLY')
    clock += 60_000
    let room = await rooms.act(code, guest.token, replaceHost)
    expect(room.game!.players[0]).toMatchObject({ kind: 'bot', level: 'medium' })
    await fails(rooms.play(code, host.token, { type: 'ROLL', version: 0 }), 'BOT_PLAYS')
    room = await rooms.play(code, guest.token, { type: 'BOT', version: 0 })
    expect(room.game!.rollsUsed).toBe(1)

    room = await rooms.act(code, host.token, { type: 'resume' })
    expect(room.game!.players[0]!.kind).toBe('human')
    // Der Gastgeber darf sofort, jeder auch sich selbst.
    await rooms.act(code, host.token, { type: 'substitute', memberId: guest.playerId })
    await rooms.act(code, guest.token, { type: 'resume' })
    room = await rooms.act(code, guest.token, { type: 'substitute', memberId: guest.playerId })
    expect(room.game!.players[1]!.kind).toBe('bot')
    // Platzwechsel lassen einen gleichzeitigen Zug des anderen gültig.
    room = await rooms.play(code, host.token, { type: 'ROLL', version: 1 })
    expect(room.game!.rollsUsed).toBe(2)
  })
})
