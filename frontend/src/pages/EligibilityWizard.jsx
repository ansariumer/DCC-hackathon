import React, { useState } from 'react';
import {
  User,
  MapPin,
  Briefcase,
  IndianRupee,
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  FileCheck2,
  ExternalLink,
  Calendar,
  Tag,
  Languages,
  ShieldAlert,
} from 'lucide-react';

const API_ELIGIBILITY_URL = 'http://127.0.0.1:8000/api/eligibility/check';

const VALID_OCCUPATIONS = new Set(['student', 'farmer', 'vendor', 'worker', 'senior']);
const VALID_LANGUAGES = new Set(['en', 'hi', 'mr']);
const VALID_CATEGORIES = ['General', 'OBC', 'SC', 'ST', 'EWS', 'SEBC'];

const DEFAULT_DISCLAIMER =
  'Indicative eligibility only — final approval rests with the respective sanctioning authority. Always verify latest guidelines on the official .gov.in portal.';

const EligibilityWizard = ({ onCheck }) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [results, setResults] = useState(null);
  const [formData, setFormData] = useState({
    age: '',
    state: 'Maharashtra',
    annual_income: '',
    category: 'General',
    occupation: 'student',
    language: 'en',
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setErrorMsg('');
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const applyResults = (data) => {
    setResults(data);
    if (typeof onCheck === 'function') {
      onCheck(data);
    }
  };

  const buildValidatedPayload = () => {
    const rawAge = String(formData.age ?? '').trim();
    const rawIncome = String(formData.annual_income ?? '').trim();

    if (rawAge === '' || rawIncome === '') {
      return { error: 'Please enter both your age and annual family income.' };
    }

    const numericAge = Number(rawAge);
    const numericIncome = Number(rawIncome);

    if (!Number.isFinite(numericAge) || numericAge < 0 || numericAge > 120) {
      return { error: 'Age must be a valid number between 0 and 120.' };
    }
    if (!Number.isFinite(numericIncome) || numericIncome < 0) {
      return { error: 'Annual family income must be 0 or greater.' };
    }

    const cleanState = String(formData.state || 'Maharashtra').trim() || 'Maharashtra';
    const cleanCategory = String(formData.category || 'General').trim() || 'General';
    const cleanOccupation = VALID_OCCUPATIONS.has(formData.occupation)
      ? formData.occupation
      : 'student';
    const cleanLanguage = VALID_LANGUAGES.has(formData.language)
      ? formData.language
      : 'en';

    return {
      payload: {
        age: Math.trunc(numericAge),
        state: cleanState,
        annual_income: Math.trunc(numericIncome),
        category: cleanCategory,
        occupation: cleanOccupation,
        language: cleanLanguage,
      },
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const { payload, error } = buildValidatedPayload();
    if (error) {
      setErrorMsg(error);
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(API_ELIGIBILITY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API ${response.status}: ${errText}`);
      }

      const data = await response.json();
      applyResults(data);
    } catch (err) {
      console.error('Error checking eligibility:', err);
      setErrorMsg(
        'Could not reach the eligibility server at http://127.0.0.1:8000. Please make sure the FastAPI backend is running and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handlesDisplayExternally = typeof onCheck === 'function';

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="bg-white shadow-xl rounded-2xl overflow-hidden border border-slate-200">
        <div className="bg-blue-600 px-8 py-6 text-white">
          <h2 id="eligibility-form-heading" className="text-2xl font-bold">
            Eligibility Wizard
          </h2>
          <p className="text-blue-100 mt-1">
            Check your indicative eligibility across 15+ Central &amp; Maharashtra schemes in seconds.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          aria-labelledby="eligibility-form-heading"
          className="p-8 space-y-6"
        >
          {errorMsg && (
            <div
              role="alert"
              aria-live="polite"
              className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Age */}
            <div>
              <label
                htmlFor="wizard-age"
                className="flex items-center text-sm font-medium text-slate-700 mb-2"
              >
                <User className="w-4 h-4 mr-2 text-blue-500" aria-hidden="true" /> Age{' '}
                <span className="text-red-500 ml-1" aria-hidden="true">*</span>
              </label>
              <input
                id="wizard-age"
                type="number"
                name="age"
                inputMode="numeric"
                required
                min="0"
                max="120"
                value={formData.age}
                onChange={handleChange}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
                placeholder="e.g. 20"
              />
            </div>

            {/* State */}
            <div>
              <label
                htmlFor="wizard-state"
                className="flex items-center text-sm font-medium text-slate-700 mb-2"
              >
                <MapPin className="w-4 h-4 mr-2 text-blue-500" aria-hidden="true" /> State
              </label>
              <select
                id="wizard-state"
                name="state"
                value={formData.state}
                onChange={handleChange}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none transition"
              >
                <option value="Maharashtra">Maharashtra</option>
                <option value="Karnataka">Karnataka</option>
                <option value="Gujarat">Gujarat</option>
                <option value="Delhi">Delhi</option>
                <option value="Other">Other State</option>
              </select>
            </div>

            {/* Annual Income */}
            <div>
              <label
                htmlFor="wizard-income"
                className="flex items-center text-sm font-medium text-slate-700 mb-2"
              >
                <IndianRupee className="w-4 h-4 mr-2 text-blue-500" aria-hidden="true" /> Annual Family Income (₹){' '}
                <span className="text-red-500 ml-1" aria-hidden="true">*</span>
              </label>
              <input
                id="wizard-income"
                type="number"
                name="annual_income"
                inputMode="numeric"
                required
                min="0"
                value={formData.annual_income}
                onChange={handleChange}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition"
                placeholder="e.g. 180000"
              />
            </div>

            {/* Occupation */}
            <div>
              <label
                htmlFor="wizard-occupation"
                className="flex items-center text-sm font-medium text-slate-700 mb-2"
              >
                <Briefcase className="w-4 h-4 mr-2 text-blue-500" aria-hidden="true" /> Occupation
              </label>
              <select
                id="wizard-occupation"
                name="occupation"
                value={formData.occupation}
                onChange={handleChange}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none transition"
              >
                <option value="student">Student</option>
                <option value="farmer">Farmer</option>
                <option value="vendor">Street Vendor</option>
                <option value="worker">Informal Worker</option>
                <option value="senior">Senior Citizen</option>
              </select>
            </div>

            {/* Category */}
            <div>
              <label
                htmlFor="wizard-category"
                className="flex items-center text-sm font-medium text-slate-700 mb-2"
              >
                <Tag className="w-4 h-4 mr-2 text-blue-500" aria-hidden="true" /> Social Category
              </label>
              <select
                id="wizard-category"
                name="category"
                value={formData.category}
                onChange={handleChange}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none transition"
              >
                {VALID_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Language */}
            <div>
              <label
                htmlFor="wizard-language"
                className="flex items-center text-sm font-medium text-slate-700 mb-2"
              >
                <Languages className="w-4 h-4 mr-2 text-blue-500" aria-hidden="true" /> Summary Language
              </label>
              <select
                id="wizard-language"
                name="language"
                value={formData.language}
                onChange={handleChange}
                className="w-full px-4 py-2.5 border border-slate-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500 outline-none transition"
              >
                <option value="en">English</option>
                <option value="hi">हिंदी (Hindi)</option>
                <option value="mr">मराठी (Marathi)</option>
              </select>
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold py-3 px-6 rounded-xl shadow-lg shadow-blue-200 transition-all flex items-center justify-center space-x-2"
            >
              {loading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Analyzing Schemes...</span>
                </>
              ) : (
                <>
                  <span>Check Eligibility</span>
                  <ArrowRight className="w-5 h-5" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* Standalone Results Display (when onCheck does not handle display externally) */}
      {results && !handlesDisplayExternally && (
        <div className="space-y-6" role="status" aria-live="polite">
          {/* Indicative Eligibility Disclaimer */}
          <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
            <ShieldAlert className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <p>
              <strong>Indicative Eligibility Notice:</strong>{' '}
              {results.disclaimer || DEFAULT_DISCLAIMER}
            </p>
          </div>

          {/* Eligible Schemes */}
          <div className="bg-white shadow-md rounded-2xl p-6 border border-slate-200 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              Eligible Schemes ({results.eligible?.length || 0})
            </h3>

            {results.eligible?.length > 0 ? (
              <div className="space-y-4">
                {results.eligible.map((scheme) => (
                  <div
                    key={scheme.id || scheme.name}
                    className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h4 className="font-bold text-slate-900 text-base">{scheme.name}</h4>
                      <span className="bg-green-100 text-green-800 text-xs font-bold px-2.5 py-1 rounded-full">
                        INDICATIVELY ELIGIBLE
                      </span>
                    </div>

                    {scheme.benefit && (
                      <div className="bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 text-sm font-medium text-blue-900">
                        {scheme.benefit}
                      </div>
                    )}

                    {scheme.ai_summary && (
                      <p className="text-sm text-slate-700">{scheme.ai_summary}</p>
                    )}

                    {Array.isArray(scheme.criteria_met) && scheme.criteria_met.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {scheme.criteria_met.map((item, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center text-xs bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-md"
                          >
                            <CheckCircle2 className="w-3 h-3 mr-1 text-green-600" />
                            {item}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 text-xs">
                      <span className="inline-flex items-center text-slate-500">
                        <Calendar className="w-3.5 h-3.5 mr-1" />
                        Last verified: {scheme.last_verified_date || 'N/A'}
                      </span>
                      {scheme.source_url && (
                        <a
                          href={scheme.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center font-semibold text-blue-600 hover:text-blue-800 underline"
                        >
                          Official .gov.in Portal ({scheme.source_url})
                          <ExternalLink className="w-3.5 h-3.5 ml-1" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                No direct matches found for the entered profile. Check near-miss schemes below or adjust your filters.
              </p>
            )}
          </div>

          {/* Near-Miss Schemes */}
          {Array.isArray(results.near_miss) && results.near_miss.length > 0 && (
            <div className="bg-white shadow-md rounded-2xl p-6 border border-amber-200 space-y-4">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                Near-Miss Schemes ({results.near_miss.length})
              </h3>
              <div className="space-y-3">
                {results.near_miss.map((nm, idx) => (
                  <div
                    key={nm.id || `${nm.name}-${idx}`}
                    className="p-4 rounded-xl bg-amber-50/60 border border-amber-200 space-y-2"
                  >
                    <div className="font-semibold text-slate-900">{nm.name}</div>
                    {Array.isArray(nm.criteria_unmet) && nm.criteria_unmet.length > 0 && (
                      <ul className="list-disc list-inside text-sm text-amber-900 space-y-1">
                        {nm.criteria_unmet.map((reason, rIdx) => (
                          <li key={rIdx}>{reason}</li>
                        ))}
                      </ul>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                      {nm.last_verified_date && (
                        <span className="inline-flex items-center text-slate-500">
                          <Calendar className="w-3.5 h-3.5 mr-1" />
                          Last verified: {nm.last_verified_date}
                        </span>
                      )}
                      {nm.source_url && (
                        <a
                          href={nm.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center font-semibold text-blue-600 hover:text-blue-800 underline"
                        >
                          Verify on official portal
                          <ExternalLink className="w-3.5 h-3.5 ml-1" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Deduplicated Documents Checklist */}
          {Array.isArray(results.deduplicated_documents) &&
            results.deduplicated_documents.length > 0 && (
              <div className="bg-white shadow-md rounded-2xl p-6 border border-slate-200 space-y-4">
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <FileCheck2 className="w-5 h-5 text-blue-600" />
                  Deduplicated Documents Checklist ({results.deduplicated_documents.length})
                </h3>
                <ul className="divide-y divide-slate-100">
                  {results.deduplicated_documents.map((doc, idx) => (
                    <li key={`${doc.doc_name}-${idx}`} className="py-3 first:pt-0 last:pb-0">
                      <div className="font-semibold text-sm text-slate-900">{doc.doc_name}</div>
                      <div className="text-xs text-slate-600 mt-0.5">{doc.validity_rule}</div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
        </div>
      )}
    </div>
  );
};

export default EligibilityWizard;
