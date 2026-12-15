import React from 'react';
import { X, Download, Copy, Check, ExternalLink, AlertTriangle } from 'lucide-react';

const DelayModal = ({ isOpen, onClose, diagnosis }) => {
  if (!isOpen) return null;

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
  };

  const downloadLetter = (text, filename) => {
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto animate-fade-in">
        {/* Header */}
        <div className="flex items-start justify-between p-6 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div>
            <h3 className="text-2xl font-bold text-slate-900">Root-Probe Diagnosis & Grievance Letter</h3>
            <p className="text-slate-500 mt-1">Generated for Application: <span className="font-mono text-blue-600">{diagnosis?.application_id}</span></p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Root Cause */}
          <div className="bg-red-50 border border-red-200 rounded-xl p-5">
            <h4 className="font-bold text-red-800 flex items-center mb-3">
              <AlertTriangle className="w-5 h-5 mr-2" /> Root Cause Identified
            </h4>
            <p className="text-red-700 text-lg">{diagnosis?.root_cause || 'Aadhaar not seeded with NPCI mapper — bank account not linked to Aadhaar for DBT routing.'}</p>
          </div>

          {/* SLA Status */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-center">
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">SLA Status</p>
              <p className="font-bold text-red-600">{diagnosis?.sla_status || 'Breached (7-day SLA)'}</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-center">
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Days Stuck</p>
              <p className="font-bold text-slate-800">{diagnosis?.days_stuck || 18} days</p>
            </div>
            <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 text-center">
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Current Stage</p>
              <p className="font-medium text-blue-600 capitalize">{diagnosis?.current_stage || 'ddo'}</p>
            </div>
          </div>

          {/* Action Steps */}
          <div>
            <h4 className="font-bold text-slate-800 mb-3">Recommended Action Steps</h4>
            <div className="space-y-3">
              {diagnosis?.action_steps?.map((step, i) => (
                <div key={i} className="flex items-start p-3 bg-blue-50 border border-blue-100 rounded-lg">
                  <span className="bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold mr-3 flex-shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <p className="text-blue-800 text-sm">{step}</p>
                </div>
              )) || (
                <>
                  <div className="flex items-start p-3 bg-blue-50 border border-blue-100 rounded-lg">
                    <span className="bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold mr-3 flex-shrink-0 mt-0.5">1</span>
                    <p className="text-blue-800 text-sm">Visit bank branch to seed Aadhaar with NPCI mapper</p>
                  </div>
                  <div className="flex items-start p-3 bg-blue-50 border border-blue-100 rounded-lg">
                    <span className="bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold mr-3 flex-shrink-0 mt-0.5">2</span>
                    <p className="text-blue-800 text-sm">Request bank to confirm Aadhaar-NPCI linking status</p>
                  </div>
                  <div className="flex items-start p-3 bg-blue-50 border border-blue-100 rounded-lg">
                    <span className="bg-blue-600 text-white w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold mr-3 flex-shrink-0 mt-0.5">3</span>
                    <p className="text-blue-800 text-sm">Re-submit application or ask institute to re-verify</p>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Grievance Letter */}
          <div className="border-t border-slate-200 pt-6">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-bold text-slate-800">Auto-Generated Grievance Letter</h4>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyToClipboard(diagnosis?.grievance_letter)}
                  className="flex items-center px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition text-sm"
                >
                  <Copy className="w-4 h-4 mr-1" /> Copy
                </button>
                <button
                  onClick={() => downloadLetter(diagnosis?.grievance_letter, `grievance_${diagnosis?.application_id}.txt`)}
                  className="flex items-center px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition text-sm"
                >
                  <Download className="w-4 h-4 mr-1" /> Download
                </button>
              </div>
            </div>

            <div className="bg-slate-50 rounded-lg p-4 font-mono text-sm text-slate-700 max-h-96 overflow-y-auto whitespace-pre-wrap border border-slate-200">
              {diagnosis?.grievance_letter || `
To,
The Branch Manager,
[Bank Name], [Branch Address]

Subject: Urgent — Aadhaar Seeding with NPCI Mapper for DBT Disbursement (Application ID: MH20269941)

Respected Sir/Madam,

I, [Applicant Name], son/daughter of [Father's Name], holding Aadhaar No. XXXX-XXXX-1234, have applied for the PM-Kisan Samman Nidhi scheme (Application ID: MH20269941) on [Application Date].

Despite successful verification at Institute and DDO levels, my application has been stuck at "DBT Payment Failed — Aadhaar Not Seeded" for 18 days, breaching the 7-day SLA for PFMS/NPCI processing.

Root Cause Analysis (via YojanaTrace Root-Probe):
- The NPCI mapper does not have my Aadhaar linked to my bank account (A/C: XXXXXXXXXXXX).
- Without this seeding, PFMS cannot route the DBT payment.

Requested Action:
1. Kindly seed my Aadhaar (XXXX-XXXX-1234) with the NPCI mapper for the above bank account immediately.
2. Confirm the seeding status via NPCI portal.
3. Re-trigger the DBT payment through PFMS.

I request you to treat this as urgent as the SLA has been breached. Please confirm action taken within 48 hours.

Thank you.

Yours faithfully,
[Applicant Name]
[Mobile Number]
[Date]
              `}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default DelayModal;
