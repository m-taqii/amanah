import bcrypt from "bcrypt";
import {
  checkDuplicateCredentials,
  createGetMeHandler,
  createLoginHandler,
  createUpdateProfileHandler,
  formatAccountResponse,
  signAuthToken,
  validateCommonRegistrationFields,
} from "../lib/account.helper.js";
import { createDonor } from "../repositories/donor.repo.js";

export async function registerDonor(req, res) {
  try {
    const validated = validateCommonRegistrationFields(req.body);
    if (validated.error) {
      return res.status(400).json({ message: validated.error });
    }

    const { cleanName, cleanEmail, cleanPhone, cleanAddress, password } = validated;
    const duplicateMsg = await checkDuplicateCredentials("donor", cleanEmail, cleanPhone);
    if (duplicateMsg) {
      return res.status(400).json({ message: duplicateMsg });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const createdDonor = await createDonor({
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      phone: cleanPhone,
      address: cleanAddress,
      profilePicture: req.body.profilePicture || "",
    });

    const token = signAuthToken(createdDonor.id, "donor");
    const safeUser = await formatAccountResponse("donor", createdDonor);

    return res.status(201).json({
      message: "Donor account created successfully",
      user: safeUser,
      token,
    });
  } catch (error) {
    console.error("Register donor error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

export const loginDonor = createLoginHandler("donor");
export const getDonorMe = createGetMeHandler("donor");
export const updateDonorProfile = createUpdateProfileHandler("donor");
