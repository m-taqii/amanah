import { Server } from "socket.io";
import { setIO } from "./io.js";
import authMiddleware from "./middleware/auth.js";
import registerConnection from "./handlers/connection.js";
import registerVolunteer from "./handlers/volunteer.js";

export default function initSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL || "*" },
  });

  io.use(authMiddleware);

  io.on("connection", (socket) => {
    registerConnection(io, socket);
    registerVolunteer(io, socket);
  });

  setIO(io);
  return io;
}
