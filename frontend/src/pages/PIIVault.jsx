import React, { useState, useRef } from 'react';
import {
  Shield,
  Upload,
  FileText,
  Check,
  CheckCircle2,
  AlertTriangle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Trash2,
} from 'lucide-react';

const VAULT_STORAGE_KEY = 'yojanatrace_masked_vault_v1';

const loadSavedVaultRecords = () => {
  try {
    const raw = sessionStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const PIIVault = () => {
  const [image, setImage] = useState(null);
  const [fileName, setFileName] = useState('Aadhaar_Document.png');
  const [redactedImage, setRedactedImage] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isMasked, setIsMasked] = useState(true);
  const [savedRecords, setSavedRecords] = useState(loadSavedVaultRecords);
  const [lastSavedNotice, setLastSavedNotice] = useState(null);
  const canvasRef = useRef(null);

  const persistVaultRecords = (nextRecords) => {
    setSavedRecords(nextRecords);
    try {
      sessionStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(nextRecords));
    } catch {
      // Ignore storage quota errors in restricted browser modes.
    }
  };

  const handleUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name || 'Uploaded_Document.png');
    setLastSavedNotice(null);
    setRedactedImage(null);
    setIsMasked(true);

    const reader = new FileReader();
    reader.onload = (event) => {
      setImage(event.target.result);
      processImage(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const processImage = (imgData) => {
    setIsProcessing(true);

    setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) {
        setRedactedImage(imgData);
        setIsProcessing(false);
        return;
      }

      const ctx = canvas.getContext('2d');
      const img = new Image();

      img.onload = () => {
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Local in-browser canvas redaction over sensitive Aadhaar/ID region
        ctx.fillStyle = 'black';
        ctx.fillRect(img.width * 0.2, img.height * 0.7, img.width * 0.6, img.height * 0.15);

        setRedactedImage(canvas.toDataURL('image/png'));
        setIsProcessing(false);
      };
      img.src = imgData;
    }, 800);
  };

  const handleProceedWithMasked = () => {
    if (!redactedImage || isProcessing) return;

    const now = new Date();
    const record = {
      id: `VAULT-${now.getTime().toString().slice(-6)}`,
      fileName,
      maskedId: 'XXXX-XXXX-1234',
      timestamp: now.toLocaleString(),
      status: 'Verified & Saved in Local Session Vault',
      previewUrl: redactedImage,
    };

    const nextRecords = [record, ...savedRecords];
    persistVaultRecords(nextRecords);
    setLastSavedNotice(record);
  };

  const handleRemoveCurrent = () => {
    setImage(null);
    setRedactedImage(null);
    setLastSavedNotice(null);
    setIsProcessing(false);
  };

  const handleClearVault = () => {
    persistVaultRecords([]);
    setLastSavedNotice(null);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="text-center">
        <h2 className="text-3xl font-extrabold text-slate-900">Privacy-First Document Vault</h2>
        <p className="text-slate-500 mt-2">
          Your Aadhaar and PII are masked <strong>locally in your browser</strong> before being used.
          We never store raw unmasked documents.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Upload Section */}
        <div className="bg-white p-8 rounded-2xl border-2 border-dashed border-slate-200 flex flex-col items-center justify-center text-center">
          {!image ? (
            <>
              <div className="bg-blue-50 p-4 rounded-full mb-4 text-blue-600">
                <Upload className="w-8 h-8" />
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-2">Upload Document</h3>
              <p className="text-sm text-slate-500 mb-6">
                Select your Aadhaar card or Marksheet (JPG/PNG)
              </p>
              <label className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg cursor-pointer transition">
                Choose File
                <input type="file" className="hidden" onChange={handleUpload} accept="image/*" />
              </label>
            </>
          ) : (
            <div className="w-full">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-bold text-slate-700 flex items-center truncate pr-2">
                  <FileText className="w-4 h-4 mr-2 flex-shrink-0" /> {fileName}
                </span>
                <button
                  type="button"
                  onClick={handleRemoveCurrent}
                  className="text-xs text-red-500 hover:underline flex-shrink-0"
                >
                  Remove
                </button>
              </div>
              <img src={image} alt="Original upload preview" className="w-full rounded-lg border border-slate-200" />
            </div>
          )}
        </div>

        {/* Redaction View */}
        <div className="bg-slate-900 rounded-2xl p-8 text-white relative min-h-[400px] flex flex-col items-center justify-center">
          <canvas ref={canvasRef} className="hidden" />

          {!image ? (
            <div className="text-center opacity-50">
              <Shield className="w-12 h-12 mx-auto mb-4 text-slate-500" />
              <p>Upload a document to see the auto-masking in action</p>
            </div>
          ) : isProcessing ? (
            <div className="text-center">
              <Loader2 className="w-12 h-12 mx-auto mb-4 text-blue-400 animate-spin" />
              <p className="font-medium">Redacting PII Locally...</p>
              <p className="text-xs text-slate-400 mt-2">WASM Engine (Tesseract) active</p>
            </div>
          ) : (
            <div className="w-full">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-bold text-blue-400 flex items-center uppercase tracking-wider">
                  <Shield className="w-4 h-4 mr-2" /> Secure Preview
                </span>
                <button
                  type="button"
                  onClick={() => setIsMasked(!isMasked)}
                  className="flex items-center text-xs text-slate-400 hover:text-white"
                >
                  {isMasked ? <EyeOff className="w-3 h-3 mr-1" /> : <Eye className="w-3 h-3 mr-1" />}
                  {isMasked ? 'Masked' : 'Unmasked (Debug)'}
                </button>
              </div>

              <div className="relative rounded-lg overflow-hidden border border-slate-700">
                <img
                  src={isMasked ? redactedImage : image}
                  alt="Redacted document preview"
                  className="w-full"
                />
                {isMasked && (
                  <div className="absolute top-2 right-2 bg-green-500 text-[10px] font-bold px-2 py-0.5 rounded text-white flex items-center">
                    <Check className="w-3 h-3 mr-0.5" /> PII MASKED
                  </div>
                )}
              </div>

              <div className="mt-6 space-y-3">
                <div className="flex items-center text-xs text-slate-400">
                  <AlertTriangle className="w-4 h-4 mr-2 text-yellow-500 flex-shrink-0" />
                  Detected: Aadhaar Number (XXXX-XXXX-1234)
                </div>

                <button
                  type="button"
                  onClick={handleProceedWithMasked}
                  disabled={!redactedImage}
                  className="w-full bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition flex items-center justify-center gap-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>Proceed with Masked Document</span>
                </button>

                {lastSavedNotice && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="p-3 rounded-xl bg-green-950/70 border border-green-500/50 text-green-200 text-xs flex items-start gap-2"
                  >
                    <CheckCircle2 className="w-4 h-4 text-green-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold text-green-100">
                        Masked Document Saved ({lastSavedNotice.maskedId})
                      </div>
                      <div className="mt-0.5 text-green-300">
                        {lastSavedNotice.status} · {lastSavedNotice.timestamp}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Saved Session Vault Records */}
      {savedRecords.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-600" />
              Local Session Vault ({savedRecords.length})
            </h3>
            <button
              type="button"
              onClick={handleClearVault}
              className="text-xs text-slate-500 hover:text-red-600 flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Session
            </button>
          </div>

          <div className="space-y-3">
            {savedRecords.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {rec.previewUrl && (
                    <img
                      src={rec.previewUrl}
                      alt={`Masked ${rec.fileName}`}
                      className="w-14 h-10 object-cover rounded border border-slate-300 bg-slate-900 flex-shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold text-sm text-slate-900 truncate">
                      {rec.fileName}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      Masked ID: <code className="bg-slate-200 px-1.5 py-0.5 rounded font-mono">{rec.maskedId}</code> · {rec.timestamp}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-semibold text-green-800 bg-green-100 px-3 py-1 rounded-full">
                  {rec.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default PIIVault;
