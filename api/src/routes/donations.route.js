import { Router } from "express";
import {
  createDonation,
  getDonations,
  getDonation,
  getUserDonations,
  updateDonation,
  deleteDonation,
  verifyPickupOtp,
  submitPickupDecision,
} from "../controllers/donations.controller.js";
import { uploadFoodImage } from "../middlewares/upload.middleware.js";
import { authenticateUser } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/", authenticateUser, uploadFoodImage("image"), createDonation);

router.get("/", authenticateUser, getDonations);
router.get("/my", authenticateUser, getUserDonations);
router.get("/:id", authenticateUser, getDonation);

router.post("/:id/verify-otp", authenticateUser, verifyPickupOtp);
router.post("/:id/pickup-decision", authenticateUser, submitPickupDecision);
router.patch("/:id", authenticateUser, uploadFoodImage("image"), updateDonation);
router.delete("/:id", authenticateUser, deleteDonation);

export default router;
