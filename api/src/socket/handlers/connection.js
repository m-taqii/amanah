export default function registerConnection(_io, socket) {
  const { id, role } = socket.user || {};
  if (id && role) {
    socket.join(`user:${role}:${id}`);
  }

  socket.on("disconnect", () => {
    // Socket automatically leaves its joined rooms on disconnect
  });
}
