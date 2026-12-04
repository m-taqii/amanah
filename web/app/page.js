"use client";

import { useEffect, useState } from "react";
import { OrgAuthCard } from "@/components/OrgAuthCard";
import { OrgDashboard } from "@/components/OrgDashboard";
import { getMyOrganization, getStoredToken, setStoredToken } from "@/lib/api";

export default function Home() {
  const [organization, setOrganization] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      Promise.resolve().then(() => setCheckingAuth(false));
      return;
    }

    let active = true;
    getMyOrganization()
      .then((res) => {
        if (!active) return;
        setOrganization(res?.organization || res?.user || null);
      })
      .catch(() => {
        if (!active) return;
        setStoredToken(null);
        setOrganization(null);
      })
      .finally(() => {
        if (active) setCheckingAuth(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleLogout = () => {
    setStoredToken(null);
    setOrganization(null);
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F5EE]">
        <div className="rounded-2xl border border-[#EDEBE2] bg-white px-6 py-4 text-sm font-semibold text-[#5C6D63]">
          Loading Amanah Organization Portal...
        </div>
      </div>
    );
  }

  if (organization) {
    return <OrgDashboard initialOrg={organization} onLogout={handleLogout} />;
  }

  return (
    <div className="min-h-screen bg-[#F7F5EE]">
      <div className="mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12">
        {/* Brand & Value Prop Column */}
        <div className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2.5 rounded-full border border-[#C8DBD0] bg-[#E3ECE6] px-4 py-1.5">
            <span className="h-2 w-2 rounded-full bg-[#144D3D]" />
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#144D3D]">
              Amanah · Partner Organization Portal
            </span>
          </div>

          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-[#192621] sm:text-5xl">
            Good food.
            <br />
            Verified distribution.
          </h1>

          <p className="max-w-lg text-base leading-relaxed text-[#5C6D63]">
            Register your welfare organization, issue login credentials for your
            field volunteers, and coordinate surplus food rescues from Lahore
            donors to families who need them.
          </p>

          <div className="grid gap-3 pt-2 sm:grid-cols-2">
            <div className="rounded-2xl border border-[#EDEBE2] bg-white p-4">
              <p className="text-sm font-bold text-[#144D3D]">
                1. Issue Volunteer Logins
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5C6D63]">
                Volunteers don&apos;t self-register. Create, verify, or suspend
                their mobile accounts directly here.
              </p>
            </div>
            <div className="rounded-2xl border border-[#EDEBE2] bg-white p-4">
              <p className="text-sm font-bold text-[#144D3D]">
                2. Track Claimed Surplus
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5C6D63]">
                Monitor incoming donor listings and every meal batch claimed by
                your organization&apos;s team.
              </p>
            </div>
          </div>
        </div>

        {/* Auth Card Column */}
        <div className="lg:col-span-6">
          <OrgAuthCard onAuthSuccess={(org) => setOrganization(org)} />
        </div>
      </div>
    </div>
  );
}
