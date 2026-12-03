import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import userRoutes from "./routes/user.route.js";
import donationsRoutes from "./routes/donations.route.js";

dotenv.config();

const app = express();

app.use(cors());
app.use((req, res, next) => {
  req.url = req.url.replace(/\/{2,}/g, "/");
  next();
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// User routes
app.use("/user", userRoutes);

// Donations routes
app.use("/donations", donationsRoutes);

export default app;