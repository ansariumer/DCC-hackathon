import React, { useState } from 'react';
import { User, MapPin, Briefcase, IndianRupee, ArrowRight, Loader2 } from 'lucide-react';

const EligibilityWizard = ({ onCheck }) => {
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    age: '',
    state: 'Maharashtra',
    annual_income: '',
    category: 'General',
    occupation: 'student',
    language: 'en'
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    // Simulate API call to backend/api/eligibility/check
    try {
      const response = await fetch('/api/eligibility/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData)
      });

      if (!response.ok) throw new Error('API request failed');
      const data = await response.json();
      onCheck(data);
    } catch (err) {
      console.error('Error checking eligibility:', err);
      // Fallback for demo if backend is not running yet
      setTimeout(() => {
        onCheck({
          eligible: [
            { id: '1', name: 'Post-Matric Scholarship', benefit: '₹10,000 per year', source_url: 'https://mahadbt.maharashtra.gov.in', last_verified_date: '2026-11-15' }
          ]
        });
      }, 1500);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="bg-white shadow-xl rounded-2xl overflow-hidden border border-slate-200">
        <div className="bg-blue-600 px-8 py-6 text-white">
          <h2 className="text-2xl font-bold">Eligibility Wizard</h2>
          <p className="text-blue-100 mt-1">Check your eligibility for 15+ Central & State schemes in seconds.</p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Age */}
            <div>
              <label className="flex items-center text-sm font-medium text-slate-700 mb-2">
                <User className="w-4 h-4 mr-2 text-blue-500" /> Age
              </label>
              <input
                type="number"
                name="age"
                required
                value={formData.age}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
                placeholder="e.g. 20"
              />
            </div>

            {/* State */}
            <div>
              <label className="flex items-center text-sm font-medium text-slate-700 mb-2">
                <MapPin className="w-4 h-4 mr-2 text-blue-500" /> State
              </label>
              <select
                name="state"
                value={formData.state}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition"
              >
                <option value="Maharashtra">Maharashtra</option>
                <option value="Other">Other</option>
              </select>
            </div>

            {/* Income */}
            <div>
              <label className="flex items-center text-sm font-medium text-slate-700 mb-2">
                <IndianRupee className="w-4 h-4 mr-2 text-blue-500" /> Annual Income
              </label>
              <input
                type="number"
                name="annual_income"
                required
                value={formData.annual_income}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition"
                placeholder="Total family income"
              />
            </div>

            {/* Occupation */}
            <div>
              <label className="flex items-center text-sm font-medium text-slate-700 mb-2">
                <Briefcase className="w-4 h-4 mr-2 text-blue-500" /> Occupation
              </label>
              <select
                name="occupation"
                value={formData.occupation}
                onChange={handleChange}
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none transition"
              >
                <option value="student">Student</option>
                <option value="farmer">Farmer</option>
                <option value="vendor">Street Vendor</option>
                <option value="worker">Informal Worker</option>
                <option value="senior">Senior Citizen</option>
              </select>
            </div>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl shadow-lg shadow-blue-200 transition-all flex items-center justify-center space-x-2"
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
    </div>
  );
};

export default EligibilityWizard;
