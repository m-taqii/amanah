import crypto from "crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import {
  createDonor,
  findDonorByEmail,
  findDonorById,
  findDonorByPhone,
  updateDonor,
} from "../repositories/donor.repo.js";
import {
  createOrganization,
  findOrganizationByEmail,
  findOrganizationById,
  findOrganizationByPhone,
  updateOrganization,
} from "../repositories/organization.repo.js";
import {
  createVolunteer,
  findVolunteerByEmail,
  findVolunteerById,
  findVolunteerByPhone,
  updateVolunteer,
} from "../repositories/volunteer.repo.js";

export const REPO_BY_ROLE = {
  donor: {
    create: createDonor,
    findByEmail: findDonorByEmail,
    findByPhone: findDonorByPhone,
    findById: findDonorById,
    update: updateDonor,
  },
  volunteer: {
    create: createVolunteer,
    findByEmail: findVolunteerByEmail,
    findByPhone: findVolunteerByPhone,
    findById: findVolunteerById,
    update: updateVolunteer,
  },
  organization: {
    create: createOrganization,
    findByEmail: findOrganizationByEmail,
    findByPhone: findOrganizationByPhone,
    findById: findOrganizationById,
    update: updateOrganization,
  },
};

export function generateInviteCode(name = "ORG") {
  const prefix =
    name
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 3) || "ORG";
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${rand}`;
}

export function omitPassword(record) {
  if (!record) return null;
  const { password: _, ...safe } = record;
  return safe;
}

export function sanitizeOrgSummary(org, includeInviteCode = false) {
  if (!org) return null;
  const { password: _, inviteCode, ...rest } = org;
  return includeInviteCode ? { ...rest, inviteCode } : rest;
}

export async function formatAccountResponse(role, record) {
  const safeRecord = omitPassword(record);

  if (role === "organization") {
    const orgPayload = sanitizeOrgSummary(record, true);
    return {
      ...orgPayload,
      role: "organization",
      organizationId: record.id,
      organizationName: record.name,
      organization: orgPayload,
    };
  }

  if (role === "volunteer") {
    const org = await findOrganizationById(record.organizationId);
    const orgSummary = sanitizeOrgSummary(org, false);
    return {
      ...safeRecord,
      role: "volunteer",
      organizationName: orgSummary?.name || null,
      organization: orgSummary,
    };
  }

  return {
    ...safeRecord,
    role: "donor",
  };
}

export function validateCommonRegistrationFields(body) {
  const cleanName = body.name?.trim();
  const cleanEmail = body.email?.trim().toLowerCase();
  const cleanPhone = body.phone?.trim();
  const cleanAddress = body.address?.trim();
  const password = body.password;

  if (!cleanName || !cleanEmail || !password || !cleanPhone || !cleanAddress) {
    return { error: "Name, email, phone, password, and address are required" };
  }

  return { cleanName, cleanEmail, cleanPhone, cleanAddress, password };
}

export async function checkDuplicateCredentials(role, email, phone) {
  const repo = REPO_BY_ROLE[role];
  const [existingByEmail, existingByPhone] = await Promise.all([
    repo.findByEmail(email),
    repo.findByPhone(phone),
  ]);

  if (existingByEmail) return "An account with this email already exists";
  if (existingByPhone) return "An account with this phone number already exists";
  return null;
}

export async function findAccountByIdentifier(rawIdentifier, preferredRole) {
  const isEmail = rawIdentifier.includes("@");
  const normalizedEmail = rawIdentifier.toLowerCase();
  const digits = rawIdentifier.replace(/\D/g, "");

  const rolesToSearch =
    preferredRole && REPO_BY_ROLE[preferredRole]
      ? [preferredRole]
      : ["donor", "volunteer", "organization"];

  for (const role of rolesToSearch) {
    const repo = REPO_BY_ROLE[role];
    if (isEmail) {
      const match = await repo.findByEmail(normalizedEmail);
      if (match) return { role, record: match };
    } else {
      let match = await repo.findByPhone(rawIdentifier);
      if (!match && digits.length >= 10 && digits !== rawIdentifier) {
        match = await repo.findByPhone(digits);
      }
      if (match) return { role, record: match };
    }
  }
  return null;
}

export function signAuthToken(id, role) {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, { expiresIn: "7d" });
}

export function createLoginHandler(role) {
  return async function loginForRole(req, res) {
    const { email, phone, identifier, password } = req.body;

    try {
      if (!password) {
        return res.status(400).json({ message: "Password is required" });
      }

      const rawIdentifier = (identifier || email || phone || "").trim();
      if (!rawIdentifier) {
        return res.status(400).json({ message: "Email or phone number is required" });
      }

      const found = await findAccountByIdentifier(rawIdentifier, role);
      if (!found) {
        return res.status(404).json({
          message: `No ${role} account found with provided email or phone`,
        });
      }

      if (found.record.isBlocked) {
        return res.status(403).json({ message: "Account is blocked" });
      }

      const isPasswordValid = await bcrypt.compare(password, found.record.password);
      if (!isPasswordValid) {
        return res.status(401).json({ message: "Invalid password" });
      }

      const token = signAuthToken(found.record.id, role);
      const safeUser = await formatAccountResponse(role, found.record);
      return res.status(200).json({ message: "Login successful", user: safeUser, token });
    } catch (error) {
      console.error(`${role} login error:`, error);
      return res.status(500).json({ message: "Internal server error" });
    }
  };
}

export function createGetMeHandler(role) {
  return async function getMeForRole(req, res) {
    try {
      if (req.user?.role !== role) {
        return res.status(403).json({ message: `Only ${role} accounts can access this resource` });
      }

      const repo = REPO_BY_ROLE[role];
      const record = await repo.findById(req.user.id);
      if (!record) {
        return res.status(404).json({ message: "Account not found" });
      }

      const safeUser = await formatAccountResponse(role, record);
      return res.status(200).json({
        message: "Account found successfully",
        user: safeUser,
        ...(role === "organization" ? { organization: safeUser.organization } : {}),
      });
    } catch (error) {
      console.error(`${role} getMe error:`, error);
      return res.status(500).json({ message: "Internal server error" });
    }
  };
}

export function createUpdateProfileHandler(role) {
  return async function updateProfileForRole(req, res) {
    try {
      if (req.user?.role !== role || !req.user?.id) {
        return res.status(403).json({ message: `Only ${role} accounts can update this profile` });
      }

      const repo = REPO_BY_ROLE[role];
      const existing = await repo.findById(req.user.id);
      if (!existing) {
        return res.status(404).json({ message: "Account not found" });
      }

      const { name, phone, address, registrationNumber } = req.body;
      const updates = {};

      if (name !== undefined) {
        const cleanName = name.trim();
        if (!cleanName) {
          return res.status(400).json({ message: "Name cannot be empty" });
        }
        updates.name = cleanName.slice(0, 255);
      }

      if (phone !== undefined) {
        const cleanPhone = phone.trim();
        if (!cleanPhone) {
          return res.status(400).json({ message: "Phone number cannot be empty" });
        }
        if (cleanPhone !== existing.phone) {
          const phoneOwner = await repo.findByPhone(cleanPhone);
          if (phoneOwner && phoneOwner.id !== req.user.id) {
            return res.status(400).json({ message: "Phone number is already in use" });
          }
        }
        updates.phone = cleanPhone.slice(0, 255);
      }

      if (address !== undefined) {
        const cleanAddress = address.trim();
        if (!cleanAddress) {
          return res.status(400).json({ message: "Address cannot be empty" });
        }
        updates.address = cleanAddress.slice(0, 255);
      }

      if (role === "organization" && registrationNumber !== undefined) {
        updates.registrationNumber = registrationNumber.trim() || null;
      }

      if (Object.keys(updates).length === 0) {
        return res.status(400).json({ message: "No valid profile fields provided" });
      }

      const updatedRecord = await repo.update(req.user.id, updates);
      const safeUser = await formatAccountResponse(role, updatedRecord);

      return res.status(200).json({
        message: "Profile updated successfully",
        user: safeUser,
        ...(role === "organization" ? { organization: safeUser.organization } : {}),
      });
    } catch (error) {
      console.error(`${role} updateProfile error:`, error);
      return res.status(500).json({ message: "Internal server error" });
    }
  };
}
