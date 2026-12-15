import { PII_PATTERNS, calculateRisk } from '../utils/patterns.js';
import { extractTextWithBoundingBoxes } from './ocrService.js';

/**
 * Privacy Scanner Service
 * Scans image documents using OCR + Regex with contextual Indian identity detection.
 * Extracts counts, risk score, risk level, and bounding boxes for masking.
 * PRIVACY GUARANTEE: NEVER stores raw detected sensitive text in database.
 */
export async function scanDocument(imageBuffer) {
  // Step 1: Run OCR to extract text and bounding boxes
  const { fullText, blocks, confidence } = await extractTextWithBoundingBoxes(imageBuffer);

  // Normalize full text whitespace for robust regex matching
  const normalizedText = fullText.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ');

  const detectedSensitiveBoxes = [];
  
  // Track counts
  const counts = {
    aadhaar: 0,
    pan: 0,
    phone: 0,
    email: 0
  };

  // Find matches on the normalized full document text
  for (const [piiType, regex] of Object.entries(PII_PATTERNS)) {
    const matches = normalizedText.match(regex);
    if (matches) {
      counts[piiType] = matches.length;
    }
  }

  // Step 2: Advanced Word-Sequence Aadhaar Detection (Catches 3 consecutive 4-digit words)
  for (const block of blocks) {
    const words = block.words || [];
    let blockHasAadhaarTriple = false;

    // Check for 3 consecutive 4-digit words (e.g. "1234" "5678" "9012" or "XXXX" "XXXX" "1234")
    for (let i = 0; i <= words.length - 3; i++) {
      const w1 = words[i].text.replace(/[^0-9xX\*]/g, '');
      const w2 = words[i+1].text.replace(/[^0-9xX\*]/g, '');
      const w3 = words[i+2].text.replace(/[^0-9xX\*]/g, '');

      const isAadhaarTriple = 
        (/^(?:\d{4}|[xX\*]{4})$/.test(w1)) &&
        (/^(?:\d{4}|[xX\*]{4})$/.test(w2)) &&
        (/^\d{4}$/.test(w3));

      if (isAadhaarTriple) {
        if (counts.aadhaar === 0) counts.aadhaar = 1;
        blockHasAadhaarTriple = true;

        detectedSensitiveBoxes.push({
          type: 'aadhaar',
          bbox: {
            x0: Math.min(words[i].bbox.x0, words[i+1].bbox.x0, words[i+2].bbox.x0),
            y0: Math.min(words[i].bbox.y0, words[i+1].bbox.y0, words[i+2].bbox.y0),
            x1: Math.max(words[i].bbox.x1, words[i+1].bbox.x1, words[i+2].bbox.x1),
            y1: Math.max(words[i].bbox.y1, words[i+1].bbox.y1, words[i+2].bbox.y1),
            width: Math.max(words[i].bbox.x1, words[i+1].bbox.x1, words[i+2].bbox.x1) - Math.min(words[i].bbox.x0, words[i+1].bbox.x0, words[i+2].bbox.x0),
            height: Math.max(words[i].bbox.y1, words[i+1].bbox.y1, words[i+2].bbox.y1) - Math.min(words[i].bbox.y0, words[i+1].bbox.y0, words[i+2].bbox.y0)
          }
        });
      }
    }

    // Step 3: Match line and word blocks for PAN, Phone, Email, and regex Aadhaar
    const normalizedLine = block.text.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ');
    const matchedLineTypes = [];

    for (const [piiType, regex] of Object.entries(PII_PATTERNS)) {
      if (new RegExp(regex.source, regex.flags).test(normalizedLine)) {
        matchedLineTypes.push(piiType);
        if (counts[piiType] === 0) counts[piiType] = 1;
      }
    }

    // Check for Aadhaar keywords on line ("aadhaar", "uidai", "आधार")
    const isAadhaarContext = /aadhaar|aadhar|uidai|आधार|mera aadhaar/i.test(normalizedLine);
    if (isAadhaarContext && /\d{4}/.test(normalizedLine)) {
      if (!matchedLineTypes.includes('aadhaar')) matchedLineTypes.push('aadhaar');
      if (counts.aadhaar === 0) counts.aadhaar = 1;
    }

    if (matchedLineTypes.length > 0) {
      const matchedWordTypes = new Set();
      if (blockHasAadhaarTriple) {
        matchedWordTypes.add('aadhaar');
      }

      for (const word of words) {
        for (const [piiType, regex] of Object.entries(PII_PATTERNS)) {
          if (new RegExp(regex.source, regex.flags).test(word.text)) {
            detectedSensitiveBoxes.push({
              type: piiType,
              bbox: word.bbox
            });
            matchedWordTypes.add(piiType);
          }
        }
      }

      // If any matched PII type wasn't caught at word-level (e.g. spaces across tokens), mask the line
      const hasUnmatchedLineType = matchedLineTypes.some(type => !matchedWordTypes.has(type));
      if (hasUnmatchedLineType) {
        detectedSensitiveBoxes.push({
          type: 'sensitive_line',
          bbox: block.bbox
        });
      }
    }
  }

  // Step 4: Calculate risk score, level, and reason
  const { riskLevel, riskReason } = calculateRisk(counts);
  const riskScore =
    (counts.aadhaar * 40) +
    (counts.pan * 30) +
    (counts.phone * 10) +
    (counts.email * 10);
  const hasSensitiveData = riskLevel !== 'NONE' || riskScore > 0;

  return {
    riskScore,
    riskLevel,
    riskReason,
    ocrConfidence: Math.max(0, Math.min(100, confidence)),
    counts,
    detectedSensitiveBoxes,
    hasSensitiveData,
    fullTextLength: fullText.length
  };
}
