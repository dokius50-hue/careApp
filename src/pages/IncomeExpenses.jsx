import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useOrg } from '../context/OrgContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';
import ExportOverlay from '../components/ExportOverlay.jsx';
import FormModal, { formModalClasses as fm } from '../components/FormModal.jsx';
import { formatDisplayDate, formatDateDMonYYYY, getLocalDateString, parseDisplayDateToIso } from '../lib/dates.js';
import { formatEuro, parseEuroToCents } from '../lib/money.js';
import { BANK_NOTE_MARKERS, appendMarkerToNote, noteHasMarker } from '../lib/ledgerMarkers.js';

const tagsFromString = (s) =>
  (s || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

const tagsToString = (arr) => (Array.isArray(arr) ? arr.join(', ') : '');
const centsToEuroInput = (cents) => (cents != null ? (Number(cents) / 100).toFixed(2) : '');

const IncomeExpensesPage = () => {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || i18n.resolvedLanguage || 'en';
  const { currentOrgId } = useOrg();
  const { user } = useAuth();
  const [incomeList, setIncomeList] = useState([]);
  const [expenseList, setExpenseList] = useState([]);
  const [bankBalanceCents, setBankBalanceCents] = useState(null);
  const [cashOnHandCents, setCashOnHandCents] = useState(null);
  const [showAddIncome, setShowAddIncome] = useState(false);
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [incomeAccount, setIncomeAccount] = useState('cash');
  const [expenseAccount, setExpenseAccount] = useState('cash');

  const loadData = async () => {
    if (!currentOrgId) return;
    const [incomeRes, expenseRes, accountsRes] = await Promise.all([
      supabase
        .from('income_entries')
        .select('id, name, date, amount_cents, tags')
        .eq('org_id', currentOrgId)
        .order('date', { ascending: false }),
      supabase
        .from('expense_entries')
        .select('id, name, date, amount_cents, tags')
        .eq('org_id', currentOrgId)
        .order('date', { ascending: false }),
      supabase
        .from('bank_accounts')
        .select('id, opening_balance_cents')
        .eq('org_id', currentOrgId)
        .limit(1)
    ]);
    setIncomeList(incomeRes.data ?? []);
    setExpenseList(expenseRes.data ?? []);

    const active = accountsRes.data?.[0] ?? null;
    if (!active) {
      setBankBalanceCents(null);
      setCashOnHandCents(null);
      return;
    }
    const { data: txList } = await supabase
      .from('bank_transactions')
      .select('amount_cents, type, note')
      .eq('org_id', currentOrgId);
    const deposits = (txList ?? []).filter((tx) => tx.type === 'deposit').reduce((s, tx) => s + (tx.amount_cents || 0), 0);
    const withdrawals = (txList ?? []).filter((tx) => tx.type === 'withdrawal').reduce((s, tx) => s + (tx.amount_cents || 0), 0);
    setBankBalanceCents((active.opening_balance_cents || 0) + deposits - withdrawals);

    const incomeTotal = (incomeRes.data ?? []).reduce((s, r) => s + (r.amount_cents || 0), 0);
    const expenseTotal = (expenseRes.data ?? []).reduce((s, r) => s + (r.amount_cents || 0), 0);
    const linkedIncomeDeposits = (txList ?? [])
      .filter((tx) => tx.type === 'deposit' && noteHasMarker(tx.note, '[linked_income:'))
      .reduce((s, tx) => s + (tx.amount_cents || 0), 0);
    const linkedExpenseWithdrawals = (txList ?? [])
      .filter((tx) => tx.type === 'withdrawal' && noteHasMarker(tx.note, '[linked_expense:'))
      .reduce((s, tx) => s + (tx.amount_cents || 0), 0);
    const transferDeposits = (txList ?? [])
      .filter((tx) => tx.type === 'deposit' && !noteHasMarker(tx.note, '[linked_income:') && !noteHasMarker(tx.note, BANK_NOTE_MARKERS.noCashImpact))
      .reduce((s, tx) => s + (tx.amount_cents || 0), 0);
    const transferWithdrawals = (txList ?? [])
      .filter((tx) => tx.type === 'withdrawal' && !noteHasMarker(tx.note, '[linked_expense:') && !noteHasMarker(tx.note, BANK_NOTE_MARKERS.noCashImpact))
      .reduce((s, tx) => s + (tx.amount_cents || 0), 0);
    setCashOnHandCents((incomeTotal - expenseTotal) - linkedIncomeDeposits + linkedExpenseWithdrawals - transferDeposits + transferWithdrawals);
  };

  useEffect(() => {
    void loadData();
  }, [currentOrgId]);

  const handleAddIncome = async (e) => {
    e.preventDefault();
    const form = e.target;
    const name = form.name.value.trim();
    const amountCents = parseEuroToCents(form.amount.value);
    const date = parseDisplayDateToIso(form.date.value);
    const tags = tagsFromString(form.tags.value);
    if (!name || amountCents <= 0 || !currentOrgId || !user?.id) return;
    const { data: rows } = await supabase.from('income_entries').insert({
      org_id: currentOrgId,
      created_by: user.id,
      name,
      amount_cents: amountCents,
      date,
      tags
    }).select('id');
    const incomeId = rows?.[0]?.id ?? null;
    if (incomeAccount === 'bank' && incomeId) {
      const marker = BANK_NOTE_MARKERS.linkedIncome(incomeId);
      const note = appendMarkerToNote(`Income: ${name}`, marker);
      await supabase.from('bank_transactions').insert({
        org_id: currentOrgId,
        amount_cents: amountCents,
        note,
        date,
        type: 'deposit'
      });
    }
    setShowAddIncome(false);
    setIncomeAccount('cash');
    void loadData();
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    const form = e.target;
    const name = form.name.value.trim();
    const amountCents = parseEuroToCents(form.amount.value);
    const date = parseDisplayDateToIso(form.date.value);
    const tags = tagsFromString(form.tags.value);
    if (!name || amountCents <= 0 || !currentOrgId || !user?.id) return;
    const { data: rows } = await supabase.from('expense_entries').insert({
      org_id: currentOrgId,
      created_by: user.id,
      name,
      amount_cents: amountCents,
      date,
      tags
    }).select('id');
    const expenseId = rows?.[0]?.id ?? null;
    if (expenseAccount === 'bank' && expenseId) {
      const marker = BANK_NOTE_MARKERS.linkedExpense(expenseId);
      const note = appendMarkerToNote(`Expense: ${name}`, marker);
      await supabase.from('bank_transactions').insert({
        org_id: currentOrgId,
        amount_cents: amountCents,
        note,
        date,
        type: 'withdrawal'
      });
    }
    setShowAddExpense(false);
    setExpenseAccount('cash');
    void loadData();
  };

  const handleUpdateIncome = async (e) => {
    e.preventDefault();
    if (!editingEntry?.row?.id) return;
    const form = e.target;
    const name = form.name.value.trim();
    const amountCents = parseEuroToCents(form.amount.value);
    const date = parseDisplayDateToIso(form.date.value);
    const tags = tagsFromString(form.tags.value);
    if (!name || amountCents <= 0) return;
    await supabase.from('income_entries').update({ name, amount_cents: amountCents, date, tags }).eq('id', editingEntry.row.id);
    const marker = BANK_NOTE_MARKERS.linkedIncome(editingEntry.row.id);
    const note = appendMarkerToNote(`Income: ${name}`, marker);
    await supabase.from('bank_transactions').update({ amount_cents: amountCents, date, note }).like('note', `%${marker}%`);
    setEditingEntry(null);
    void loadData();
  };

  const handleUpdateExpense = async (e) => {
    e.preventDefault();
    if (!editingEntry?.row?.id) return;
    const form = e.target;
    const name = form.name.value.trim();
    const amountCents = parseEuroToCents(form.amount.value);
    const date = parseDisplayDateToIso(form.date.value);
    const tags = tagsFromString(form.tags.value);
    if (!name || amountCents <= 0) return;
    await supabase.from('expense_entries').update({ name, amount_cents: amountCents, date, tags }).eq('id', editingEntry.row.id);
    const marker = BANK_NOTE_MARKERS.linkedExpense(editingEntry.row.id);
    const note = appendMarkerToNote(`Expense: ${name}`, marker);
    await supabase.from('bank_transactions').update({ amount_cents: amountCents, date, note }).like('note', `%${marker}%`);
    setEditingEntry(null);
    void loadData();
  };

  const handleDeleteIncome = async () => {
    if (!editingEntry?.row?.id) return;
    const marker = BANK_NOTE_MARKERS.linkedIncome(editingEntry.row.id);
    await supabase.from('income_entries').delete().eq('id', editingEntry.row.id);
    await supabase.from('bank_transactions').delete().like('note', `%${marker}%`);
    setEditingEntry(null);
    void loadData();
  };

  const handleDeleteExpense = async () => {
    if (!editingEntry?.row?.id) return;
    const marker = BANK_NOTE_MARKERS.linkedExpense(editingEntry.row.id);
    await supabase.from('expense_entries').delete().eq('id', editingEntry.row.id);
    await supabase.from('bank_transactions').delete().like('note', `%${marker}%`);
    setEditingEntry(null);
    void loadData();
  };

  const totalIncomeCents = incomeList.reduce((s, row) => s + (row.amount_cents || 0), 0);
  const totalExpenseCents = expenseList.reduce((s, row) => s + (row.amount_cents || 0), 0);
  const netCashCents = totalIncomeCents - totalExpenseCents;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-end">
        <button
          type="button"
          className="rounded-lg bg-slate-200 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-300"
          onClick={() => setShowExport(true)}
          data-testid="income-expenses-export-btn"
        >
          {t('incomeExpenses.export')}
        </button>
      </div>

      <section className="rounded-xl bg-slate-900 p-4 text-white">
        <p className="text-xs uppercase tracking-wide text-slate-300">{t('incomeExpenses.netCashPosition')}</p>
        <p className="mt-1 text-2xl font-semibold" data-testid="income-expenses-net-cash">{formatEuro(netCashCents)}</p>
        <p className="mt-2 text-sm text-slate-300">
          {t('incomeExpenses.cashOnHand')}: {cashOnHandCents == null ? '—' : formatEuro(cashOnHandCents)}
        </p>
        <p className="mt-2 text-sm text-slate-300">
          {t('incomeExpenses.bankAccountPosition')}: {bankBalanceCents == null ? t('bank.noBankAccount') : formatEuro(bankBalanceCents)}
        </p>
      </section>

      <div className="flex gap-2">
        <button
          type="button"
          className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-sm font-medium text-white hover:bg-emerald-700"
          onClick={() => setShowAddIncome(true)}
          data-testid="add-income-btn"
        >
          {t('incomeExpenses.addIncome')}
        </button>
        <button
          type="button"
          className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-medium text-white hover:bg-rose-700"
          onClick={() => setShowAddExpense(true)}
          data-testid="add-expense-btn"
        >
          {t('incomeExpenses.addExpense')}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-slate-700">{t('incomeExpenses.recentIncome')}</h2>
          {incomeList.length === 0 ? (
            <p className="text-xs text-slate-500">{t('incomeExpenses.noEntries')}</p>
          ) : (
            <ul className="space-y-1 rounded-lg bg-white p-2 shadow-sm">
              {incomeList.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => setEditingEntry({ type: 'income', row })}
                    className="flex w-full flex-col rounded-lg p-2 text-left text-xs transition-colors hover:bg-slate-50 active:bg-slate-100"
                    data-testid="income-entry"
                  >
                    <span className="font-medium">{row.name}</span>
                    <span className="text-slate-500">{formatDisplayDate(row.date, locale)}</span>
                    <span className="font-medium text-emerald-700">{formatEuro(row.amount_cents)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-slate-700">{t('incomeExpenses.recentExpense')}</h2>
          {expenseList.length === 0 ? (
            <p className="text-xs text-slate-500">{t('incomeExpenses.noEntries')}</p>
          ) : (
            <ul className="space-y-1 rounded-lg bg-white p-2 shadow-sm">
              {expenseList.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() => setEditingEntry({ type: 'expense', row })}
                    className="flex w-full flex-col rounded-lg p-2 text-left text-xs transition-colors hover:bg-slate-50 active:bg-slate-100"
                    data-testid="expense-entry"
                  >
                    <span className="font-medium">{row.name}</span>
                    <span className="text-slate-500">{formatDisplayDate(row.date, locale)}</span>
                    <span className="font-medium text-rose-700">{formatEuro(row.amount_cents)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {showAddIncome && (
        <FormModal open onClose={() => setShowAddIncome(false)} title={t('incomeExpenses.addIncome')}>
          <form onSubmit={handleAddIncome} className="space-y-3">
            <label className={fm.label}>
              {t('incomeExpenses.account')}
              <select
                className={`mt-1 ${fm.input}`}
                value={incomeAccount}
                onChange={(e) => setIncomeAccount(e.target.value)}
                data-testid="income-account-select"
              >
                <option value="cash">{t('incomeExpenses.accountCash')}</option>
                <option value="bank">{t('incomeExpenses.accountBank')}</option>
              </select>
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.name')}
              <input type="text" name="name" className={`mt-1 ${fm.input}`} required />
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.amount')}
              <div className="relative mt-1">
                <span className={fm.amountEuroPrefix} aria-hidden>€</span>
                <input type="text" name="amount" className={fm.inputWithEuroPrefix} placeholder="0.00" required />
              </div>
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.date')}
              <input type="text" name="date" defaultValue={formatDateDMonYYYY(getLocalDateString(), locale)} className={`mt-1 ${fm.input}`} placeholder={t('common.datePlaceholder')} />
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.tags')}
              <input type="text" name="tags" className={`mt-1 ${fm.input}`} placeholder="tag1, tag2" />
            </label>
            <div className="flex gap-2 pt-2">
              <button type="button" className={fm.btnSecondary} onClick={() => setShowAddIncome(false)}>
                {t('incomeExpenses.cancel')}
              </button>
              <button type="submit" className={fm.btnPrimaryEmerald}>
                {t('incomeExpenses.save')}
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {showAddExpense && (
        <FormModal open onClose={() => setShowAddExpense(false)} title={t('incomeExpenses.addExpense')}>
          <form onSubmit={handleAddExpense} className="space-y-3">
            <label className={fm.label}>
              {t('incomeExpenses.account')}
              <select
                className={`mt-1 ${fm.input}`}
                value={expenseAccount}
                onChange={(e) => setExpenseAccount(e.target.value)}
                data-testid="expense-account-select"
              >
                <option value="cash">{t('incomeExpenses.accountCash')}</option>
                <option value="bank">{t('incomeExpenses.accountBank')}</option>
              </select>
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.name')}
              <input type="text" name="name" className={`mt-1 ${fm.input}`} required />
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.amount')}
              <div className="relative mt-1">
                <span className={fm.amountEuroPrefix} aria-hidden>€</span>
                <input type="text" name="amount" className={fm.inputWithEuroPrefix} placeholder="0.00" required />
              </div>
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.date')}
              <input type="text" name="date" defaultValue={formatDateDMonYYYY(getLocalDateString(), locale)} className={`mt-1 ${fm.input}`} placeholder={t('common.datePlaceholder')} />
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.tags')}
              <input type="text" name="tags" className={`mt-1 ${fm.input}`} placeholder="tag1, tag2" />
            </label>
            <div className="flex gap-2 pt-2">
              <button type="button" className={fm.btnSecondary} onClick={() => setShowAddExpense(false)}>
                {t('incomeExpenses.cancel')}
              </button>
              <button type="submit" className={fm.btnPrimaryRose}>
                {t('incomeExpenses.save')}
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {editingEntry?.type === 'income' && editingEntry.row && (
        <FormModal open onClose={() => setEditingEntry(null)} title={t('incomeExpenses.editIncome')}>
          <form onSubmit={handleUpdateIncome} className="space-y-3">
            <label className={fm.label}>
              {t('incomeExpenses.name')}
              <input type="text" name="name" defaultValue={editingEntry.row.name} className={`mt-1 ${fm.input}`} required />
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.amount')}
              <div className="relative mt-1">
                <span className={fm.amountEuroPrefix} aria-hidden>€</span>
                <input type="text" name="amount" defaultValue={centsToEuroInput(editingEntry.row.amount_cents)} className={fm.inputWithEuroPrefix} placeholder="0.00" required />
              </div>
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.date')}
              <input type="text" name="date" defaultValue={formatDateDMonYYYY(editingEntry.row.date, locale)} className={`mt-1 ${fm.input}`} placeholder={t('common.datePlaceholder')} />
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.tags')}
              <input type="text" name="tags" defaultValue={tagsToString(editingEntry.row.tags)} className={`mt-1 ${fm.input}`} placeholder="tag1, tag2" />
            </label>
            <div className="flex gap-2 pt-2">
              <button type="button" className={fm.btnSecondary} onClick={() => setEditingEntry(null)}>
                {t('incomeExpenses.cancel')}
              </button>
              <button
                type="button"
                className={fm.btnDanger}
                onClick={handleDeleteIncome}
                data-testid="income-delete-entry-btn"
              >
                {t('common.delete')}
              </button>
              <button type="submit" className={fm.btnPrimaryEmerald}>
                {t('incomeExpenses.save')}
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {editingEntry?.type === 'expense' && editingEntry.row && (
        <FormModal open onClose={() => setEditingEntry(null)} title={t('incomeExpenses.editExpense')}>
          <form onSubmit={handleUpdateExpense} className="space-y-3">
            <label className={fm.label}>
              {t('incomeExpenses.name')}
              <input type="text" name="name" defaultValue={editingEntry.row.name} className={`mt-1 ${fm.input}`} required />
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.amount')}
              <div className="relative mt-1">
                <span className={fm.amountEuroPrefix} aria-hidden>€</span>
                <input type="text" name="amount" defaultValue={centsToEuroInput(editingEntry.row.amount_cents)} className={fm.inputWithEuroPrefix} placeholder="0.00" required />
              </div>
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.date')}
              <input type="text" name="date" defaultValue={formatDateDMonYYYY(editingEntry.row.date, locale)} className={`mt-1 ${fm.input}`} placeholder={t('common.datePlaceholder')} />
            </label>
            <label className={fm.label}>
              {t('incomeExpenses.tags')}
              <input type="text" name="tags" defaultValue={tagsToString(editingEntry.row.tags)} className={`mt-1 ${fm.input}`} placeholder="tag1, tag2" />
            </label>
            <div className="flex gap-2 pt-2">
              <button type="button" className={fm.btnSecondary} onClick={() => setEditingEntry(null)}>
                {t('incomeExpenses.cancel')}
              </button>
              <button
                type="button"
                className={fm.btnDanger}
                onClick={handleDeleteExpense}
                data-testid="expense-delete-entry-btn"
              >
                {t('common.delete')}
              </button>
              <button type="submit" className={fm.btnPrimaryRose}>
                {t('incomeExpenses.save')}
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {showExport && (
        <ExportOverlay onClose={() => setShowExport(false)} context="incomeExpenses" />
      )}
    </div>
  );
};

export default IncomeExpensesPage;
