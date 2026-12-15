const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api").replace(/\/$/, "");

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, options);
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = { success: false, message: "The server returned an unreadable response." };
  }
  if (!response.ok) {
    const error = new Error(payload.message || "The request could not be completed.");
    error.errors = payload.errors || [];
    error.missing = payload.missing || [];
    throw error;
  }
  return payload;
}

export const getSchemes = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value != null) query.set(key, value);
  });
  return request(`/schemes${query.size ? `?${query}` : ""}`);
};

export const getScheme = (id) => request(`/schemes/${id}`);
export const checkEligibility = (schemeId, applicant) =>
  request("/eligibility/check", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ schemeId, applicant }),
  });
export const submitApplication = (schemeId, applicant, files) => {
  const form = new FormData();
  form.append("schemeId", schemeId);
  form.append("eligibilityData", JSON.stringify({ applicant }));
  Object.entries(files).forEach(([documentType, file]) => {
    if (file) form.append(documentType, file);
  });
  return request("/applications", { method: "POST", body: form });
};
export const trackApplication = (applicationId) =>
  request(`/applications/track/${encodeURIComponent(applicationId)}`);
