import app from "./src/app.js";
import dotenv from "dotenv";
import { createServer } from "http";
import initSocket from "./src/socket/index.js";
dotenv.config();

const PORT = process.env.PORT || 5000;

const httpServer = createServer(app);

initSocket(httpServer);

httpServer.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});