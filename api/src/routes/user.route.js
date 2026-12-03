import { Router } from "express";
import { register, login, getMe, updateProfile } from "../controllers/user.controller.js";
import { authenticateUser } from "../middlewares/auth.middleware.js";

const router = Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticateUser, getMe);
router.patch("/me", authenticateUser, updateProfile);

export default router;
