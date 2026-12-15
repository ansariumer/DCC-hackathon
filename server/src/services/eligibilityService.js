export function calculateAge(dateOfBirth) {
  if (!dateOfBirth) return null;
  const birth = new Date(dateOfBirth);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const monthDiff = today.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

export function evaluateEligibility(scheme, applicant) {
  const rules = scheme.eligibilityRules || {};
  const reasons = [];
  const age = calculateAge(applicant.dateOfBirth);

  if (rules.minAge != null && (age == null || age < Number(rules.minAge))) {
    reasons.push(`The minimum age for this scheme is ${rules.minAge}.`);
  }
  if (rules.maxAge != null && (age == null || age > Number(rules.maxAge))) {
    reasons.push(`The maximum age for this scheme is ${rules.maxAge}.`);
  }
  if (rules.allowedOccupations?.length && !rules.allowedOccupations.includes(applicant.occupation)) {
    reasons.push("This scheme is limited to eligible occupations.");
  }
  if (rules.allowedEducationLevels?.length && !rules.allowedEducationLevels.includes(applicant.education)) {
    reasons.push("Your education level does not meet this scheme's requirement.");
  }
  if (rules.maxAnnualIncome != null && Number(applicant.annualFamilyIncome) > Number(rules.maxAnnualIncome)) {
    reasons.push(`Annual family income must not exceed INR ${Number(rules.maxAnnualIncome).toLocaleString("en-IN")}.`);
  }
  if (rules.minFamilyMembers != null && Number(applicant.familyMembers) < Number(rules.minFamilyMembers)) {
    reasons.push(`A minimum of ${rules.minFamilyMembers} family member(s) is required.`);
  }
  if (rules.maxFamilyMembers != null && Number(applicant.familyMembers) > Number(rules.maxFamilyMembers)) {
    reasons.push(`A maximum of ${rules.maxFamilyMembers} family member(s) is allowed.`);
  }
  if (rules.requiredState && applicant.state !== rules.requiredState) {
    reasons.push(`This scheme is limited to residents of ${rules.requiredState}.`);
  }
  if (rules.requiresFarmer && applicant.occupation !== "Farmer") {
    reasons.push("This scheme is limited to farmers.");
  }
  if (rules.requiresStudent && applicant.occupation !== "Student") {
    reasons.push("This scheme is limited to students.");
  }
  if (rules.requiresLandOwnership && applicant.additionalDetails?.landOwnership !== true) {
    reasons.push("Land ownership is required for this scheme.");
  }
  return { eligible: reasons.length === 0, reasons };
}
