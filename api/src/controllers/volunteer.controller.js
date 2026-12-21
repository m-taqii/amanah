import bcrypt from "bcrypt";
import { parseCoordinates } from "../lib/location.helper.js";
import {
  checkDuplicateCredentials,
  createGetMeHandler,
  createLoginHandler,
  createUpdateProfileHandler,
  omitPassword,
  validateCommonRegistrationFields,
} from "../lib/account.helper.js";
import {
  createVolunteer,
  deleteVolunteer,
  findVolunteerById,
  findVolunteersByOrganizationId,
  updateVolunteer,
} from "../repositories/volunteer.repo.js";

// Volunteer accounts are created only by a verified organization (no public self-registration).
export async function registerVolunteer(req, res) {
  try {
    if (req.user?.role !== "organization") {
      return res.status(403).json({
        message: "Only organizations can register volunteer accounts",
      });
    }

    if (!req.user?.organization?.isVerified) {
      return res.status(403).json({
        message: "Your organization must be verified before creating volunteer accounts",
      });
    }

    const validated = validateCommonRegistrationFields(req.body);
    if (validated.error) {
      return res.status(400).json({ message: validated.error });
    }

    const { cleanName, cleanEmail, cleanPhone, cleanAddress, password } = validated;
    const duplicateMsg = await checkDuplicateCredentials("volunteer", cleanEmail, cleanPhone);
    if (duplicateMsg) {
      return res.status(400).json({ message: duplicateMsg });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const createdVolunteer = await createVolunteer({
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      phone: cleanPhone,
      address: cleanAddress,
      organizationId: req.user.id,
      profilePicture: req.body.profilePicture,
      isVerified: req.body.isVerified !== undefined ? Boolean(req.body.isVerified) : true,
    });

    return res.status(201).json({
      message: "Volunteer account created successfully",
      volunteer: omitPassword(createdVolunteer),
    });
  } catch (error) {
    console.error("Register volunteer error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function getOrganizationVolunteers(req, res) {
  try {
    if (req.user?.role !== "organization") {
      return res.status(403).json({ message: "Only organization accounts can view their volunteers" });
    }
    const volunteers = await findVolunteersByOrganizationId(req.user.id);
    return res.status(200).json({ volunteers: volunteers.map(omitPassword) });
  } catch (error) {
    console.error("Get organization volunteers error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function verifyVolunteer(req, res) {
  try {
    if (req.user?.role !== "organization") {
      return res.status(403).json({ message: "Only organization accounts can verify volunteers" });
    }

    if (!req.user?.organization?.isVerified) {
      return res.status(403).json({
        message: "Your organization must be verified before managing volunteers",
      });
    }

    const volunteerId = parseInt(req.params.volunteerId, 10);
    if (isNaN(volunteerId)) {
      return res.status(400).json({ message: "Invalid volunteer ID" });
    }

    const volunteer = await findVolunteerById(volunteerId);
    if (!volunteer) {
      return res.status(404).json({ message: "Volunteer not found" });
    }

    if (volunteer.organizationId !== req.user.id) {
      return res.status(403).json({
        message: "You can only manage volunteers belonging to your organization",
      });
    }

    const nextVerified = req.body?.isVerified !== undefined ? Boolean(req.body.isVerified) : true;
    const updatedVolunteer = await updateVolunteer(volunteerId, { isVerified: nextVerified });

    return res.status(200).json({
      message: nextVerified
        ? "Volunteer verified successfully"
        : "Volunteer verification revoked",
      volunteer: omitPassword(updatedVolunteer),
    });
  } catch (error) {
    console.error("Verify volunteer error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function removeVolunteer(req, res) {
  try {
    if (req.user?.role !== "organization") {
      return res.status(403).json({ message: "Only organization accounts can remove volunteers" });
    }

    const volunteerId = parseInt(req.params.volunteerId, 10);
    if (isNaN(volunteerId)) {
      return res.status(400).json({ message: "Invalid volunteer ID" });
    }

    const volunteer = await findVolunteerById(volunteerId);
    if (!volunteer) {
      return res.status(404).json({ message: "Volunteer not found" });
    }

    if (volunteer.organizationId !== req.user.id) {
      return res.status(403).json({
        message: "You can only remove volunteers belonging to your organization",
      });
    }

    await deleteVolunteer(volunteerId);
    return res.status(200).json({ message: "Volunteer account removed successfully" });
  } catch (error) {
    console.error("Remove volunteer error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export async function updateVolunteerLocation(req, res) {
  try {
    if (req.user?.role !== "volunteer") {
      return res.status(403).json({ message: "Only volunteer accounts can update volunteer location" });
    }

    const coords = parseCoordinates(req.body?.lat, req.body?.lng);
    if (coords.error) {
      return res.status(400).json({ message: coords.error });
    }

    const updatedVolunteer = await updateVolunteer(req.user.id, {
      lat: coords.lat,
      lng: coords.lng,
      locationUpdatedAt: new Date(),
    });

    if (!updatedVolunteer) {
      return res.status(404).json({ message: "Volunteer account not found" });
    }

    return res.status(200).json({
      message: "Location updated successfully",
      volunteer: omitPassword(updatedVolunteer),
    });
  } catch (error) {
    console.error("Update volunteer location error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export const loginVolunteer = createLoginHandler("volunteer");
export const getVolunteerMe = createGetMeHandler("volunteer");
export const updateVolunteerProfile = createUpdateProfileHandler("volunteer");
