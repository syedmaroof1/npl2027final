// Aadhaar Card Number (Verhoeff Checksum) & Document Image Verification
const AadhaarValidator = (() => {
  // Verhoeff multiplication table d
  const D_TABLE = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
  ];

  // Verhoeff permutation table p
  const P_TABLE = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
  ];

  function cleanAadhaarNumber(raw) {
    return String(raw || '').replace(/[\s-]/g, '');
  }

  function formatAadhaarNumber(raw) {
    const digits = cleanAadhaarNumber(raw).slice(0, 12);
    return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
  }

  function maskAadhaarNumber(raw) {
    const digits = cleanAadhaarNumber(raw);
    if (digits.length !== 12) return 'XXXX XXXX XXXX';
    return `XXXX XXXX ${digits.slice(8)}`;
  }

  function verifyVerhoeff(numStr) {
    let c = 0;
    const digits = numStr.split('').map(Number).reverse();
    for (let i = 0; i < digits.length; i++) {
      c = D_TABLE[c][P_TABLE[i % 8][digits[i]]];
    }
    return c === 0;
  }

  function validateAadhaarNumber(raw) {
    const digits = cleanAadhaarNumber(raw);
    if (!/^\d{12}$/.test(digits)) {
      return {
        valid: false,
        digits,
        error: 'Aadhaar number must be exactly 12 digits.',
      };
    }
    if (/^[01]/.test(digits)) {
      return {
        valid: false,
        digits,
        error: 'Invalid/Fake Aadhaar: Genuine Aadhaar numbers never start with 0 or 1.',
      };
    }
    if (/^(\d)\1{11}$/.test(digits)) {
      return {
        valid: false,
        digits,
        error: 'Invalid/Fake Aadhaar: Repeated single-digit patterns are not real Aadhaar numbers.',
      };
    }
    if (!verifyVerhoeff(digits)) {
      return {
        valid: false,
        digits,
        error:
          'Fake or Invalid Aadhaar Number: Failed official UIDAI Verhoeff checksum verification. Please enter a real 12-digit Aadhaar number.',
      };
    }
    return {
      valid: true,
      digits,
      formatted: formatAadhaarNumber(digits),
      masked: maskAadhaarNumber(digits),
    };
  }

  async function computeHash(str) {
    if (window.crypto && crypto.subtle) {
      const buf = new TextEncoder().encode(str);
      const digest = await crypto.subtle.digest('SHA-256', buf);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
    // Simple deterministic fallback hash if crypto.subtle unavailable
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  async function processAndValidateImage(file, label = 'Document', options = {}) {
    const minLong = Number(options.minLong) || 320;
    const minShort = Number(options.minShort) || 180;
    if (!file) {
      throw new Error(`Please upload ${label}.`);
    }
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error(`${label} must be a JPG, PNG, or WEBP image.`);
    }
    if (file.size < 4096) {
      throw new Error(`${label} file is too small (${file.size} bytes) to be a real readable card or photo.`);
    }
    if (file.size > 10 * 1024 * 1024) {
      throw new Error(`${label} must be 10MB or smaller.`);
    }

    const rawDataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error(`Could not read ${label} file.`));
      reader.readAsDataURL(file);
    });

    const img = new Image();
    img.src = rawDataUrl;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error(`${label} is not a valid image.`));
    });

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const longSide = Math.max(w, h);
    const shortSide = Math.min(w, h);

    if (longSide < minLong || shortSide < minShort) {
      throw new Error(
        `${label} resolution (${w}x${h}) is too low. Please upload a clear, readable photo.`
      );
    }

    // Check pixel variance on a 64x64 sample to reject blank/solid fake images
    const sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = 64;
    sampleCanvas.height = 64;
    const sCtx = sampleCanvas.getContext('2d');
    sCtx.drawImage(img, 0, 0, 64, 64);
    const pixels = sCtx.getImageData(0, 0, 64, 64).data;

    let sum = 0;
    let sumSq = 0;
    const count = 64 * 64;
    for (let i = 0; i < pixels.length; i += 4) {
      const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      sum += lum;
      sumSq += lum * lum;
    }
    const mean = sum / count;
    const variance = sumSq / count - mean * mean;
    if (variance < 65) {
      throw new Error(
        `${label} appears blank, solid-colored, or unreadable. Please upload a genuine photo.`
      );
    }

    // Resize large camera photos cleanly to <= 1280px so IndexedDB stays fast & compact
    const maxDim = 1280;
    let targetW = w;
    let targetH = h;
    if (longSide > maxDim) {
      const scale = maxDim / longSide;
      targetW = Math.round(w * scale);
      targetH = Math.round(h * scale);
    }

    const outCanvas = document.createElement('canvas');
    outCanvas.width = targetW;
    outCanvas.height = targetH;
    const oCtx = outCanvas.getContext('2d');
    oCtx.drawImage(img, 0, 0, targetW, targetH);
    const compressedDataUrl = outCanvas.toDataURL('image/jpeg', 0.84);

    // Lightweight thumbnail (max 160px) so Admin Panel renders player photos fast
    const thumbMax = 160;
    let thumbW = targetW;
    let thumbH = targetH;
    const targetLong = Math.max(targetW, targetH);
    if (targetLong > thumbMax) {
      const tScale = thumbMax / targetLong;
      thumbW = Math.max(1, Math.round(targetW * tScale));
      thumbH = Math.max(1, Math.round(targetH * tScale));
    }
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = thumbW;
    thumbCanvas.height = thumbH;
    thumbCanvas.getContext('2d').drawImage(outCanvas, 0, 0, thumbW, thumbH);
    const thumbDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.72);

    const rawHash = await computeHash(rawDataUrl);
    const compressedHash = await computeHash(compressedDataUrl);

    return {
      dataUrl: compressedDataUrl,
      thumbDataUrl,
      width: targetW,
      height: targetH,
      hash: rawHash,
      compressedHash,
      fileName: file.name,
    };
  }

  return {
    cleanAadhaarNumber,
    formatAadhaarNumber,
    maskAadhaarNumber,
    validateAadhaarNumber,
    processAndValidateImage,
  };
})();
