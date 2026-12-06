import React, { useEffect, useId, useMemo, useState } from 'react';
import { AlertTriangle, Bell, Car, CheckCircle2, ClipboardList, Copy, CreditCard, History, KeyRound, MessageCircle, Package, Phone, PlusCircle, RefreshCcw, Repeat2, Search, Star, TrendingUp, UserCheck, UserRound, Wrench, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import '../styles/client-crm.css';
import { VehicleConditionHistory } from '../components/crm/AcceptancePhotos';
import { carDisplayName, primaryClientCar } from '../utils/clientCarIdentity';
import { closeClientDebt, debtOrdersOf, isDebtOrder, orderDebtAmount } from '../utils/clientDebtPayments';

const arr = (value) => (Array.isArray(value) ? value : []);
const money = (value) => `${Number(value || 0).toLocaleString('uk-UA', { maximumFractionDigits: 2 })}\u00a0₴`;
const fmtDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('uk-UA', { day: '2-digit', month: 'short', year: 'numeric' });
};
const isoPlusDays = (days) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
};

const modeConfigs = {
  store: {
    mode: 'store',
    eyebrow: 'CRM повторних продажів',
    pageTitle: 'Покупці',
    heroText: 'Картка покупця, pipeline, борги, прибуток, історія, повторні продажі, задачі й нагадування в одному робочому екрані.',
    listTitle: 'Список покупців',
    cardTitle: 'Картка покупця',
    entity: 'покупець',
    order: 'замовлення',
    orderPlural: 'замовлень',
    orderShort: 'Зам.',
    createOrder: 'Створити замовлення',
    repeatOrder: 'Повторне замовлення',
    salesTab: 'Продажі',
    historyTab: 'Історія',
    itemHistory: 'Товари з історії',
    lastContact: 'Остання покупка',
    repeatItem: 'Повторити товар',
    repeatedItem: 'Товар додано в повторне замовлення.',
    emptyItems: 'Немає товарів для повторення',
    reminderText: 'Повернути покупця через 30 днів',
    searchPlaceholder: 'Пошук: № замовлення, телефон, ПІБ, авто, VIN, артикул або товар...',
  },
  sto: {
    mode: 'sto',
    eyebrow: 'CRM сервісу і повторних візитів',
    pageTitle: 'Клієнти СТО',
    heroText: 'Картка клієнта, авто, VIN, роботи, рекомендації, сервісні нагадування, борги й повторні візити в одному робочому екрані.',
    listTitle: 'Список клієнтів',
    cardTitle: 'Картка клієнта',
    entity: 'клієнт',
    order: 'візит',
    orderPlural: 'візитів',
    orderShort: 'Віз.',
    createOrder: 'Створити візит',
    repeatOrder: 'Повторний візит',
    salesTab: 'Сервіс',
    historyTab: 'Візити',
    itemHistory: 'Роботи й запчастини з історії',
    lastContact: 'Останній візит',
    repeatItem: 'Повторити роботу/товар',
    repeatedItem: 'Позицію додано в повторний візит.',
    emptyItems: 'Немає робіт або товарів для повторення',
    reminderText: 'Повернути клієнта на сервіс через 30 днів',
    searchPlaceholder: 'Пошук: № візиту, телефон, ПІБ, авто, VIN, робота, артикул або запчастина...',
  },
};

const pipelineOptions = [
  { key: 'new', label: 'Новий' },
  { key: 'active', label: 'Активний' },
  { key: 'regular', label: 'Постійний' },
  { key: 'vip', label: 'VIP' },
  { key: 'sleeping', label: 'Сплячий' },
  { key: 'problem', label: 'Проблемний' },
  { key: 'debt', label: 'З боргом', locked: true },
];
const pipelineLabelByKey = Object.fromEntries(pipelineOptions.map((item) => [item.key, item.label]));
const statusTone = {
  'Новий': 'bg-emerald-50 text-emerald-700 border-emerald-100',
  'Активний': 'bg-blue-50 text-blue-700 border-blue-100',
  'Постійний': 'bg-cyan-50 text-cyan-700 border-cyan-100',
  VIP: 'bg-violet-50 text-violet-700 border-violet-100',
  'Сплячий': 'bg-slate-100 text-slate-700 border-slate-200',
  'Проблемний': 'bg-amber-50 text-amber-700 border-amber-100',
  'З боргом': 'bg-rose-50 text-rose-700 border-rose-100',
  Борг: 'bg-rose-50 text-rose-700 border-rose-100',
};

const fallbackPaymentTypes = [
  { key: 'cash', label: 'Готівка' },
  { key: 'card', label: 'Картка' },
  { key: 'transfer', label: 'Переказ' },
  { key: 'terminal', label: 'Термінал' },
  { key: 'other', label: 'Інше' },
];

const normalizePaymentTypes = (value) => {
  const source = Array.isArray(value) && value.length ? value : fallbackPaymentTypes;
  return source
    .map((item) => ({ key: item?.key || item?.value, label: item?.label || item?.name || item?.key }))
    .filter((item) => item.key);
};

const copyText = async (value, onDone, success = 'Скопійовано.') => {
  const text = String(value || '').trim();
  if (!text) return false;
  try {
    if (window.isSecureContext && navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      onDone?.(success);
      return true;
    }
  } catch {}
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    if (ok) onDone?.(success);
    return ok;
  } catch {
    return false;
  }
};

const firstCar = (client) => arr(client?.cars)[0] || {};
const clientPayload = (client) => ({ client: client?.client || '', phone: client?.phone || '', plate: firstCar(client).plate || '', vin_code: firstCar(client).vin_code || '' });
const lastActivity = (client) => client?.last_order_date || arr(client?.orders)[0]?.created_at;

const clientMessage = (client, cfg) => {
  const repeat = arr(client?.repeat_opportunities).find((item) => item.type === 'repeat_part' || item.type === 'repeat_service');
  if (repeat?.part) return `Добрий день, ${client?.client || ''}. Нагадуємо про товар з вашої історії: ${repeat.part.brand || ''} ${repeat.part.article || ''} ${repeat.part.name || ''}. Можемо повторити ${cfg.order} або підібрати актуальну пропозицію.`;
  if (repeat?.service) return `Добрий день, ${client?.client || ''}. Нагадуємо про роботу з вашої історії: ${repeat.service.name || ''}. Можемо запланувати повторний візит або сервісне нагадування.`;
  if (Number(client?.debt_amount || 0) > 0) return `Добрий день, ${client?.client || ''}. Нагадуємо про неоплачену суму ${money(client.debt_amount)}.`;
  return cfg.mode === 'sto'
    ? `Добрий день, ${client?.client || ''}. Давно не бачили ваш автомобіль у нас. Можемо нагадати про сервіс або запланувати наступний візит.`
    : `Добрий день, ${client?.client || ''}. Давно не бачили вас у нас. Можемо підібрати актуальну пропозицію або повторити замовлення.`;
};

export default function ClientsCRMStage5({ mode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [businessType, setBusinessType] = useState(mode || null);
  const [clients, setClients] = useState([]);
  const [pipelineSummary, setPipelineSummary] = useState({});
  const [selected, setSelected] = useState(null);
  const [tab, setTab] = useState('overview');
  const [search, setSearch] = useState('');
  const [pipelineFilter, setPipelineFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [copyNotice, setCopyNotice] = useState('');
  const [busy, setBusy] = useState('');
  const [debtPaymentTarget, setDebtPaymentTarget] = useState(null);
  const [debtPaymentForm, setDebtPaymentForm] = useState({ payment_type: 'cash', comment: '' });
  const [paymentTypes, setPaymentTypes] = useState(fallbackPaymentTypes);
  const cfg = modeConfigs[businessType === 'store' ? 'store' : 'sto'];

  useEffect(() => {
    if (mode) { setBusinessType(mode); return; }
    let cancelled = false;
    api.get('/api/settings/')
      .then((res) => { if (!cancelled) setBusinessType(res.data?.company?.business_type || 'sto'); })
      .catch(() => { if (!cancelled) setBusinessType('sto'); });
    return () => { cancelled = true; };
  }, [mode]);

  useEffect(() => {
    let cancelled = false;
    api.get('/api/settings/dictionaries/?mode=both')
      .then((res) => {
        if (cancelled) return;
        const nextTypes = normalizePaymentTypes(res.data?.payment_type);
        setPaymentTypes(nextTypes);
        setDebtPaymentForm((prev) => ({
          ...prev,
          payment_type: nextTypes.some((item) => item.key === prev.payment_type)
            ? prev.payment_type
            : nextTypes[0]?.key || 'cash',
        }));
      })
      .catch(() => { if (!cancelled) setPaymentTypes(fallbackPaymentTypes); });
    return () => { cancelled = true; };
  }, []);

  const load = async (query = search) => {
    setLoading(true);
    try {
      const res = await api.get(`/api/store-clients/${query ? `?search=${encodeURIComponent(query)}` : ''}`);
      const results = arr(res.data?.results);
      setClients(results);
      setPipelineSummary(res.data?.pipeline || {});
      return results;
    } catch {
      setNotice('Не вдалося завантажити CRM-клієнтів.');
      return [];
    } finally {
      setLoading(false);
    }
  };

  const openClient = async (client, opts = {}) => {
    if (!client?.key) return;
    setSelected(client);
    setTab(opts.tab || 'overview');
    try {
      const res = await api.get(`/api/store-clients/detail/?key=${encodeURIComponent(client.key)}`);
      setSelected(res.data);
      if (opts.tab) setTab(opts.tab);
    } catch {
      setNotice('Не вдалося відкрити картку клієнта.');
    }
  };

  const refreshSelected = async (client = selected) => {
    if (!client?.key) return null;
    try {
      const res = await api.get(`/api/store-clients/detail/?key=${encodeURIComponent(client.key)}`);
      setSelected(res.data);
      return res.data;
    } catch {
      return null;
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const query = params.get('search') || params.get('q') || '';
    const shouldOpen = params.get('autopen') === '1';
    setSearch(query);
    (async () => {
      const results = await load(query);
      if (shouldOpen && results.length) await openClient(results[0]);
    })();
  }, [location.search]);

  useEffect(() => {
    if (!copyNotice) return undefined;
    const timer = setTimeout(() => setCopyNotice(''), 1800);
    return () => clearTimeout(timer);
  }, [copyNotice]);

  const showNotice = (text) => { setNotice(text); setCopyNotice(text); };

  const filteredClients = useMemo(() => {
    if (pipelineFilter === 'all') return clients;
    return clients.filter((client) => (client.pipeline?.key || '') === pipelineFilter);
  }, [clients, pipelineFilter]);

  const totals = useMemo(() => clients.reduce((acc, client) => {
    acc.count += 1;
    acc.orders += Number(client.orders_count || 0);
    acc.revenue += Number(client.total_revenue || 0);
    acc.profit += Number(client.total_profit || 0);
    acc.debt += Number(client.debt_amount || 0);
    acc.opportunities += Number(client.repeat_opportunities_count || 0);
    return acc;
  }, { count: 0, orders: 0, revenue: 0, profit: 0, debt: 0, opportunities: 0 }), [clients]);

  const createRepeatOrder = async (client = selected) => {
    if (!client) return;
    setBusy('order');
    try {
      const res = await api.post('/api/store-clients/repeat-sale/', { key: client.key, ...clientPayload(client), create_empty: true, mode: cfg.mode });
      showNotice(res.data?.message || `${cfg.repeatOrder} створено.`);
      navigate(`/visits?visit_id=${res.data?.visit_id || ''}`);
    } catch (error) {
      setNotice(error.response?.data?.error || `Не вдалося створити ${cfg.order}.`);
    } finally {
      setBusy('');
    }
  };

  const repeatPart = async (part, client = selected) => {
    if (!client) return;
    setBusy(`repeat:${part.order_id}-${part.id}`);
    try {
      const res = await api.post('/api/store-clients/repeat-sale/', { key: client.key, ...clientPayload(client), part, mode: cfg.mode });
      showNotice(res.data?.message || cfg.repeatedItem);
      navigate(`/visits?visit_id=${res.data?.visit_id || ''}`);
    } catch (error) {
      setNotice(error.response?.data?.error || 'Не вдалося повторити позицію.');
    } finally {
      setBusy('');
    }
  };

  const createTask = async (client = selected, title = 'Звʼязатися з клієнтом') => {
    if (!client) return;
    setBusy('task');
    try {
      await api.post('/api/crm-tasks/', { ...clientPayload(client), title, description: `Створено з CRM-картки: ${cfg.entity}.`, due_date: isoPlusDays(1), status: 'new' });
      showNotice('CRM-задачу створено на завтра.');
      await refreshSelected(client);
      await load(search);
    } catch (error) {
      setNotice(error.response?.data?.error || 'Не вдалося створити задачу.');
    } finally {
      setBusy('');
    }
  };

  const createReminder = async (client = selected) => {
    if (!client) return;
    setBusy('reminder');
    try {
      await api.post('/api/crm-service-reminders/', { ...clientPayload(client), reminder_type: 'maintenance', title: cfg.mode === 'sto' ? 'Наступний сервіс / ТО' : 'Повторний контакт / покупка', due_date: isoPlusDays(30), note: 'Створено з CRM для повторного продажу або сервісу.', status: 'active' });
      showNotice('Нагадування створено на 30 днів.');
      await refreshSelected(client);
      await load(search);
    } catch (error) {
      setNotice(error.response?.data?.error || 'Не вдалося створити нагадування.');
    } finally {
      setBusy('');
    }
  };

  const logCall = async (client = selected) => {
    if (!client) return;
    setBusy('call');
    try {
      await api.post('/api/crm-communications/', { ...clientPayload(client), status: 'called', comment: 'Дзвінок зафіксовано з CRM.' });
      await copyText(client.phone, showNotice, 'Телефон скопійовано для дзвінка.');
      await refreshSelected(client);
    } catch (error) {
      setNotice(error.response?.data?.error || 'Не вдалося записати дзвінок.');
    } finally {
      setBusy('');
    }
  };

  const writeClient = async (client = selected) => {
    if (!client) return;
    await copyText(clientMessage(client, cfg), showNotice, 'Текст для клієнта скопійовано.');
    try {
      await api.post('/api/crm-communications/', { ...clientPayload(client), status: 'thinking', comment: 'Підготовлено повідомлення клієнту.' });
      await refreshSelected(client);
    } catch {}
  };

  const setClientStatus = async (client = selected, status = 'active') => {
    if (!client || status === 'debt') return;
    setBusy(`status:${status}`);
    try {
      await api.post('/api/crm-client-statuses/', { ...clientPayload(client), status, note: `Статус встановлено вручну: ${pipelineLabelByKey[status] || status}` });
      showNotice(`Статус клієнта: ${pipelineLabelByKey[status] || status}.`);
      await load(search);
      await refreshSelected(client);
    } catch (error) {
      setNotice(error.response?.data?.error || 'Не вдалося змінити статус.');
    } finally {
      setBusy('');
    }
  };

  const openDebtPayment = (client = selected) => {
    if (!client || busy === 'debt') return;
    const knownOrders = Array.isArray(client.orders) ? debtOrdersOf(client) : null;
    if (knownOrders && !knownOrders.length && Number(client.debt_amount || 0) <= 0) {
      showNotice('Боргів по цьому клієнту немає.');
      return;
    }
    setDebtPaymentTarget(client);
    setDebtPaymentForm((prev) => ({ ...prev, comment: '' }));
  };

  const closeDebt = async () => {
    const client = debtPaymentTarget;
    if (!client || busy === 'debt') return;
    setBusy('debt');
    try {
      const result = await closeClientDebt(api, client, {
        fallbackClientKey: selected?.key,
        paymentType: debtPaymentForm.payment_type,
        comment: debtPaymentForm.comment || 'Закриття боргу з картки клієнта',
      });
      if (!result.closed) {
        showNotice('Не бачу візитів із боргом для закриття. Оновіть картку клієнта і спробуйте ще раз.');
        return;
      }
      showNotice(`Борг закрито. Оновлено ${cfg.orderPlural}: ${result.closed}.`);
      setDebtPaymentTarget(null);
      await load(search);
      if (selected?.key && selected.key === result.clientKey) {
        await refreshSelected({ key: result.clientKey });
      }
    } catch (error) {
      setNotice(error.response?.data?.error || 'Не вдалося закрити борг.');
    } finally {
      setBusy('');
    }
  };

  const quickAction = (action, client = selected) => {
    if (action === 'call') return logCall(client);
    if (action === 'message') return writeClient(client);
    if (action === 'task') return createTask(client);
    if (action === 'order') return createRepeatOrder(client);
    if (action === 'reminder') return createReminder(client);
    if (action === 'priority') return createTask(client, 'Пріоритетний контакт з клієнтом');
    return null;
  };

  const submitSearch = (event) => {
    event.preventDefault();
    navigate(`/clients${search ? `?search=${encodeURIComponent(search)}` : ''}`);
  };

  return (
    <div className="vm-crm vm-workspace-canvas w-full min-h-screen bg-slate-50/40 px-3 md:px-6 2xl:px-8 py-4 md:py-6 overflow-x-hidden">
      <div className="max-w-[1780px] mx-auto space-y-5">
        <Hero totals={totals} cfg={cfg} onRefresh={() => load(search)} />
        {notice && <MessageBox message={notice} onClose={() => setNotice('')} />}
        <SearchBar value={search} setValue={setSearch} onSubmit={submitSearch} cfg={cfg} />
        <PipelineFilters active={pipelineFilter} setActive={setPipelineFilter} summary={pipelineSummary} total={clients.length} />
        <div className="grid grid-cols-1 xl:grid-cols-[440px_minmax(0,1fr)] 2xl:grid-cols-[480px_minmax(0,1fr)] gap-5 items-start">
          <ClientList loading={loading} clients={filteredClients} selected={selected} onOpen={openClient} onCloseDebt={openDebtPayment} busy={busy} cfg={cfg} />
          <section className="hidden xl:block min-w-0 w-full">
            {selected ? <ClientProfile client={selected} tab={tab} setTab={setTab} busy={busy} onCloseDebt={openDebtPayment} onQuickAction={quickAction} onSetStatus={setClientStatus} onRepeatPart={repeatPart} onCopy={(v, m) => copyText(v, showNotice, m)} cfg={cfg} /> : <EmptyProfile cfg={cfg} />}
          </section>
        </div>
      </div>
      {selected && <div className="xl:hidden fixed inset-0 z-[80] bg-slate-900/65 backdrop-blur-sm overflow-y-auto overscroll-contain"><div className="bg-white w-full min-h-[100dvh]"><ClientProfile client={selected} tab={tab} setTab={setTab} busy={busy} onClose={() => setSelected(null)} onCloseDebt={openDebtPayment} onQuickAction={quickAction} onSetStatus={setClientStatus} onRepeatPart={repeatPart} onCopy={(v, m) => copyText(v, showNotice, m)} cfg={cfg} /></div></div>}
      {copyNotice && <CopyNotice message={copyNotice} />}
      {debtPaymentTarget && (
        <DebtPaymentModal
          client={debtPaymentTarget}
          form={debtPaymentForm}
          setForm={setDebtPaymentForm}
          paymentTypes={paymentTypes}
          busy={busy === 'debt'}
          onClose={() => { if (busy !== 'debt') setDebtPaymentTarget(null); }}
          onConfirm={closeDebt}
        />
      )}
    </div>
  );
}

function Hero({ totals, cfg, onRefresh }) {
  return <header className="relative overflow-hidden rounded-[34px] bg-slate-950 text-white shadow-2xl shadow-slate-200 border border-slate-900"><div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.35),transparent_36%),radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.25),transparent_35%)]" /><div className="relative p-5 md:p-7 grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_auto] gap-5 items-end"><div><div className="inline-flex items-center gap-2 rounded-2xl bg-white/10 border border-white/15 px-3 py-2 text-[11px] font-black uppercase tracking-[0.18em] text-blue-100"><UserRound size={15} /> {cfg.eyebrow}</div><h1 className="mt-4 text-3xl md:text-5xl font-black uppercase italic leading-tight tracking-tight">{cfg.pageTitle}</h1><p className="mt-3 text-sm md:text-base font-bold text-slate-300 max-w-3xl">{cfg.heroText}</p></div><button type="button" onClick={onRefresh} className="w-full xl:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 rounded-2xl bg-white text-slate-950 px-5 py-3 text-xs font-black uppercase shadow-lg hover:bg-slate-100 transition"><RefreshCcw size={16} /> Оновити CRM</button></div><div className="relative grid grid-cols-2 md:grid-cols-5 border-t border-white/10 bg-white/5"><HeroMetric label={cfg.mode === 'sto' ? 'Клієнтів' : 'Покупців'} value={totals.count} /><HeroMetric label={cfg.orderPlural} value={totals.orders} /><HeroMetric label="Виручка" value={money(totals.revenue)} /><HeroMetric label="Прибуток" value={money(totals.profit)} good /><HeroMetric label="Борги" value={money(totals.debt)} danger={totals.debt > 0} /></div></header>;
}

function SearchBar({ value, setValue, onSubmit, cfg }) {
  return <form onSubmit={onSubmit} className="bg-white border border-slate-200 rounded-[30px] p-3 md:p-4 shadow-sm flex flex-col md:flex-row gap-3"><div className="relative flex-1 min-w-0"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} /><input value={value} onChange={(event) => setValue(event.target.value)} placeholder={cfg.searchPlaceholder} className="w-full min-h-[52px] bg-slate-50 border-2 border-slate-200 rounded-2xl pl-12 pr-4 py-3 text-sm md:text-base font-extrabold text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition placeholder:text-slate-400 placeholder:font-bold" /></div><button className="min-h-[52px] bg-blue-600 hover:bg-blue-700 text-white rounded-2xl px-7 py-3 text-xs font-black uppercase shadow-lg shadow-blue-100 transition">Знайти</button></form>;
}

function PipelineFilters({ active, setActive, summary, total }) {
  const items = [{ key: 'all', label: 'Усі', count: total }, ...pipelineOptions.map((item) => ({ ...item, count: summary?.[item.key] || 0 }))];
  return <div className="bg-white border border-slate-200 rounded-[28px] p-3 shadow-sm overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"><div className="flex gap-2 min-w-max">{items.map((item) => <button key={item.key} type="button" onClick={() => setActive(item.key)} className={`rounded-2xl px-4 py-3 text-[11px] font-black uppercase border transition inline-flex items-center gap-2 ${active === item.key ? 'bg-slate-950 text-white border-slate-950 shadow-md' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:text-blue-700 hover:border-blue-200'}`}>{item.label}<span className={`rounded-lg px-2 py-0.5 ${active === item.key ? 'bg-white/15 text-white' : 'bg-white text-slate-400'}`}>{item.count || 0}</span></button>)}</div></div>;
}

function ClientList({ loading, clients, selected, onOpen, onCloseDebt, busy, cfg }) {
  return <section className="bg-white border border-slate-200 rounded-[30px] p-3 md:p-4 shadow-sm h-fit xl:sticky xl:top-6"><div className="flex items-center justify-between gap-3 mb-3 px-1"><div><h2 className="font-black uppercase text-slate-900">{cfg.listTitle}</h2><p className="text-xs font-bold text-slate-400 mt-1">Натисніть, щоб відкрити картку</p></div><span className="text-[11px] font-black uppercase bg-slate-100 text-slate-500 px-2 py-1 rounded-lg">{clients.length}</span></div><div className="space-y-3 max-h-none xl:max-h-[calc(100vh-290px)] overflow-y-auto pr-1">{loading ? <Empty text="Завантаження клієнтів..." /> : clients.map((client) => <ClientCard key={client.key} client={client} active={selected?.key === client.key} onClick={() => onOpen(client)} onCloseDebt={onCloseDebt} busy={busy} cfg={cfg} />)}{!loading && !clients.length && <Empty text="Клієнтів не знайдено" />}</div></section>;
}

function ClientCard({ client, active, onClick, onCloseDebt, busy, cfg }) {
  const debt = Number(client.debt_amount || 0) > 0;
  const car = primaryClientCar(client);
  const showCar = cfg.mode === 'sto' || car.hasIdentity;
  return (
    <article role="button" tabIndex={0} onClick={onClick} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onClick?.(); } }} className={`w-full cursor-pointer text-left rounded-[24px] p-4 border transition relative overflow-hidden ${active ? 'bg-blue-50 border-blue-200 shadow-lg shadow-blue-100/70' : 'bg-slate-50 border-slate-100 hover:border-blue-100 hover:bg-white hover:shadow-md'}`}>
      <div className={`absolute left-0 top-0 bottom-0 w-1.5 ${debt ? 'bg-rose-400' : active ? 'bg-blue-500' : 'bg-emerald-400'}`} />
      <div className="pl-1 space-y-3">
        <div className="flex justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-black text-slate-900 leading-tight truncate">{client.client || 'Без імені'}</p>
            {showCar && (
              <div className="mt-2 flex items-center gap-2 min-w-0">
                <span className={`max-w-[145px] shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-black uppercase inline-flex items-center gap-1.5 shadow-sm ${car.plate ? 'bg-slate-900 text-white' : 'bg-slate-200 text-slate-500'}`}>
                  <Car size={13} className="shrink-0" /> <span className="truncate">{car.plate || 'Без номера'}</span>
                </span>
                <span className={`min-w-0 truncate text-xs font-black ${car.title ? 'text-slate-700' : 'text-slate-400'}`}>{car.title || 'Марка/модель не вказані'}</span>
              </div>
            )}
            <p className="text-xs font-bold text-slate-500 mt-2 flex items-center gap-1 min-w-0"><Phone size={12} className="shrink-0" /> <span className="truncate">{client.phone || 'Телефон не вказаний'}</span></p>
          </div>
          <Badge status={client.status} />
        </div>
        <div className="grid grid-cols-3 gap-2"><Mini label={cfg.orderShort} value={client.orders_count || 0} /><Mini label="Сума" value={money(client.total_revenue)} /><Mini label="Борг" value={money(client.debt_amount)} bad={debt} /></div>
        <div className="grid grid-cols-3 gap-2"><Mini label={cfg.mode === 'sto' ? 'Сервіс' : 'Продажі'} value={client.repeat_opportunities_count || 0} good={client.repeat_opportunities_count > 0} /><Mini label="Задачі" value={client.active_tasks_count || 0} /><Mini label="Нагад." value={client.active_reminders_count || 0} /></div>
        <div className="flex items-center justify-between gap-2"><p className="text-[11px] font-bold text-slate-400">{cfg.lastContact}: {fmtDate(lastActivity(client))}</p>{debt && <button type="button" disabled={busy === 'debt'} onClick={(event) => { event.stopPropagation(); onCloseDebt?.(client); }} className="bg-emerald-600 disabled:bg-slate-300 text-white rounded-xl px-3 py-2 text-[11px] font-black uppercase inline-flex items-center gap-1 shadow-sm"><CreditCard size={13} /> {busy === 'debt' ? 'Закриваємо...' : 'Закрити'}</button>}</div>
      </div>
    </article>
  );
}

function DebtPaymentModal({ client, form, setForm, paymentTypes, busy, onClose, onConfirm }) {
  const debtOrders = debtOrdersOf(client);
  const debt = Number(client?.debt_amount || 0)
    || debtOrders.reduce((sum, order) => sum + orderDebtAmount(order), 0);
  const types = normalizePaymentTypes(paymentTypes);

  const submit = (event) => {
    event.preventDefault();
    onConfirm?.();
  };

  return (
    <div className="fixed inset-0 z-[150] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-3" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose?.(); }}>
      <form onSubmit={submit} className="w-full max-w-xl overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-2xl">
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-blue-600 p-5 text-white flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.18em] text-emerald-100">Фінанси СТО</p>
            <h3 className="mt-1 text-xl md:text-2xl font-black uppercase">Закриття боргу</h3>
            <p className="mt-1 text-xs font-bold text-emerald-50">{client?.client || client?.phone || 'Клієнт'}</p>
          </div>
          <button type="button" disabled={busy} onClick={onClose} className="h-10 w-10 shrink-0 rounded-2xl bg-white/15 hover:bg-white/25 disabled:opacity-50 flex items-center justify-center"><X size={18}/></button>
        </div>

        <div className="p-5 space-y-5">
          <div className="rounded-3xl border border-rose-100 bg-rose-50 p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-[10px] font-black uppercase tracking-wider text-rose-500">Сума боргу</p>
              <p className="mt-1 text-3xl font-black text-rose-700">{money(debt)}</p>
            </div>
            {debtOrders.length > 0 && <span className="rounded-2xl border border-rose-100 bg-white px-3 py-2 text-xs font-black text-rose-600">Візитів: {debtOrders.length}</span>}
          </div>

          <div>
            <p className="mb-3 text-xs font-black uppercase text-slate-700">Як отримано оплату?</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {types.map((type) => {
                const active = form.payment_type === type.key;
                return <button key={type.key} type="button" disabled={busy} onClick={() => setForm({ ...form, payment_type: type.key })} className={`min-h-[50px] rounded-2xl border-2 px-3 py-3 text-xs font-black transition flex items-center justify-center gap-2 disabled:opacity-50 ${active ? 'border-emerald-500 bg-emerald-50 text-emerald-700 shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-200 hover:bg-emerald-50/40'}`}><CreditCard size={15}/> {type.label}</button>;
              })}
            </div>
          </div>

          <label className="block">
            <span className="mb-2 block text-xs font-black uppercase text-slate-700">Коментар до оплати</span>
            <input value={form.comment} disabled={busy} onChange={(event) => setForm({ ...form, comment: event.target.value })} placeholder="Наприклад: оплата власником авто" className="w-full rounded-2xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-900 outline-none focus:border-blue-500 focus:bg-white disabled:opacity-50" />
          </label>

          <p className="rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs font-bold leading-relaxed text-blue-700">
            Оплата буде записана в журнал кожного візиту з вибраним способом. Ці дані можна буде використовувати в аналітиці готівки, картки та інших оплат.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button type="button" disabled={busy} onClick={onClose} className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-black uppercase text-slate-600 disabled:opacity-50">Скасувати</button>
            <button type="submit" disabled={busy || !form.payment_type} className="rounded-2xl bg-emerald-600 hover:bg-emerald-700 px-5 py-3 text-xs font-black uppercase text-white shadow-lg shadow-emerald-100 disabled:bg-slate-300 disabled:shadow-none inline-flex items-center justify-center gap-2"><CheckCircle2 size={16}/> {busy ? 'Закриваємо...' : 'Підтвердити оплату'}</button>
          </div>
        </div>
      </form>
    </div>
  );
}

function ClientProfile({ client, tab, setTab, busy, onClose, onCloseDebt, onQuickAction, onSetStatus, onRepeatPart, onCopy, cfg }) {
  const tabGroup = useId();
  const orders = arr(client.orders);
  const parts = arr(client.parts);
  const services = arr(client.services);
  const cars = arr(client.cars);
  const debts = orders.filter(isDebtOrder);
  const panels = {
    overview: () => <Overview client={client} orders={orders} parts={parts} services={services} cars={cars} debts={debts} onQuickAction={onQuickAction} onRepeatPart={onRepeatPart} onCopy={onCopy} cfg={cfg} />,
    sales: () => <SalesTab client={client} onQuickAction={onQuickAction} onRepeatPart={onRepeatPart} busy={busy} cfg={cfg} />,
    history: () => <HistoryTab orders={orders} onRepeatPart={(part) => onRepeatPart(part, client)} busy={busy} cfg={cfg} />,
    cars: () => <VehicleEvidenceTab client={client} cars={cars} onCopy={onCopy} cfg={cfg} />,
    debts: () => <Debts debts={debts} onCloseDebt={() => onCloseDebt(client)} busy={busy} cfg={cfg} />,
    crm: () => <CRMTab client={client} onSetStatus={onSetStatus} onQuickAction={onQuickAction} busy={busy} cfg={cfg} />,
  };
  return (
    <div className={`vm-crm-profile bg-white min-w-0 ${onClose ? 'min-h-[100dvh]' : 'xl:border xl:border-slate-200 xl:rounded-[34px] xl:shadow-sm'} overflow-visible flex flex-col`}>
      <ProfileHeader client={client} busy={busy} onClose={onClose} onCloseDebt={onCloseDebt} onQuickAction={onQuickAction} cfg={cfg} />
      <Tabs active={tab} setActive={setTab} cfg={cfg} group={tabGroup} />
      {Object.entries(panels).map(([key, renderPanel]) => (
        <div key={key} role="tabpanel" id={`${tabGroup}-panel-${key}`} aria-labelledby={`${tabGroup}-tab-${key}`}
          hidden={tab !== key} tabIndex={0} className="vm-crm-tabpanel min-w-0 p-4 md:p-5 bg-slate-50/60 flex-1">
          {tab === key && renderPanel()}
        </div>
      ))}
    </div>
  );
}

function ProfileHeader({ client, busy, onClose, onCloseDebt, onQuickAction, cfg }) {
  const hasDebt = Number(client.debt_amount || 0) > 0;
  return <div className="relative overflow-hidden bg-slate-950 text-white"><div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(59,130,246,0.38),transparent_35%),radial-gradient(circle_at_bottom_left,rgba(16,185,129,0.25),transparent_36%)]" /><div className="relative p-5 md:p-6"><div className="flex items-start justify-between gap-4"><div className="min-w-0"><p className="text-[11px] font-black uppercase tracking-[0.18em] text-blue-200">{cfg.cardTitle}</p><div className="mt-2 flex flex-wrap items-center gap-2"><h2 className="text-2xl md:text-4xl font-black uppercase leading-tight vm-crm-wrap min-w-0 max-w-full">{client.client || 'Без імені'}</h2><Badge status={client.status} dark /></div><p className="vm-crm-wrap mt-2 text-xs font-bold text-slate-300">{client.pipeline?.reason || 'CRM-профіль клієнта'}</p><div className="mt-3 flex flex-wrap items-center gap-2 text-sm font-bold text-slate-300"><InfoPill icon={<Phone size={14}/>} text={client.phone || 'Телефон не вказаний'} /><InfoPill icon={<Star size={14}/>} text={`ID: ${client.key}`} /></div></div>{onClose && <button type="button" onClick={onClose} aria-label="Закрити картку клієнта" className="h-11 w-11 shrink-0 rounded-2xl bg-white/10 border border-white/15 text-white hover:bg-white/20 flex items-center justify-center"><X size={19}/></button>}</div><div className="vm-crm-stat-grid grid gap-3 mt-5"><Stat label={cfg.orderPlural} value={client.orders_count || 0} dark /><Stat label="Виручка" value={money(client.total_revenue)} dark /><Stat label="Прибуток" value={money(client.total_profit)} good dark /><Stat label="Борг" value={money(client.debt_amount)} bad={hasDebt} dark /></div><div className="vm-crm-quick-grid mt-5 grid gap-2"><QuickButton icon={<Phone size={15}/>} label="Подзвонити" busy={busy === 'call'} onClick={() => onQuickAction('call', client)} /><QuickButton icon={<MessageCircle size={15}/>} label="Написати" onClick={() => onQuickAction('message', client)} /><QuickButton icon={<ClipboardList size={15}/>} label="Задача" busy={busy === 'task'} onClick={() => onQuickAction('task', client)} /><QuickButton icon={<PlusCircle size={15}/>} label={cfg.mode === 'sto' ? 'Візит' : 'Замовлення'} busy={busy === 'order'} onClick={() => onQuickAction('order', client)} /><QuickButton icon={<Bell size={15}/>} label="Нагадування" busy={busy === 'reminder'} onClick={() => onQuickAction('reminder', client)} /></div>{hasDebt && <div className="mt-5 rounded-[24px] border border-rose-300/30 bg-rose-500/12 p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"><div><p className="text-sm font-black uppercase text-rose-100 flex items-center gap-2"><AlertTriangle size={16}/> Є неоплачена сума</p><p className="text-xs font-bold text-rose-100/80 mt-1">Клієнт автоматично в pipeline “З боргом”.</p></div><button type="button" disabled={busy === 'debt'} onClick={() => onCloseDebt?.(client)} className="rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-400 text-white px-5 py-3 text-xs font-black uppercase inline-flex items-center justify-center gap-2"><CreditCard size={16}/> {busy === 'debt' ? 'Закриваємо...' : 'Закрити борг'}</button></div>}</div></div>;
}

function QuickButton({ icon, label, onClick, busy }) { return <button type="button" disabled={busy} onClick={onClick} className="rounded-2xl bg-white/10 border border-white/15 text-white px-3 py-3 text-[11px] font-black uppercase inline-flex items-center justify-center gap-2 hover:bg-white/20 disabled:opacity-60 transition">{icon}<span className="vm-crm-wrap min-w-0">{busy ? '...' : label}</span></button>; }
function Tabs({ active, setActive, cfg, group }) {
  const tabs = [
    { key: 'overview', label: 'Огляд', icon: UserRound },
    { key: 'sales', label: cfg.salesTab, icon: cfg.mode === 'sto' ? Wrench : Repeat2 },
    { key: 'history', label: cfg.historyTab, icon: History },
    { key: 'cars', label: 'Авто', icon: Car },
    { key: 'debts', label: 'Борги', icon: CreditCard },
    { key: 'crm', label: 'CRM', icon: ClipboardList },
  ];
  return (
    <div role="tablist" aria-label="Розділи картки клієнта" className="flex flex-wrap gap-2 border-b border-slate-100 bg-white px-3 py-3 md:px-5">
      {tabs.map((item, index) => {
        const Icon = item.icon;
        const isActive = active === item.key;
        return <button key={item.key} type="button" role="tab" id={`${group}-tab-${item.key}`}
          tabIndex={isActive ? 0 : -1} aria-selected={isActive} aria-controls={`${group}-panel-${item.key}`}
          onClick={() => setActive(item.key)}
          onKeyDown={(event) => {
            let target;
            if (event.key === 'ArrowRight') target = (index + 1) % tabs.length;
            else if (event.key === 'ArrowLeft') target = (index + tabs.length - 1) % tabs.length;
            else if (event.key === 'Home') target = 0;
            else if (event.key === 'End') target = tabs.length - 1;
            else return;
            event.preventDefault();
            const next = tabs[target].key;
            setActive(next);
            document.getElementById(`${group}-tab-${next}`)?.focus();
          }}
          className={`vm-crm-tab inline-flex min-h-[44px] max-w-full items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-[11px] font-black uppercase transition-colors ${isActive ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-100' : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-white hover:border-blue-200 hover:text-blue-700'}`}
        ><Icon size={15} className="shrink-0" aria-hidden="true" /><span className="min-w-0">{item.label}</span></button>;
      })}
    </div>
  );
}

function Overview({ client, orders, parts, services, cars, debts, onQuickAction, onRepeatPart, onCopy, cfg }) {
  const primaryItems = cfg.mode === 'sto' ? services.slice(0, 4) : parts.slice(0, 5);
  return <div className="grid grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_360px] gap-5"><div className="space-y-5 min-w-0"><Panel title="Короткий профіль" icon={<UserRound size={17} className="text-blue-600" />}><div className="vm-crm-profile-info grid gap-3"><ProfileInfo label="Телефон" value={client.phone || '—'} icon={<Phone size={16}/>} /><ProfileInfo label={cfg.lastContact} value={fmtDate(lastActivity(client))} icon={<History size={16}/>} /><ProfileInfo label="Pipeline" value={client.status || 'Новий'} icon={<UserCheck size={16}/>} /></div></Panel><Panel title={cfg.mode === 'sto' ? 'Останні роботи' : 'Останні покупки'} icon={cfg.mode === 'sto' ? <Wrench size={17} className="text-amber-500" /> : <Package size={17} className="text-amber-500" />}>{cfg.mode === 'sto' ? <ServiceList services={primaryItems} /> : <PartList parts={primaryItems} onRepeatPart={(part) => onRepeatPart(part, client)} />}</Panel><Panel title="Рекомендовані дії" icon={<TrendingUp size={17} className="text-blue-600" />}><OpportunityList client={client} onQuickAction={onQuickAction} onRepeatPart={onRepeatPart} cfg={cfg} /></Panel></div><div className="space-y-5 min-w-0"><Panel title="Оплата" icon={<CreditCard size={17} className="text-emerald-600" />}><div className={`rounded-[24px] border p-4 ${Number(client.debt_amount || 0) > 0 ? 'bg-rose-50 border-rose-100' : 'bg-emerald-50 border-emerald-100'}`}><p className="text-[11px] font-black uppercase text-slate-500">Баланс</p><p className="mt-2 text-3xl font-black text-slate-900 vm-crm-amount">{money(client.debt_amount)}</p><p className="mt-2 text-xs font-bold text-slate-500">Борг переводить клієнта в pipeline “З боргом”.</p></div></Panel><Panel title="Авто / VIN" icon={<Car size={17} className="text-blue-600" />}><Cars cars={cars.slice(0, 2)} onCopy={onCopy} /></Panel><Panel title="Ризики" icon={<AlertTriangle size={17} className="text-amber-500" />}><Insight text={client.pipeline?.reason || 'Клієнт без явних ризиків.'} /><Insight text={debts.length ? `${debts.length} ${cfg.orderPlural} потребують контролю оплати.` : 'Боргів по клієнту не знайдено.'} /></Panel></div></div>;
}

function SalesTab({ client, onQuickAction, onRepeatPart, busy, cfg }) { const parts = arr(client.parts).slice(0, 10); const services = arr(client.services).slice(0, 10); return <div className="grid grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_380px] gap-5"><div className="space-y-5"><Panel title={cfg.mode === 'sto' ? 'Повторні візити / сервіс' : 'Повторні продажі'} icon={cfg.mode === 'sto' ? <Wrench size={17} className="text-blue-600" /> : <Repeat2 size={17} className="text-blue-600" />}><OpportunityList client={client} onQuickAction={onQuickAction} onRepeatPart={onRepeatPart} full cfg={cfg} /></Panel>{cfg.mode === 'sto' && <Panel title="Роботи з історії" icon={<Wrench size={17} className="text-amber-500" />}><ServiceList services={services} /></Panel>}<Panel title={cfg.itemHistory} icon={<Package size={17} className="text-amber-500" />}><PartList parts={parts} onRepeatPart={(part) => onRepeatPart(part, client)} busy={busy} empty={cfg.emptyItems} /></Panel></div><Panel title="Швидкий запуск" icon={<PlusCircle size={17} className="text-emerald-600" />}><div className="space-y-2"><ActionTile icon={<PlusCircle size={16}/>} title={cfg.createOrder} text={cfg.mode === 'sto' ? 'Клієнт, авто і VIN підтягнуться у новий візит' : 'Клієнт, телефон, авто і VIN підтягнуться автоматично'} onClick={() => onQuickAction('order', client)} busy={busy === 'order'} /><ActionTile icon={<Bell size={16}/>} title="Поставити нагадування" text={cfg.reminderText} onClick={() => onQuickAction('reminder', client)} busy={busy === 'reminder'} /><ActionTile icon={<ClipboardList size={16}/>} title="Створити задачу" text="Задача менеджеру на завтра" onClick={() => onQuickAction('task', client)} busy={busy === 'task'} /></div></Panel></div>; }

function OpportunityList({ client, onQuickAction, onRepeatPart, full = false, cfg }) { const opportunities = arr(client.repeat_opportunities).slice(0, full ? 7 : 3); if (!opportunities.length) return <Empty text={cfg.mode === 'sto' ? 'CRM поки не бачить явних сервісних можливостей' : 'CRM поки не бачить явних можливостей для повторного продажу'} />; return <div className="space-y-2">{opportunities.map((item, idx) => <div key={`${item.type}-${idx}`} className={`rounded-[22px] border p-4 ${item.priority === 'high' ? 'bg-rose-50 border-rose-100' : item.priority === 'medium' ? 'bg-blue-50 border-blue-100' : 'bg-slate-50 border-slate-100'}`}><div className="flex items-start justify-between gap-3"><div><p className="font-black text-slate-900">{item.title}</p><p className="text-xs font-bold text-slate-500 mt-1 leading-relaxed">{item.description}</p><PartSourceBadges part={item.part} /></div>{item.type === 'repeat_service' ? <Wrench className="text-blue-600 shrink-0" size={18}/> : item.type === 'repeat_part' ? <Repeat2 className="text-blue-600 shrink-0" size={18}/> : <Bell className="text-amber-500 shrink-0" size={18}/>}</div><div className="mt-3 flex flex-wrap gap-2">{item.part ? <button type="button" onClick={() => onRepeatPart?.(item.part, client)} className="rounded-2xl bg-blue-600 text-white px-3 py-2 text-[11px] font-black uppercase inline-flex items-center gap-1"><Repeat2 size={13}/> {cfg.repeatItem}</button> : <button type="button" onClick={() => onQuickAction?.(item.type === 'service_reminder' ? 'reminder' : 'order', client)} className="rounded-2xl bg-slate-900 text-white px-3 py-2 text-[11px] font-black uppercase inline-flex items-center gap-1"><ClipboardList size={13}/> Дія</button>}<button type="button" onClick={() => onQuickAction?.('order', client)} className="rounded-2xl bg-white text-blue-700 border border-blue-100 px-3 py-2 text-[11px] font-black uppercase inline-flex items-center gap-1"><PlusCircle size={13}/> {cfg.mode === 'sto' ? 'Візит' : 'Замовлення'}</button></div></div>)}</div>; }

function HistoryTab({ orders, onRepeatPart, busy, cfg }) { if (!orders.length) return <Empty text={`Історії ${cfg.orderPlural} ще немає`} />; return <div className="space-y-3">{orders.map((order) => <div key={order.id} className="bg-white border border-slate-200 rounded-[24px] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="font-black text-slate-900 vm-crm-wrap">{cfg.order === 'візит' ? 'Візит' : 'Замовлення'} №{order.id}</p><p className="text-xs font-bold text-slate-500 mt-1 vm-crm-wrap">{fmtDate(order.created_at)} · {money(order.revenue)} · прибуток {money(order.profit)}</p></div><Badge status={order.status} /></div>{arr(order.services).length > 0 && <div className="mt-3"><ServiceList services={arr(order.services)} compact /></div>}<div className="mt-3"><PartList parts={arr(order.parts).map((part) => ({ ...part, order_id: order.id, date: order.created_at }))} onRepeatPart={onRepeatPart} busy={busy} compact empty="Запчастин немає" /></div></div>)}</div>; }

function CRMTab({ client, onSetStatus, onQuickAction, busy, cfg }) { return <div className="grid grid-cols-1 2xl:grid-cols-[360px_minmax(0,1fr)] gap-5"><div className="space-y-5"><Panel title="Pipeline" icon={<UserCheck size={17} className="text-blue-600" />}><p className="text-xs font-bold text-slate-500 mb-3">Поточний статус: <b className="text-slate-900">{client.status}</b></p><div className="grid grid-cols-2 gap-2">{pipelineOptions.filter((item) => !item.locked).map((item) => <button key={item.key} type="button" disabled={busy === `status:${item.key}`} onClick={() => onSetStatus(client, item.key)} className="rounded-2xl bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] font-black uppercase text-slate-600 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-100 disabled:opacity-60">{busy === `status:${item.key}` ? '...' : item.label}</button>)}</div></Panel><Panel title="Дії" icon={<ClipboardList size={17} className="text-emerald-600" />}><div className="space-y-2"><ActionTile icon={<Phone size={16}/>} title="Подзвонити" text="Записати дзвінок у CRM" onClick={() => onQuickAction('call', client)} busy={busy === 'call'} /><ActionTile icon={<MessageCircle size={16}/>} title="Написати" text="Скопіювати готовий текст клієнту" onClick={() => onQuickAction('message', client)} /><ActionTile icon={<PlusCircle size={16}/>} title={cfg.createOrder} text={`Створити ${cfg.order} з CRM`} onClick={() => onQuickAction('order', client)} busy={busy === 'order'} /></div></Panel></div><div className="space-y-5"><Panel title="Задачі" icon={<ClipboardList size={17} className="text-blue-600" />}><CRMList items={client.tasks} empty="Активних задач немає" /></Panel><Panel title="Нагадування" icon={<Bell size={17} className="text-amber-500" />}><CRMList items={client.reminders} empty="Активних нагадувань немає" /></Panel><Panel title="Рекомендації" icon={<TrendingUp size={17} className="text-emerald-600" />}><CRMList items={client.recommendations} empty="Активних рекомендацій немає" /></Panel><Panel title="Комунікації" icon={<MessageCircle size={17} className="text-violet-600" />}><CRMList items={client.communications} empty="Історії комунікацій немає" communication /></Panel></div></div>; }

function CRMList({ items, empty, communication = false }) { const safe = arr(items); if (!safe.length) return <Empty text={empty} />; return <div className="space-y-2">{safe.map((item) => <div key={item.id} className="rounded-2xl bg-slate-50 border border-slate-100 p-3"><div className="flex justify-between gap-3"><p className="font-black text-sm text-slate-900">{communication ? item.status_label : item.title}</p><span className="text-[11px] font-bold text-slate-400 whitespace-nowrap">{fmtDate(item.due_date || item.created_at)}</span></div>{(item.description || item.note || item.comment) && <p className="text-xs font-semibold text-slate-500 mt-1 leading-relaxed">{item.description || item.note || item.comment}</p>}</div>)}</div>; }
function Cars({ cars, onCopy }) {
  const safe = arr(cars);
  if (!safe.length) return <Empty text="Авто не вказані" />;
  return <div className="grid grid-cols-1 md:grid-cols-2 gap-3">{safe.map((car, idx) => {
    const title = carDisplayName(car);
    return <div key={`${car.plate || car.vin_code || idx}`} className="bg-white border border-slate-200 rounded-[24px] p-4 shadow-sm"><p className="font-black text-slate-900 flex items-center gap-2"><Car size={16} className="text-blue-600" />{car.plate || 'Без номера'}</p><p className={`mt-2 text-sm font-black ${title ? 'text-slate-700' : 'text-slate-400'}`}>{title || 'Марка/модель не вказані'}</p><div className="mt-3 grid grid-cols-1 gap-2"><Mini label="VIN" value={car.vin_code || '—'} />{car.mileage && <Mini label="Пробіг" value={`${car.mileage} км`} />}</div><div className="mt-3 flex flex-wrap gap-2">{car.plate && <button type="button" onClick={() => onCopy?.(car.plate, 'Номер авто скопійовано.')} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-black text-slate-600 inline-flex items-center gap-1"><Copy size={14}/> Номер</button>}{car.vin_code && <button type="button" onClick={() => onCopy?.(car.vin_code, 'VIN скопійовано.')} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-black text-slate-600 inline-flex items-center gap-1"><Copy size={14}/> VIN</button>}</div></div>;
  })}</div>;
}

function VehicleEvidenceTab({ client, cars, onCopy, cfg }) {
  const safe = arr(cars);
  if (cfg.mode !== 'sto') return <Cars cars={safe} onCopy={onCopy} />;

  const seen = new Set();
  const identifiableCars = safe.filter((car) => {
    const plate = String(car?.plate || '').trim().toUpperCase();
    const vin = String(car?.vin_code || '').trim().toUpperCase();
    const key = plate || vin;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const evidenceTargets = identifiableCars.length
    ? identifiableCars.map((car) => ({
        plate: String(car.plate || '').trim().toUpperCase(),
        vin: String(car.vin_code || '').trim(),
        phone: client?.phone || '',
      }))
    : [{ phone: client?.phone || '' }];

  return (
    <div className="space-y-5">
      <Panel title="Автомобілі клієнта" icon={<Car size={17} className="text-blue-600" />}>
        <Cars cars={safe} onCopy={onCopy} />
      </Panel>

      <div className="rounded-[28px] border border-blue-100 bg-blue-50/70 p-4 text-sm font-bold leading-relaxed text-blue-800">
        Фотофіксація з актів приймання зберігається в історії конкретного авто. Тут можна через місяці або роки відкрити візит і показати, у якому стані автомобіль був прийнятий.
      </div>

      {evidenceTargets.map((target, index) => (
        <VehicleConditionHistory
          key={target.plate || target.vin || target.phone || index}
          selectedGroup={target}
        />
      ))}
    </div>
  );
}

function Debts({ debts, onCloseDebt, busy, cfg }) { if (!debts.length) return <Empty text="Боргів немає" />; return <div className="space-y-3">{debts.map((order) => <div key={order.id} className="bg-white border border-rose-100 rounded-[24px] p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><p className="font-black text-slate-900 vm-crm-wrap">{cfg.order === 'візит' ? 'Візит' : 'Замовлення'} №{order.id}</p><p className="text-xs font-bold text-slate-500 mt-1 vm-crm-wrap">{fmtDate(order.created_at)} · {order.payment_status}</p></div><div className="text-left md:text-right"><p className="text-2xl font-black text-rose-600 vm-crm-amount">{money(order.debt_amount || order.revenue)}</p><button type="button" disabled={busy === 'debt'} onClick={onCloseDebt} className="mt-2 rounded-2xl bg-emerald-600 text-white px-4 py-2 text-[11px] font-black uppercase disabled:bg-slate-300">Закрити борг</button></div></div></div>)}</div>; }
function PartList({ parts, onRepeatPart, busy, empty = 'Товарів немає' }) { const safe = arr(parts); if (!safe.length) return <Empty text={empty} />; return <div className="space-y-2">{safe.map((part, idx) => <div key={`${part.order_id || 'p'}-${part.id || idx}`} className="vm-crm-line rounded-2xl bg-white border border-slate-200 p-3"><div className="vm-crm-line-description min-w-0"><p className="font-black text-slate-900 break-words">{part.brand} {part.article}</p><p className="text-xs font-bold text-slate-500 mt-1 break-words">{part.name}</p><PartSourceBadges part={part} /></div><div className="vm-crm-line-values"><Mini label="Продаж" value={money(part.sell_price || part.revenue)} good />{onRepeatPart && <button type="button" disabled={busy === `repeat:${part.order_id}-${part.id}`} onClick={() => onRepeatPart?.(part)} className="rounded-xl bg-blue-600 text-white px-3 py-2 text-[11px] font-black uppercase inline-flex items-center justify-center gap-1 disabled:bg-slate-300"><Repeat2 size={13}/> Повтор</button>}</div></div>)}</div>; }
function PartSourceBadges({ part }) { if (!part || (!part.supplier && !part.supplier_account_name)) return null; return <div className="mt-2 flex flex-wrap gap-1.5">{part.supplier && <span className="inline-flex max-w-full items-center gap-1 rounded-lg border border-emerald-100 bg-emerald-50 px-2 py-1 text-[10px] font-black text-emerald-700"><Package size={11} className="shrink-0"/><span className="min-w-0 vm-crm-wrap">{part.supplier}</span></span>}{part.supplier_account_name && <span className="inline-flex max-w-full items-center gap-1 rounded-lg border border-blue-100 bg-blue-50 px-2 py-1 text-[10px] font-black text-blue-700"><KeyRound size={11} className="shrink-0"/><span className="min-w-0 vm-crm-wrap">Акаунт: {part.supplier_account_name}</span></span>}</div>; }
function ServiceList({ services, compact = false }) { const safe = arr(services); if (!safe.length) return <Empty text="Робіт немає" />; return <div className="space-y-2">{safe.map((service, idx) => <div key={`${service.order_id || 's'}-${service.id || idx}`} className="vm-crm-line rounded-2xl bg-white border border-slate-200 p-3"><div className="vm-crm-line-description min-w-0"><p className="font-black text-slate-900 break-words flex items-center gap-2"><Wrench size={14} className="text-blue-600 shrink-0" /><span className="min-w-0">{service.name}</span></p><p className="text-xs font-bold text-slate-500 mt-1">№{service.order_id || '—'} · {fmtDate(service.date)}</p></div><div className="vm-crm-line-values"><Mini label="Сума" value={money(service.revenue || service.price)} good />{!compact && <Mini label="Прибуток" value={money(service.profit)} good />}</div></div>)}</div>; }
function Panel({ title, icon, children }) { return <section className="bg-white border border-slate-200 rounded-[28px] p-4 md:p-5 shadow-sm min-w-0"><h3 className="font-black uppercase text-sm text-slate-900 mb-4 flex items-center gap-2">{icon}{title}</h3>{children}</section>; }
function ProfileInfo({ label, value, icon }) { return <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 min-w-0"><p className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-2">{icon}{label}</p><p className="mt-2 text-sm font-black text-slate-900 break-words">{value}</p></div>; }
function ActionTile({ icon, title, text, onClick, busy }) { return <button type="button" onClick={onClick} disabled={busy} className="w-full text-left rounded-2xl border border-slate-200 bg-slate-50 p-4 hover:bg-white hover:border-blue-100 transition disabled:opacity-60"><div className="flex items-start gap-3"><span className="w-10 h-10 rounded-2xl bg-white border border-slate-200 text-blue-600 flex items-center justify-center shrink-0">{icon}</span><span><span className="block font-black text-sm text-slate-900">{busy ? 'Виконуємо...' : title}</span><span className="block text-xs font-semibold text-slate-500 mt-1">{text}</span></span></div></button>; }
function InfoPill({ icon, text }) { return <span className="inline-flex items-center gap-2 rounded-2xl bg-white/10 border border-white/15 px-3 py-2 text-xs font-black text-white/90 max-w-full vm-crm-info-pill">{icon}<span className="vm-crm-wrap min-w-0">{text}</span></span>; }
function HeroMetric({ label, value, danger, good }) { return <div className="p-4 md:p-5 border-r border-white/10 last:border-r-0"><p className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</p><p className={`mt-2 text-xl md:text-2xl font-black vm-crm-amount ${danger ? 'text-rose-200' : good ? 'text-emerald-200' : 'text-white'}`}>{value}</p></div>; }
function MessageBox({ message, onClose }) { return <div className="bg-blue-50 border border-blue-100 text-blue-800 rounded-[24px] p-4 font-bold text-sm flex items-start justify-between gap-3 shadow-sm"><span>{message}</span><button type="button" onClick={onClose} className="rounded-xl bg-white/70 p-1 text-blue-700 hover:bg-white"><X size={16}/></button></div>; }
function CopyNotice({ message }) { return <div className="fixed left-1/2 bottom-6 z-[120] -translate-x-1/2 rounded-2xl border border-emerald-200 bg-white px-4 py-3 shadow-2xl shadow-emerald-200/60 flex items-center gap-3 text-sm font-black text-emerald-700"><span className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center animate-pulse"><CheckCircle2 size={19} /></span><span>{message}</span></div>; }
function Badge({ status, dark = false }) { const cls = statusTone[status] || 'bg-slate-100 text-slate-600 border-slate-200'; return <span className={`inline-block rounded-xl border px-2.5 py-1 text-[11px] font-black uppercase max-w-full vm-crm-wrap ${dark ? 'bg-white/10 text-white border-white/20' : cls}`}>{status || 'Новий'}</span>; }
function Stat({ label, value, bad, good, dark }) { return <div className={`rounded-2xl p-4 border min-w-0 ${dark ? 'bg-white/10 border-white/10' : 'bg-white border-slate-100'}`}><p className={`text-[10px] font-black uppercase tracking-widest ${dark ? 'text-slate-300' : 'text-slate-400'}`}>{label}</p><p className={`mt-2 text-lg md:text-xl font-black vm-crm-amount ${bad ? 'text-rose-300' : good ? 'text-emerald-300' : dark ? 'text-white' : 'text-slate-900'}`}>{value}</p></div>; }
function Mini({ label, value, bad, good }) { return <div className="rounded-xl bg-white border border-slate-100 px-2.5 py-2 min-w-0"><p className="text-[9px] font-black uppercase tracking-wide text-slate-400">{label}</p><p className={`mt-1 text-xs font-black vm-crm-amount ${bad ? 'text-rose-600' : good ? 'text-emerald-600' : 'text-slate-700'}`}>{value}</p></div>; }
function Insight({ text }) { return <p className="rounded-2xl bg-slate-50 border border-slate-100 px-4 py-3 text-sm font-bold text-slate-600 leading-relaxed flex items-start gap-2"><CheckCircle2 size={16} className="text-emerald-500 shrink-0 mt-0.5" />{text}</p>; }
function Empty({ text }) { return <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm font-bold text-slate-400">{text}</div>; }
function EmptyProfile({ cfg }) { return <div className="bg-white border border-dashed border-slate-200 rounded-[34px] p-10 text-center text-slate-400 font-black uppercase"><UserRound size={42} className="mx-auto mb-3 opacity-40" />Оберіть {cfg?.entity || 'клієнта'} зі списку</div>; }
