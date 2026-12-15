import { AlertTriangle, Building2, Check, Clock3, Landmark, Send } from "lucide-react";

const STAGE_META = [
  { key: "submitted", label: "Submitted", icon: Send },
  { key: "institute", label: "Institute", icon: Building2 },
  { key: "ddo", label: "DDO", icon: Landmark },
  { key: "pfms_npci", label: "PFMS / NPCI", icon: Clock3 },
  { key: "failed", label: "Needs action", icon: AlertTriangle },
];

export default function RootProbeStageTracker({
  stages = [],
  currentStage = "submitted",
  applicationId = "",
  issue = "",
  onDiagnose,
}) {
  const currentIndex = Math.max(
    0,
    STAGE_META.findIndex((stage) => stage.key === currentStage),
  );

  return (
    <section className="tracker-card" aria-labelledby="tracker-title">
      <div className="tracker-heading">
        <div>
          <p className="eyebrow">Root Probe</p>
          <h2 id="tracker-title">Application journey</h2>
        </div>
        {applicationId && <span className="application-id">{applicationId}</span>}
      </div>

      <div className="stage-track" role="list" aria-label="Application stages">
        {STAGE_META.map((stage, index) => {
          const Icon = stage.icon;
          const completed = index < currentIndex;
          const current = index === currentIndex;
          return (
            <div
              className={`stage ${completed ? "completed" : ""} ${current ? "current" : ""}`}
              role="listitem"
              key={stage.key}
            >
              <div className="stage-marker" aria-label={`${stage.label}: ${completed ? "complete" : current ? "current" : "pending"}`}>
                {completed ? <Check size={17} /> : <Icon size={17} />}
              </div>
              <span>{stage.label}</span>
            </div>
          );
        })}
      </div>

      {issue && (
        <div className="issue-banner" role="status">
          <AlertTriangle size={18} />
          <div>
            <strong>Potential bottleneck</strong>
            <p>{issue}</p>
          </div>
        </div>
      )}

      {onDiagnose && (
        <button className="primary-button" type="button" onClick={onDiagnose}>
          <AlertTriangle size={18} />
          Diagnose delay
        </button>
      )}
    </section>
  );
}
