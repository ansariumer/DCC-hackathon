import { useState } from "react";
import { Check, Clock3, Search } from "lucide-react";
import { trackApplication } from "../services/api";

const statuses = ["Submitted", "In Progress", "In Review", "Approved", "Rejected"];

export default function TrackApplicationPage() {
  const [applicationId, setApplicationId] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (!applicationId.trim()) {
      setError("Enter an application ID.");
      return;
    }
    setLoading(true);
    setError("");
    setResult(null);
    try {
      const payload = await trackApplication(applicationId.trim());
      setResult(payload.data);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  };

  const currentIndex = result ? statuses.indexOf(result.status) : -1;
  return (
    <main className="page-container">
      <section className="track-header">
        <p className="eyebrow">Application lookup</p>
        <h1>Track Your Application</h1>
        <p>Enter the application ID provided after submission.</p>
      </section>
      <form className="track-form" onSubmit={submit}>
        <label htmlFor="application-id">Application ID</label>
        <div>
          <input id="application-id" value={applicationId} onChange={(event) => setApplicationId(event.target.value)} placeholder="WEL-EXAMPLE-ID"/>
          <button className="primary-button" type="submit" disabled={loading}><Search size={17}/>{loading ? "Searching..." : "Track"}</button>
        </div>
      </form>
      {error && <p className="api-error" role="alert">{error}</p>}
      {result && (
        <section className="tracking-result" aria-live="polite">
          <div className="tracking-summary">
            <div><span>Application ID</span><strong>{result.applicationId}</strong></div>
            <div><span>Scheme</span><strong>{result.schemeName}</strong></div>
            <div><span>Current status</span><strong>{result.status}</strong></div>
            <div><span>Submitted</span><strong>{new Date(result.submittedAt).toLocaleString()}</strong></div>
            <div><span>Last updated</span><strong>{new Date(result.updatedAt).toLocaleString()}</strong></div>
          </div>
          <div className="status-timeline" aria-label={`Application status: ${result.status}`}>
            {statuses.map((status, index) => {
              const completed = index <= currentIndex;
              const current = index === currentIndex;
              return (
                <div className={`status-step ${completed ? "completed" : ""} ${current ? "current" : ""}`} key={status}>
                  <span className="status-marker">{completed ? <Check size={15}/> : <Clock3 size={14}/>}</span>
                  <strong>{status}</strong>
                </div>
              );
            })}
          </div>
          {result.status === "Rejected" && <div className="rejection-box"><strong>Rejection reason</strong><p>{result.rejectionReason}</p></div>}
        </section>
      )}
    </main>
  );
}
