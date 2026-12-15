import { useState } from "react";
import { ArrowLeft, CheckCircle2, UploadCloud, XCircle } from "lucide-react";
import { checkEligibility, submitApplication } from "../services/api";

const initialApplicant = {
  fullName: "", email: "", phone: "", dateOfBirth: "", gender: "", address: "", state: "",
  district: "", pinCode: "", education: "", occupation: "", annualFamilyIncome: "",
  familyMembers: "", additionalDetails: { landOwnership: false, course: "" },
};

export default function EligibilityFlow({ scheme, onBack, onApplied }) {
  const [applicant, setApplicant] = useState(initialApplicant);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null);
  const [files, setFiles] = useState({});
  const [loading, setLoading] = useState(false);
  const [submitError, setSubmitError] = useState("");

  const update = (event) => {
    const { name, value, type, checked } = event.target;
    setApplicant((current) => {
      if (name === "landOwnership") return { ...current, additionalDetails: { ...current.additionalDetails, landOwnership: checked } };
      if (name === "course") return { ...current, additionalDetails: { ...current.additionalDetails, course: value } };
      return { ...current, [name]: type === "number" ? value : value };
    });
  };

  const validate = () => {
    const next = {};
    if (applicant.fullName.trim().length < 2) next.fullName = "Enter at least 2 characters.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicant.email)) next.email = "Enter a valid email address.";
    if (!/^(\+91[- ]?)?[6-9]\d{9}$/.test(applicant.phone)) next.phone = "Enter a valid 10-digit Indian mobile number.";
    if (!applicant.dateOfBirth) next.dateOfBirth = "Date of birth is required.";
    if (!["Male", "Female", "Other"].includes(applicant.gender)) next.gender = "Select a gender.";
    if (applicant.address.trim().length < 5) next.address = "Enter a full residential address.";
    if (!applicant.state.trim()) next.state = "State is required.";
    if (!applicant.district.trim()) next.district = "District is required.";
    if (!/^\d{6}$/.test(applicant.pinCode)) next.pinCode = "Enter a 6-digit PIN code.";
    if (!applicant.education) next.education = "Select education level.";
    if (!applicant.occupation) next.occupation = "Select occupation.";
    if (applicant.annualFamilyIncome === "" || Number(applicant.annualFamilyIncome) < 0) next.annualFamilyIncome = "Enter a non-negative income.";
    if (!Number.isInteger(Number(applicant.familyMembers)) || Number(applicant.familyMembers) < 1) next.familyMembers = "Enter a positive family member count.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const onCheck = async (event) => {
    event.preventEvent?.();
    event.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setSubmitError("");
    try {
      const payload = await checkEligibility(scheme._id, {
        ...applicant,
        annualFamilyIncome: Number(applicant.annualFamilyIncome),
        familyMembers: Number(applicant.familyMembers),
      });
      setResult(payload.data);
      setFiles({});
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async () => {
    setLoading(true);
    setSubmitError("");
    try {
      const payload = await submitApplication(scheme._id, applicant, files);
      onApplied(payload.data);
    } catch (error) {
      setSubmitError(error.message);
    } finally {
      setLoading(false);
    }
  };

  const fieldError = (name) => errors[name] ? <span className="field-error">{errors[name]}</span> : null;

  if (result && !result.eligible) {
    return (
      <section className="flow-card">
        <button className="text-button" type="button" onClick={() => setResult(null)}><ArrowLeft size={16}/> Edit details</button>
        <div className="result-banner negative"><XCircle size={28}/><div><h2>You do not currently meet the eligibility criteria</h2><p>{scheme.name}</p></div></div>
        <ul className="reason-list">{result.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
        <button className="secondary-button" type="button" onClick={onBack}>Search another scheme</button>
      </section>
    );
  }

  if (result?.eligible) {
    const requiredDocuments = scheme.requiredDocuments.filter((document) => document.required);
    return (
      <section className="flow-card">
        <div className="result-banner positive"><CheckCircle2 size={28}/><div><h2>Eligible based on the submitted information</h2><p>{scheme.name}</p></div></div>
        <p className="disclaimer">This indication is based on the demo rules. Final approval rests with the sanctioning authority.</p>
        <h3>Upload required PDF documents</h3>
        <div className="upload-grid">
          {requiredDocuments.map((document) => (
            <label className="upload-field" key={document.documentType}>
              <span><UploadCloud size={18}/>{document.label}</span>
              <small>{document.description}</small>
              <input type="file" accept="application/pdf,.pdf" onChange={(event) => setFiles((current) => ({ ...current, [document.documentType]: event.target.files[0] }))}/>
              {files[document.documentType] && <strong className="file-name">{files[document.documentType].name}</strong>}
            </label>
          ))}
        </div>
        {submitError && <p className="api-error" role="alert">{submitError}</p>}
        <div className="flow-actions">
          <button className="secondary-button" type="button" onClick={() => setResult(null)}>Back</button>
          <button className="primary-button" type="button" disabled={loading || requiredDocuments.some((document) => !files[document.documentType])} onClick={onSubmit}>
            {loading ? "Submitting..." : "Submit Application"}
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="flow-card">
      <button className="text-button" type="button" onClick={onBack}><ArrowLeft size={16}/> Scheme details</button>
      <h2>Check eligibility for {scheme.name}</h2>
      <form onSubmit={onCheck} noValidate>
        <div className="form-grid">
          <label>Full name<input name="fullName" value={applicant.fullName} onChange={update}/>{fieldError("fullName")}</label>
          <label>Email address<input name="email" type="email" value={applicant.email} onChange={update}/>{fieldError("email")}</label>
          <label>Phone number<input name="phone" value={applicant.phone} onChange={update} placeholder="9876543210"/>{fieldError("phone")}</label>
          <label>Date of birth<input name="dateOfBirth" type="date" value={applicant.dateOfBirth} onChange={update}/>{fieldError("dateOfBirth")}</label>
          <fieldset><legend>Gender</legend><div className="radio-row">{["Male", "Female", "Other"].map((gender) => <label key={gender}><input type="radio" name="gender" value={gender} checked={applicant.gender === gender} onChange={update}/>{gender}</label>)}</div>{fieldError("gender")}</fieldset>
          <label>State<input name="state" value={applicant.state} onChange={update}/>{fieldError("state")}</label>
          <label>District<input name="district" value={applicant.district} onChange={update}/>{fieldError("district")}</label>
          <label>PIN code<input name="pinCode" inputMode="numeric" maxLength="6" value={applicant.pinCode} onChange={update}/>{fieldError("pinCode")}</label>
          <label>Education<select name="education" value={applicant.education} onChange={update}><option value="">Select</option>{["Secondary","Higher Secondary","Undergraduate","Postgraduate","Other"].map((value) => <option key={value}>{value}</option>)}</select>{fieldError("education")}</label>
          <label>Occupation<select name="occupation" value={applicant.occupation} onChange={update}><option value="">Select</option>{["Student","Farmer","Worker","Senior","Unemployed","Other"].map((value) => <option key={value}>{value}</option>)}</select>{fieldError("occupation")}</label>
          <label>Annual family income (INR)<input name="annualFamilyIncome" type="number" min="0" value={applicant.annualFamilyIncome} onChange={update}/>{fieldError("annualFamilyIncome")}</label>
          <label>Family members<input name="familyMembers" type="number" min="1" value={applicant.familyMembers} onChange={update}/>{fieldError("familyMembers")}</label>
          <label className="full-field">Full residential address<textarea name="address" rows="3" value={applicant.address} onChange={update}/>{fieldError("address")}</label>
          {scheme.eligibilityRules?.requiresLandOwnership && <label className="full-field checkbox-field"><input type="checkbox" name="landOwnership" checked={applicant.additionalDetails.landOwnership} onChange={update}/> I own or have a recognized land record</label>}
        </div>
        {submitError && <p className="api-error" role="alert">{submitError}</p>}
        <button className="primary-button" type="submit" disabled={loading}>{loading ? "Checking..." : "Check Eligibility"}</button>
      </form>
    </section>
  );
}
