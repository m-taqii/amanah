import { Router } from "express";
import {
  createDonation,
  getDonations,
  getDonation,
  getUserDonations,
  updateDonation,
  deleteDonation,
} from "../controllers/donations.controller.js";
import { uploadFoodImage } from "../middlewares/upload.middleware.js";
import { authenticateUser } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/", authenticateUser, uploadFoodImage("image"), createDonation);

router.get("/", authenticateUser, getDonations);
router.get("/my", authenticateUser, getUserDonations);
router.get("/:id", authenticateUser, getDonation);

router.patch("/:id", authenticateUser, uploadFoodImage("image"), updateDonation);
router.delete("/:id", authenticateUser, deleteDonation);

export default router;
