import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import donorRoutes from "./routes/donor.route.js";
import volunteerRoutes from "./routes/volunteer.route.js";
import organizationRoutes from "./routes/organization.route.js";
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

// Separate account routes
app.use("/donors", donorRoutes);
app.use("/volunteers", volunteerRoutes);
app.use("/organizations", organizationRoutes);

// Donations routes
app.use("/donations", donationsRoutes);

export default app;
