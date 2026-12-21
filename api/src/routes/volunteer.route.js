import { Router } from "express";
import {
  getOrganizationVolunteers,
  getVolunteerMe,
  loginVolunteer,
  registerVolunteer,
  removeVolunteer,
  updateVolunteerLocation,
  updateVolunteerProfile,
  verifyVolunteer,
} from "../controllers/volunteer.controller.js";
import { authenticateUser } from "../middlewares/auth.middleware.js";

const router = Router();

// Protected: only organizations can register/manage volunteer accounts
router.post("/register", authenticateUser, registerVolunteer);
router.get("/", authenticateUser, getOrganizationVolunteers);
router.patch("/location", authenticateUser, updateVolunteerLocation);
router.patch("/:volunteerId/verify", authenticateUser, verifyVolunteer);
router.delete("/:volunteerId", authenticateUser, removeVolunteer);

// Volunteer mobile auth & profile
router.post("/login", loginVolunteer);
router.get("/me", authenticateUser, getVolunteerMe);
router.patch("/me", authenticateUser, updateVolunteerProfile);

export default router;
