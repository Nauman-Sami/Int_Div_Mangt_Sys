// Small shared helpers for the data routes.

// Convert an incoming value ("2026-05-01", ISO string, etc.) to a Date.
// Returns null if the value is empty/invalid.
function toDate(value) {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Format a Date back to "YYYY-MM-DD" for the frontend date inputs.
function ymd(date) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

module.exports = { toDate, ymd };
