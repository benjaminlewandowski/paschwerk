import type { SupabaseClient } from '@supabase/supabase-js'
import type { RoomStore, StoredRoom } from './roomService'

/** Nur für Entwicklung und Tests: Alles ist nach einem Neustart weg. */
export class MemoryRoomStore implements RoomStore {
  private rooms = new Map<string, StoredRoom>()

  async create(room: StoredRoom) {
    if (this.rooms.has(room.code)) return false
    this.rooms.set(room.code, structuredClone(room))
    return true
  }

  async get(code: string) {
    return structuredClone(this.rooms.get(code) ?? null)
  }

  async update(room: StoredRoom, expectedRev: number) {
    if (this.rooms.get(room.code)?.rev !== expectedRev) return false
    this.rooms.set(room.code, structuredClone(room))
    return true
  }
}

const toRow = ({ code, rev, hostId, members, game, changedAt }: StoredRoom) => ({
  code,
  rev,
  host_id: hostId,
  members,
  game,
  updated_at: new Date(changedAt).toISOString(),
})

export class SupabaseRoomStore implements RoomStore {
  constructor(private db: SupabaseClient) {}

  async create(room: StoredRoom) {
    const { error } = await this.db.from('rooms').insert(toRow(room))
    if (error?.code === '23505') return false // Code schon vergeben
    if (error) throw error
    return true
  }

  async get(code: string) {
    const { data, error } = await this.db
      .from('rooms')
      .select('code, rev, host_id, members, game, updated_at')
      .eq('code', code)
      .maybeSingle()
    if (error) throw error
    if (!data) return null
    return {
      code: data.code,
      rev: data.rev,
      hostId: data.host_id,
      members: data.members,
      game: data.game,
      changedAt: Date.parse(data.updated_at),
    } as StoredRoom
  }

  async update(room: StoredRoom, expectedRev: number) {
    const { data, error } = await this.db
      .from('rooms')
      .update(toRow(room))
      .eq('code', room.code)
      .eq('rev', expectedRev)
      .select('code')
    if (error) throw error
    return data.length === 1
  }
}
