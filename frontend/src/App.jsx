import { useEffect, useState } from "react";
import { ChevronDown, Globe2, ShieldCheck, Sprout } from "lucide-react";
import DelayModal from "./components/DelayModal";
import KisanVoiceDialer from "./components/KisanVoiceDialer";
import RootProbeStageTracker from "./components/RootProbeStageTracker";

const fallbackDemos = [
  {
    persona: "Rohan (Student)",
    application_id: "MH20269941",
    scheme_name: "MahaDBT Post-Matric Scholarship",
    stages: ["submitted", "institute", "ddo", "pfms_npci"],
    current_stage: "pfms_npci",
    issue: "DBT Payment Failed - Aadhaar Not Seeded",
  },
  {
    persona: "Sunita (Farmer)",
    application_id: "PMK20268420",
    scheme_name: "PM Kisan",
    stages: ["submitted", "institute", "pfms_npci"],
    current_stage: "pfms_npci",
    issue: "NPCI beneficiary validation pending",
  },
];

export default function App() {
  const [language, setLanguage] = useState("en");
  const [demos, setDemos] = useState(fallbackDemos);
  const [selected, setSelected] = useState(fallbackDemos[0]);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    fetch("http://localhost:8000/api/tracker/demos")
      .then((response) => {
        if (!response.ok) throw new Error("Demo service unavailable");
        return response.json();
      })
      .then((items) => {
        if (Array.isArray(items) && items.length) setDemos(items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!demos.some((demo) => demo.application_id === selected.application_id)) {
      setSelected(demos[0]);
    }
  }, [demos, selected.application_id]);

  const openDelayModal = (initialData = {}) => {
    setModalOpen(true);
  };

  const voiceAction = (action) => {
    if (action.toLowerCase().includes("root probe")) setModalOpen(true);
  };

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark"><Sprout size={22} /></div>
          <div>
            <strong>YojanaTrace</strong>
            <span>Public welfare, made clear</span>
          </div>
        </div>
        <div className="header-actions">
          <ShieldCheck size={18} />
          <span>Private by design</span>
          <label className="language-picker">
            <Globe2 size={17} />
            <select value={language} onChange={(event) => setLanguage(event.target.value)} aria-label="Interface language">
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="mr">Marathi</option>
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
      </header>

      <main className="dashboard">
        <section className="dashboard-heading">
          <div>
            <p className="eyebrow">Application support</p>
            <h1>Track, diagnose, and resolve</h1>
          </div>
          <label className="persona-picker">
            Demo citizen
            <select
              value={selected.application_id}
              onChange={(event) => setSelected(demos.find((demo) => demo.application_id === event.target.value) || demos[0])}
            >
              {demos.map((demo) => (
                <option value={demo.application_id} key={demo.application_id}>
                  {demo.persona}
                </option>
              ))}
            </select>
          </label>
        </section>

        <div className="dashboard-grid">
          <RootProbeStageTracker
            stages={selected.stages || []}
            currentStage={selected.current_stage || "submitted"}
            applicationId={selected.application_id}
            issue={selected.issue}
            onDiagnose={() => openDelayModal({
              application_id: selected.application_id,
              scheme_name: selected.scheme_name || "",
              current_stage: selected.current_stage || "submitted",
              status_message: selected.issue || "",
            })}
          />
          <KisanVoiceDialer
            language={language === "hi" ? "hi-IN" : language === "mr" ? "mr-IN" : "en-IN"}
            onSuggestedAction={voiceAction}
          />
        </div>
      </main>

      <DelayModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        initialData={{
          application_id: selected.application_id,
          scheme_name: selected.scheme_name || "",
          current_stage: selected.current_stage || "submitted",
          status_message: selected.issue || "",
        }}
        language={language}
      />
    </div>
  );
}
