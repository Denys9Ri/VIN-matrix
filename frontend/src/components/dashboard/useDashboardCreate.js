import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

export default function useDashboardCreate(openForm) {
  const location = useLocation();
  const navigate = useNavigate();
  const handledKey = useRef(null);

  useEffect(() => {
    if (location.state?.openCreate !== true || handledKey.current === location.key) return;
    handledKey.current = location.key;
    openForm();
    // Consume the one-time intent without another history entry. Preserve any
    // unrelated route state and query/hash settings.
    const state = { ...location.state };
    delete state.openCreate;
    const { pathname, search, hash } = location;
    navigate({ pathname, search, hash }, { replace: true, state });
  }, [location, navigate, openForm]);
}
