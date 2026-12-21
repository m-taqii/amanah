import jwt from "jsonwebtoken";
import { REPO_BY_ROLE } from "../lib/account.helper.js";
import { findOrganizationById } from "../repositories/organization.repo.js";

export async function authenticateUser(req, res, next) {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Authorization header missing or malformed" });
  }

  const token = authHeader.substring(7);

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id) {
      return res.status(401).json({ message: "Invalid token payload" });
    }

    const role = decoded.role || "donor";
    const repo = REPO_BY_ROLE[role];
    if (!repo) {
      return res.status(401).json({ message: "Invalid account role in token" });
    }

    const account = await repo.findById(decoded.id);
    if (!account) {
      return res.status(401).json({ message: "Account no longer exists" });
    }
    if (account.isBlocked) {
      return res.status(403).json({ message: "Account is blocked" });
    }

    const organization =
      role === "organization"
        ? account
        : role === "volunteer"
        ? await findOrganizationById(account.organizationId)
        : null;

    req.user = {
      id: account.id,
      role,
      name: account.name,
      isVerified: role === "donor" ? true : Boolean(account.isVerified),
      organizationId:
        role === "organization"
          ? account.id
          : role === "volunteer"
          ? account.organizationId
          : null,
      lat: role === "volunteer" ? account.lat : null,
      lng: role === "volunteer" ? account.lng : null,
      organization,
    };
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}
