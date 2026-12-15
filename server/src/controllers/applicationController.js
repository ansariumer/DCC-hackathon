import fs from "node:fs/promises";
import Scheme from "../models/Scheme.js";
import Application from "../models/Application.js";
import { evaluateEligibility } from "../services/eligibilityService.js";
import { generateApplicationId } from "../services/applicationIdService.js";
import { asyncHandler } from "../utils/asyncHandler.js";

async function cleanupFiles(files = []) {
  await Promise.all(files.map((file) => fs.unlink(file.path).catch(() => {})));
}

function cleanApplicant(applicant) {
  return {
    fullName: applicant.fullName,
    email: applicant.email,
    phone: applicant.phone,
    dateOfBirth: applicant.dateOfBirth ? new Date(applicant.dateOfBirth) : undefined,
    gender: applicant.gender,
    address: applicant.address,
    state: applicant.state,
    district: applicant.district,
    pinCode: applicant.pinCode,
    education: applicant.education,
    occupation: applicant.occupation,
    annualFamilyIncome: Number(applicant.annualFamilyIncome),
    familyMembers: Number(applicant.familyMembers),
    additionalDetails: applicant.additionalDetails || {},
  };
}

export const submitApplication = asyncHandler(async (req, res) => {
  let eligibilityData;
  try {
    eligibilityData = JSON.parse(req.body.eligibilityData || "{}");
  } catch {
    await cleanupFiles(req.files);
    return res.status(400).json({ success: false, message: "Eligibility data is malformed." });
  }

  const schemeId = req.body.schemeId;
  if (!schemeId) {
    await cleanupFiles(req.files);
    return res.status(400).json({ success: false, message: "schemeId is required." });
  }

  const applicant = cleanApplicant(eligibilityData.applicant || {});
  const invalid =
    !applicant.fullName || applicant.fullName.trim().length < 2 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicant.email || "") ||
    !/^(\+91[- ]?)?[6-9]\d{9}$/.test(applicant.phone || "") ||
    !applicant.dateOfBirth || Number.isNaN(applicant.dateOfBirth.getTime()) ||
    !["Male", "Female", "Other"].includes(applicant.gender) ||
    !applicant.address || applicant.address.trim().length < 5 ||
    !applicant.state || !applicant.district ||
    !/^\d{6}$/.test(applicant.pinCode || "") ||
    !applicant.education || !applicant.occupation ||
    !Number.isFinite(applicant.annualFamilyIncome) || applicant.annualFamilyIncome < 0 ||
    !Number.isInteger(applicant.familyMembers) || applicant.familyMembers < 1;
  if (invalid) {
    await cleanupFiles(req.files);
    return res.status(400).json({ success: false, message: "Applicant details are missing or invalid." });
  }

  const scheme = await Scheme.findOne({ _id: schemeId, isActive: true });
  if (!scheme) {
    await cleanupFiles(req.files);
    return res.status(404).json({ success: false, message: "Scheme not found." });
  }

  const eligibility = evaluateEligibility(scheme, applicant);
  if (!eligibility.eligible) {
    await cleanupFiles(req.files);
    return res.status(400).json({ success: false, message: "The applicant is not eligible for this scheme.", reasons: eligibility.reasons });
  }

  const requiredTypes = scheme.requiredDocuments.filter((document) => document.required).map((document) => document.documentType);
  const received = new Set();
  const documents = [];

  for (const file of req.files || []) {
    const documentType = file.fieldname;
    if (!requiredTypes.includes(documentType)) {
      await cleanupFiles(req.files);
      return res.status(400).json({ success: false, message: `Unexpected document field: ${documentType}.` });
    }
    const header = await fs.readFile(file.path);
    if (header.length < 5 || header.subarray(0, 5).toString("latin1") !== "%PDF-") {
      await cleanupFiles(req.files);
      return res.status(400).json({ success: false, message: "A document does not contain a valid PDF header." });
    }
    received.add(documentType);
    documents.push({
      documentType,
      originalName: file.originalname,
      storageKey: file.filename,
      mimeType: file.mimetype,
      size: file.size,
      uploadedAt: new Date(),
    });
  }

  const missing = requiredTypes.filter((documentType) => !received.has(documentType));
  if (missing.length) {
    await cleanupFiles(req.files);
    return res.status(400).json({ success: false, message: "All required PDF documents must be uploaded.", missing });
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const application = await Application.create({
        applicationId: generateApplicationId(),
        scheme: scheme._id,
        schemeName: scheme.name,
        applicant,
        documents,
        eligibility: { checked: true, eligible: true, checkedAt: new Date() },
        status: "Submitted",
        statusHistory: [{ status: "Submitted", note: "Application submitted.", changedAt: new Date() }],
        submittedAt: new Date(),
      });
      return res.status(201).json({
        success: true,
        message: "Application submitted successfully",
        data: { applicationId: application.applicationId, status: application.status, submittedAt: application.submittedAt },
      });
    } catch (error) {
      if (error?.code !== 11000) {
        await cleanupFiles(req.files);
        throw error;
      }
    }
  }
  await cleanupFiles(req.files);
  res.status(500).json({ success: false, message: "Could not generate a unique application ID." });
});

export const trackApplication = asyncHandler(async (req, res) => {
  const applicationId = String(req.params.applicationId).trim();
  const application = await Application.findOne({ applicationId }).select(
    "applicationId schemeName status submittedAt updatedAt rejectionReason statusHistory",
  );
  if (!application) {
    return res.status(404).json({ success: false, message: "No application was found with this application ID." });
  }
  const data = {
    applicationId: application.applicationId,
    schemeName: application.schemeName,
    status: application.status,
    submittedAt: application.submittedAt,
    updatedAt: application.updatedAt,
    statusHistory: application.statusHistory,
  };
  if (application.status === "Rejected") data.rejectionReason = application.rejectionReason;
  res.json({ success: true, data });
});
