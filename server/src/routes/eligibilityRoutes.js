import { Router } from "express";
import { body } from "express-validator";
import { checkEligibility } from "../controllers/eligibilityController.js";
import { validateRequest } from "../middleware/validateRequest.js";

const router = Router();
router.post("/check", [
  body("schemeId").isMongoId().withMessage("A valid scheme ID is required."),
  body("applicant.fullName").trim().isLength({ min: 2, max: 100 }).withMessage("Enter a valid full name."),
  body("applicant.email").isEmail().normalizeEmail(),
  body("applicant.phone").matches(/^(\+91[- ]?)?[6-9]\d{9}$/).withMessage("Enter a valid 10-digit Indian phone number."),
  body("applicant.dateOfBirth").isISO8601().withMessage("Enter a valid date of birth."),
  body("applicant.gender").isIn(["Male", "Female", "Other"]),
  body("applicant.address").trim().isLength({ min: 5, max: 300 }),
  body("applicant.state").trim().notEmpty(),
  body("applicant.district").trim().notEmpty(),
  body("applicant.pinCode").matches(/^\d{6}$/),
  body("applicant.annualFamilyIncome").isFloat({ min: 0 }),
  body("applicant.familyMembers").isInt({ min: 1, max: 30 }),
], validateRequest, checkEligibility);
export default router;
