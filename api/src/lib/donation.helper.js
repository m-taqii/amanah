import crypto from "crypto";

export const VALID_DONATION_STATUSES = [
  "available",
  "claimed",
  "collected",
  "delivered",
  "rejected",
  "expired",
];

/** Generate a random 6-digit numeric pickup verification OTP. */
export function generatePickupOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

/** Expose pickupOtp only to the owning donor while preserving verification flags for callers. */
export function serializeDonationForUser(donation, user) {
  if (!donation) return null;
  const { pickupOtp, ...rest } = donation;
  const isOwningDonor = user?.role === "donor" && donation.donorId === user?.id;

  return {
    ...rest,
    hasPickupOtp: Boolean(pickupOtp),
    isOtpVerified: Boolean(donation.otpVerifiedAt),
    ...(isOwningDonor ? { pickupOtp: pickupOtp || null } : {}),
  };
}

/** Ensure the requester is the verified volunteer who claimed the donation. */
export function verifyClaimingVolunteerAccess(existing, user) {
  if (user?.role !== "volunteer" || existing.claimedBy !== user?.id) {
    return {
      status: 403,
      message: "Only the volunteer who claimed this donation can perform pickup verification",
    };
  }
  if (!user?.organizationId || !user?.organization?.isVerified || !user?.isVerified) {
    return {
      status: 403,
      message: "Verified organization volunteer status is required",
    };
  }
  return null;
}

/** Backfill missing 6-digit pickup OTPs on active legacy donations so donors and volunteers stay in sync. */
export async function ensureMissingPickupOtps(donations, updateDonationRepo) {
  if (!Array.isArray(donations) || donations.length === 0) return donations;

  await Promise.all(
    donations.map(async (donation) => {
      if (
        !donation.pickupOtp &&
        (donation.status === "available" || donation.status === "claimed")
      ) {
        const generated = generatePickupOtp();
        donation.pickupOtp = generated;
        await updateDonationRepo(donation.id, { pickupOtp: generated });
      }
    })
  );

  return donations;
}

/** Compare a submitted 6-digit OTP against the stored OTP in constant time. */
export function isOtpMatch(expectedOtp, submittedOtp) {
  if (!expectedOtp || !/^\d{6}$/.test(submittedOtp)) return false;
  const expectedBuf = Buffer.from(String(expectedOtp), "utf8");
  const submittedBuf = Buffer.from(submittedOtp, "utf8");
  if (expectedBuf.length !== submittedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, submittedBuf);
}
