/** Mit ?rev=… kommt room: null zurück, wenn sich nichts geändert hat. */
export default defineEventHandler((event) =>
  withRooms(event, async (rooms) => {
    const room = await rooms.get(roomCode(event))
    return { room: Number(getQuery(event).rev) === room.rev ? null : room }
  }),
)
