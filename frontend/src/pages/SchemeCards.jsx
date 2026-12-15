import React from 'react';
import { ExternalLink, Calendar, CheckCircle2, AlertCircle } from 'lucide-react';

const SchemeCards = ({ results }) => {
  // Use mock data if results are not provided
  const schemes = results?.eligible || [
    {
      id: 'mahadbt-pm',
      name: 'Rajarshi Chhatrapati Shahu Maharaj Fee Reimbursement',
      benefit: '50% to 100% Tuition Fee Waiver',
      source_url: 'https://mahadbt.maharashtra.gov.in',
      last_verified_date: '2026-11-15',
      criteria_met: ['Income < 8 LPA', 'Domicile of MH', 'EBC/SEBC Category'],
      ai_summary: 'This scheme helps students from economically backward classes to get their tuition fees reimbursed by the government.'
    },
    {
      id: 'pm-kisan',
      name: 'PM-Kisan Samman Nidhi',
      benefit: '₹6,000 per year in 3 installments',
      source_url: 'https://pmkisan.gov.in',
      last_verified_date: '2026-12-01',
      criteria_met: ['Landholding Farmer', 'Aadhaar Seeded Bank A/C'],
      ai_summary: 'Direct income support of ₹6,000 per annum to all landholding farmer families across the country.'
    }
  ];

  return (
    <div className="space-y-8">
      <div className="flex justify-between items-end">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-900">Recommended Schemes</h2>
          <p className="text-slate-500 mt-2">Based on your profile, you are likely eligible for these programs.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {schemes.map((scheme) => (
          <div key={scheme.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden hover:shadow-md transition-shadow">
            <div className="p-6">
              <div className="flex justify-between items-start mb-4">
                <h3 className="text-xl font-bold text-slate-800 leading-tight pr-4">{scheme.name}</h3>
                <span className="bg-green-100 text-green-700 text-xs font-bold px-2 py-1 rounded-full whitespace-nowrap">
                  ELIGIBLE
                </span>
              </div>

              <div className="bg-blue-50 border border-blue-100 rounded-lg p-4 mb-6">
                <p className="text-sm font-semibold text-blue-800">Benefit:</p>
                <p className="text-lg font-bold text-blue-900">{scheme.benefit}</p>
              </div>

              <div className="space-y-3 mb-6">
                <p className="text-sm font-medium text-slate-600">Why you qualify:</p>
                <div className="flex flex-wrap gap-2">
                  {scheme.criteria_met.map((criteria, i) => (
                    <div key={i} className="flex items-center text-xs bg-slate-100 text-slate-700 px-2 py-1 rounded-md">
                      <CheckCircle2 className="w-3 h-3 mr-1 text-green-500" />
                      {criteria}
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4 mb-6">
                <p className="text-xs text-slate-500 italic flex items-start">
                  <AlertCircle className="w-4 h-4 mr-1 text-blue-400 flex-shrink-0" />
                  {scheme.ai_summary}
                </p>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center text-xs text-slate-400">
                  <Calendar className="w-3 h-3 mr-1" />
                  Verified: {scheme.last_verified_date}
                </div>
                <a
                  href={scheme.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center text-sm font-bold text-blue-600 hover:text-blue-800 transition"
                >
                  Official Site <ExternalLink className="w-4 h-4 ml-1" />
                </a>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default SchemeCards;
