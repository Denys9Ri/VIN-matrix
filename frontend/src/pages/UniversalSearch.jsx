import { getPartsVisitId, visitPartsReturnUrl } from '../utils/visitPartsSearch';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import api from '../api/axios';
import { AppPage, Badge, PageHeader, useToast } from '../components/ui';
import { Search, Plus, Minus, Box, Truck, X, Loader2, ChevronDown, ChevronUp, CornerDownRight, Info, Image as ImageIcon, Banknote, Edit3, Check, Filter, RefreshCcw, Activity, CarFront, History, KeyRound } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { adjustOrderPartQuantity, normalizeOrderPartQuantity, orderPartLineTotal, supplierPartDefaultQuantity } from '../utils/orderPartQuantity';
import { defaultPartSalePrice, getSupplierSearchAvailability, SUPPLIER_SETTINGS_URL } from '../utils/partsSearch';

const UniversalSearch = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // A present but malformed context is not the same as standalone search.
  const rawPartsVisitId = searchParams.get('partsVisit');
  const partsVisitId = getPartsVisitId(rawPartsVisitId);
  const linked = rawPartsVisitId !== null;
  const [checkedContext, setCheckedContext] = useState(null);
  const [addInProgress, setAddInProgress] = useState(false);
  const addLock = useRef(false);
  const linkedVisit = partsVisitId && checkedContext?.id === partsVisitId ? checkedContext.visit : null;
  const checkingVisit = Boolean(partsVisitId && checkedContext?.id !== partsVisitId);
  const currentParams = useRef(searchParams);
  currentParams.current = searchParams;
  const returnUrl = linkedVisit && visitPartsReturnUrl(linkedVisit.id);

  useEffect(() => {
    setCheckedContext(null);
    if (!partsVisitId) return;
    let active = true;
    api.get(`/api/visits/${partsVisitId}/`)
      .then(({ data }) => {
        if (active) setCheckedContext({ id: partsVisitId, visit: getPartsVisitId(data?.id) === partsVisitId ? data : null });
      })
      .catch(() => { if (active) setCheckedContext({ id: partsVisitId, visit: null }); });
    return () => { active = false; };
  }, [partsVisitId]);

  
  const [query, setQuery] = useState(sessionStorage.getItem('searchQuery') || '');
  const [results, setResults] = useState(JSON.parse(sessionStorage.getItem('searchResults')) || []);
  
  // === НОВИЙ СТАН: ІСТОРІЯ ПОШУКУ ===
  const [searchHistory, setSearchHistory] = useState(
    JSON.parse(localStorage.getItem('partSearchHistory')) || []
  );

  const [loading, setLoading] = useState(false);
  const [hasSearched, setHasSearched] = useState(results.length > 0);
  const [searchError, setSearchError] = useState('');
  const [supplierSearchAvailability, setSupplierSearchAvailability] = useState('loading');
  const searchRequestId = useRef(0);
  useEffect(() => () => { searchRequestId.current += 1; }, []);
  
  const [expandedAnalogs, setExpandedAnalogs] = useState(new Set()); 
  const [analogResults, setAnalogResults] = useState({});
  const [analogLoading, setAnalogLoading] = useState({});

  const [companyInfo, setCompanyInfo] = useState(null);
  const [isEditingEuro, setIsEditingEuro] = useState(false);
  const [euroRateInput, setEuroRateInput] = useState('');

  const [selectedPart, setSelectedPart] = useState(null);
  const [infoPart, setInfoPart] = useState(null);
  const [detailedInfo, setDetailedInfo] = useState(null);
  const [infoLoading, setInfoLoading] = useState(false);
  
  const [visitSearchQuery, setVisitSearchQuery] = useState('');
  const [visitSearchResults, setVisitSearchResults] = useState([]);
  const [isSearchingVisits, setIsSearchingVisits] = useState(false);
  const [selectedVisit, setSelectedVisit] = useState(null);
  const [supplierAccountsLoading, setSupplierAccountsLoading] = useState(false);
  const [supplierAccountsError, setSupplierAccountsError] = useState('');
  const supplierAccountRequestId = useRef(0);

  const [locationFilter, setLocationFilter] = useState('');

  const [addToVisitData, setAddToVisitData] = useState({ sell_price: '', quantity: 1, supplier_account: '' });

  const toast = useToast();
  const token = localStorage.getItem('access_token');

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const res = await api.get('/api/settings/');
        setCompanyInfo(res.data.company);
        setEuroRateInput(res.data.company.euro_rate || '42.00');
      } catch (error) {
        if (error.response?.status === 401) navigate('/login');
      }
    };
    fetchSettings();
  }, [token, navigate]);

  useEffect(() => {
    let active = true;
    setSupplierSearchAvailability('loading');
    api.get('/api/suppliers/')
      .then(({ data }) => { if (active) setSupplierSearchAvailability(getSupplierSearchAvailability(data)); })
      .catch(() => { if (active) setSupplierSearchAvailability('unknown'); });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    sessionStorage.setItem('searchQuery', query);
    sessionStorage.setItem('searchResults', JSON.stringify(results));
  }, [query, results]);

  useEffect(() => {
    const urlQuery = searchParams.get('q');
    if (urlQuery) {
      setQuery(urlQuery);
      performSearch(urlQuery);
    }
  }, [searchParams]);

  const handleSaveEuroRate = async () => {
    try {
      await api.patch('/api/settings/', { "company[euro_rate]": euroRateInput });
      setCompanyInfo({ ...companyInfo, euro_rate: euroRateInput });
      setIsEditingEuro(false);
      if (results.length > 0) performSearch(query);
    } catch (error) {
      toast.error('Помилка збереження курсу');
    }
  };

  const performSearch = async (searchString) => {
    const term = searchString.trim();
    if (!term) return;
    const requestId = ++searchRequestId.current;
    setHasSearched(true);
    setSearchError(term.length < 2 ? 'Введіть щонайменше два символи.' : '');
    setResults([]);
    setExpandedAnalogs(new Set());
    setLocationFilter('');
    setLoading(term.length >= 2);
    if (term.length < 2) return;

    // ДОДАЄМО В ІСТОРІЮ ПОШУКУ
    const upperSearch = term.toUpperCase();
    setSearchHistory(prev => {
      // Видаляємо такий самий запит, якщо він вже є, щоб перенести його на перше місце
      const filtered = prev.filter(item => item !== upperSearch);
      // Додаємо на початок і залишаємо тільки 6 останніх
      const newHistory = [upperSearch, ...filtered].slice(0, 6);
      localStorage.setItem('partSearchHistory', JSON.stringify(newHistory));
      return newHistory;
    });

    try {
      const res = await api.get(`/api/search-parts/?q=${encodeURIComponent(term)}`);
      if (requestId !== searchRequestId.current) return;
      const initialResults = res.data.map(item => ({
        ...item,
        selectedWhIdx: 0 
      }));
      setResults(initialResults);
      if (currentParams.current === searchParams && searchParams.has('q')) {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.delete('q');
        setSearchParams(nextParams, { replace: true });
      }
    } catch (error) {
      if (requestId === searchRequestId.current) {
        setSearchError('Не вдалося виконати пошук. Спробуйте ще раз.');
      }
    } finally {
      if (requestId === searchRequestId.current) setLoading(false);
    }
  };

  const handleSearchFormSubmit = (e) => {
    e.preventDefault();
    performSearch(query);
  };

  const clearHistory = () => {
    setSearchHistory([]);
    localStorage.removeItem('partSearchHistory');
  };

  const isUtrSource = (sourceName) => {
    const name = String(sourceName || '').toUpperCase();
    return name.includes('ЮНІК') || name.includes('ЮНИК') || name.includes('UNIQ') || name.includes('UNIQUE') || name.includes('UTR');
  };

  const uniqueParts = (items, parent = null) => {
    const seen = new Set();
    return (Array.isArray(items) ? items : [])
      .filter(Boolean)
      .filter((part) => {
        const key = `${String(part.article || '').replace(/[^A-Za-zА-Яа-яІіЇїЄєҐґ0-9]/g, '').toUpperCase()}::${String(part.brand || '').toUpperCase()}::${String(part.sku || '')}`;
        if (!key.trim() || seen.has(key)) return false;
        seen.add(key);
        if (!parent) return true;
        const sameSku = String(part.sku || '') && String(part.sku || '') === String(parent.sku || '');
        const sameSupplier = String(part.supplier_id || '') === String(parent.supplier_id || '');
        const sameArticle = String(part.article || '').replace(/[^A-Za-zА-Яа-яІіЇїЄєҐґ0-9]/g, '').toUpperCase() === String(parent.article || '').replace(/[^A-Za-zА-Яа-яІіЇїЄєҐґ0-9]/g, '').toUpperCase();
        const sameBrand = String(part.brand || '').toUpperCase() === String(parent.brand || '').toUpperCase();
        return !(sameSupplier && (sameSku || (sameArticle && sameBrand)));
      });
  };

  const fetchAnalogs = async (item) => {
    setAnalogLoading(prev => ({ ...prev, [item.id]: true }));
    try {
      const supplierAnalogUrl = `/api/search-parts/?q=${encodeURIComponent(item.article)}&analog=true&supplier_id=${item.supplier_id}&sku=${encodeURIComponent(item.sku || '')}&brand=${encodeURIComponent(item.brand || '')}`;
      const res = await api.get(supplierAnalogUrl);

      let collected = uniqueParts(res.data, item);

      // У Юнік Трейд немає стабільного окремого endpoint для аналогів.
      // Якщо UTR не повернув кроси, робимо fallback на інші підключені
      // джерела й явно показуємо постачальника біля кожного аналога.
      if (collected.length === 0 && isUtrSource(item.source)) {
        try {
          const globalAnalogUrl = `/api/search-parts/?q=${encodeURIComponent(item.article)}&analog=true&brand=${encodeURIComponent(item.brand || '')}`;
          const globalAnalog = await api.get(globalAnalogUrl);
          collected = uniqueParts(globalAnalog.data, item);
        } catch (fallbackErr) {
          console.warn('UTR global analog fallback failed', fallbackErr);
        }
      }

      if (collected.length === 0 && isUtrSource(item.source)) {
        try {
          const globalDirectUrl = `/api/search-parts/?q=${encodeURIComponent(item.article)}`;
          const globalDirect = await api.get(globalDirectUrl);
          collected = uniqueParts(globalDirect.data, item);
        } catch (fallbackErr) {
          console.warn('UTR direct fallback failed', fallbackErr);
        }
      }

      const processed = collected.map(a => ({ ...a, selectedWhIdx: 0 }));

      processed.sort((a, b) => {
        const checkAvailability = (part) => {
          const qStr = String(part.quantity || '');
          if (qStr.includes('Немає') || qStr.includes('?') || qStr === '0') return false;
          const numMatch = qStr.match(/\d+/);
          if (numMatch && parseInt(numMatch[0]) > 0) return true;
          if (qStr.includes('>')) return true;
          return false;
        };

        const availA = checkAvailability(a);
        const availB = checkAvailability(b);

        if (availA && !availB) return -1;
        if (!availA && availB) return 1;

        const priceA = parseFloat(a.buy_price) || 0;
        const priceB = parseFloat(b.buy_price) || 0;
        return priceA - priceB;
      });

      setAnalogResults(prev => ({ ...prev, [item.id]: processed }));
    } catch (err) {
      console.error(err);
      setAnalogResults(prev => ({ ...prev, [item.id]: [] }));
    } finally {
      setAnalogLoading(prev => ({ ...prev, [item.id]: false }));
    }
  };


  const toggleAnalogs = (item) => {
    const id = item.id;
    const newExpanded = new Set(expandedAnalogs);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
      setExpandedAnalogs(newExpanded);
    } else {
      newExpanded.add(id);
      setExpandedAnalogs(newExpanded);
      if (!analogResults[id]) {
        fetchAnalogs(item);
      }
    }
  };

  const updateAnalogWarehouse = (parentId, analogId, whIndex) => {
    setAnalogResults(prev => {
      const parentAnalogs = prev[parentId] || [];
      const updated = parentAnalogs.map(a => 
        a.id === analogId ? { ...a, selectedWhIdx: parseInt(whIndex) } : a
      );
      return { ...prev, [parentId]: updated };
    });
  };

  const openInfoModal = async (part) => {
    setInfoPart(part);
    setDetailedInfo(null);
    if (part.is_local || !part.supplier_id) return;

    setInfoLoading(true);
    try {
      const res = await api.get(`/api/suppliers/${part.supplier_id}/part_info/?article=${encodeURIComponent(part.article)}&brand=${encodeURIComponent(part.brand)}&sku=${encodeURIComponent(part.sku || '')}`);
      setDetailedInfo(res.data);
    } catch (e) {
      console.error("Не вдалося завантажити інфо", e);
    } finally {
      setInfoLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (visitSearchQuery.length >= 2) {
        setIsSearchingVisits(true);
        try {
          const res = await api.get(`/api/visits/?search=${visitSearchQuery}`);
          setVisitSearchResults(res.data.filter(v => v.status !== 'DONE' && v.status !== 'COMPLETED'));
        } catch (err) {
          console.error(err);
        } finally {
          setIsSearchingVisits(false);
        }
      } else {
        setVisitSearchResults([]);
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [visitSearchQuery, token]);

  const openAddModal = (part, whIdx) => {
    const accountRequestId = ++supplierAccountRequestId.current;
    const safeIdx = whIdx || 0;
    const selectedWh = (part.warehouses && part.warehouses.length > 0) ? (part.warehouses[safeIdx] || part.warehouses[0]) : null;
    
    const finalPart = {
      ...part,
      visitContext: rawPartsVisitId,
      source: selectedWh && !part.is_local ? `${part.source} (${selectedWh.name})` : part.source,
      buy_price: selectedWh ? (selectedWh.buy_price || part.buy_price) : part.buy_price,
      quantity: selectedWh ? `${selectedWh.quantity} шт` : part.quantity,
      supplier_accounts: Array.isArray(part.supplier_accounts) ? part.supplier_accounts : [],
    };
    
    setSelectedPart(finalPart);
    setSelectedVisit(null);
    setVisitSearchQuery('');
    setSupplierAccountsError('');
    const price = defaultPartSalePrice(finalPart, companyInfo?.global_margin_percent);
    const currentAccounts = finalPart.supplier_accounts;
    const currentDefaultAccount = currentAccounts.find(account => account.is_default) || currentAccounts[0];
    setAddToVisitData({
      sell_price: price.value,
      usesStockPrice: price.usesStockPrice,
      quantity: supplierPartDefaultQuantity(part),
      supplier_account: part.supplier_account_id || currentDefaultAccount?.id || '',
    });

    if (part.is_local || !part.supplier_id) {
      setSupplierAccountsLoading(false);
      return;
    }

    const supplierId = String(part.supplier_id);
    setSupplierAccountsLoading(true);
    api.get(`/api/supplier-accounts/?supplier=${encodeURIComponent(supplierId)}`)
      .then((response) => {
        if (supplierAccountRequestId.current !== accountRequestId) return;
        const payload = Array.isArray(response.data) ? response.data : response.data?.results;
        const accounts = (Array.isArray(payload) ? payload : [])
          .filter(account => account?.is_active !== false)
          .sort((first, second) => Number(Boolean(second.is_default)) - Number(Boolean(first.is_default)) || String(first.name || '').localeCompare(String(second.name || ''), 'uk'));
        const defaultAccount = accounts.find(account => account.is_default) || accounts[0];

        setSelectedPart(current => (
          current && String(current.supplier_id) === supplierId
            ? { ...current, supplier_accounts: accounts, supplier_account_id: defaultAccount?.id || null }
            : current
        ));
        setAddToVisitData(current => ({
          ...current,
          supplier_account: accounts.some(account => String(account.id) === String(current.supplier_account))
            ? current.supplier_account
            : (defaultAccount?.id || ''),
        }));
      })
      .catch(() => {
        if (supplierAccountRequestId.current !== accountRequestId) return;
        setSupplierAccountsError('Не вдалося завантажити акаунти постачальника. Спробуйте відкрити товар ще раз.');
      })
      .finally(() => {
        if (supplierAccountRequestId.current === accountRequestId) setSupplierAccountsLoading(false);
      });
  };

  const handleAddToVisit = async (e) => {
    e.preventDefault();
    if (!selectedPart || selectedPart.visitContext !== rawPartsVisitId || addLock.current) return;
    const targetVisit = linked ? linkedVisit : selectedVisit;
    if (!targetVisit) { toast.warning('Будь ласка, знайдіть та оберіть замовлення/авто!'); return; }
    if (!selectedPart.is_local && selectedPart.supplier_accounts?.length > 0 && !addToVisitData.supplier_account) {
      toast.warning('Оберіть акаунт постачальника.');
      return;
    }
    
    const orderQuantity = normalizeOrderPartQuantity(addToVisitData.quantity);
    const payload = {
      visit: targetVisit.id, brand: selectedPart.brand, article: selectedPart.article,
      name: selectedPart.name, buy_price: selectedPart.buy_price, sell_price: addToVisitData.sell_price,
      quantity: orderQuantity, supplier: selectedPart.source, status: selectedPart.is_local ? 'ARRIVED' : 'WAITING',
      is_local: Boolean(selectedPart.is_local),
      supplier_ref: selectedPart.is_local ? null : selectedPart.supplier_id,
      supplier_account: selectedPart.is_local ? null : (addToVisitData.supplier_account || null),
    };

    addLock.current = true;
    setAddInProgress(true);
    try {
      await api.post('/api/order-parts/', payload);
      toast.success(`${orderQuantity} шт. додано до ${targetVisit.plate || `візиту №${targetVisit.id}`}!`);
      setSelectedPart(null);
    } catch (error) {
      const status = error.response?.status;
      if (linked && [403, 404].includes(status)) {
        setCheckedContext({ id: partsVisitId, visit: null });
        setSelectedPart(null);
        toast.error('Візит більше недоступний.');
      } else {
        toast.error('Не вдалося додати запчастину. Перевірте, чи візит ще відкритий, а потрібна кількість є в наявності.');
      }
    } finally {
      addLock.current = false;
      setAddInProgress(false);
    }
  };

  const getBadgeStyle = (sourceName, isLocal) => {
    if (isLocal) return "bg-slate-800 text-white whitespace-nowrap";
    const name = sourceName.toUpperCase();
    if (name.includes('VESNA')) return "bg-emerald-600 text-white shadow-md shadow-emerald-200 whitespace-nowrap";
    if (name.includes('OMEGA') || name.includes('ОМЕГА')) return "bg-blue-600 text-white shadow-md shadow-blue-200 whitespace-nowrap";
    if (name.includes('TEHNO') || name.includes('ТЕХНО')) return "bg-rose-600 text-white shadow-md shadow-rose-200 whitespace-nowrap";
    if (name.includes('UTR') || name.includes('UNIQ') || name.includes('UNIQUE') || name.includes('ЮНІК') || name.includes('ЮНИК') || name.includes('УНІК') || name.includes('УНИК')) return "bg-orange-400 text-black shadow-md shadow-orange-200 whitespace-nowrap";
    return "bg-slate-100 text-slate-600 border border-slate-200 whitespace-nowrap";
  };

  const availableLocations = useMemo(() => {
    const locs = new Set();
    results.forEach(r => {
      if (r.warehouses) {
        r.warehouses.forEach(w => {
          const parts = w.name.split(/[\s-]/);
          if (parts[0].length > 2) locs.add(parts[0]);
          else locs.add(w.name);
        });
      }
    });
    return Array.from(locs).sort();
  }, [results]);

  const displayedResults = useMemo(() => {
    let processed = [...results];
    
    if (locationFilter) {
      processed = processed.filter(item => {
        if (item.is_local) return true;
        return item.warehouses?.some(w => w.name.toLowerCase().includes(locationFilter.toLowerCase()));
      });
      
      processed = processed.map(item => {
        if (item.is_local || !item.warehouses) return item;
        const matched = item.warehouses.filter(w => w.name.toLowerCase().includes(locationFilter.toLowerCase()));
        const others = item.warehouses.filter(w => !w.name.toLowerCase().includes(locationFilter.toLowerCase()));
        
        if (matched.length > 0) {
          return {
            ...item,
            warehouses: [...matched, ...others],
            selectedWhIdx: 0 
          };
        }
        return item;
      });
    }
    
    processed.sort((a, b) => {
      const getPrice = (item) => {
        if (item.warehouses && item.warehouses.length > 0) {
          const idx = item.selectedWhIdx || 0;
          const wh = item.warehouses[idx] || item.warehouses[0];
          return wh.buy_price || item.buy_price || 0;
        }
        return item.buy_price || 0;
      };
      return getPrice(a) - getPrice(b);
    });
    
    return processed;
  }, [results, locationFilter]);

  const updateSelectedWarehouse = (itemId, whIndex) => {
    setResults(prev => prev.map(item => 
      item.id === itemId ? { ...item, selectedWhIdx: parseInt(whIndex) } : item
    ));
  };

  return (
    <AppPage className="flex flex-col"><div data-vm-motion-panel="lift" className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 md:mb-8 gap-4 mt-4 md:mt-0">
        <PageHeader title="Пошук запчастин" subtitle="Шукайте на своєму складі та у підключених постачальників." icon={<Search />} />
        {linked && (
          <div role="status" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-slate-800">
            {linkedVisit ? (
              <p><strong>Візит №{linkedVisit.id}</strong>{linkedVisit.plate && ` · ${linkedVisit.plate}`}{linkedVisit.client && ` · ${linkedVisit.client}`}</p>
            ) : (
              <p>{checkingVisit ? 'Перевіряємо візит…' : 'Візит недоступний. Додавання до нього неможливе.'}</p>
            )}
            <div className="flex flex-wrap gap-3">
              {returnUrl && <Link to={returnUrl} className="font-black text-blue-700 underline">Повернутися до запчастин візиту</Link>}
              {!checkingVisit && !returnUrl && <Link to="/visits" className="font-black text-blue-700 underline">До дошки візитів</Link>}
              <Link to="/search" className="font-bold text-blue-700 underline">Пошук без прив’язки</Link>
            </div>
          </div>
        )}
        
        <div className="w-full lg:w-auto bg-white border border-slate-200 shadow-sm rounded-2xl p-3 flex items-center justify-between lg:justify-start gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-amber-100 p-2 rounded-xl text-amber-600"><Banknote size={20}/></div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Курс € (Vesna/Techno)</p>
              {isEditingEuro ? (
                <div className="flex items-center gap-2 mt-1">
                  <input type="number" step="0.01" className="w-20 font-black text-sm border-b-2 border-amber-400 outline-none" value={euroRateInput} onChange={e => setEuroRateInput(e.target.value)} autoFocus />
                  <button onClick={handleSaveEuroRate} className="text-emerald-500 hover:text-emerald-600"><Check size={16}/></button>
                  <button onClick={() => {setIsEditingEuro(false); setEuroRateInput(companyInfo?.euro_rate || '42.00')}} className="text-slate-400 hover:text-slate-600"><X size={16}/></button>
                </div>
              ) : (
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-black text-slate-800">{companyInfo?.euro_rate || '0.00'} ₴</span>
                  <button onClick={() => setIsEditingEuro(true)} className="text-slate-300 hover:text-blue-500 transition-colors"><Edit3 size={14}/></button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mb-6 md:mb-8">
        <form data-vm-motion-panel="lift" onSubmit={handleSearchFormSubmit} className="vm-parts-search-form relative w-full shadow-xl shadow-slate-200/50 rounded-2xl mb-3">
          <Search className="absolute left-4 md:left-6 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
          <input 
            type="text" 
            placeholder="Введіть артикул..." 
            className="w-full bg-white border-2 border-slate-100 rounded-2xl pl-12 md:pl-16 pr-24 md:pr-32 py-4 md:py-5 outline-none focus:border-blue-500 font-black text-base md:text-lg text-slate-700 transition-all uppercase placeholder:normal-case placeholder:font-medium" 
            value={query} 
            onChange={e => setQuery(e.target.value)} 
          />
          <button type="submit" disabled={loading} className="absolute right-2 top-1/2 -translate-y-1/2 bg-blue-600 text-white px-4 md:px-6 py-2.5 md:py-3 rounded-xl font-black uppercase text-xs md:text-sm hover:bg-blue-700 transition-all disabled:opacity-50">
            {loading ? <Loader2 className="animate-spin" size={18} /> : 'Знайти'}
          </button>
        </form>

        {/* ІСТОРІЯ ПОШУКУ (ТЕГИ) */}
        {searchHistory.length > 0 && (
          <div data-vm-motion-panel="lift" className="vm-parts-search-recent flex flex-wrap items-center gap-2 px-1">
            <span className="text-[10px] font-black uppercase text-slate-400 flex items-center gap-1">
              <History size={12}/> Нещодавні:
            </span>
            {searchHistory.map((item, idx) => (
              <button 
                key={idx}
                onClick={() => {
                  setQuery(item);
                  performSearch(item);
                }}
                className="bg-white border border-slate-200 hover:border-blue-300 text-slate-600 hover:text-blue-600 hover:bg-blue-50 text-[10px] md:text-xs font-bold px-3 py-1.5 rounded-lg transition-all shadow-sm"
              >
                {item}
              </button>
            ))}
            <button 
              onClick={clearHistory}
              className="text-slate-400 hover:text-red-500 p-1 rounded-full transition-colors ml-auto"
              title="Очистити історію"
            >
              <X size={14}/>
            </button>
          </div>
        )}
      </div>

      {hasSearched && (
        <div className="bg-white border border-slate-200 rounded-2xl md:rounded-3xl p-4 md:p-8 flex-1">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
            <h2 className="text-base md:text-lg font-black uppercase text-slate-800">
              {loading ? 'Шукаємо запчастини…' : searchError ? 'Пошук запчастин' : `Результати пошуку: ${displayedResults.length}`}
            </h2>
            
            {availableLocations.length > 0 && (
              <div className="flex items-center w-full lg:w-auto gap-2 bg-slate-50 px-3 py-2.5 rounded-xl border border-slate-200">
                <Filter size={16} className="text-slate-400 shrink-0" />
                <select 
                  value={locationFilter} 
                  onChange={(e) => setLocationFilter(e.target.value)}
                  className="bg-transparent text-slate-700 text-xs md:text-sm font-bold outline-none cursor-pointer w-full"
                >
                  <option value="">Усі склади (за найдешевшою ціною)</option>
                  {availableLocations.map(loc => (
                    <option key={loc} value={loc}>Фільтр: {loc}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          
          {searchError && <p role="alert" className="rounded-2xl bg-amber-50 p-4 text-sm font-bold text-amber-900">{searchError}</p>}
          {!searchError && !loading && (supplierSearchAvailability === 'none' || (supplierSearchAvailability === 'unknown' && displayedResults.length === 0)) && (
            <div role="status" className="mb-4 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-slate-800">
              <p className="font-bold">{supplierSearchAvailability === 'none' ? 'API-постачальники не підключені' : 'Не вдалося перевірити підключення постачальників'}</p>
              <p className="mt-1">{supplierSearchAvailability === 'none' ? 'Пошук перевіряє лише ваш склад. Щоб бачити пропозиції постачальників, підключіть їх у налаштуваннях складу.' : 'Відсутність результатів не підтверджує відсутність деталі у постачальників.'}</p>
              <Link to={SUPPLIER_SETTINGS_URL} className="mt-2 inline-block font-bold text-blue-800 underline underline-offset-2">Відкрити постачальників</Link>
            </div>
          )}
          {!searchError && !loading && displayedResults.length === 0 && (
            <p role="status" className="py-8 text-center text-sm font-bold text-slate-600">
              {supplierSearchAvailability === 'loading'
                ? 'Перевіряємо налаштування джерел…'
                : supplierSearchAvailability === 'none'
                  ? 'У вашому складі нічого не знайдено.'
                  : 'За цим запитом немає результатів. Перевірте артикул або налаштування джерел.'}
            </p>
          )}
          {displayedResults.length > 0 && <div className="hidden md:block overflow-x-auto pb-4">
            <table className="w-full text-left border-collapse min-w-[850px]">
              <thead>
                <tr className="border-b-2 border-slate-100">
                  <th className="p-3 text-[10px] font-black uppercase text-slate-400 tracking-widest min-w-[120px] w-32">Джерело</th>
                  <th className="p-3 text-[10px] font-black uppercase text-slate-400 tracking-widest min-w-[120px] w-32">Артикул / Бренд</th>
                  <th className="p-3 text-[10px] font-black uppercase text-slate-400 tracking-widest w-full">Опис</th>
                  <th className="p-3 text-[10px] font-black uppercase text-slate-400 tracking-widest text-center min-w-[140px] w-40">Наявність та Склад</th>
                  <th className="p-3 text-[10px] font-black uppercase text-slate-400 tracking-widest text-right min-w-[100px] w-24">Закупка</th>
                  <th className="p-3 w-12 min-w-[48px]"></th>
                </tr>
              </thead>
              <tbody>
                {displayedResults.map(item => {
                  const safeIdx = item.selectedWhIdx || 0;
                  const currentWh = (item.warehouses && item.warehouses.length > 0) ? (item.warehouses[safeIdx] || item.warehouses[0]) : null;
                  const currentPrice = currentWh ? (currentWh.buy_price || item.buy_price || 0) : (item.buy_price || 0);
                  const currentQty = currentWh ? currentWh.quantity : item.quantity;
                  
                  return (
                  <React.Fragment key={item.id}>
                    <tr className={`border-b border-slate-50 transition-colors ${item.is_local ? 'bg-slate-50' : 'hover:bg-slate-50'}`}>
                      <td className="p-3 align-top pt-4">
                        <div className="flex flex-col gap-2 items-start w-full">
                          <Badge variant="supplier" supplier={item.source} className="w-full justify-center rounded-lg">
                            {item.is_local ? <Box size={12}/> : <Truck size={12}/>} {item.source}
                          </Badge>
                          
                          {!item.is_local && (
                            <button onClick={() => toggleAnalogs(item)} className="w-full text-slate-500 hover:text-blue-600 bg-white px-2 py-1.5 rounded-lg transition-all flex items-center justify-center gap-1 text-[9px] font-black uppercase tracking-wider border border-slate-200 shadow-sm whitespace-nowrap">
                              {expandedAnalogs.has(item.id) ? <><ChevronUp size={12}/> Сховати</> : <><ChevronDown size={12}/> Аналоги</>}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="p-3 pt-4 align-top">
                        <p className="font-black text-sm text-slate-800">{item.article}</p>
                        <p className="text-[10px] font-bold text-blue-500 uppercase mt-1">{item.brand}</p>
                      </td>
                      <td className="p-3 pt-4 align-top">
                        <div className="flex items-start gap-2">
                          <p className="font-bold text-sm text-slate-700 leading-snug max-w-xs">{item.name}</p>
                          <button onClick={() => openInfoModal(item)} className="text-slate-400 hover:text-blue-600 bg-slate-50 hover:bg-blue-50 p-1.5 rounded-full transition-colors border border-slate-100 shrink-0" title="Характеристики та авто"><Info size={16}/></button>
                        </div>
                      </td>
                      <td className="p-3 pt-4 text-center align-top">
                        {item.warehouses && item.warehouses.length > 1 ? (
                          <div className="flex flex-col items-center gap-1 w-full">
                            <span className="font-bold text-slate-600 text-sm">{currentQty}</span>
                            <select 
                              className="text-xs font-bold text-slate-600 bg-slate-100 border border-slate-200 rounded-md px-2 py-1.5 outline-none w-full max-w-[140px] cursor-pointer"
                              value={safeIdx}
                              onChange={(e) => updateSelectedWarehouse(item.id, e.target.value)}
                            >
                              {item.warehouses.map((wh, idx) => (
                                <option key={idx} value={idx}>{wh.name}</option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <span className="font-bold text-slate-600 text-sm bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 inline-block">{currentQty}</span>
                        )}
                      </td>
                      <td className="p-3 pt-4 text-right align-top">
                        <span className="font-black text-slate-800 text-base block">{currentPrice.toLocaleString()} ₴</span>
                      </td>
                      <td className="p-3 pt-4 text-right align-top">
                        <button onClick={() => openAddModal(item, safeIdx)} className="bg-emerald-500 text-white p-2.5 rounded-xl hover:bg-emerald-600 transition-colors shadow-md shadow-emerald-200 inline-block" title={linked ? 'Додати до візиту' : 'Додати в замовлення'}>
                          <Plus size={18}/>
                        </button>
                      </td>
                    </tr>
                    
                    {expandedAnalogs.has(item.id) && (
                      <tr className="bg-slate-50/70 border-b border-slate-100">
                        <td colSpan="6" className="p-4">
                          {analogLoading[item.id] ? (
                            <div className="flex flex-col items-center justify-center py-6 text-blue-500">
                              <Loader2 className="animate-spin mb-2" size={24}/>
                              <span className="text-xs font-bold uppercase tracking-widest">Шукаємо крос-коди...</span>
                            </div>
                          ) : analogResults[item.id] && analogResults[item.id].length > 0 ? (
                            <div className="bg-white border border-blue-100 rounded-xl p-4 shadow-inner ml-4 md:ml-12 lg:ml-24">
                              <h4 className="text-xs font-black uppercase text-blue-600 mb-3 flex items-center gap-2"><RefreshCcw size={14}/> Знайдені аналоги ({analogResults[item.id].length})</h4>
                              <div className="space-y-2">
                                {analogResults[item.id].map(analog => {
                                   const analogWhIdx = analog.selectedWhIdx || 0;
                                   const analogWh = (analog.warehouses && analog.warehouses.length > 0) ? analog.warehouses[analogWhIdx] : null;
                                   const analogPrice = analogWh ? analogWh.buy_price : analog.buy_price;
                                   const analogQty = analogWh ? analogWh.quantity : analog.quantity;
                                   
                                   const isAvailable = analogPrice > 0 && !String(analogQty).includes('Немає') && !String(analogQty).includes('?');
                                   
                                   return (
                                     <div key={analog.id} className={`flex flex-col sm:flex-row sm:items-center justify-between p-3 hover:bg-slate-50 rounded-xl border border-transparent hover:border-slate-200 transition-all gap-3 md:gap-4 ${!isAvailable ? 'opacity-60 grayscale' : ''}`}>
                                       <div className="w-full sm:w-36 md:w-44 shrink-0 space-y-1.5">
                                         <Badge variant="supplier" supplier={analog.source} className="rounded-md px-2 py-1 text-[8px]">
                                           <Truck size={10}/> {analog.source || 'Постачальник'}
                                         </Badge>
                                         <p 
                                           className={`font-black text-sm hover:text-blue-600 cursor-pointer underline decoration-dashed underline-offset-4 transition-colors ${isAvailable ? 'text-slate-800 decoration-slate-300' : 'text-slate-500 decoration-slate-200'}`}
                                           onClick={() => {
                                             setQuery(analog.article);
                                             performSearch(analog.article);
                                             window.scrollTo({ top: 0, behavior: 'smooth' });
                                           }}
                                           title="Шукати цей артикул скрізь"
                                         >
                                           {analog.article}
                                         </p>
                                         <p className="text-[10px] font-bold text-blue-500 uppercase">{analog.brand}</p>
                                       </div>
                                       
                                       <p className="font-bold text-xs text-slate-600 flex-1 leading-snug">{analog.name}</p>
                                       
                                       <div className="flex items-center justify-between sm:justify-end gap-3 md:gap-4 shrink-0 w-full sm:w-auto mt-2 sm:mt-0 pt-2 sm:pt-0 border-t border-slate-100 sm:border-0">
                                         {analog.warehouses && analog.warehouses.length > 1 ? (
                                           <select 
                                             className="text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-md px-2 py-1 outline-none w-32 cursor-pointer shadow-sm"
                                             value={analogWhIdx}
                                             onChange={(e) => updateAnalogWarehouse(item.id, analog.id, e.target.value)}
                                           >
                                             {analog.warehouses.map((wh, idx) => (
                                               <option key={idx} value={idx}>{wh.name} - {wh.quantity}</option>
                                             ))}
                                           </select>
                                         ) : (
                                           <span className="font-bold text-slate-600 text-xs bg-white px-2 py-1 rounded-lg border border-slate-200 shadow-sm w-32 text-center inline-block truncate">{analogQty}</span>
                                         )}
                                         <span className="font-black text-slate-800 w-16 text-right">{analogPrice.toLocaleString()} ₴</span>
                                         <button onClick={() => openAddModal(analog, analogWhIdx)} disabled={!isAvailable} className="bg-emerald-500 text-white p-1.5 rounded-lg hover:bg-emerald-600 transition-colors shadow-sm disabled:opacity-50 disabled:cursor-not-allowed" title={isAvailable ? "Додати в замовлення" : "Немає в наявності"}>
                                           <Plus size={16}/>
                                         </button>
                                       </div>
                                     </div>
                                   );
                                })}
                              </div>
                            </div>
                          ) : (
                            <div className="bg-white border-2 border-dashed border-slate-200 rounded-xl p-6 text-center ml-4 md:ml-12 lg:ml-24">
                              <Box className="mx-auto text-slate-300 mb-2" size={24}/>
                              <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">Аналогів не знайдено</p>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                )})}
              </tbody>
            </table>
          </div>}

          <div className="md:hidden flex flex-col gap-4">
            {displayedResults.map(item => {
              const safeIdx = item.selectedWhIdx || 0;
              const currentWh = (item.warehouses && item.warehouses.length > 0) ? (item.warehouses[safeIdx] || item.warehouses[0]) : null;
              const currentPrice = currentWh ? (currentWh.buy_price || item.buy_price || 0) : (item.buy_price || 0);
              const currentQty = currentWh ? currentWh.quantity : item.quantity;
              
              return (
                <div key={`mob_${item.id}`} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col gap-3 relative overflow-hidden">
                  
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="supplier" supplier={item.source} className="min-w-0 rounded-lg">
                      {item.is_local ? <Box size={12}/> : <Truck size={12}/>} {item.source}
                    </Badge>
                    <button onClick={() => openAddModal(item, safeIdx)} aria-label={linked ? 'Додати до візиту' : 'Додати в замовлення'} className="shrink-0 bg-emerald-500 text-white p-2 rounded-xl hover:bg-emerald-600 transition-colors shadow-md shadow-emerald-200">
                      <Plus size={18}/>
                    </button>
                  </div>

                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <p className="font-black text-base text-slate-800 leading-tight">{item.article}</p>
                      <p className="text-[10px] font-bold text-blue-500 uppercase mt-0.5">{item.brand}</p>
                    </div>
                    <span className="shrink-0 whitespace-nowrap text-right font-black text-slate-800 text-lg">{currentPrice.toLocaleString()} ₴</span>
                  </div>

                  <div className="flex items-start gap-2 bg-slate-50 p-2 rounded-lg border border-slate-100">
                    <p className="font-bold text-xs text-slate-700 leading-snug min-w-0 flex-1 [overflow-wrap:anywhere]">{item.name}</p>
                    <button onClick={() => openInfoModal(item)} className="text-slate-400 hover:text-blue-600 p-1 rounded-full shrink-0"><Info size={16}/></button>
                  </div>

                  <div className="flex flex-col gap-2 mt-1">
                    {item.warehouses && item.warehouses.length > 1 ? (
                      <div className="flex items-center justify-between bg-slate-100 p-2 rounded-xl border border-slate-200">
                        <span className="font-bold text-slate-600 text-xs px-2 text-center [overflow-wrap:anywhere]">{currentQty}</span>
                        <select 
                          className="text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-lg px-2 py-1.5 outline-none min-w-0 flex-1 ml-2 truncate"
                          value={safeIdx}
                          onChange={(e) => updateSelectedWarehouse(item.id, e.target.value)}
                        >
                          {item.warehouses.map((wh, idx) => (
                            <option key={idx} value={idx}>{wh.name}</option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="bg-slate-100 p-2 rounded-xl border border-slate-200 flex justify-center">
                        <span className="font-bold text-slate-600 text-xs [overflow-wrap:anywhere]">{currentQty}</span>
                      </div>
                    )}

                    {!item.is_local && (
                      <button onClick={() => toggleAnalogs(item)} className="w-full text-slate-500 bg-white px-2 py-2 rounded-xl transition-all flex items-center justify-center gap-1 text-[10px] font-black uppercase tracking-wider border border-slate-200 shadow-sm mt-1">
                        {expandedAnalogs.has(item.id) ? <><ChevronUp size={14}/> Сховати аналоги</> : <><ChevronDown size={14}/> Пошук аналогів</>}
                      </button>
                    )}
                  </div>

                  {expandedAnalogs.has(item.id) && (
                    <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl p-3 mt-2">
                      {analogLoading[item.id] ? (
                         <div className="flex flex-col items-center justify-center py-4 text-blue-500">
                           <Loader2 className="animate-spin mb-2" size={20}/>
                           <span className="text-[10px] font-bold uppercase tracking-widest">Шукаємо...</span>
                         </div>
                      ) : analogResults[item.id] && analogResults[item.id].length > 0 ? (
                         <div className="space-y-3">
                           <h4 className="text-[10px] font-black uppercase text-blue-600 mb-2 text-center border-b border-slate-200 pb-2">Знайдені аналоги ({analogResults[item.id].length})</h4>
                           {analogResults[item.id].map(analog => {
                             const analogWhIdx = analog.selectedWhIdx || 0;
                             const analogWh = (analog.warehouses && analog.warehouses.length > 0) ? analog.warehouses[analogWhIdx] : null;
                             const analogPrice = analogWh ? analogWh.buy_price : analog.buy_price;
                             const analogQty = analogWh ? analogWh.quantity : analog.quantity;
                             
                             const isAvailable = analogPrice > 0 && !String(analogQty).includes('Немає') && !String(analogQty).includes('?');
                             
                             return (
                               <div key={analog.id} className={`bg-white p-3 rounded-xl border border-slate-100 shadow-sm flex flex-col gap-2 relative ${!isAvailable ? 'opacity-60 grayscale' : ''}`}>
                                  <button onClick={() => openAddModal(analog, analogWhIdx)} disabled={!isAvailable} className="absolute right-3 top-3 bg-emerald-500 text-white p-1.5 rounded-lg hover:bg-emerald-600 shadow-sm disabled:opacity-50 disabled:cursor-not-allowed"><Plus size={14}/></button>
                                  <div className="pr-8 space-y-1.5 [overflow-wrap:anywhere]">
                                    <Badge variant="supplier" supplier={analog.source} className="rounded-md px-2 py-1 text-[8px]">
                                      <Truck size={10}/> {analog.source || 'Постачальник'}
                                    </Badge>
                                    <p 
                                      className={`font-black text-sm leading-tight hover:text-blue-600 cursor-pointer underline decoration-dashed underline-offset-4 transition-colors ${isAvailable ? 'text-slate-800 decoration-slate-300' : 'text-slate-500 decoration-slate-200'}`}
                                      onClick={() => {
                                        setQuery(analog.article);
                                        performSearch(analog.article);
                                        window.scrollTo({ top: 0, behavior: 'smooth' });
                                      }}
                                    >
                                      {analog.article}
                                    </p>
                                    <p className="text-[10px] font-bold text-blue-500 uppercase">{analog.brand}</p>
                                  </div>
                                  <p className="font-bold text-[11px] text-slate-600 leading-snug [overflow-wrap:anywhere]">{analog.name}</p>
                                  
                                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-50 pt-2 mt-1">
                                    {analog.warehouses && analog.warehouses.length > 1 ? (
                                       <select 
                                         className="text-[10px] font-bold text-slate-600 bg-slate-50 border border-slate-200 rounded-md px-1 py-1 outline-none w-28 truncate"
                                         value={analogWhIdx}
                                         onChange={(e) => updateAnalogWarehouse(item.id, analog.id, e.target.value)}
                                       >
                                         {analog.warehouses.map((wh, idx) => (
                                           <option key={idx} value={idx}>{wh.name}</option>
                                         ))}
                                       </select>
                                     ) : (
                                       <span className="font-bold text-slate-600 text-[10px] bg-slate-50 px-2 py-1 rounded-lg border border-slate-100 truncate w-24 text-center">{analogQty}</span>
                                     )}
                                     <span className="ml-auto shrink-0 whitespace-nowrap font-black text-slate-800 text-sm">{analogPrice.toLocaleString()} ₴</span>
                                  </div>
                               </div>
                             );
                           })}
                         </div>
                      ) : (
                         <div className="text-center py-4">
                           <Box className="mx-auto text-slate-300 mb-1" size={20}/>
                           <p className="text-slate-400 text-[10px] font-bold uppercase">Аналогів не знайдено</p>
                         </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

        </div>
      )}

      {/* === МОДАЛКА ІНФОРМАЦІЇ === */}
      {infoPart && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto pt-10 pb-20">
          <div className="bg-white rounded-3xl w-full max-w-4xl p-6 md:p-8 relative shadow-2xl m-auto">
            <button onClick={() => setInfoPart(null)} className="absolute right-4 top-4 text-slate-400 hover:bg-slate-100 p-2 rounded-full transition-colors"><X size={20} /></button>
            <h2 className="text-xl font-black uppercase mb-6 flex items-center gap-2"><Info className="text-blue-500"/> Картка товару</h2>
            
            <div className="flex flex-col md:flex-row gap-6 mb-6">
              <div className="w-full md:w-1/3 aspect-square bg-slate-50 border border-slate-200 rounded-2xl flex items-center justify-center overflow-hidden shrink-0">
                {(detailedInfo?.images && detailedInfo.images.length > 0) ? (
                  <img src={detailedInfo.images[0]} alt="Part" className="w-full h-full object-contain p-2" />
                ) : infoPart.image_url ? (
                  <img src={infoPart.image_url} alt="Part" className="w-full h-full object-contain p-2" />
                ) : (
                  <div className="flex flex-col items-center text-slate-300">
                    <ImageIcon size={48} className="mb-2"/>
                    <span className="text-[10px] font-black uppercase tracking-widest">Немає фото</span>
                  </div>
                )}
              </div>
              
              <div className="w-full md:w-2/3 space-y-4">
                <div>
                  <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">Бренд</p>
                  <p className="font-black text-blue-600 uppercase text-lg md:text-2xl">{infoPart.brand}</p>
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mb-1">Артикул</p>
                  <p className="font-black text-slate-800 text-xl md:text-3xl tracking-wide">{infoPart.article}</p>
                </div>
                <div className="bg-slate-50 border border-slate-100 rounded-xl p-4">
                  <p className="text-sm font-medium text-slate-700 leading-snug">{infoPart.description || infoPart.name}</p>
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                
                {/* ХАРАКТЕРИСТИКИ */}
                <div>
                  <h3 className="font-black uppercase text-slate-800 mb-4 flex items-center gap-2"><Activity size={18} className="text-emerald-500"/> Характеристики</h3>
                  {infoLoading ? (
                    <div className="flex flex-col items-center justify-center py-8 text-blue-500">
                      <Loader2 className="animate-spin mb-3" size={32}/>
                      <span className="text-xs font-bold uppercase tracking-widest">Завантаження...</span>
                    </div>
                  ) : detailedInfo && detailedInfo.properties && detailedInfo.properties.length > 0 ? (
                    <div className="grid grid-cols-1 gap-2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                      {detailedInfo.properties.map((prop, idx) => (
                        <div key={idx} className="flex flex-col bg-slate-50 p-3 rounded-xl border border-slate-100">
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">{prop.name}</span>
                          <span className="text-xs md:text-sm font-black text-slate-700 leading-tight">{prop.value}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl p-6 text-center">
                      <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">Характеристики недоступні</p>
                    </div>
                  )}
                </div>

                {/* ЗАСТОСОВНІСТЬ */}
                <div>
                  <h3 className="font-black uppercase text-slate-800 mb-4 flex items-center gap-2"><CarFront size={18} className="text-blue-500"/> Застосовність (Авто)</h3>
                  {infoLoading ? (
                    <div className="flex flex-col items-center justify-center py-8 text-blue-500">
                      <Loader2 className="animate-spin mb-3" size={32}/>
                      <span className="text-xs font-bold uppercase tracking-widest">Завантаження...</span>
                    </div>
                  ) : detailedInfo && detailedInfo.applicability && detailedInfo.applicability.length > 0 ? (
                    <div className="flex flex-col gap-2 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                      {detailedInfo.applicability.map((car, idx) => (
                        <div key={idx} className="bg-blue-50 p-3 rounded-xl border border-blue-100 text-xs md:text-sm font-bold text-blue-800">
                          {car}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-xl p-6 text-center">
                      <p className="text-slate-400 text-xs font-bold uppercase tracking-widest">Список авто недоступний</p>
                    </div>
                  )}
                </div>

              </div>
            </div>
          </div>
        </div>
      )}

      {selectedPart && selectedPart.visitContext === rawPartsVisitId && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-start justify-center p-4 z-50 overflow-y-auto">
          <div className="bg-white rounded-3xl w-full min-w-0 max-w-md p-4 sm:p-6 md:p-8 relative mt-10 mb-10 shadow-2xl">
            <button onClick={() => setSelectedPart(null)} className="absolute right-4 top-4 text-slate-400 hover:bg-slate-100 p-2 rounded-full"><X size={20} /></button>
            <h2 className="text-xl font-black uppercase mb-6 flex items-center gap-2 pr-8"><Plus className="text-emerald-500"/> {linked ? 'Додати до візиту' : 'Додати в замовлення'}</h2>
            
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6 [overflow-wrap:anywhere]">
              <div className={`mb-2 ml-auto w-fit max-w-full rounded-lg px-2 py-1 text-right text-[9px] font-black uppercase tracking-widest !whitespace-normal ${getBadgeStyle(selectedPart.source, selectedPart.is_local)}`}>
                {selectedPart.source}
              </div>

              <p className="font-black text-slate-800 text-lg leading-tight mb-1">{selectedPart.article}</p>
              <p className="text-xs font-bold text-slate-500 uppercase mb-3">{selectedPart.brand} | {selectedPart.name}</p>
              <div className="flex flex-wrap justify-between items-end gap-2 border-t border-slate-200 pt-2">
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Закупка:</span>
                <span className="ml-auto shrink-0 whitespace-nowrap font-black text-slate-800 text-lg">{selectedPart.buy_price.toLocaleString()} ₴</span>
              </div>
            </div>

            <div className="space-y-5">
              {linked ? (
                <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm font-bold text-blue-800">
                  {linkedVisit ? `Візит №${linkedVisit.id}${linkedVisit.plate ? ` · ${linkedVisit.plate}` : ''}` : checkingVisit ? 'Перевіряємо візит…' : 'Візит недоступний'}
                </p>
              ) : <div>
                <label className="text-[10px] font-black uppercase text-slate-500 mb-2 block">Знайдіть замовлення / авто</label>
                {!selectedVisit ? (
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input type="text" placeholder="Пошук..." className="w-full bg-white border-2 border-slate-200 rounded-xl pl-10 pr-4 py-3 outline-none focus:border-blue-500 font-bold text-slate-700 uppercase" value={visitSearchQuery} onChange={(e) => setVisitSearchQuery(e.target.value)} />
                    {visitSearchResults.length > 0 && (
                      <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 shadow-xl rounded-xl overflow-hidden z-10 max-h-48 overflow-y-auto">
                        {visitSearchResults.map(v => (
                          <button key={v.id} onClick={() => { setSelectedVisit(v); setVisitSearchResults([]); }} className="w-full text-left px-4 py-3 hover:bg-blue-50 border-b border-slate-50 last:border-0 transition-colors">
                            <p className="font-black text-sm text-slate-800">{v.plate}</p>
                            <p className="text-[10px] font-bold text-slate-500 uppercase">{v.client} | {v.vin_code || 'Без VIN'}</p>
                          </button>
                        ))}
                      </div>
                    )}
                    {isSearchingVisits && <div className="absolute right-3 top-1/2 -translate-y-1/2"><Loader2 className="animate-spin text-blue-500" size={16}/></div>}
                  </div>
                ) : (
                  <div className="flex justify-between items-center bg-blue-50 border-2 border-blue-200 rounded-xl p-3">
                    <div>
                      <p className="font-black text-blue-700">{selectedVisit.plate}</p>
                      <p className="text-[10px] font-bold text-blue-500 uppercase">{selectedVisit.client}</p>
                    </div>
                    <button onClick={() => setSelectedVisit(null)} className="text-blue-400 hover:text-red-500 transition-colors"><X size={18}/></button>
                  </div>
                )}
              </div>}

              {!selectedPart.is_local && supplierAccountsLoading && selectedPart.supplier_accounts?.length === 0 && (
                <div className="flex items-center gap-3 rounded-xl border-2 border-blue-100 bg-blue-50 px-4 py-3 text-blue-700">
                  <Loader2 size={17} className="shrink-0 animate-spin" />
                  <p className="text-xs font-black uppercase">Завантажуємо акаунти постачальника…</p>
                </div>
              )}

              {!selectedPart.is_local && supplierAccountsError && selectedPart.supplier_accounts?.length === 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold text-amber-700">
                  {supplierAccountsError}
                </div>
              )}

              {!selectedPart.is_local && selectedPart.supplier_accounts?.length > 0 && (
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 mb-2 block">Акаунт постачальника</label>
                  {selectedPart.supplier_accounts.length === 1 ? (
                    <div className="flex items-center gap-3 rounded-xl border-2 border-blue-100 bg-blue-50 px-4 py-3">
                      <KeyRound size={17} className="shrink-0 text-blue-600" />
                      <div className="min-w-0">
                        <p className="break-words text-sm font-black text-blue-900">{selectedPart.supplier_accounts[0].name}</p>
                        <p className="mt-0.5 text-[10px] font-bold uppercase text-blue-500">Буде збережено у візиті</p>
                      </div>
                    </div>
                  ) : (
                    <select
                      required
                      value={addToVisitData.supplier_account}
                      onChange={(event) => setAddToVisitData({ ...addToVisitData, supplier_account: event.target.value })}
                      className="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-sm font-black text-slate-800 outline-none transition focus:border-blue-500"
                    >
                      <option value="">Оберіть ФОП / ТОВ</option>
                      {selectedPart.supplier_accounts.map((account) => <option key={account.id} value={account.id}>{account.name}{account.is_default ? ' · для пошуку' : ''}</option>)}
                    </select>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="attach-part-sale-price" className="text-[10px] font-black uppercase text-slate-500 mb-2 block">Ціна продажу клієнту (₴)</label>
                <div className="flex items-center gap-3">
                  <input id="attach-part-sale-price" aria-describedby="attach-part-price-origin" required type="number" step="0.01" className="min-w-0 w-full bg-white border-2 border-slate-200 rounded-xl p-3 outline-none focus:border-emerald-500 font-black text-xl text-emerald-600" value={addToVisitData.sell_price} onChange={e => setAddToVisitData({...addToVisitData, sell_price: e.target.value})} />
                  <div id="attach-part-price-origin" className="text-[10px] font-bold text-slate-400 bg-slate-100 px-2 py-1 rounded">
                    {addToVisitData.usesStockPrice ? 'Стартова ціна зі складу' : `Стартова націнка: ${companyInfo?.global_margin_percent ?? 0}%`}
                  </div>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 mb-2 block">Кількість</label>
                <div className="flex h-14 overflow-hidden rounded-xl border-2 border-slate-200 bg-white shadow-sm transition-all focus-within:border-blue-500 focus-within:ring-4 focus-within:ring-blue-100">
                  <button
                    type="button"
                    aria-label="Зменшити кількість"
                    disabled={normalizeOrderPartQuantity(addToVisitData.quantity) <= 1}
                    onClick={() => setAddToVisitData(current => ({ ...current, quantity: adjustOrderPartQuantity(current.quantity, -1) }))}
                    className="flex w-16 shrink-0 items-center justify-center border-r border-slate-200 bg-slate-100 text-slate-700 transition-all hover:bg-slate-200 active:scale-95 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-slate-100"
                  >
                    <Minus size={24} strokeWidth={3} />
                  </button>
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    inputMode="numeric"
                    aria-label="Кількість запчастин"
                    className="min-w-0 flex-1 appearance-none bg-white px-3 text-center text-2xl font-black text-blue-600 outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                    value={addToVisitData.quantity}
                    onChange={e => setAddToVisitData({ ...addToVisitData, quantity: e.target.value })}
                    onBlur={() => setAddToVisitData(current => ({ ...current, quantity: normalizeOrderPartQuantity(current.quantity) }))}
                  />
                  <button
                    type="button"
                    aria-label="Збільшити кількість"
                    onClick={() => setAddToVisitData(current => ({ ...current, quantity: adjustOrderPartQuantity(current.quantity, 1) }))}
                    className="flex w-16 shrink-0 items-center justify-center border-l border-blue-700 bg-blue-600 text-white transition-all hover:bg-blue-700 active:scale-95"
                  >
                    <Plus size={24} strokeWidth={3} />
                  </button>
                </div>
                {Number(selectedPart.min_qty || 1) > 1 && (
                  <p className="mt-2 text-[10px] font-bold uppercase text-amber-600">Мінімальна партія постачальника: {selectedPart.min_qty} шт.</p>
                )}
              </div>

              <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs font-bold text-slate-500">
                  <span>Закупка за {normalizeOrderPartQuantity(addToVisitData.quantity)} шт.</span>
                  <span className="ml-auto whitespace-nowrap">{orderPartLineTotal(selectedPart.buy_price, addToVisitData.quantity).toLocaleString('uk-UA', { maximumFractionDigits: 2 })} ₴</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-emerald-100 pt-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-700">Загальна сума продажу</span>
                  <span className="ml-auto whitespace-nowrap text-xl font-black text-emerald-700">{orderPartLineTotal(addToVisitData.sell_price, addToVisitData.quantity).toLocaleString('uk-UA', { maximumFractionDigits: 2 })} ₴</span>
                </div>
              </div>

              <button onClick={handleAddToVisit} disabled={addInProgress || !(linked ? linkedVisit : selectedVisit) || ((supplierAccountsLoading || supplierAccountsError) && selectedPart.supplier_accounts?.length === 0)} className="w-full bg-emerald-500 text-white p-4 rounded-xl font-black uppercase tracking-widest text-sm mt-4 shadow-lg shadow-emerald-200 hover:bg-emerald-600 transition-all disabled:opacity-30 disabled:grayscale">
                Додати {normalizeOrderPartQuantity(addToVisitData.quantity)} шт. у візит
              </button>
            </div>
          </div>
        </div>
      )}

    </AppPage>
  );
};

export default UniversalSearch;
