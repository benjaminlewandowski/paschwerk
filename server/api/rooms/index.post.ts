export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  return withRooms(event, (rooms) => rooms.create(body?.name))
})
