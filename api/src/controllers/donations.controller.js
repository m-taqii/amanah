import {
  createDonation as createDonationRepo,
  findAllDonations,
  findDonationById,
  findDonationsByDonorId,
  findDonationsClaimedByVolunteerId,
  findDonationsClaimedByOrganizationId,
  updateDonation as updateDonationRepo,
  deleteDonation as deleteDonationRepo,
} from "../repositories/donations.repo.js";
import { uploadImage as uploadToImageKit } from "../services/imageUpload.service.js";
import { sortDonations } from "../lib/donationSort.helper.js";

const VALID_STATUSES = ["available", "claimed", "expired"];

async function createDonation(req, res) {
  try {
    const { title, amount, pickupLocation, collectBy, notes, status } = req.body;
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

    const normalizedStatus = VALID_STATUSES.includes(status) ? status : "available";
    const sanitizedNotes = notes?.trim() ? notes.trim().slice(0, 255) : null;
    const sanitizedLocation = pickupLocation?.trim() ? pickupLocation.trim().slice(0, 255) : null;

    const newDonation = await createDonationRepo({
      donorId: authenticatedDonorId,
      imageUrl,
      title: title.trim().slice(0, 255),
      amount: parsedAmount,
      pickupLocation: sanitizedLocation,
      collectBy: collectByDate,
      notes: sanitizedNotes,
      status: normalizedStatus,
    });

    return res.status(201).json({
      message: "Donation created successfully",
      donation: newDonation[0] || newDonation,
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
    const donations = sortDonations(await findAllDonations(), sortMode);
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
    const sortMode = typeof req.query?.sort === "string" ? req.query.sort : "soonest";
    return res.status(200).json({ donations: sortDonations(donations, sortMode) });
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
    return res.status(200).json({ donation });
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

    const { status, title, amount, pickupLocation, collectBy, notes } = req.body;
    const isEditingDetails =
      title !== undefined ||
      amount !== undefined ||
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
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({
          message: `Invalid status. Allowed values: ${VALID_STATUSES.join(", ")}`,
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
      } else if (status === "available") {
        const isOwningDonor = req.user?.role === "donor" && existing.donorId === req.user?.id;
        const isClaimingVolunteer = req.user?.role === "volunteer" && existing.claimedBy === req.user?.id;
        if (!isOwningDonor && !isClaimingVolunteer) {
          return res.status(403).json({ message: "Not authorized to reset this donation status" });
        }
        updates.claimedBy = null;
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

    await updateDonationRepo(id, updates);
    const updated = await findDonationById(id);
    return res.status(200).json({
      message: "Donation updated successfully",
      donation: updated,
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
    return res.status(200).json({ message: "Donation deleted successfully" });
  } catch (error) {
    console.error("Delete donation error:", error);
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
};
