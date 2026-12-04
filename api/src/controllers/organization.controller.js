import bcrypt from "bcrypt";
import {
  checkDuplicateCredentials,
  createGetMeHandler,
  createLoginHandler,
  createUpdateProfileHandler,
  formatAccountResponse,
  generateInviteCode,
  omitPassword,
  signAuthToken,
  validateCommonRegistrationFields,
} from "../lib/account.helper.js";
import {
  createOrganization,
  findAllOrganizations,
  findOrganizationById,
  findVerifiedOrganizations,
  updateOrganization,
} from "../repositories/organization.repo.js";

export async function registerOrganization(req, res) {
  try {
    const validated = validateCommonRegistrationFields(req.body);
    if (validated.error) {
      return res.status(400).json({ message: validated.error });
    }

    const { cleanName, cleanEmail, cleanPhone, cleanAddress, password } = validated;
    const duplicateMsg = await checkDuplicateCredentials("organization", cleanEmail, cleanPhone);
    if (duplicateMsg) {
      return res.status(400).json({ message: duplicateMsg });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const createdOrg = await createOrganization({
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      phone: cleanPhone,
      address: cleanAddress,
      registrationNumber: req.body.registrationNumber?.trim() || null,
      inviteCode: generateInviteCode(cleanName),
      isVerified: true,
    });

    const token = signAuthToken(createdOrg.id, "organization");
    const safeUser = await formatAccountResponse("organization", createdOrg);

    return res.status(201).json({
      message: "Organization registered successfully",
      user: safeUser,
      organization: safeUser.organization,
      token,
    });
  } catch (error) {
    console.error("Register organization error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export const loginOrganization = createLoginHandler("organization");
export const getMyOrganization = createGetMeHandler("organization");
export const updateOrganizationProfile = createUpdateProfileHandler("organization");

export async function listOrganizations(req, res) {
  try {
    const includeAll = req.query.all === "true";
    const organizations = includeAll
      ? await findAllOrganizations()
      : await findVerifiedOrganizations();
    return res.status(200).json({ organizations });
  } catch (error) {
    console.error("List organizations error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function verifyOrganization(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid organization ID" });
    }

    const existing = await findOrganizationById(id);
    if (!existing) {
      return res.status(404).json({ message: "Organization not found" });
    }

    if (req.user?.role !== "organization" || existing.id !== req.user.id) {
      return res.status(403).json({ message: "You cannot verify another organization" });
    }

    const nextVerified = req.body?.isVerified !== undefined ? Boolean(req.body.isVerified) : true;
    const updated = await updateOrganization(id, { isVerified: nextVerified });

    return res.status(200).json({
      message: nextVerified ? "Organization verified successfully" : "Organization verification updated",
      organization: omitPassword(updated),
    });
  } catch (error) {
    console.error("Verify organization error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}
