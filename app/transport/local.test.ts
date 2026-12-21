import { expect, it, vi } from 'vitest'
import { createGame, type Category, type GameState } from '#shared/engine'
import { LocalTransport } from './local'

it('meldet Änderungen und behält bei Regelverstößen den Stand', async () => {
  const game = createGame([{ id: 'a', name: 'A', kind: 'human' }])
  const transport = new LocalTransport(game, () => 6)
  const listener = vi.fn()
  const stop = transport.subscribe(listener)
  expect(listener).toHaveBeenLastCalledWith(game)

  await transport.send({ type: 'ROLL', playerId: 'a' })
  expect(listener.mock.lastCall![0].dice).toEqual([6, 6, 6, 6, 6])

  await expect(transport.send({ type: 'ROLL', playerId: 'b' })).rejects.toMatchObject({ code: 'NOT_YOUR_TURN' })
  expect(listener).toHaveBeenCalledTimes(2)

  stop()
  await transport.send({ type: 'ROLL', playerId: 'a' })
  expect(listener).toHaveBeenCalledTimes(2)
})

const withBots = () =>
  createGame([
    { id: 'a', name: 'A', kind: 'human' },
    { id: 'b', name: 'B', kind: 'bot', level: 'hard' },
    { id: 'c', name: 'C', kind: 'bot', level: 'easy' },
  ])

async function humanTurn(transport: LocalTransport, category: Category) {
  await transport.send({ type: 'ROLL', playerId: 'a' })
  await transport.send({ type: 'SCORE', playerId: 'a', category })
}

it('lässt die KI mit Pausen spielen und stoppt beim Schließen', async () => {
  vi.useFakeTimers()
  const transport = new LocalTransport(withBots())
  let state!: GameState
  transport.subscribe((value) => (state = value))
  await humanTurn(transport, 'chance')
  expect(state).toMatchObject({ current: 1, dice: null })
  vi.advanceTimersByTime(900)
  expect(state.rollsUsed).toBe(1)
  vi.advanceTimersByTime(20_000)
  expect(state.current).toBe(0)
  expect(state.players.map((p) => Object.keys(p.card).length)).toEqual([1, 1, 1])

  await humanTurn(transport, 'ones')
  transport.close()
  expect(vi.getTimerCount()).toBe(0)
  vi.useRealTimers()
})

it('überspringt genau einen KI-Zug', async () => {
  const transport = new LocalTransport(withBots())
  let state!: GameState
  transport.subscribe((value) => (state = value))
  await humanTurn(transport, 'chance')
  transport.skipBot()
  expect(state).toMatchObject({ current: 2, dice: null, lastMove: { playerId: 'b' } })
  transport.skipBot()
  expect(state.current).toBe(0)
  transport.skipBot()
  expect(state.current).toBe(0)
  transport.close()
})
