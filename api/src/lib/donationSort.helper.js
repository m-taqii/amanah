import { MinHeap } from "./priorityQueue.js";

function toTimestamp(value) {
  if (!value) return Number.MAX_SAFE_INTEGER;
  const ms = value instanceof Date ? value.getTime() : new Date(value).getTime();
  return isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
}

/**
 * Priority rank for donation lifecycle:
 *   0 -> available & not yet expired (highest priority: shortest time remaining first)
 *   1 -> claimed or collected (active rescue in progress)
 *   2 -> delivered, rejected, expired, or past-deadline available
 */
function getPriorityBucket(donation, nowMs) {
  const deadlineMs = toTimestamp(donation.collectBy);
  if (
    donation.status === "expired" ||
    donation.status === "delivered" ||
    donation.status === "rejected" ||
    (donation.status === "available" && deadlineMs <= nowMs)
  ) {
    return 2;
  }
  if (donation.status === "claimed" || donation.status === "collected") {
    return 1;
  }
  return 0;
}

/**
 * Sort donations using a Min-Heap so items with less remaining time before
 * expiration always appear at the top.
 */
export function sortDonationsByExpiryPriority(donations, nowMs = Date.now()) {
  if (!Array.isArray(donations) || donations.length <= 1) {
    return donations || [];
  }

  return MinHeap.sort(donations, (a, b) => {
    const bucketA = getPriorityBucket(a, nowMs);
    const bucketB = getPriorityBucket(b, nowMs);
    if (bucketA !== bucketB) {
      return bucketA - bucketB;
    }

    const deadlineA = toTimestamp(a.collectBy);
    const deadlineB = toTimestamp(b.collectBy);

    // Expired items: show most recently expired first
    if (bucketA === 2) {
      return deadlineB - deadlineA;
    }

    // Active / available items: smallest time left (earliest collectBy) first
    if (deadlineA !== deadlineB) {
      return deadlineA - deadlineB;
    }

    // Tie-breaker: higher meal count first, then newest listing
    const servingsDiff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
    if (servingsDiff !== 0) {
      return servingsDiff;
    }

    return toTimestamp(b.createdAt) - toTimestamp(a.createdAt);
  });
}

export function sortDonations(donations, sortMode = "soonest", nowMs = Date.now()) {
  if (!Array.isArray(donations) || donations.length <= 1) {
    return donations || [];
  }

  if (sortMode === "newest") {
    return MinHeap.sort(
      donations,
      (a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt)
    );
  }

  if (sortMode === "servings") {
    return MinHeap.sort(donations, (a, b) => {
      const diff = (Number(b.amount) || 0) - (Number(a.amount) || 0);
      return diff !== 0 ? diff : toTimestamp(a.collectBy) - toTimestamp(b.collectBy);
    });
  }

  return sortDonationsByExpiryPriority(donations, nowMs);
}
