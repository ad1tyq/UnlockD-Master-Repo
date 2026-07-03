export interface ParsedRow {
  date: string; // YYYY-MM-DD
  merchant: string;
  description: string;
  amountMinor: number; // cents
  category: string;
}

export function parseDate(str: string): string {
  const clean = str.trim();
  
  // Try ISO YYYY-MM-DD first
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  // Check custom DD/MM/YYYY or MM/DD/YYYY
  const m1 = clean.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (m1) {
    let [_, p1, p2, yearStr] = m1;
    let year = parseInt(yearStr);
    if (year < 100) year += year < 50 ? 2000 : 1900;
    
    let month = parseInt(p1);
    let day = parseInt(p2);
    // If the first part is > 12, it must be DD/MM/YYYY
    if (month > 12) {
      month = parseInt(p2);
      day = parseInt(p1);
    }
    const d = new Date(year, month - 1, day);
    if (!isNaN(d.getTime())) {
      return d.toISOString().slice(0, 10);
    }
  }

  // Fallback to JS Date parser
  const parsed = Date.parse(clean);
  if (!isNaN(parsed)) {
    const d = new Date(parsed);
    return d.toISOString().slice(0, 10);
  }

  return new Date().toISOString().slice(0, 10); // fallback
}

function splitCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseCSV(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];

  const headers = splitCSVLine(lines[0]).map((h) => h.toLowerCase().replace(/["']/g, ""));
  
  // Find column indices
  let dateIdx = -1;
  let merchantIdx = -1;
  let amountIdx = -1;

  for (let i = 0; i < headers.length; i++) {
    const h = headers[i];
    if (h.includes("date") || h === "dt") {
      dateIdx = i;
    } else if (h.includes("merchant") || h.includes("description") || h.includes("payee") || h.includes("name") || h.includes("details") || h.includes("narrative")) {
      merchantIdx = i;
    } else if (h.includes("amount") || h.includes("value") || h.includes("total") || h.includes("sum") || h.includes("debit") || h.includes("credit") || h.includes("price")) {
      amountIdx = i;
    }
  }

  // Fallbacks if headers mismatch
  if (dateIdx === -1) dateIdx = 0;
  if (merchantIdx === -1) merchantIdx = Math.min(1, headers.length - 1);
  if (amountIdx === -1) amountIdx = Math.min(2, headers.length - 1);

  const results: ParsedRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCSVLine(lines[i]);
    if (cols.length <= Math.max(dateIdx, merchantIdx, amountIdx)) continue;

    const dateVal = cols[dateIdx];
    const merchantVal = cols[merchantIdx];
    const amountVal = cols[amountIdx];

    if (!dateVal || !merchantVal || !amountVal) continue;

    const isoDate = parseDate(dateVal);
    const merchant = merchantVal.replace(/["']/g, "").trim();
    
    // Parse amount to float, handling potential $ or commas
    const cleanedAmt = amountVal.replace(/[^\d.-]/g, "");
    const amt = parseFloat(cleanedAmt);
    if (isNaN(amt)) continue;

    results.push({
      date: isoDate,
      merchant,
      description: merchant,
      amountMinor: Math.round(amt * 100),
      category: "other",
    });
  }

  return results;
}

export function parsePDFText(text: string): ParsedRow[] {
  const lines = text.split(/\r?\n/);
  const results: ParsedRow[] = [];
  
  // Date patterns: YYYY-MM-DD, MM/DD/YYYY, Month DD YYYY, etc.
  const dateRegex = /(?:\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b)|(?:\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b)|(?:\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{2,4}\b)|(?:\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+\d{2,4}\b)/i;
  // Amount pattern: e.g. -12.34, 45.00, -$125.00
  const amountRegex = /[-+]?\s*\$?\s*?\d{1,6}(?:,\d{3})*(?:\.\d{2})\b/;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const dateMatch = trimmed.match(dateRegex);
    if (!dateMatch) continue;

    const amountMatch = trimmed.match(amountRegex);
    if (!amountMatch) continue;

    const dateStr = dateMatch[0];
    const amountStr = amountMatch[0];

    // Description is the rest of the text
    let desc = trimmed
      .replace(dateStr, "")
      .replace(amountStr, "")
      .replace(/USD|EUR|GBP|INR/gi, "")
      .replace(/[|•]/g, "")
      .trim();

    desc = desc
      .replace(/\s+/g, " ")
      .replace(/^[,:\-\s]+/, "")
      .replace(/[,:\-\s]+$/, "");

    if (!desc) {
      desc = "Unknown Merchant";
    }

    const cleanedAmt = amountStr.replace(/[^\d.-]/g, "");
    const amt = parseFloat(cleanedAmt);
    if (isNaN(amt)) continue;

    const isoDate = parseDate(dateStr);

    results.push({
      date: isoDate,
      merchant: desc,
      description: desc,
      amountMinor: Math.round(amt * 100),
      category: "other",
    });
  }

  return results;
}
