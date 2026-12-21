export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  return withRooms(event, async (rooms) => ({ room: await rooms.play(roomCode(event), getToken(event), body) }), (r) => r.room)
})
