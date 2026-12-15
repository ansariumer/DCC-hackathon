import { useEffect, useState } from "react";
import { AlertCircle, Copy, ExternalLink, LoaderCircle, X } from "lucide-react";

const fallbackDiagnosis = (applicationId, schemeName, currentStage, statusMessage) => ({
  root_cause: `${statusMessage || "The application is delayed"} A likely NPCI/KYC or DDO-side verification bottleneck needs checking.`,
  sla_status: "Action recommended",
  action_steps: [
    "Confirm your Aadhaar is seeded with the active bank account.",
    "Ask the institution/DDO to verify the application has been sanctioned.",
    "Escalate to the PFMS/NPCI helpdesk with the application reference.",
  ],
  grievance_letter: `Subject: Urgent status escalation for ${schemeName || "welfare application"} ${applicationId || ""}\n\nI am requesting an urgent review of my application. It is currently at the ${currentStage} stage and the portal shows: "${statusMessage || "Delayed"}". Please identify the pending NPCI, KYC, DDO, or document verification step and advise the corrective action.\n\nApplication ID: ${applicationId || "Not provided"}\n\nRegards,\nCitizen`,
});

export default function DelayModal({
  open,
  onClose,
  initialData = {},
  apiBaseUrl = "http://localhost:8000",
  language = "en",
}) {
  const [form, setForm] = useState({
    application_id: "",
    scheme_name: "",
    current_stage: "submitted",
    days_stuck: 7,
    status_message: "",
    language,
  });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setForm((previous) => ({ ...previous, ...initialData, language }));
      setResult(null);
      setError("");
    }
  }, [open, initialData, language]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => event.key === "Escape" && onClose();
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const updateField = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({
      ...previous,
      [name]: name === "days_stuck" ? Number(value) : value,
    }));
  };

  const diagnose = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const response = await fetch(`${apiBaseUrl}/api/tracker/diagnose`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!response.ok) throw new Error("The tracker service is unavailable.");
      setResult(await response.json());
    } catch {
      setResult(
        fallbackDiagnosis(
          form.application_id,
          form.scheme_name,
          form.current_stage,
          form.status_message,
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  const copyLetter = async () => {
    if (!result?.grievance_letter) return;
    await navigator.clipboard.writeText(result.grievance_letter);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby="delay-title">
        <div className="modal-header">
          <div>
            <p className="eyebrow">Root Probe</p>
            <h2 id="delay-title">Diagnose this delay</h2>
          </div>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form className="diagnosis-form" onSubmit={diagnose}>
          <div className="field-grid">
            <label>
              Application ID
              <input name="application_id" value={form.application_id} onChange={updateField} placeholder="MH20269941" />
            </label>
            <label>
              Scheme
              <input name="scheme_name" value={form.scheme_name} onChange={updateField} placeholder="MahaDBT Post-Matric" />
            </label>
            <label>
              Current stage
              <select name="current_stage" value={form.current_stage} onChange={updateField}>
                <option value="submitted">Submitted</option>
                <option value="institute">Institute</option>
                <option value="ddo">DDO</option>
                <option value="pfms_npci">PFMS / NPCI</option>
                <option value="failed">Failed / Needs action</option>
              </select>
            </label>
            <label>
              Days stuck
              <input name="days_stuck" type="number" min="0" value={form.days_stuck} onChange={updateField} />
            </label>
          </div>
          <label>
            Portal status message
            <textarea name="status_message" value={form.status_message} onChange={updateField} rows="3" placeholder="DBT Payment Failed - Aadhaar Not Seeded" />
          </label>
          {error && <p className="form-error"><AlertCircle size={16} /> {error}</p>}
          <button className="primary-button wide" type="submit" disabled={loading}>
            {loading ? <><LoaderCircle className="spin" size={18} /> Probing…</> : "Find the root cause"}
          </button>
        </form>

        {result && (
          <div className="diagnosis-result" aria-live="polite">
            <div className="result-status">
              <span>Likely root cause</span>
              <strong>{result.sla_status}</strong>
            </div>
            <p>{result.root_cause}</p>
            <ol>
              {result.action_steps?.map((step) => <li key={step}>{step}</li>)}
            </ol>
            <div className="letter">
              <div className="letter-heading">
                <strong>Grievance draft</strong>
                <button type="button" onClick={copyLetter}><Copy size={15} /> {copied ? "Copied" : "Copy"}</button>
              </div>
              <pre>{result.grievance_letter}</pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
