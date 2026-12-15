import Scheme from "../models/Scheme.js";
import { evaluateEligibility } from "../services/eligibilityService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const checkEligibility = asyncHandler(async (req, res) => {
  const { schemeId, applicant } = req.body;
  if (!schemeId || !applicant) return res.status(400).json({ success: false, message: "schemeId and applicant are required." });
  const scheme = await Scheme.findOne({ _id: schemeId, isActive: true });
  if (!scheme) return res.status(404).json({ success: false, message: "Scheme not found." });
  const result = evaluateEligibility(scheme, applicant);
  res.json({
    success: true,
    data: {
      eligible: result.eligible,
      reasons: result.reasons,
      scheme: { id: scheme._id, name: scheme.name },
    },
  });
});
