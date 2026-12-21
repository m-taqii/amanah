import jwt from "jsonwebtoken";

export default function authMiddleware(socket, next) {
  const token = socket.handshake.auth?.token;
  if (!token) {
    return next(new Error("No token"));
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    socket.user = { id: payload.id, role: payload.role };
    return next();
  } catch {
    return next(new Error("Invalid token"));
  }
}
