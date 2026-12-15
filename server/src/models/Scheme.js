import mongoose from "mongoose";

const documentSchema = new mongoose.Schema({
  documentType: { type: String, required: true, trim: true },
  label: { type: String, required: true, trim: true },
  description: { type: String, default: "" },
  required: { type: Boolean, default: true },
}, { _id: false });

const schemeSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  shortDescription: { type: String, required: true, trim: true },
  description: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  benefits: [{ type: String, trim: true }],
  eligibilityRules: {
    minAge: Number,
    maxAge: Number,
    allowedOccupations: [String],
    allowedEducationLevels: [String],
    maxAnnualIncome: Number,
    minFamilyMembers: Number,
    maxFamilyMembers: Number,
    requiredState: String,
    requiresFarmer: Boolean,
    requiresStudent: Boolean,
    requiresLandOwnership: Boolean,
  },
  requiredDocuments: [documentSchema],
  isActive: { type: Boolean, default: true },
  isDemo: { type: Boolean, default: true },
}, { timestamps: true });

schemeSchema.index({ isActive: 1, category: 1 });

export default mongoose.model("Scheme", schemeSchema);
