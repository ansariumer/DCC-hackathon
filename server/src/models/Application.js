import mongoose from "mongoose";

export const allowedStatuses = ["Submitted", "In Progress", "In Review", "Approved", "Rejected"];
export const rejectionReasons = {
  DETAILS_MISMATCH: "Details in the submitted documents do not match the information entered in the application.",
  DOCUMENT_EXPIRED: "A submitted document has expired.",
  DOCUMENT_NOT_AUTHORIZED: "A submitted document could not be accepted as valid or authorized.",
  WRONG_DOCUMENT: "An incorrect document was submitted.",
  DOCUMENT_MISSING_UNREADABLE: "A required document is missing or unreadable.",
  SCHEME_REQUIREMENT_NOT_MET: "The application does not meet a scheme-specific requirement after document review.",
};

const applicationSchema = new mongoose.Schema({
  applicationId: { type: String, required: true, unique: true, index: true },
  scheme: { type: mongoose.Schema.Types.ObjectId, ref: "Scheme", required: true, index: true },
  schemeName: { type: String, required: true },
  applicant: {
    fullName: String,
    email: String,
    phone: String,
    dateOfBirth: Date,
    gender: String,
    address: String,
    state: String,
    district: String,
    pinCode: String,
    education: String,
    occupation: String,
    annualFamilyIncome: Number,
    familyMembers: Number,
    additionalDetails: mongoose.Schema.Types.Mixed,
  },
  documents: [{
    documentType: String,
    originalName: String,
    storageKey: String,
    mimeType: String,
    size: Number,
    uploadedAt: Date,
  }],
  eligibility: {
    checked: { type: Boolean, default: true },
    eligible: { type: Boolean, default: true },
    checkedAt: Date,
  },
  status: { type: String, enum: allowedStatuses, default: "Submitted", index: true },
  rejectionReasonCode: { type: String, enum: Object.keys(rejectionReasons) },
  rejectionReason: String,
  staffNote: String,
  statusHistory: [{
    status: { type: String, enum: allowedStatuses, required: true },
    note: String,
    changedAt: { type: Date, default: Date.now },
  }],
  submittedAt: { type: Date, default: Date.now },
}, { timestamps: true });

applicationSchema.index({ submittedAt: -1 });

export default mongoose.model("Application", applicationSchema);
