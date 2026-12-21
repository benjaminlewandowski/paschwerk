export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  return withRooms(event, (rooms) => rooms.join(roomCode(event), body?.name), (result) => result.room)
})
