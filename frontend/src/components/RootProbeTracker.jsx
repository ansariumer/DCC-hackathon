import React from 'react';
import { Clock, AlertTriangle, CheckCircle2, XCircle, Loader2, Search, FileText } from 'lucide-react';

const RootProbeTracker = ({ application }) => {
  const stages = [
    { id: 'submitted', label: 'Submitted', status: 'completed' },
    { id: 'institute', label: 'Institute Verified', status: 'completed' },
    { id: 'ddo', label: 'DDO Approved', status: 'current' },
    { id: 'pfms_npci', label: 'PFMS/NPCI Processing', status: 'pending' },
    { id: 'disbursed', label: 'Disbursed', status: 'pending' }
  ];

  const getStageColor = (status) => {
    switch (status) {
      case 'completed': return 'text-green-600 bg-green-100';
      case 'current': return 'text-blue-600 bg-blue-100 animate-pulse';
      case 'pending': return 'text-slate-400 bg-slate-100';
      default: return 'text-slate-400 bg-slate-100';
    }
  };

  const getStageIcon = (status) => {
    switch (status) {
      case 'completed': return <CheckCircle2 className="w-5 h-5" />;
      case 'current': return <Loader2 className="w-5 h-5 animate-spin" />;
      default: return <Clock className="w-5 h-5" />;
    }
  };

  return (
    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
      <div className="bg-slate-900 text-white p-6">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xl font-bold flex items-center">
              <Search className="w-5 h-5 mr-2" /> Root-Probe Tracker
            </h3>
            <p className="text-slate-300 mt-1">Application: <span className="font-mono text-yellow-300">{application?.application_id}</span></p>
          </div>
          <span className="bg-red-500/20 text-red-300 px-3 py-1 rounded-full text-sm font-medium">
            Stuck for {application?.days_stuck} days
          </span>
        </div>
      </div>

      <div className="p-6">
        {/* Stage Timeline */}
        <div className="relative">
          {/* Vertical line */}
          <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-slate-200" />

          <div className="space-y-8">
            {stages.map((stage, index) => (
              <div key={stage.id} className="relative flex items-start">
                <div className={`w-16 h-16 rounded-full flex items-center justify-center ${getStageColor(stage.status)} z-10 shadow-sm`}>
                  {getStageIcon(stage.status)}
                </div>
                <div className="ml-6 flex-1 pt-1">
                  <h4 className={`font-semibold ${stage.status === 'current' ? 'text-blue-800' : stage.status === 'completed' ? 'text-slate-800' : 'text-slate-400'}`}>
                    {stage.label}
                  </h4>
                  {stage.status === 'current' && (
                    <div className="mt-2 p-3 bg-red-50 border border-red-200 rounded-lg">
                      <p className="text-sm text-red-800 flex items-center">
                        <AlertTriangle className="w-4 h-4 mr-1" />
                        <strong>Bottleneck:</strong> {application?.status_message || 'DDO pending approval'}
                      </p>
                    </div>
                  )}
                  {stage.status === 'completed' && (
                    <p className="text-xs text-slate-500 mt-1">Completed on time</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Root Cause Analysis */}
        <div className="mt-8 p-4 bg-slate-50 rounded-xl border border-slate-200">
          <h4 className="font-bold text-slate-800 flex items-center mb-3">
            <FileText className="w-5 h-5 mr-2 text-blue-600" /> Root Cause Analysis
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-lg border border-slate-200">
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">SLA Status</p>
              <p className="font-bold text-red-600">Breached (7-day SLA)</p>
            </div>
            <div className="bg-white p-4 rounded-lg border border-slate-200">
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Likely Bottleneck</p>
              <p className="font-medium text-slate-800">Aadhaar-NPCI Mapping Missing</p>
            </div>
            <div className="bg-white p-4 rounded-lg border border-slate-200">
              <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Recommended Action</p>
              <p className="font-medium text-blue-600">Seed Aadhaar → Re-trigger NPCI</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RootProbeTracker;
