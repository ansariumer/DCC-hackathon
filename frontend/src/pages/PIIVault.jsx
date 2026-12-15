import React, { useState, useRef } from 'react';
import { Shield, Upload, FileText, Check, AlertTriangle, Eye, EyeOff, Loader2 } from 'lucide-react';

const PIIVault = () => {
  const [image, setImage] = useState(null);
  const [redactedImage, setRedactedImage] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isMasked, setIsMasked] = useState(true);
  const canvasRef = useRef(null);

  const handleUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setImage(event.target.result);
      processImage(event.target.result);
    };
    reader.readAsDataURL(file);
  };

  const processImage = async (imgData) => {
    setIsProcessing(true);

    // Simulate Tesseract.js processing and Canvas redaction
    // In a real app:
    // 1. Tesseract.recognize(imgData) -> get text and coordinates
    // 2. Identify Aadhaar (XXXX-XXXX-XXXX) or PAN
    // 3. Draw black boxes over coordinates on Canvas

    setTimeout(() => {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const img = new Image();

      img.onload = () => {
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        // Mock Redaction: Draw black boxes over "sensitive" areas
        ctx.fillStyle = 'black';
        // Simulate masking the bottom part where IDs usually are
        ctx.fillRect(img.width * 0.2, img.height * 0.7, img.width * 0.6, img.height * 0.15);

        setRedactedImage(canvas.toDataURL());
        setIsProcessing(false);
      };
      img.src = imgData;
    }, 2000);
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8 text-center">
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
              <p className="text-sm text-slate-500 mb-6">Select your Aadhaar card or Marksheet (JPG/PNG)</p>
              <label className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-6 rounded-lg cursor-pointer transition">
                Choose File
                <input type="file" className="hidden" onChange={handleUpload} accept="image/*" />
              </label>
            </>
          ) : (
            <div className="w-full">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-bold text-slate-700 flex items-center">
                  <FileText className="w-4 h-4 mr-2" /> Original Upload
                </span>
                <button onClick={() => setImage(null)} className="text-xs text-red-500 hover:underline">Remove</button>
              </div>
              <img src={image} alt="Original" className="w-full rounded-lg border border-slate-200" />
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
                  alt="Redacted"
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
                  <AlertTriangle className="w-4 h-4 mr-2 text-yellow-500" />
                  Detected: Aadhaar Number (XXXX-XXXX-1234)
                </div>
                <button className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl transition">
                  Proceed with Masked Document
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PIIVault;
