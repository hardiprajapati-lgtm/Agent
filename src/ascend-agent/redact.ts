/**
 * Best-effort PHI/PII redaction applied to ticket text BEFORE it reaches the model.
 * Pattern-based: catches emails, phones, SSNs, dates and labelled names. It cannot
 * catch every free-text name, so treat it as a safety net, not a guarantee.
 */
const RULES: Array<[RegExp, string]> = [
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[EMAIL]'],
  [/\b\d{3}-\d{2}-\d{4}\b/g, '[SSN]'],
  [/(?<!\d)(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/g, '[PHONE]'],
  [/\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/g, '[DATE]'],
  [/\b\d{4}-\d{2}-\d{2}\b/g, '[DATE]'],
  // "patient John Smith", "pt: Jane Doe", "DOB ..." style labels
  [/\b([Pp]atient|PATIENT|[Pp]t|[Nn]ame)\s*[:\-]?\s+(?:[A-Z][a-z'-]+\s?){1,3}/g, '$1 [NAME]'],
];

export function redact(text: string): string {
  return RULES.reduce((t, [re, sub]) => t.replace(re, sub), text);
}
