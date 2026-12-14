"use client";

import { useState, useEffect, useCallback } from "react";
import {
  createVolunteer,
  getAvailableDonations,
  getMyOrganization,
  getOrganizationClaims,
  getVolunteers,
  removeVolunteer,
  updateOrganizationProfile,
  verifyOrganization,
  verifyVolunteer,
} from "@/lib/api";

function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getCollectByTimestamp(value) {
  const ms = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(ms) ? ms : Number.POSITIVE_INFINITY;
}

function isExpiringUrgently(value, windowMinutes = 90) {
  const ms = value ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(ms)) return false;
  const remaining = ms - Date.now();
  return remaining > 0 && remaining <= windowMinutes * 60 * 1000;
}

function getClaimStatusMeta(item) {
  if (item.status === "rejected") {
    return {
      label: "Rejected at pickup",
      className: "bg-[#FEE2E2] text-[#B91C1C]",
    };
  }
  if (item.status === "delivered") {
    return {
      label: "Delivered",
      className: "bg-[#E5F4EC] text-[#207A51]",
    };
  }
  if (item.status === "collected") {
    return {
      label: "OTP verified · Collected",
      className: "bg-[#E5F4EC] text-[#207A51]",
    };
  }
  if (item.isOtpVerified) {
    return {
      label: "OTP verified · Inspecting",
      className: "bg-[#FEF2E2] text-[#B5681E]",
    };
  }
  return {
    label: "Awaiting pickup OTP",
    className: "bg-[#FEF2E2] text-[#B5681E]",
  };
}

export function OrgDashboard({ initialOrg, onLogout }) {
  const [org, setOrg] = useState(initialOrg);
  const [activeTab, setActiveTab] = useState("volunteers");
  const [volunteers, setVolunteers] = useState([]);
  const [claims, setClaims] = useState([]);
  const [availableSurplus, setAvailableSurplus] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [bannerMsg, setBannerMsg] = useState({ type: "", text: "" });
  const [verifyingOrg, setVerifyingOrg] = useState(false);

  // Volunteer creation form
  const [vName, setVName] = useState("");
  const [vEmail, setVEmail] = useState("");
  const [vPhone, setVPhone] = useState("");
  const [vAddress, setVAddress] = useState("");
  const [vPassword, setVPassword] = useState("");
  const [creatingVolunteer, setCreatingVolunteer] = useState(false);
  const [volunteerSearch, setVolunteerSearch] = useState("");
  const [busyVolunteerId, setBusyVolunteerId] = useState(null);

  // Organization profile form
  const [pName, setPName] = useState(initialOrg?.name || "");
  const [pPhone, setPPhone] = useState(initialOrg?.phone || "");
  const [pAddress, setPAddress] = useState(initialOrg?.address || "");
  const [pRegNo, setPRegNo] = useState(initialOrg?.registrationNumber || "");
  const [savingProfile, setSavingProfile] = useState(false);

  const applyDashboardResponses = useCallback(
    ([orgRes, volRes, claimsRes, allDonationsRes]) => {
      const fetchedOrg = orgRes?.organization || orgRes?.user;
      if (fetchedOrg) {
        setOrg(fetchedOrg);
        setPName(fetchedOrg.name || "");
        setPPhone(fetchedOrg.phone || "");
        setPAddress(fetchedOrg.address || "");
        setPRegNo(fetchedOrg.registrationNumber || "");
      }
      setVolunteers(Array.isArray(volRes?.volunteers) ? volRes.volunteers : []);
      setClaims(Array.isArray(claimsRes?.donations) ? claimsRes.donations : []);
      const allList = Array.isArray(allDonationsRes?.donations)
        ? allDonationsRes.donations
        : [];
      const sortedSurplus = allList
        .filter((d) => d.status === "available" && getCollectByTimestamp(d.collectBy) > Date.now())
        .sort((a, b) => getCollectByTimestamp(a.collectBy) - getCollectByTimestamp(b.collectBy));
      setAvailableSurplus(sortedSurplus);
    },
    []
  );

  const loadDashboardData = useCallback(async () => {
    setLoadingData(true);
    try {
      const responses = await Promise.all([
        getMyOrganization(),
        getVolunteers(),
        getOrganizationClaims(),
        getAvailableDonations(),
      ]);
      applyDashboardResponses(responses);
    } catch (err) {
      setBannerMsg({ type: "error", text: err.message || "Failed to load dashboard data." });
    } finally {
      setLoadingData(false);
    }
  }, [applyDashboardResponses]);

  useEffect(() => {
    let active = true;
    Promise.all([
      getMyOrganization(),
      getVolunteers(),
      getOrganizationClaims(),
      getAvailableDonations(),
    ])
      .then((responses) => {
        if (active) applyDashboardResponses(responses);
      })
      .catch((err) => {
        if (active) {
          setBannerMsg({ type: "error", text: err.message || "Failed to load dashboard data." });
        }
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => {
      active = false;
    };
  }, [applyDashboardResponses]);

  const handleVerifySelfOrg = async () => {
    if (!org?.id || verifyingOrg) return;
    setVerifyingOrg(true);
    setBannerMsg({ type: "", text: "" });
    try {
      const res = await verifyOrganization(org.id, true);
      if (res?.organization) {
        setOrg(res.organization);
      }
      setBannerMsg({
        type: "success",
        text: `${org.name} is now verified. You can create and manage volunteer accounts.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: err.message || "Verification failed." });
    } finally {
      setVerifyingOrg(false);
    }
  };

  const handleCreateVolunteer = async (e) => {
    e.preventDefault();
    setBannerMsg({ type: "", text: "" });

    if (!org?.isVerified) {
      setBannerMsg({
        type: "error",
        text: "Verify your organization first before creating volunteer accounts.",
      });
      return;
    }
    if (!vName.trim() || !vEmail.trim() || !vPhone.trim() || !vAddress.trim()) {
      setBannerMsg({ type: "error", text: "All volunteer fields are required." });
      return;
    }
    if (vPassword.length < 6) {
      setBannerMsg({ type: "error", text: "Volunteer password must be at least 6 characters." });
      return;
    }

    setCreatingVolunteer(true);
    try {
      const res = await createVolunteer({
        name: vName.trim(),
        email: vEmail.trim().toLowerCase(),
        phone: vPhone.trim(),
        address: vAddress.trim(),
        password: vPassword,
      });
      if (res?.volunteer) {
        setVolunteers((prev) => [res.volunteer, ...prev]);
      }
      setVName("");
      setVEmail("");
      setVPhone("");
      setVAddress("");
      setVPassword("");
      setBannerMsg({
        type: "success",
        text: `Volunteer account created for ${res?.volunteer?.name || "volunteer"}. They can now sign in on the mobile app.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: err.message || "Could not create volunteer account." });
    } finally {
      setCreatingVolunteer(false);
    }
  };

  const handleToggleVolunteerStatus = async (volunteer) => {
    if (busyVolunteerId) return;
    setBusyVolunteerId(volunteer.id);
    setBannerMsg({ type: "", text: "" });
    try {
      const nextState = !volunteer.isVerified;
      const res = await verifyVolunteer(volunteer.id, nextState);
      if (res?.volunteer) {
        setVolunteers((prev) =>
          prev.map((item) => (item.id === volunteer.id ? res.volunteer : item))
        );
      }
      setBannerMsg({
        type: "success",
        text: nextState
          ? `${volunteer.name} verified and active.`
          : `${volunteer.name} suspended from claiming food.`,
      });
    } catch (err) {
      setBannerMsg({ type: "error", text: err.message || "Could not update volunteer status." });
    } finally {
      setBusyVolunteerId(null);
    }
  };

  const handleDeleteVolunteer = async (volunteer) => {
    if (busyVolunteerId) return;
    const confirmed = window.confirm(
      `Remove volunteer account for ${volunteer.name}? They will no longer be able to sign in.`
    );
    if (!confirmed) return;

    setBusyVolunteerId(volunteer.id);
    setBannerMsg({ type: "", text: "" });
    try {
      await removeVolunteer(volunteer.id);
      setVolunteers((prev) => prev.filter((item) => item.id !== volunteer.id));
      setBannerMsg({ type: "success", text: `Removed volunteer ${volunteer.name}.` });
    } catch (err) {
      setBannerMsg({ type: "error", text: err.message || "Could not remove volunteer." });
    } finally {
      setBusyVolunteerId(null);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setBannerMsg({ type: "", text: "" });
    if (!pName.trim() || !pPhone.trim() || !pAddress.trim()) {
      setBannerMsg({ type: "error", text: "Name, phone, and address are required." });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await updateOrganizationProfile({
        name: pName.trim(),
        phone: pPhone.trim(),
        address: pAddress.trim(),
        registrationNumber: pRegNo.trim(),
      });
      if (res?.organization) {
        setOrg(res.organization);
      }
      setBannerMsg({ type: "success", text: "Organization profile updated." });
    } catch (err) {
      setBannerMsg({ type: "error", text: err.message || "Could not update profile." });
    } finally {
      setSavingProfile(false);
    }
  };

  const verifiedVolunteersCount = volunteers.filter((v) => v.isVerified).length;
  const totalMealsClaimed = claims.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const filteredVolunteers = volunteers.filter((v) => {
    const q = volunteerSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      v.name?.toLowerCase().includes(q) ||
      v.email?.toLowerCase().includes(q) ||
      v.phone?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-[#F7F5EE] text-[#192621]">
      {/* Top Bar */}
      <header className="border-b border-[#EDEBE2] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#144D3D] text-lg font-extrabold text-white">
              A
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold tracking-tight text-[#192621]">
                  {org?.name || "Organization Portal"}
                </h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    org?.isVerified
                      ? "bg-[#E5F4EC] text-[#207A51]"
                      : "bg-[#FCF2E5] text-[#B5681E]"
                  }`}
                >
                  {org?.isVerified ? "Verified Organization" : "Pending Verification"}
                </span>
              </div>
              <p className="text-xs text-[#5C6D63]">
                {org?.address} · Amanah Organization Dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={loadDashboardData}
              className="rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-xs font-bold text-[#192621] transition hover:bg-[#EDEBE2]"
            >
              {loadingData ? "Refreshing..." : "Refresh"}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 transition hover:bg-red-100"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Pending Verification Banner */}
        {org && !org.isVerified && (
          <div className="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-[#F2D5B1] bg-[#FCF2E5] p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-sm font-extrabold text-[#B5681E]">
                Organization verification required
              </h2>
              <p className="mt-1 text-xs text-[#7C4B1B]">
                Verify your organization profile to unlock creating volunteer accounts and claiming food donations.
              </p>
            </div>
            <button
              type="button"
              disabled={verifyingOrg}
              onClick={handleVerifySelfOrg}
              className="shrink-0 rounded-xl bg-[#144D3D] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#0D362B] disabled:opacity-60"
            >
              {verifyingOrg ? "Verifying..." : "Verify Organization (v1)"}
            </button>
          </div>
        )}

        {/* Status Feedback Banner */}
        {bannerMsg.text && (
          <div
            className={`mb-5 rounded-xl border px-4 py-3 text-sm font-medium ${
              bannerMsg.type === "error"
                ? "border-red-200 bg-red-50 text-red-700"
                : "border-[#C8DBD0] bg-[#E3ECE6] text-[#144D3D]"
            }`}
          >
            {bannerMsg.text}
          </div>
        )}

        {/* KPI Cards */}
        <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-[#EDEBE2] bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[#8D9B92]">
              Total Volunteers
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#192621]">{volunteers.length}</p>
          </div>
          <div className="rounded-2xl border border-[#EDEBE2] bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[#8D9B92]">
              Verified Active
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#207A51]">
              {verifiedVolunteersCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#EDEBE2] bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[#8D9B92]">
              Claimed Rescues
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#144D3D]">{claims.length}</p>
          </div>
          <div className="rounded-2xl border border-[#EDEBE2] bg-white p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-[#8D9B92]">
              Meals Claimed
            </p>
            <p className="mt-1 text-2xl font-extrabold text-[#B5681E]">{totalMealsClaimed}</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap gap-2">
          {[
            { id: "volunteers", label: `Volunteers (${volunteers.length})` },
            { id: "claims", label: `Claimed Donations (${claims.length})` },
            { id: "surplus", label: `Available Surplus (${availableSurplus.length})` },
            { id: "profile", label: "Organization Profile" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                activeTab === tab.id
                  ? "bg-[#144D3D] text-white"
                  : "border border-[#EDEBE2] bg-white text-[#5C6D63] hover:text-[#192621]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab 1: Volunteers Management */}
        {activeTab === "volunteers" && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Create Volunteer Form */}
            <div className="rounded-2xl border border-[#EDEBE2] bg-white p-6 lg:col-span-5">
              <h2 className="text-base font-extrabold text-[#192621]">
                Create Volunteer Account
              </h2>
              <p className="mt-1 text-xs text-[#5C6D63]">
                Create credentials for your organization&apos;s volunteers so they can sign in on the Amanah mobile app.
              </p>

              <form onSubmit={handleCreateVolunteer} className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#192621]">
                    Full Name
                  </label>
                  <input
                    type="text"
                    value={vName}
                    onChange={(e) => setVName(e.target.value)}
                    placeholder="e.g. Bilal Ahmed"
                    className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#192621]">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={vEmail}
                    onChange={(e) => setVEmail(e.target.value)}
                    placeholder="bilal@org.pk"
                    className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#192621]">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={vPhone}
                    onChange={(e) => setVPhone(e.target.value)}
                    placeholder="03001234567"
                    className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#192621]">
                    Address
                  </label>
                  <input
                    type="text"
                    value={vAddress}
                    onChange={(e) => setVAddress(e.target.value)}
                    placeholder="Lahore"
                    className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#192621]">
                    Password (for Volunteer Login)
                  </label>
                  <input
                    type="password"
                    value={vPassword}
                    onChange={(e) => setVPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creatingVolunteer || !org?.isVerified}
                  className="w-full rounded-xl bg-[#144D3D] py-2.5 text-sm font-bold text-white transition hover:bg-[#0D362B] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creatingVolunteer ? "Creating..." : "Create Volunteer Account"}
                </button>
              </form>
            </div>

            {/* Volunteers Directory */}
            <div className="rounded-2xl border border-[#EDEBE2] bg-white p-6 lg:col-span-7">
              <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-extrabold text-[#192621]">
                    Managed Volunteers
                  </h2>
                  <p className="text-xs text-[#5C6D63]">
                    Verify, suspend, or remove volunteer accounts linked to {org?.name}.
                  </p>
                </div>

                <input
                  type="search"
                  value={volunteerSearch}
                  onChange={(e) => setVolunteerSearch(e.target.value)}
                  placeholder="Search name, email, phone..."
                  className="rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3 py-1.5 text-xs outline-none focus:border-[#144D3D] focus:bg-white"
                />
              </div>

              {filteredVolunteers.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#DDDACE] bg-[#F7F5EE] p-8 text-center">
                  <p className="text-sm font-bold text-[#192621]">
                    {volunteers.length === 0
                      ? "No volunteer accounts yet"
                      : "No matching volunteers"}
                  </p>
                  <p className="mt-1 text-xs text-[#5C6D63]">
                    {volunteers.length === 0
                      ? "Use the form on the left to issue your first volunteer login."
                      : "Try clearing your search filter."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredVolunteers.map((v) => {
                    const isBusy = busyVolunteerId === v.id;
                    return (
                      <div
                        key={v.id}
                        className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EDEBE2] bg-[#F7F5EE]/60 p-4 sm:flex-row sm:items-center"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-bold text-[#192621]">{v.name}</p>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                v.isVerified
                                  ? "bg-[#E5F4EC] text-[#207A51]"
                                  : "bg-[#FCF2E5] text-[#B5681E]"
                              }`}
                            >
                              {v.isVerified ? "Verified" : "Suspended"}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#5C6D63]">{v.email}</p>
                          <p className="text-xs text-[#8D9B92]">
                            {v.phone} · {v.address}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleVolunteerStatus(v)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition disabled:opacity-50 ${
                              v.isVerified
                                ? "border border-[#F2D5B1] bg-[#FCF2E5] text-[#B5681E] hover:bg-[#F7E5CE]"
                                : "bg-[#144D3D] text-white hover:bg-[#0D362B]"
                            }`}
                          >
                            {v.isVerified ? "Suspend" : "Activate"}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteVolunteer(v)}
                            className="rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-bold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Claimed Donations */}
        {activeTab === "claims" && (
          <div className="rounded-2xl border border-[#EDEBE2] bg-white p-6">
            <h2 className="text-base font-extrabold text-[#192621]">
              Donations Claimed by Your Volunteers
            </h2>
            <p className="mt-1 text-xs text-[#5C6D63]">
              Food surplus listings claimed by {org?.name} volunteers for community distribution.
            </p>

            {claims.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#DDDACE] bg-[#F7F5EE] p-8 text-center">
                <p className="text-sm font-bold text-[#192621]">No claimed donations yet</p>
                <p className="mt-1 text-xs text-[#5C6D63]">
                  When your volunteers claim surplus food on the mobile app, it appears here.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {claims.map((item) => {
                  const statusMeta = getClaimStatusMeta(item);
                  return (
                    <div
                      key={item.id}
                      className="flex gap-4 rounded-2xl border border-[#EDEBE2] bg-[#F7F5EE]/60 p-4"
                    >
                      {item.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="h-20 w-20 shrink-0 rounded-xl object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="truncate text-sm font-bold text-[#192621]">
                            {item.title}
                          </h3>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${statusMeta.className}`}
                            >
                              {statusMeta.label}
                            </span>
                            <span className="rounded-full bg-[#E3ECE6] px-2.5 py-0.5 text-[11px] font-bold text-[#144D3D]">
                              {item.amount} meals
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-[#5C6D63]">
                          Donor: {item.donorName || "Donor"} ({item.donorPhone || "N/A"})
                        </p>
                        <p className="truncate text-xs text-[#5C6D63]">
                          Pickup: {item.pickupLocation || item.donorAddress}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-[#144D3D]">
                          Claimed by: {item.claimerName || "Volunteer"} · Collect by{" "}
                          {formatDateTime(item.collectBy)}
                        </p>
                        {item.status === "rejected" && item.rejectionReason && (
                          <p className="mt-1.5 rounded-lg bg-[#FEF2E2] px-2.5 py-1.5 text-xs font-medium text-[#B91C1C]">
                            Rejection reason: {item.rejectionReason}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Available Surplus */}
        {activeTab === "surplus" && (
          <div className="rounded-2xl border border-[#EDEBE2] bg-white p-6">
            <h2 className="text-base font-extrabold text-[#192621]">
              Available Food Surplus Feed
            </h2>
            <p className="mt-1 text-xs text-[#5C6D63]">
              Sorted by soonest expiry deadline so the most urgent surplus for volunteers appears first.
            </p>

            {availableSurplus.length === 0 ? (
              <div className="mt-4 rounded-2xl border border-dashed border-[#DDDACE] bg-[#F7F5EE] p-8 text-center">
                <p className="text-sm font-bold text-[#192621]">No available surplus right now</p>
                <p className="mt-1 text-xs text-[#5C6D63]">
                  New listings posted by donors will appear here automatically on refresh.
                </p>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {availableSurplus.map((item) => (
                  <div
                    key={item.id}
                    className="flex gap-4 rounded-2xl border border-[#EDEBE2] bg-[#F7F5EE]/60 p-4"
                  >
                    {item.imageUrl && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="h-20 w-20 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="truncate text-sm font-bold text-[#192621]">
                          {item.title}
                        </h3>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {isExpiringUrgently(item.collectBy) && (
                            <span className="rounded-full bg-[#FEF2E2] px-2 py-0.5 text-[10px] font-bold text-[#B5681E]">
                              Expiring soon
                            </span>
                          )}
                          <span className="rounded-full bg-[#E5F4EC] px-2.5 py-0.5 text-[11px] font-bold text-[#207A51]">
                            {item.amount} meals
                          </span>
                        </div>
                      </div>
                      <p className="mt-1 text-xs text-[#5C6D63]">
                        Donor: {item.donorName || "Donor"}
                      </p>
                      <p className="truncate text-xs text-[#5C6D63]">
                        Pickup: {item.pickupLocation || item.donorAddress}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-[#B5681E]">
                        Collect by {formatDateTime(item.collectBy)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Organization Profile */}
        {activeTab === "profile" && (
          <div className="mx-auto max-w-2xl rounded-2xl border border-[#EDEBE2] bg-white p-6">
            <h2 className="text-base font-extrabold text-[#192621]">
              Organization Details
            </h2>
            <p className="mt-1 text-xs text-[#5C6D63]">
              Keep your organization&apos;s contact and distribution address up to date.
            </p>

            <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-bold text-[#192621]">
                  Organization Name
                </label>
                <input
                  type="text"
                  value={pName}
                  onChange={(e) => setPName(e.target.value)}
                  className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#192621]">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    value={pPhone}
                    onChange={(e) => setPPhone(e.target.value)}
                    className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#192621]">
                    Registration Number
                  </label>
                  <input
                    type="text"
                    value={pRegNo}
                    onChange={(e) => setPRegNo(e.target.value)}
                    className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[#192621]">
                  Distribution Address
                </label>
                <input
                  type="text"
                  value={pAddress}
                  onChange={(e) => setPAddress(e.target.value)}
                  className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-3.5 py-2 text-sm outline-none focus:border-[#144D3D] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-xl bg-[#144D3D] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#0D362B] disabled:opacity-60"
              >
                {savingProfile ? "Saving..." : "Save Profile Changes"}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
