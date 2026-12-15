import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Link, useNavigate } from 'react-router-dom';
import EligibilityWizard from './pages/EligibilityWizard';
import SchemeCards from './pages/SchemeCards';
import PIIVault from './pages/PIIVault';
import RootProbeTracker from './components/RootProbeTracker';
import DelayModal from './components/DelayModal';
import KisanVoiceDialer from './components/KisanVoiceDialer';
import { ClipboardCheck, ShieldCheck, Home, Search, Mic } from 'lucide-react';

// Demo data for tracker
const demoApplications = [
  {
    application_id: 'MH20269941',
    scheme_name: 'PM-Kisan Samman Nidhi',
    current_stage: 'ddo',
    days_stuck: 18,
    status_message: 'DBT Payment Failed - Aadhaar Not Seeded'
  },
  {
    application_id: 'MH20268832',
    scheme_name: 'MahaDBT Post-Matric Scholarship',
    current_stage: 'pfms_npci',
    days_stuck: 12,
    status_message: 'Under PFMS Processing - NPCI Validation Pending'
  },
  {
    application_id: 'MH20267715',
    scheme_name: 'Namo Shetkari Mahasanman Nidhi',
    current_stage: 'institute',
    days_stuck: 5,
    status_message: 'Institute Verification Pending'
  }
];

function App() {
  return (
    <BrowserRouter>
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/eligibility" element={<EligibilityWizard />} />
          <Route path="/results" element={<ResultsPage />} />
          <Route path="/tracker" element={<TrackerPage />} />
          <Route path="/vault" element={<PIIVault />} />
          <Route path="/voice" element={<VoicePage />} />
        </Routes>
        <Footer />
      </div>
    </BrowserRouter>
  );
}

function Navbar() {
  const navItems = [
    { path: '/', label: 'Home', icon: Home },
    { path: '/eligibility', label: 'Eligibility', icon: ClipboardCheck },
    { path: '/tracker', label: 'Root-Probe', icon: Search },
    { path: '/vault', label: 'PII Vault', icon: ShieldCheck },
    { path: '/voice', label: 'Voice Helpline', icon: Mic },
  ];

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <Link to="/" className="flex items-center space-x-2">
            <div className="bg-blue-600 p-2 rounded-lg">
              <ClipboardCheck className="text-white w-6 h-6" />
            </div>
            <span className="text-xl font-bold text-slate-800 tracking-tight">YojanaTrace</span>
          </Link>

          <div className="flex items-center space-x-1">
            {navItems.map(({ path, label, icon: Icon }) => (
              <Link
                key={path}
                to={path}
                className="flex items-center px-3 py-2 rounded-md text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-blue-600 transition"
              >
                <Icon className="w-4 h-4 mr-2" />
                {label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
}

function HomePage() {
  return (
    <main className="max-w-7xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
      <div className="text-center mb-16">
        <h1 className="text-5xl font-extrabold text-slate-900 mb-4">
          Know Your Schemes. <span className="text-blue-600">Track Your Rights.</span>
        </h1>
        <p className="text-xl text-slate-500 max-w-2xl mx-auto">
          YojanaTrace helps students, farmers, vendors & workers check eligibility for 15+ Central & Maharashtra schemes,
          diagnose stuck applications, and auto-generate grievance letters — all with local PII protection.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 max-w-5xl mx-auto">
        <FeatureCard
          icon={ClipboardCheck}
          title="Eligibility Wizard"
          desc="Answer 5 questions → Get matched to schemes with official source URLs & verified dates."
          link="/eligibility"
          label="Start Check"
        />
        <FeatureCard
          icon={Search}
          title="Root-Probe Tracker"
          desc="Paste your App ID → We decode 'Under DDO', 'DBT Failed' into root causes & SLA breaches."
          link="/tracker"
          label="Track Now"
        />
        <FeatureCard
          icon={Mic}
          title="Kisan Voice Helpline"
          desc="Speak in Hindi/Marathi → Get conversational guidance on PM-Kisan, NPCI seeding, and more."
          link="/voice"
          label="Try Voice"
        />
      </div>

      {/* Demo Applications Quick Access */}
      <div className="mt-16 max-w-5xl mx-auto">
        <h2 className="text-2xl font-bold text-slate-800 text-center mb-8">Quick Demo: Pre-loaded Stuck Applications</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {demoApplications.map((app) => (
            <DemoAppCard key={app.application_id} app={app} />
          ))}
        </div>
      </div>
    </main>
  );
}

function FeatureCard({ icon: Icon, title, desc, link, label }) {
  const navigate = useNavigate();
  return (
    <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 hover:shadow-lg transition-shadow h-full">
      <div className="bg-blue-50 p-3 rounded-lg w-fit mb-5">
        <Icon className="w-6 h-6 text-blue-600" />
      </div>
      <h3 className="text-xl font-bold text-slate-800 mb-3">{title}</h3>
      <p className="text-slate-500 mb-6">{desc}</p>
      <button
        onClick={() => navigate(link)}
        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition"
      >
        {label}
      </button>
    </div>
  );
}

function DemoAppCard({ app }) {
  const navigate = useNavigate();
  return (
    <div className="bg-white p-6 rounded-2xl border border-slate-200 hover:border-blue-300 hover:shadow-md transition cursor-pointer"
      onClick={() => navigate(`/tracker?app=${app.application_id}`)}
    >
      <div className="flex items-center justify-between mb-3">
        <span className="bg-red-50 text-red-700 text-xs font-bold px-2 py-1 rounded">
          Stuck {app.days_stuck} days
        </span>
        <span className="text-xs text-slate-400">{app.current_stage.toUpperCase()}</span>
      </div>
      <h4 className="font-bold text-slate-800 mb-2">{app.scheme_name}</h4>
      <p className="text-sm text-slate-500 mb-4">{app.status_message}</p>
      <div className="flex items-center justify-between pt-3 border-t border-slate-100">
        <code className="text-xs bg-slate-100 px-2 py-1 rounded font-mono">{app.application_id}</code>
        <span className="text-sm font-medium text-blue-600">Analyze →</span>
      </div>
    </div>
  );
}

function ResultsPage() {
  // In a real app, this would read from URL state or context
  return (
    <main className="max-w-7xl mx-auto py-8 px-4">
      <div className="mb-8">
        <Link to="/eligibility" className="text-blue-600 hover:underline flex items-center text-sm">
          <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7"/></svg>
          Back to Wizard
        </Link>
      </div>
      <SchemeCards />
    </main>
  );
}

function TrackerPage() {
  const [selectedApp, setSelectedApp] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [diagnosis, setDiagnosis] = useState(null);

  // Check URL params for demo app
  const searchParams = new URLSearchParams(window.location.search);
  const appId = searchParams.get('app');
  const initialApp = demoApplications.find(a => a.application_id === appId) || demoApplications[0];

  const handleDiagnose = async (app) => {
    setSelectedApp(app);
    // Simulate API call to /api/tracker/diagnose
    const mockDiagnosis = {
      application_id: app.application_id,
      root_cause: 'Aadhaar not seeded with NPCI mapper — bank account not linked to Aadhaar for DBT routing.',
      sla_status: 'Breached (7-day SLA)',
      days_stuck: app.days_stuck,
      current_stage: app.current_stage,
      action_steps: [
        'Visit bank branch to seed Aadhaar with NPCI mapper',
        'Request bank to confirm Aadhaar-NPCI linking status',
        'Re-submit application or ask institute to re-verify',
        'Follow up with DDO for re-verification after seeding'
      ],
      grievance_letter: `To,\nThe Branch Manager,\n[Bank Name], [Branch Address]\n\nSubject: Urgent — Aadhaar Seeding with NPCI Mapper for DBT Disbursement (Application ID: ${app.application_id})\n\nRespected Sir/Madam,\n\nI, [Applicant Name], son/daughter of [Father's Name], holding Aadhaar No. XXXX-XXXX-1234, have applied for the ${app.scheme_name} scheme (Application ID: ${app.application_id}) on [Application Date].\n\nDespite successful verification at Institute and DDO levels, my application has been stuck at "${app.status_message}" for ${app.days_stuck} days, breaching the 7-day SLA for PFMS/NPCI processing.\n\nRoot Cause Analysis (via YojanaTrace Root-Probe):\n- The NPCI mapper does not have my Aadhaar linked to my bank account (A/C: XXXXXXXXXXXX).\n- Without this seeding, PFMS cannot route the DBT payment.\n\nRequested Action:\n1. Kindly seed my Aadhaar (XXXX-XXXX-1234) with the NPCI mapper for the above bank account immediately.\n2. Confirm the seeding status via NPCI portal.\n3. Re-trigger the DBT payment through PFMS.\n\nI request you to treat this as urgent as the SLA has been breached. Please confirm action taken within 48 hours.\n\nThank you.\n\nYours faithfully,\n[Applicant Name]\n[Mobile Number]\n[Date]`
    };
    setDiagnosis(mockDiagnosis);
    setShowModal(true);
  };

  return (
    <main className="max-w-7xl mx-auto py-8 px-4">
      <div className="mb-8">
        <h2 className="text-3xl font-extrabold text-slate-900">Root-Probe Application Tracker</h2>
        <p className="text-slate-500 mt-1">Probe beneath opaque status screens to expose hidden bottlenecks</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Sidebar - Demo Applications */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-4 space-y-3 sticky top-24 h-fit">
            <h3 className="font-bold text-slate-800 border-b border-slate-200 pb-3">Demo Applications</h3>
            {demoApplications.map((app) => (
              <button
                key={app.application_id}
                onClick={() => handleDiagnose(app)}
                className={`w-full text-left p-4 rounded-xl border transition ${selectedApp?.application_id === app.application_id
                  ? 'border-blue-500 bg-blue-50'
                  : 'border-slate-200 hover:border-blue-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-1 rounded">{app.days_stuck}d stuck</span>
                  <span className="text-xs text-slate-400 uppercase">{app.current_stage}</span>
                </div>
                <p className="font-medium text-slate-800 text-sm mb-1">{app.scheme_name}</p>
                <p className="text-xs text-slate-500 truncate">{app.status_message}</p>
                <code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded font-mono block mt-2">{app.application_id}</code>
              </button>
            ))}
          </div>
        </div>

        {/* Main Tracker View */}
        <div className="lg:col-span-2">
          {selectedApp ? (
            <RootProbeTracker application={selectedApp} onDiagnose={handleDiagnose} />
          ) : (
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-12 text-center">
              <Search className="w-12 h-12 mx-auto text-slate-300 mb-4" />
              <h3 className="text-xl font-bold text-slate-800 mb-2">Select an Application</h3>
              <p className="text-slate-500">Choose a demo application from the left or enter your App ID to begin root-cause analysis.</p>
            </div>
          )}
        </div>
      </div>

      <DelayModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        diagnosis={diagnosis}
      />
    </main>
  );
}

function VoicePage() {
  return (
    <main className="max-w-7xl mx-auto py-8 px-4">
      <div className="mb-8">
        <h2 className="text-3xl font-extrabold text-slate-900">किसान वॉयस हेल्पलाइन / Kisan Voice Helpline</h2>
        <p className="text-slate-500 mt-1">Conversational multi-turn Q&A for farmers — works offline via Web Speech API</p>
      </div>
      <div className="max-w-2xl mx-auto">
        <KisanVoiceDialer />
      </div>
    </main>
  );
}

function Footer() {
  return (
    <footer className="mt-12 py-8 bg-slate-100 border-t border-slate-200">
      <div className="max-w-7xl mx-auto px-4 text-center">
        <p className="text-sm text-slate-500">
          <strong>Indicative Eligibility Disclaimer:</strong> Eligibility results shown are indicative only based on rules.
          Final approval rests solely with the respective sanctioning authority.
        </p>
        <p className="text-xs text-slate-400 mt-2">
          Data sources verified from official .gov.in portals | PII masked locally in-browser | Built for CyberStrike 2026
        </p>
      </div>
    </footer>
  );
}

export default App;
