let io;

export function setIO(instance) {
  io = instance;
}

export function getIO() {
  if (!io) {
    throw new Error("Socket.IO not initialized");
  }
  return io;
}

export function getIOOrNull() {
  return io || null;
}
