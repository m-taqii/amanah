"use client";

import { useState } from "react";
import { loginOrganization, registerOrganization, setStoredToken } from "@/lib/api";

export function OrgAuthCard({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [identifier, setIdentifier] = useState("");
  const [name, setName] = useState("");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (mode === "login") {
      if (!identifier.trim() || !password) {
        setError("Please enter your organization email/phone and password.");
        return;
      }

      setLoading(true);
      try {
        const res = await loginOrganization({
          identifier: identifier.trim(),
          password,
        });
        if (res?.token) {
          setStoredToken(res.token);
          onAuthSuccess(res.user);
        }
      } catch (err) {
        setError(err.message || "Could not sign in.");
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!name.trim() || !email.trim() || !phone.trim() || !address.trim()) {
      setError("Organization name, email, phone, and address are required.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Password and confirm password do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await registerOrganization({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        address: address.trim(),
        registrationNumber: registrationNumber.trim() || undefined,
        password,
      });
      if (res?.token) {
        setStoredToken(res.token);
        onAuthSuccess(res.user);
      }
    } catch (err) {
      setError(err.message || "Could not register organization.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-3xl border border-[#EDEBE2] bg-white p-6 shadow-sm sm:p-8">
      {/* Mode Switcher */}
      <div className="mb-6 grid grid-cols-2 gap-1.5 rounded-2xl bg-[#F2F0E7] p-1">
        <button
          type="button"
          onClick={() => switchMode("login")}
          className={`rounded-xl py-2.5 text-sm font-bold transition ${
            mode === "login"
              ? "bg-white text-[#144D3D] shadow-xs"
              : "text-[#5C6D63] hover:text-[#192621]"
          }`}
        >
          Organization Sign In
        </button>
        <button
          type="button"
          onClick={() => switchMode("register")}
          className={`rounded-xl py-2.5 text-sm font-bold transition ${
            mode === "register"
              ? "bg-white text-[#144D3D] shadow-xs"
              : "text-[#5C6D63] hover:text-[#192621]"
          }`}
        >
          Register Organization
        </button>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "login" ? (
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C6D63]">
              Email or Phone Number
            </label>
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="org@example.org or 0423XXXXXXX"
              className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-4 py-2.5 text-sm text-[#192621] outline-none transition focus:border-[#144D3D] focus:bg-white"
            />
          </div>
        ) : (
          <>
            <div>
              <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C6D63]">
                Organization Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Al-Khidmat Community Kitchen"
                className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-4 py-2.5 text-sm text-[#192621] outline-none transition focus:border-[#144D3D] focus:bg-white"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C6D63]">
                  Official Email
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contact@org.pk"
                  className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-4 py-2.5 text-sm text-[#192621] outline-none transition focus:border-[#144D3D] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C6D63]">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="03001234567"
                  className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-4 py-2.5 text-sm text-[#192621] outline-none transition focus:border-[#144D3D] focus:bg-white"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C6D63]">
                  Registration Number (Optional)
                </label>
                <input
                  type="text"
                  value={registrationNumber}
                  onChange={(e) => setRegistrationNumber(e.target.value)}
                  placeholder="SWD-LHR-XXXX"
                  className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-4 py-2.5 text-sm text-[#192621] outline-none transition focus:border-[#144D3D] focus:bg-white"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C6D63]">
                  Distribution Center Address
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Model Town, Lahore"
                  className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-4 py-2.5 text-sm text-[#192621] outline-none transition focus:border-[#144D3D] focus:bg-white"
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C6D63]">
            Password
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "login" ? "Enter your password" : "At least 6 characters"}
              className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-4 py-2.5 pr-16 text-sm text-[#192621] outline-none transition focus:border-[#144D3D] focus:bg-white"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#5C6D63] hover:text-[#144D3D]"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        {mode === "register" && (
          <div>
            <label className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-[#5C6D63]">
              Confirm Password
            </label>
            <input
              type={showPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your password"
              className="w-full rounded-xl border border-[#DDDACE] bg-[#F7F5EE] px-4 py-2.5 text-sm text-[#192621] outline-none transition focus:border-[#144D3D] focus:bg-white"
            />
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-[#144D3D] py-3 text-sm font-bold text-white transition hover:bg-[#0D362B] disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading
            ? "Please wait..."
            : mode === "login"
            ? "Sign In to Portal"
            : "Register Organization"}
        </button>
      </form>
    </div>
  );
}
