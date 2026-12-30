import test, { mock } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";
process.env.DATABASE_URL = process.env.DATABASE_URL || "postgresql://user:pass@localhost:5432/amanah_test";

// In-memory state simulating PostgreSQL tables for end-to-end controller + socket tests
const state = {
  nextDonationId: 1,
  donors: new Map([
    [1, { id: 1, name: "Al-Noor Kitchen", phone: "03001111111", address: "Gulberg III, Lahore", isBlocked: false }],
  ]),
  organizations: new Map([
    [100, { id: 100, name: "Al-Khidmat Kitchen", isVerified: true, isBlocked: false }],
  ]),
  volunteers: new Map([
    [10, { id: 10, name: "Bilal", phone: "03002222222", address: "Model Town", organizationId: 100, lat: 31.5204, lng: 74.3587, isVerified: true, isBlocked: false }],
    [11, { id: 11, name: "Hamza", phone: "03003333333", address: "Johar Town", organizationId: 100, lat: 31.5210, lng: 74.3590, isVerified: true, isBlocked: false }],
  ]),
  donations: new Map(),
  nearbyVolunteerIds: [10, 11],
  emittedEvents: [],
};

function enrichDonation(row) {
  if (!row) return null;
  const donor = state.donors.get(row.donorId);
  const volunteer = row.claimedBy ? state.volunteers.get(row.claimedBy) : null;
  const org = volunteer ? state.organizations.get(volunteer.organizationId) : null;
  return {
    ...row,
    donorName: donor?.name ?? null,
    donorPhone: donor?.phone ?? null,
    donorAddress: donor?.address ?? null,
    claimerName: volunteer?.name ?? null,
    claimerOrganizationId: volunteer?.organizationId ?? null,
    claimerOrganization: org?.name ?? null,
    claimerPhone: volunteer?.phone ?? null,
    claimerAddress: volunteer?.address ?? null,
  };
}

// Mock DB used by notification.service.js nearby-volunteer query
mock.module("../src/db/index.js", {
  exports: {
    db: {
      select() {
        return {
          from() {
            return {
              innerJoin() {
                return {
                  async where() {
                    return state.nearbyVolunteerIds.map((id) => ({ id }));
                  },
                };
              },
            };
          },
        };
      },
    },
  },
});

mock.module("../src/repositories/donor.repo.js", {
  exports: {
    createDonor: async () => null,
    findDonorByEmail: async () => null,
    findDonorByPhone: async () => null,
    findDonorById: async (id) => state.donors.get(id) || null,
    updateDonor: async () => null,
  },
});

mock.module("../src/repositories/organization.repo.js", {
  exports: {
    createOrganization: async () => null,
    findOrganizationById: async (id) => state.organizations.get(id) || null,
    findOrganizationByEmail: async () => null,
    findOrganizationByPhone: async () => null,
    findOrganizationByInviteCode: async () => null,
    findVerifiedOrganizations: async () => [...state.organizations.values()],
    findAllOrganizations: async () => [...state.organizations.values()],
    updateOrganization: async () => null,
  },
});

mock.module("../src/repositories/volunteer.repo.js", {
  exports: {
    createVolunteer: async () => null,
    findVolunteerByEmail: async () => null,
    findVolunteerByPhone: async () => null,
    findVolunteerById: async (id) => state.volunteers.get(id) || null,
    findVolunteersByOrganizationId: async () => [...state.volunteers.values()],
    updateVolunteer: async (id, data) => {
      const existing = state.volunteers.get(id);
      if (!existing) return null;
      const updated = { ...existing, ...data, updatedAt: new Date() };
      state.volunteers.set(id, updated);
      return updated;
    },
    deleteVolunteer: async () => null,
  },
});

mock.module("../src/repositories/donations.repo.js", {
  exports: {
    createDonation: async (donation) => {
      const id = state.nextDonationId++;
      const now = new Date();
      const row = {
        id,
        ...donation,
        claimedBy: null,
        otpVerifiedAt: null,
        rejectionReason: null,
        rejectedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      state.donations.set(id, row);
      return [row];
    },
    findAllDonations: async () => [...state.donations.values()].map(enrichDonation),
    findNearbyAvailableDonations: async () =>
      [...state.donations.values()]
        .filter((d) => d.status === "available")
        .map(enrichDonation),
    findDonationsByDonorId: async (donorId) =>
      [...state.donations.values()]
        .filter((d) => d.donorId === donorId)
        .map(enrichDonation),
    findDonationsClaimedByVolunteerId: async (volunteerId) =>
      [...state.donations.values()]
        .filter((d) => d.claimedBy === volunteerId)
        .map(enrichDonation),
    findDonationsClaimedByOrganizationId: async (orgId) =>
      [...state.donations.values()]
        .filter((d) => {
          const v = d.claimedBy ? state.volunteers.get(d.claimedBy) : null;
          return v?.organizationId === orgId;
        })
        .map(enrichDonation),
    findDonationById: async (id) => enrichDonation(state.donations.get(id)),
    updateDonation: async (id, updates) => {
      const existing = state.donations.get(id);
      if (!existing) return null;
      const updated = { ...existing, ...updates, updatedAt: new Date() };
      state.donations.set(id, updated);
      return updated;
    },
    claimDonationAtomically: async (id, updates) => {
      // Simulate PostgreSQL row-level lock on WHERE id = $1 AND status = 'available'
      const existing = state.donations.get(id);
      if (!existing || existing.status !== "available") {
        return null;
      }
      const updated = { ...existing, ...updates, status: "claimed", updatedAt: new Date() };
      state.donations.set(id, updated);
      return updated;
    },
    deleteDonation: async (id) => {
      const existing = state.donations.get(id);
      if (!existing) return null;
      state.donations.delete(id);
      return existing;
    },
  },
});

const { default: app } = await import("../src/app.js");
const { setIO } = await import("../src/socket/io.js");
const { NOTIFICATION_EVENTS } = await import("../src/socket/events.js");
const {
  buildSafeDonationEventPayload,
  notifyDonationUpdated,
  notifyDonationDeleted,
} = await import("../src/services/notification.service.js");
const { default: socketAuthMiddleware } = await import("../src/socket/middleware/auth.js");
const { default: registerConnection } = await import("../src/socket/handlers/connection.js");

const fakeIO = {
  to(room) {
    return {
      emit(event, payload) {
        state.emittedEvents.push({ room, event, payload });
      },
    };
  },
};

function signToken(id, role) {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: "1h" });
}

async function apiFetch(baseUrl, path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, data };
}

function drainEvents() {
  const copy = [...state.emittedEvents];
  state.emittedEvents.length = 0;
  return copy;
}

function assertNoOtpInSocketEvents(events) {
  for (const evt of events) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(evt.payload, "pickupOtp"),
      false,
      `Socket event ${evt.event} to ${evt.room} must never include pickupOtp`
    );
    assert.equal(
      JSON.stringify(evt.payload).includes("pickupOtp"),
      false,
      `Socket event ${evt.event} payload must not contain pickupOtp`
    );
  }
}

test("buildSafeDonationEventPayload strips pickupOtp and donor PII", () => {
  const payload = buildSafeDonationEventPayload({
    id: 42,
    status: "claimed",
    pickupOtp: "987654",
    otpVerifiedAt: null,
    claimedBy: 10,
    donorPhone: "03001111111",
    updatedAt: new Date("2026-12-30T10:00:00.000Z"),
  });

  assert.deepEqual(payload, {
    donationId: 42,
    status: "claimed",
    isOtpVerified: false,
    claimedBy: 10,
    updatedAt: "2026-12-30T10:00:00.000Z",
  });
  assert.equal("pickupOtp" in payload, false);
  assert.equal("donorPhone" in payload, false);
});

test("notification helpers deduplicate rooms and omit pickupOtp", async () => {
  setIO(fakeIO);
  drainEvents();

  await notifyDonationUpdated(
    {
      id: 77,
      donorId: 1,
      claimedBy: 10,
      claimerOrganizationId: 100,
      status: "claimed",
      pickupOtp: "123456",
      lat: 31.5204,
      lng: 74.3587,
      updatedAt: new Date(),
    },
    { previousClaimedBy: 10, notifyNearby: true }
  );

  const updateEvents = drainEvents();
  assertNoOtpInSocketEvents(updateEvents);
  const rooms = updateEvents.map((e) => e.room).sort();
  assert.deepEqual(rooms, [
    "user:donor:1",
    "user:organization:100",
    "user:volunteer:10",
    "user:volunteer:11",
  ]);
  assert.ok(updateEvents.every((e) => e.event === NOTIFICATION_EVENTS.DONATION_UPDATED));

  await notifyDonationDeleted({
    id: 77,
    donorId: 1,
    claimedBy: null,
    claimerOrganizationId: null,
    status: "available",
    pickupOtp: "123456",
    lat: 31.5204,
    lng: 74.3587,
  });

  const deleteEvents = drainEvents();
  assertNoOtpInSocketEvents(deleteEvents);
  assert.deepEqual(
    deleteEvents.map((e) => e.room).sort(),
    ["user:donor:1", "user:volunteer:10", "user:volunteer:11"]
  );
  assert.ok(deleteEvents.every((e) => e.event === NOTIFICATION_EVENTS.DONATION_DELETED));
});

test("socket auth middleware and connection room registration", () => {
  const donorToken = signToken(1, "donor");
  let authErr = null;
  const mockSocket = { handshake: { auth: { token: donorToken } }, joined: [], join(room) { this.joined.push(room); }, on() {} };

  socketAuthMiddleware(mockSocket, (err) => {
    authErr = err || null;
  });
  assert.equal(authErr, null);
  assert.deepEqual(mockSocket.user, { id: 1, role: "donor" });

  registerConnection(fakeIO, mockSocket);
  assert.deepEqual(mockSocket.joined, ["user:donor:1"]);

  let missingErr = null;
  socketAuthMiddleware({ handshake: { auth: {} } }, (err) => {
    missingErr = err;
  });
  assert.ok(missingErr instanceof Error);
});

test("full real-time rescue lifecycle: create, atomic claim, OTP verify, accept/reject, deliver, edit, delete", async (t) => {
  setIO(fakeIO);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  const donorToken = signToken(1, "donor");
  const vol1Token = signToken(10, "volunteer");
  const vol2Token = signToken(11, "volunteer");
  const futureCollectBy = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  // 1. Donor posts donation
  drainEvents();
  const createRes = await apiFetch(baseUrl, "/donations", {
    method: "POST",
    token: donorToken,
    body: {
      title: "Chicken Biryani Trays",
      amount: 80,
      lat: 31.5204,
      lng: 74.3587,
      pickupLocation: "Gulberg III, Lahore",
      collectBy: futureCollectBy,
      imageUrl: "https://ik.imagekit.io/demo/biryani.jpg",
    },
  });
  assert.equal(createRes.status, 201);
  const donation1Id = createRes.data.donation.id;
  const pickupOtp1 = createRes.data.donation.pickupOtp;
  assert.match(pickupOtp1, /^\d{6}$/);

  const createEvents = drainEvents();
  assertNoOtpInSocketEvents(createEvents);
  assert.equal(createEvents.length, 2);
  assert.ok(createEvents.every((e) => e.event === "donation:new" && e.payload.donationId === donation1Id));

  // 2. Atomic claim race: two volunteers claim simultaneously -> 1 wins (200), 1 gets 409
  const [claimA, claimB] = await Promise.all([
    apiFetch(baseUrl, `/donations/${donation1Id}`, {
      method: "PATCH",
      token: vol1Token,
      body: { status: "claimed" },
    }),
    apiFetch(baseUrl, `/donations/${donation1Id}`, {
      method: "PATCH",
      token: vol2Token,
      body: { status: "claimed" },
    }),
  ]);

  const statuses = [claimA.status, claimB.status].sort();
  assert.deepEqual(statuses, [200, 409]);

  const winningClaim = claimA.status === 200 ? claimA : claimB;
  const winnerToken = claimA.status === 200 ? vol1Token : vol2Token;
  const winnerId = claimA.status === 200 ? 10 : 11;
  assert.equal(winningClaim.data.donation.status, "claimed");
  assert.equal(winningClaim.data.donation.claimedBy, winnerId);
  assert.equal("pickupOtp" in winningClaim.data.donation, false);

  const claimEvents = drainEvents();
  assertNoOtpInSocketEvents(claimEvents);
  assert.ok(claimEvents.some((e) => e.room === "user:donor:1" && e.event === "donation:updated" && e.payload.status === "claimed"));
  assert.ok(claimEvents.some((e) => e.room === `user:volunteer:${winnerId}` && e.event === "donation:updated"));
  assert.ok(claimEvents.some((e) => e.room === "user:organization:100" && e.event === "donation:updated"));

  // 3. OTP verification
  const badOtpRes = await apiFetch(baseUrl, `/donations/${donation1Id}/verify-otp`, {
    method: "POST",
    token: winnerToken,
    body: { otp: "000000" === pickupOtp1 ? "111111" : "000000" },
  });
  assert.equal(badOtpRes.status, 400);

  drainEvents();
  const goodOtpRes = await apiFetch(baseUrl, `/donations/${donation1Id}/verify-otp`, {
    method: "POST",
    token: winnerToken,
    body: { otp: pickupOtp1 },
  });
  assert.equal(goodOtpRes.status, 200);
  assert.equal(goodOtpRes.data.donation.isOtpVerified, true);

  const otpEvents = drainEvents();
  assertNoOtpInSocketEvents(otpEvents);
  assert.ok(
    otpEvents.some(
      (e) =>
        e.room === "user:donor:1" &&
        e.event === "donation:updated" &&
        e.payload.isOtpVerified === true
    )
  );

  // 4. Pickup accepted -> collected
  const acceptRes = await apiFetch(baseUrl, `/donations/${donation1Id}/pickup-decision`, {
    method: "POST",
    token: winnerToken,
    body: { decision: "accept" },
  });
  assert.equal(acceptRes.status, 200);
  assert.equal(acceptRes.data.donation.status, "collected");

  const acceptEvents = drainEvents();
  assertNoOtpInSocketEvents(acceptEvents);
  assert.ok(acceptEvents.some((e) => e.room === "user:donor:1" && e.payload.status === "collected"));

  // 5. Delivery completed -> delivered
  const deliverRes = await apiFetch(baseUrl, `/donations/${donation1Id}`, {
    method: "PATCH",
    token: winnerToken,
    body: { status: "delivered" },
  });
  assert.equal(deliverRes.status, 200);
  assert.equal(deliverRes.data.donation.status, "delivered");

  const deliverEvents = drainEvents();
  assertNoOtpInSocketEvents(deliverEvents);
  assert.ok(deliverEvents.some((e) => e.room === "user:donor:1" && e.payload.status === "delivered"));

  // 6. Rejection path on a second donation
  const create2Res = await apiFetch(baseUrl, "/donations", {
    method: "POST",
    token: donorToken,
    body: {
      title: "Daal & Naan",
      amount: 40,
      lat: 31.5204,
      lng: 74.3587,
      pickupLocation: "Liberty Market",
      collectBy: futureCollectBy,
      imageUrl: "https://ik.imagekit.io/demo/daal.jpg",
    },
  });
  const donation2Id = create2Res.data.donation.id;
  const pickupOtp2 = create2Res.data.donation.pickupOtp;

  await apiFetch(baseUrl, `/donations/${donation2Id}`, {
    method: "PATCH",
    token: vol1Token,
    body: { status: "claimed" },
  });
  await apiFetch(baseUrl, `/donations/${donation2Id}/verify-otp`, {
    method: "POST",
    token: vol1Token,
    body: { otp: pickupOtp2 },
  });

  drainEvents();
  const rejectRes = await apiFetch(baseUrl, `/donations/${donation2Id}/pickup-decision`, {
    method: "POST",
    token: vol1Token,
    body: { decision: "reject", reason: "Bad smell / spoiled food" },
  });
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.data.donation.status, "rejected");

  const rejectEvents = drainEvents();
  assertNoOtpInSocketEvents(rejectEvents);
  assert.ok(rejectEvents.some((e) => e.room === "user:donor:1" && e.payload.status === "rejected"));
  assert.ok(rejectEvents.some((e) => e.room === "user:volunteer:10" && e.payload.status === "rejected"));

  // 7. Donor edits, reopens/releases, and deletes a third donation
  const create3Res = await apiFetch(baseUrl, "/donations", {
    method: "POST",
    token: donorToken,
    body: {
      title: "Haleem Pots",
      amount: 60,
      lat: 31.5204,
      lng: 74.3587,
      pickupLocation: "Model Town",
      collectBy: futureCollectBy,
      imageUrl: "https://ik.imagekit.io/demo/haleem.jpg",
    },
  });
  const donation3Id = create3Res.data.donation.id;

  drainEvents();
  const editRes = await apiFetch(baseUrl, `/donations/${donation3Id}`, {
    method: "PATCH",
    token: donorToken,
    body: { title: "Haleem Pots (Updated)", amount: 75 },
  });
  assert.equal(editRes.status, 200);
  assert.equal(editRes.data.donation.title, "Haleem Pots (Updated)");

  const editEvents = drainEvents();
  assertNoOtpInSocketEvents(editEvents);
  assert.ok(editEvents.some((e) => e.room === "user:donor:1" && e.event === "donation:updated"));
  assert.ok(editEvents.some((e) => e.room === "user:volunteer:10" && e.event === "donation:updated"));

  // Volunteer claims donation 3 then releases back to available -> previous claimer and org get notified
  await apiFetch(baseUrl, `/donations/${donation3Id}`, {
    method: "PATCH",
    token: vol1Token,
    body: { status: "claimed" },
  });
  drainEvents();
  const releaseRes = await apiFetch(baseUrl, `/donations/${donation3Id}`, {
    method: "PATCH",
    token: vol1Token,
    body: { status: "available" },
  });
  assert.equal(releaseRes.status, 200);
  assert.equal(releaseRes.data.donation.status, "available");

  const releaseEvents = drainEvents();
  assertNoOtpInSocketEvents(releaseEvents);
  assert.ok(releaseEvents.some((e) => e.room === "user:donor:1" && e.payload.status === "available"));
  assert.ok(releaseEvents.some((e) => e.room === "user:volunteer:10" && e.payload.status === "available"));
  assert.ok(releaseEvents.some((e) => e.room === "user:organization:100" && e.payload.status === "available"));

  drainEvents();
  const deleteRes = await apiFetch(baseUrl, `/donations/${donation3Id}`, {
    method: "DELETE",
    token: donorToken,
  });
  assert.equal(deleteRes.status, 200);

  const deleteEvents = drainEvents();
  assertNoOtpInSocketEvents(deleteEvents);
  assert.ok(deleteEvents.some((e) => e.room === "user:donor:1" && e.event === "donation:deleted" && e.payload.donationId === donation3Id));
  assert.ok(deleteEvents.some((e) => e.room === "user:volunteer:10" && e.event === "donation:deleted" && e.payload.donationId === donation3Id));
});
