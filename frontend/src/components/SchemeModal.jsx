import { useEffect } from "react";
import { X } from "lucide-react";

export default function SchemeModal({ scheme, onClose, onCheckEligibility }) {
  useEffect(() => {
    if (!scheme) return undefined;
    const handleEscape = (event) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", handleEscape);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "";
    };
  }, [scheme, onClose]);

  if (!scheme) return null;
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="scheme-modal-title">
        <div className="modal-header">
          <div>
            <span className="demo-label">Demo scheme</span>
            <h2 id="scheme-modal-title">{scheme.name}</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close scheme details"><X size={20} /></button>
        </div>
        <div className="modal-content">
          <p className="category-pill">{scheme.category}</p>
          <h3>About this scheme</h3>
          <p>{scheme.description}</p>
          <h3>Illustrative benefits</h3>
          <ul>{(scheme.benefits || []).map((benefit) => <li key={benefit}>{benefit}</li>)}</ul>
          <h3>Eligibility criteria</h3>
          <ul>
            {scheme.eligibilityRules?.minAge != null && <li>Minimum age: {scheme.eligibilityRules.minAge}</li>}
            {scheme.eligibilityRules?.maxAge != null && <li>Maximum age: {scheme.eligibilityRules.maxAge}</li>}
            {scheme.eligibilityRules?.allowedOccupations?.length > 0 && <li>Occupation: {scheme.eligibilityRules.allowedOccupations.join(", ")}</li>}
            {scheme.eligibilityRules?.allowedEducationLevels?.length > 0 && <li>Education: {scheme.eligibilityRules.allowedEducationLevels.join(", ")}</li>}
            {scheme.eligibilityRules?.maxAnnualIncome != null && <li>Maximum annual family income: INR {scheme.eligibilityRules.maxAnnualIncome.toLocaleString("en-IN")}</li>}
            {scheme.eligibilityRules?.requiredState && <li>Resident state: {scheme.eligibilityRules.requiredState}</li>}
            {scheme.eligibilityRules?.minFamilyMembers != null && <li>Minimum family members: {scheme.eligibilityRules.minFamilyMembers}</li>}
            {scheme.eligibilityRules?.requiresLandOwnership && <li>Land ownership is required</li>}
          </ul>
          <h3>Required PDF documents</h3>
          <ul>{(scheme.requiredDocuments || []).filter((doc) => doc.required).map((doc) => <li key={doc.documentType}><strong>{doc.label}:</strong> {doc.description}</li>)}</ul>
          <p className="disclaimer">This is a sample eligibility result only. Final approval rests with the relevant sanctioning authority.</p>
        </div>
        <div className="modal-actions">
          <button type="button" className="secondary-button" onClick={onClose}>Close</button>
          <button type="button" className="primary-button" onClick={() => onCheckEligibility(scheme)}>Check Eligibility</button>
        </div>
      </section>
    </div>
  );
}
