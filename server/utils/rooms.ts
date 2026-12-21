import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { H3Event } from 'h3'
import type { RoomView } from '#shared/rooms'
import { RoomError, RoomService } from './roomService'
import { MemoryRoomStore, SupabaseRoomStore } from './roomStores'

let service: RoomService | undefined
let supabase: SupabaseClient | undefined

function useRooms(event: H3Event): RoomService {
  if (service) return service
  const config = useRuntimeConfig(event)
  const url = config.public.supabaseUrl
  if (config.roomStore !== 'memory' && url && config.supabaseSecretKey) {
    supabase = createClient(url, config.supabaseSecretKey, { auth: { persistSession: false } })
    service = new RoomService(new SupabaseRoomStore(supabase))
  } else if (import.meta.dev || config.roomStore === 'memory') {
    service = new RoomService(new MemoryRoomStore())
  } else {
    throw new RoomError('ONLINE_NOT_CONFIGURED', 503)
  }
  return service
}

/** Weckt die anderen Geräte. Geht das schief, holen sie den Stand per Polling. */
async function notify(room: RoomView) {
  if (!supabase) return
  const channel = supabase.channel(`room:${room.code}`)
  try {
    await channel.httpSend('update', { rev: room.rev }, { timeout: 1500 })
  } catch (error) {
    console.warn('Realtime nicht erreichbar', error)
  } finally {
    void supabase.removeChannel(channel)
  }
}

export const getToken = (event: H3Event) => getHeader(event, 'authorization')?.replace(/^Bearer /, '') ?? ''
export const roomCode = (event: H3Event) => getRouterParam(event, 'code') ?? ''

/** Führt eine Raum-Aktion aus und übersetzt Fehler in HTTP-Antworten. */
export async function withRooms<T>(
  event: H3Event,
  run: (rooms: RoomService) => Promise<T>,
  changed?: (result: T) => RoomView,
): Promise<T> {
  try {
    const result = await run(useRooms(event))
    if (changed) await notify(changed(result))
    return result
  } catch (error) {
    if (error instanceof RoomError) {
      throw createError({ statusCode: error.status, statusMessage: error.code, data: { code: error.code } })
    }
    throw error
  }
}
