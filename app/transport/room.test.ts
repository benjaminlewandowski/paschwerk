import { expect, it, vi } from 'vitest'
import { createGame, reduce, type Dice, type GameState } from '#shared/engine'
import type { RoomIntent, RoomView } from '#shared/rooms'
import { RoomTransport } from './room'

const dice: Dice = [1, 2, 3, 4, 5]
const start = reduce(createGame([{ id: 'a', name: 'A', kind: 'human' }]), { type: 'ROLL', playerId: 'a', values: dice })
const view = (rev: number, game: GameState): RoomView => ({ code: 'ABCDEF', rev, hostId: 'a', members: [], game })

function setup() {
  let server = view(1, start)
  const api = {
    fetch: vi.fn(async () => server),
    play: vi.fn(async ({ version, ...move }: RoomIntent) => {
      if (version !== server.game!.version) throw new Error('STALE')
      if (move.type === 'BOT') throw new Error('NOT_A_BOT')
      const action = move.type === 'ROLL' ? { ...move, playerId: 'a', values: server.game!.dice! } : { ...move, playerId: 'a' }
      server = view(server.rev + 1, reduce(server.game!, action))
      return server
    }),
  }
  const seen: GameState[] = []
  const transport = new RoomTransport(api, () => {})
  transport.apply(server)
  transport.subscribe((state) => seen.push(state))
  return { api, transport, seen, server: () => server }
}

it('zeigt gehaltene Würfel sofort und schickt schnelle Tipps der Reihe nach', async () => {
  const { api, transport, seen, server } = setup()
  const sends = [0, 2, 4].map((index) => transport.send({ type: 'TOGGLE_HOLD', playerId: 'a', index }))
  expect(seen.at(-1)!.held).toEqual([true, false, true, false, true])
  sends.push(transport.send({ type: 'ROLL', playerId: 'a' }))
  await Promise.all(sends)
  expect(api.play.mock.calls.map(([m]) => m.version)).toEqual([1, 2, 3, 4])
  expect(seen.at(-1)).toEqual(server().game)
  expect(seen.at(-1)!.rollsUsed).toBe(2)
})

it('würfelt bei doppeltem Tippen nur einmal', async () => {
  const { api, transport } = setup()
  const roll = () => transport.send({ type: 'ROLL', playerId: 'a' })
  await Promise.all([roll(), roll()])
  expect(api.play).toHaveBeenCalledTimes(1)
})

it('kehrt nach einem Fehler zum Stand des Servers zurück', async () => {
  const { api, transport, seen, server } = setup()
  api.play.mockRejectedValueOnce(new Error('offline'))
  await expect(transport.send({ type: 'TOGGLE_HOLD', playerId: 'a', index: 0 })).rejects.toThrow('offline')
  expect(seen.at(-1)).toEqual(server().game)
  await transport.send({ type: 'ROLL', playerId: 'a' })
  expect(seen.at(-1)!.rollsUsed).toBe(2)
})

it('ignoriert ältere Stände', () => {
  const { transport, seen } = setup()
  transport.apply(view(5, start))
  const count = seen.length
  transport.apply(view(4, start))
  expect(seen).toHaveLength(count)
})
