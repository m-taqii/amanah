import { Router } from "express";
import {
  getDonorMe,
  loginDonor,
  registerDonor,
  updateDonorProfile,
} from "../controllers/donor.controller.js";
import { authenticateUser } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/register", registerDonor);
router.post("/login", loginDonor);
router.get("/me", authenticateUser, getDonorMe);
router.patch("/me", authenticateUser, updateDonorProfile);

export default router;
