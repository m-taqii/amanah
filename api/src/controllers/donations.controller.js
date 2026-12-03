import {
  createDonation as createDonationRepo,
  findAllDonations,
  findDonationById,
  findDonationsByUserId,
  updateDonation as updateDonationRepo,
  deleteDonation as deleteDonationRepo,
} from "../repositories/donations.repo.js";
import { uploadImage as uploadToImageKit } from "../services/imageUpload.service.js";

const VALID_STATUSES = ["available", "claimed", "expired"];

async function createDonation(req, res) {
  try {
    const { title, amount, pickupLocation, collectBy, notes, status } = req.body;
    const authenticatedUserId = req.user?.id;

    if (!authenticatedUserId) {
      return res.status(401).json({ message: "Authentication required" });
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
      userId: authenticatedUserId,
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

// Get all donations
async function getDonations(req, res) {
  try {
    const donations = await findAllDonations();
    return res.status(200).json({ donations });
  } catch (error) {
    console.error("Get donations error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

// Get donations created by the authenticated user
async function getUserDonations(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ message: "Authentication required" });
    }
    const donations = await findDonationsByUserId(parseInt(userId, 10));
    return res.status(200).json({ donations });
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

    if (isEditingDetails && existing.userId !== req.user?.id) {
      return res.status(403).json({ message: "You can only edit your own donations" });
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
      if (status === "claimed" && existing.status !== "available" && existing.userId !== req.user?.id) {
        return res.status(409).json({ message: "Donation is no longer available to claim" });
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

// Delete donation (owner only)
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

    if (existing.userId !== req.user?.id) {
      return res.status(403).json({ message: "You can only delete your own donations" });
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
