export const BANK_NOTE_MARKERS = {
  linkedIncome: (incomeId) => `[linked_income:${incomeId}]`,
  linkedExpense: (expenseId) => `[linked_expense:${expenseId}]`,
  noCashImpact: '[no_cash]'
};

export function appendMarkerToNote(note, marker) {
  const base = (note ?? '').trim();
  if (!base) return marker;
  if (base.includes(marker)) return base;
  return `${base} ${marker}`;
}

export function noteHasMarker(note, marker) {
  if (!note) return false;
  return String(note).includes(marker);
}

