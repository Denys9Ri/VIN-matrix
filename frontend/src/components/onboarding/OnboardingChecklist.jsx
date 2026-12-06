import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronRight, ClipboardList, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../../api/axios';

export default function OnboardingChecklist() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dismissError, setDismissError] = useState(false);

  useEffect(() => {
    let active = true;
    api.get('/api/onboarding/')
      .then((response) => { if (active) setData(response.data || null); })
      .catch(() => { if (active) setData(null); });
    return () => { active = false; };
  }, []);

  const dismiss = async () => {
    setBusy(true);
    setDismissError(false);
    try {
      await api.patch('/api/onboarding/', { action: 'dismiss_checklist' });
      setData((prev) => prev ? { ...prev, show_checklist: false } : prev);
    } catch {
      setDismissError(true);
    } finally {
      setBusy(false);
    }
  };

  if (!data?.show_checklist) return null;
  const items = data.checklist || [];
  const done = data.progress?.done ?? items.filter((item) => item.done).length;
  const total = data.progress?.total ?? items.length;
  const resumeUrl = items.find((item) => !item.done)?.route || '/onboarding?step=1';

  return (
    <section aria-labelledby="dashboard-setup-title" className="mb-3 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-600"><ClipboardList size={18} aria-hidden="true" /></span>
          <div>
            <h2 id="dashboard-setup-title" className="text-sm font-black text-slate-900">Налаштування VIN-matrix</h2>
            <p className="text-xs font-semibold text-slate-600">{done} з {total} виконано · можна завершити пізніше</p>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-1">
          <Link to={resumeUrl} className="inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2.5 text-xs font-bold text-blue-700 hover:bg-blue-50">
            Продовжити налаштування <ChevronRight size={15} aria-hidden="true" />
          </Link>
          <button type="button" disabled={busy} onClick={dismiss} aria-label="Сховати чеклист налаштувань" title="Сховати чеклист налаштувань"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-60">
            <X size={17} aria-hidden="true" />
          </button>
        </div>
      </div>
      {dismissError && <p role="alert" className="my-1 text-sm text-rose-700">Не вдалося сховати чеклист. Спробуйте ще раз.</p>}
      <details className="group">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-1 rounded-xl px-2 text-xs font-bold text-slate-600 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
          <ChevronDown size={16} className="transition-transform group-open:rotate-180" aria-hidden="true" /> Усі кроки налаштування
        </summary>
        <ul className="mt-1 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((item) => <li key={item.id}>
            <Link to={item.route || '/onboarding?step=1'} className="flex h-full items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 hover:bg-blue-50">
              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md ${item.done ? 'bg-emerald-600 text-white' : 'border border-slate-300 text-slate-600'}`} aria-hidden="true">{item.done ? <Check size={13} /> : '○'}</span>
              <span className="min-w-0 flex-1"><span className="block text-sm font-bold text-slate-900">{item.title}</span><span className="mt-1 block text-xs text-slate-600">{item.subtitle}</span>{item.done && <span className="sr-only">Виконано</span>}</span>
              <ChevronRight size={16} className="mt-1 shrink-0 text-slate-500" aria-hidden="true" />
            </Link>
          </li>)}
        </ul>
      </details>
    </section>
  );
}
