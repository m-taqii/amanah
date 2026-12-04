import { Router } from "express";
import {
  getMyOrganization,
  listOrganizations,
  loginOrganization,
  registerOrganization,
  updateOrganizationProfile,
  verifyOrganization,
} from "../controllers/organization.controller.js";
import { authenticateUser } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/register", registerOrganization);
router.post("/login", loginOrganization);

router.get("/", listOrganizations);
router.get("/me", authenticateUser, getMyOrganization);
router.patch("/me", authenticateUser, updateOrganizationProfile);
router.patch("/:id/verify", authenticateUser, verifyOrganization);

export default router;
