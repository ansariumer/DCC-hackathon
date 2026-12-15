import Application, { allowedStatuses, rejectionReasons } from "../models/Application.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const updateApplicationStatus = asyncHandler(async (req, res) => {
  const { status, rejectionReasonCode, note } = req.body;
  if (!allowedStatuses.includes(status)) return res.status(400).json({ success: false, message: "Invalid application status." });
  const application = await Application.findOne({ applicationId: req.params.applicationId });
  if (!application) return res.status(404).json({ success: false, message: "Application not found." });
  if (["Approved", "Rejected"].includes(application.status)) {
    return res.status(409).json({ success: false, message: "A final application status cannot be changed." });
  }
  if (status === "Rejected") {
    if (!rejectionReasons[rejectionReasonCode]) {
      return res.status(400).json({ success: false, message: "A valid rejection reason code is required." });
    }
    application.rejectionReasonCode = rejectionReasonCode;
    application.rejectionReason = rejectionReasons[rejectionReasonCode];
  } else {
    application.rejectionReasonCode = undefined;
    application.rejectionReason = undefined;
  }
  if (typeof note === "string") application.staffNote = note;
  application.status = status;
  application.statusHistory.push({ status, note: note || "", changedAt: new Date() });
  await application.save();
  res.json({ success: true, data: { applicationId: application.applicationId, status: application.status } });
});
