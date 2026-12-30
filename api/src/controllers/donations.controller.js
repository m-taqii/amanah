import {
  claimDonationAtomically,
  createDonation as createDonationRepo,
  findAllDonations,
  findDonationById,
  findNearbyAvailableDonations,
  findDonationsByDonorId,
  findDonationsClaimedByVolunteerId,
  findDonationsClaimedByOrganizationId,
  updateDonation as updateDonationRepo,
  deleteDonation as deleteDonationRepo,
} from "../repositories/donations.repo.js";
import { uploadImage as uploadToImageKit } from "../services/imageUpload.service.js";
import {
  notifyDonationDeleted,
  notifyDonationUpdated,
  notifyNearbyVolunteers,
} from "../services/notification.service.js";
import { sortDonations } from "../lib/donationSort.helper.js";
import { parseCoordinates } from "../lib/location.helper.js";
import {
  VALID_DONATION_STATUSES,
  generatePickupOtp,
  serializeDonationForUser,
  verifyClaimingVolunteerAccess,
  ensureMissingPickupOtps,
  isOtpMatch,
} from "../lib/donation.helper.js";

async function createDonation(req, res) {
  try {
    const { title, amount, lat, lng, pickupLocation, collectBy, notes, status } = req.body;
    const authenticatedDonorId = req.user?.id;

    if (!authenticatedDonorId) {
      return res.status(401).json({ message: "Authentication required" });
    }
    if (req.user?.role !== "donor") {
      return res.status(403).json({ message: "Only donor accounts can post surplus donations" });
    }

    let imageUrl = req.body.imageUrl;

    if (req.file) {
      imageUrl = await uploadToImageKit(req.file.buffer, req.file.originalname);
    }

    if (!imageUrl) {
      return res.status(400).json({ message: "Food image is required" });
    }
    if (!title?.trim()) {
      return res.status(400).json({ message: "Donation title is required" });
    }

    const parsedAmount = parseInt(amount, 10);
    if (!parsedAmount || parsedAmount <= 0) {
      return res.status(400).json({ message: "Valid positive servings amount is required" });
    }
    if (!collectBy) {
      return res.status(400).json({ message: "Collection deadline (collectBy) is required" });
    }

    const collectByDate = new Date(collectBy);
    if (isNaN(collectByDate.getTime())) {
      return res.status(400).json({ message: "Invalid date format for collectBy" });
    }

    const coords = parseCoordinates(lat, lng);
    if (coords.error) {
      return res.status(400).json({ message: coords.error });
    }

    const normalizedStatus = VALID_DONATION_STATUSES.includes(status) ? status : "available";
    const sanitizedNotes = notes?.trim() ? notes.trim().slice(0, 255) : null;
    const sanitizedLocation = pickupLocation?.trim() ? pickupLocation.trim().slice(0, 255) : null;

    const newDonation = await createDonationRepo({
      donorId: authenticatedDonorId,
      imageUrl,
      title: title.trim().slice(0, 255),
      amount: parsedAmount,
      lat: coords.lat,
      lng: coords.lng,
      pickupLocation: sanitizedLocation,
      collectBy: collectByDate,
      notes: sanitizedNotes,
      status: normalizedStatus,
      pickupOtp: generatePickupOtp(),
    });

    const createdRecord = Array.isArray(newDonation) ? newDonation[0] : newDonation;
    const fullCreated = createdRecord?.id ? await findDonationById(createdRecord.id) : createdRecord;

    try {
      await notifyNearbyVolunteers(fullCreated);
    } catch (notificationError) {
      console.error("New donation notification error:", notificationError);
    }

    return res.status(201).json({
      message: "Donation created successfully",
      donation: serializeDonationForUser(fullCreated, req.user),
    });
  } catch (error) {
    console.error("Create donation error:", error);
    return res.status(500).json({ message: error.message || "Internal server error" });
  }
}

// Get all donations (defaults to expiry-priority MinHeap sorting: soonest expiring first)
async function getDonations(req, res) {
  try {
    const sortMode = typeof req.query?.sort === "string" ? req.query.sort : "soonest";
    let rows;
    if (req.user?.role === "volunteer") {
      const coords = parseCoordinates(req.user.lat, req.user.lng);
      if (coords.error) {
        return res.status(409).json({
          message: "Your location is required to view donations within 5 km. Enable location and try again.",
        });
      }
      rows = await findNearbyAvailableDonations(coords.lat, coords.lng);
    } else {
      rows = await findAllDonations();
    }
    await ensureMissingPickupOtps(rows, updateDonationRepo);
    const sorted = sortDonations(rows, sortMode);
    const donations = sorted.map((d) => serializeDonationForUser(d, req.user));
    return res.status(200).json({ donations });
  } catch (error) {
    console.error("Get donations error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

// Get donations owned by donor, claimed by volunteer, or claimed across an organization
async function getUserDonations(req, res) {
  try {
    const accountId = req.user?.id;
    if (!accountId) {
      return res.status(401).json({ message: "Authentication required" });
    }

    const parsedId = parseInt(accountId, 10);
    let donations = [];
    if (req.user?.role === "volunteer") {
      donations = await findDonationsClaimedByVolunteerId(parsedId);
    } else if (req.user?.role === "organization") {
      donations = await findDonationsClaimedByOrganizationId(parsedId);
    } else {
      donations = await findDonationsByDonorId(parsedId);
    }
    await ensureMissingPickupOtps(donations, updateDonationRepo);
    const sortMode = typeof req.query?.sort === "string" ? req.query.sort : "soonest";
    const serialized = sortDonations(donations, sortMode).map((d) =>
      serializeDonationForUser(d, req.user)
    );
    return res.status(200).json({ donations: serialized });
  } catch (error) {
    console.error("Get user donations error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

// Get single donation by ID
async function getDonation(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid donation ID" });
    }
    const donation = await findDonationById(id);
    if (!donation) {
      return res.status(404).json({ message: "Donation not found" });
    }
    await ensureMissingPickupOtps([donation], updateDonationRepo);
    return res.status(200).json({ donation: serializeDonationForUser(donation, req.user) });
  } catch (error) {
    console.error("Get donation error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

// Update donation status or editable fields
async function updateDonation(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid donation ID" });
    }

    const existing = await findDonationById(id);
    if (!existing) {
      return res.status(404).json({ message: "Donation not found" });
    }

    const { status, title, amount, lat, lng, pickupLocation, collectBy, notes } = req.body;
    const isEditingDetails =
      title !== undefined ||
      amount !== undefined ||
      lat !== undefined ||
      lng !== undefined ||
      pickupLocation !== undefined ||
      collectBy !== undefined ||
      notes !== undefined ||
      Boolean(req.file);

    if (isEditingDetails && (req.user?.role !== "donor" || existing.donorId !== req.user?.id)) {
      return res.status(403).json({ message: "Only the owning donor can edit donation details" });
    }

    const updates = {};

    if (req.file) {
      updates.imageUrl = await uploadToImageKit(req.file.buffer, req.file.originalname);
    } else if (req.body.imageUrl) {
      updates.imageUrl = req.body.imageUrl;
    }

    if (status !== undefined) {
      if (!VALID_DONATION_STATUSES.includes(status)) {
        return res.status(400).json({
          message: `Invalid status. Allowed values: ${VALID_DONATION_STATUSES.join(", ")}`,
        });
      }
      if (status === "claimed") {
        if (req.user?.role !== "volunteer") {
          return res.status(403).json({ message: "Only verified organization volunteers can claim donations" });
        }
        if (!req.user?.organizationId || !req.user?.organization?.isVerified) {
          return res.status(403).json({ message: "Your organization must be verified before claiming donations" });
        }
        if (!req.user?.isVerified) {
          return res.status(403).json({
            message: `Your volunteer account is awaiting verification from ${req.user.organization.name}`,
          });
        }
        if (existing.status !== "available") {
          return res.status(409).json({ message: "Donation is no longer available to claim" });
        }
        updates.claimedBy = req.user.id;
        updates.pickupOtp = existing.pickupOtp || generatePickupOtp();
        updates.otpVerifiedAt = null;
        updates.rejectionReason = null;
        updates.rejectedAt = null;
      } else if (status === "collected" || status === "rejected") {
        return res.status(400).json({
          message: "Use pickup OTP verification and pickup decision endpoints before accepting or rejecting",
        });
      } else if (status === "delivered") {
        const authError = verifyClaimingVolunteerAccess(existing, req.user);
        if (authError) {
          return res.status(authError.status).json({ message: authError.message });
        }
        if (existing.status !== "collected") {
          return res.status(409).json({
            message: "Donation must be collected via OTP inspection before marking delivered",
          });
        }
      } else if (status === "available") {
        const isOwningDonor = req.user?.role === "donor" && existing.donorId === req.user?.id;
        const isClaimingVolunteer = req.user?.role === "volunteer" && existing.claimedBy === req.user?.id;
        if (!isOwningDonor && !isClaimingVolunteer) {
          return res.status(403).json({ message: "Not authorized to reset this donation status" });
        }
        if (existing.status !== "claimed" && existing.status !== "available") {
          return res.status(409).json({
            message: "Cannot reopen a donation once collected, delivered, or rejected",
          });
        }
        updates.claimedBy = null;
        updates.otpVerifiedAt = null;
        updates.pickupOtp = existing.pickupOtp || generatePickupOtp();
        updates.rejectionReason = null;
        updates.rejectedAt = null;
      } else if (req.user?.role !== "donor" || existing.donorId !== req.user?.id) {
        return res.status(403).json({ message: "Only the donor can mark a listing expired" });
      }
      updates.status = status;
    }

    if (title !== undefined) {
      if (!title.trim()) {
        return res.status(400).json({ message: "Donation title cannot be empty" });
      }
      updates.title = title.trim().slice(0, 255);
    }
    if (amount !== undefined) {
      const parsedAmount = parseInt(amount, 10);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        return res.status(400).json({ message: "Valid positive servings amount is required" });
      }
      updates.amount = parsedAmount;
    }
    if (pickupLocation !== undefined) {
      updates.pickupLocation = pickupLocation?.trim() ? pickupLocation.trim().slice(0, 255) : null;
    }
    if (lat !== undefined || lng !== undefined) {
      const coords = parseCoordinates(lat, lng);
      if (coords.error) {
        return res.status(400).json({ message: coords.error });
      }
      updates.lat = coords.lat;
      updates.lng = coords.lng;
    }
    if (collectBy !== undefined) {
      const parsedDate = new Date(collectBy);
      if (isNaN(parsedDate.getTime())) {
        return res.status(400).json({ message: "Invalid date format for collectBy" });
      }
      updates.collectBy = parsedDate;
    }
    if (notes !== undefined) {
      updates.notes = notes?.trim() ? notes.trim().slice(0, 255) : null;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid fields provided to update" });
    }

    const previousClaimedBy = existing.claimedBy;
    const previousOrganizationId = existing.claimerOrganizationId;
    const previousLat = existing.lat;
    const previousLng = existing.lng;

    if (status === "claimed") {
      const claimedRow = await claimDonationAtomically(id, updates);
      if (!claimedRow) {
        return res.status(409).json({ message: "Donation is no longer available to claim" });
      }
    } else {
      await updateDonationRepo(id, updates);
    }

    const updated = await findDonationById(id);
    const shouldNotifyNearby =
      status === "claimed" ||
      status === "available" ||
      status === "expired" ||
      isEditingDetails ||
      Boolean(req.body.imageUrl);

    try {
      await notifyDonationUpdated(updated, {
        previousClaimedBy,
        previousOrganizationId,
        previousLat,
        previousLng,
        notifyNearby: shouldNotifyNearby,
      });
    } catch (notificationError) {
      console.error("Update donation notification error:", notificationError);
    }

    return res.status(200).json({
      message: "Donation updated successfully",
      donation: serializeDonationForUser(updated, req.user),
    });
  } catch (error) {
    console.error("Update donation error:", error);
    return res.status(500).json({ message: error.message || "Internal server error" });
  }
}

// Delete donation (owning donor only)
async function deleteDonation(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid donation ID" });
    }

    const existing = await findDonationById(id);
    if (!existing) {
      return res.status(404).json({ message: "Donation not found" });
    }

    if (req.user?.role !== "donor" || existing.donorId !== req.user?.id) {
      return res.status(403).json({ message: "Only the owning donor can delete this donation" });
    }

    await deleteDonationRepo(id);

    try {
      await notifyDonationDeleted(existing);
    } catch (notificationError) {
      console.error("Delete donation notification error:", notificationError);
    }

    return res.status(200).json({ message: "Donation deleted successfully" });
  } catch (error) {
    console.error("Delete donation error:", error);
    return res.status(500).json({ message: error.message || "Internal server error" });
  }
}

// Verify 6-digit donor pickup OTP provided to claiming volunteer at pickup location
async function verifyPickupOtp(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid donation ID" });
    }

    const existing = await findDonationById(id);
    if (!existing) {
      return res.status(404).json({ message: "Donation not found" });
    }

    const authError = verifyClaimingVolunteerAccess(existing, req.user);
    if (authError) {
      return res.status(authError.status).json({ message: authError.message });
    }

    if (existing.status !== "claimed") {
      return res.status(409).json({
        message: "Pickup OTP can only be verified while the donation is claimed",
      });
    }

    const submittedOtp = String(req.body?.otp ?? "").trim();
    if (!isOtpMatch(existing.pickupOtp, submittedOtp)) {
      return res.status(400).json({
        message: "Invalid OTP. Please ask the donor for the 6-digit pickup code.",
      });
    }

    await updateDonationRepo(id, {
      otpVerifiedAt: existing.otpVerifiedAt || new Date(),
    });
    const updated = await findDonationById(id);

    try {
      await notifyDonationUpdated(updated);
    } catch (notificationError) {
      console.error("Verify pickup OTP notification error:", notificationError);
    }

    return res.status(200).json({
      message: "OTP verified. Inspect the food quality and choose Accept or Reject.",
      donation: serializeDonationForUser(updated, req.user),
    });
  } catch (error) {
    console.error("Verify pickup OTP error:", error);
    return res.status(500).json({ message: error.message || "Internal server error" });
  }
}

// Volunteer accepts or rejects the donation after OTP verification at pickup
async function submitPickupDecision(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      return res.status(400).json({ message: "Invalid donation ID" });
    }

    const existing = await findDonationById(id);
    if (!existing) {
      return res.status(404).json({ message: "Donation not found" });
    }

    const authError = verifyClaimingVolunteerAccess(existing, req.user);
    if (authError) {
      return res.status(authError.status).json({ message: authError.message });
    }

    if (existing.status !== "claimed") {
      return res.status(409).json({
        message: "Pickup decision can only be submitted while the donation is claimed",
      });
    }

    if (!existing.otpVerifiedAt) {
      return res.status(400).json({
        message: "Verify the donor's pickup OTP before accepting or rejecting the donation",
      });
    }

    const decision = String(req.body?.decision ?? "").trim().toLowerCase();
    if (decision === "accept") {
      await updateDonationRepo(id, { status: "collected" });
      const updated = await findDonationById(id);

      try {
        await notifyDonationUpdated(updated);
      } catch (notificationError) {
        console.error("Accept pickup notification error:", notificationError);
      }

      return res.status(200).json({
        message: "Donation accepted and marked as collected",
        donation: serializeDonationForUser(updated, req.user),
      });
    }

    if (decision === "reject") {
      const reason = String(req.body?.reason ?? "").trim();
      if (reason.length < 3) {
        return res.status(400).json({
          message: "Please provide a clear reason for rejecting this food (e.g. bad smell, spoiled)",
        });
      }

      await updateDonationRepo(id, {
        status: "rejected",
        rejectionReason: reason.slice(0, 500),
        rejectedAt: new Date(),
      });
      const updated = await findDonationById(id);

      try {
        await notifyDonationUpdated(updated);
      } catch (notificationError) {
        console.error("Reject pickup notification error:", notificationError);
      }

      return res.status(200).json({
        message: "Donation rejected with reason recorded",
        donation: serializeDonationForUser(updated, req.user),
      });
    }

    return res.status(400).json({
      message: "Invalid decision. Allowed values: accept, reject",
    });
  } catch (error) {
    console.error("Submit pickup decision error:", error);
    return res.status(500).json({ message: error.message || "Internal server error" });
  }
}

export {
  createDonation,
  getDonations,
  getDonation,
  getUserDonations,
  updateDonation,
  deleteDonation,
  verifyPickupOtp,
  submitPickupDecision,
};
