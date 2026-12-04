import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Boxes, Lock, User, AlertCircle, Eye, EyeOff } from 'lucide-react';
import api from '../api/axios';

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await api.post('/token/', { username, password });
      localStorage.setItem('access_token', res.data.access);
      localStorage.setItem('refresh_token', res.data.refresh);

      let target = '/';
      try {
        const onboarding = await api.get('/api/onboarding/');
        if (onboarding.data?.onboarding_required) target = '/onboarding';
      } catch {
        // A failed onboarding check must never block a valid sign-in.
      }
      navigate(target);
    } catch (err) {
      setError('Невірний логін або пароль');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="vm-sky-login min-h-screen flex items-center justify-center p-4">
      <div className="vm-sky-login-card bg-white w-full max-w-md rounded-3xl p-8 shadow-2xl">
        <div className="flex flex-col items-center mb-8">
          <div className="bg-blue-600 p-4 rounded-2xl text-white mb-4 shadow-lg shadow-blue-200">
            <Boxes size={32} />
          </div>
          <h1 className="text-2xl font-black uppercase tracking-tighter text-slate-900">
            VIN<span className="text-blue-600">-matrix</span>
          </h1>
          <p className="text-slate-500 text-sm font-bold mt-1 text-center">Система управління автобізнесом</p>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 p-4 rounded-xl flex items-center gap-2 mb-6 text-sm font-bold">
            <AlertCircle size={18} /> {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="relative">
            <User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input required type="text" autoComplete="username" aria-label="Логін" placeholder="Логін" className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl py-3 pl-12 pr-4 outline-none focus:border-blue-500 focus:bg-white transition-all font-medium" value={username} onChange={e => setUsername(e.target.value)} />
          </div>
          <div className="relative">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
            <input id="login-password" required type={showPassword ? "text" : "password"} autoComplete="current-password" aria-label="Пароль" placeholder="Пароль" className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl py-3 pl-12 pr-12 outline-none focus:border-blue-500 focus:bg-white transition-all font-medium" value={password} onChange={e => setPassword(e.target.value)} />
            <button type="button" className="vm-password-toggle" aria-controls="login-password" aria-pressed={showPassword} aria-label={showPassword ? "Приховати пароль" : "Показати пароль"} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={20}/> : <Eye size={20}/>}</button>
          </div>
          <button type="submit" disabled={loading} className="w-full bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-black uppercase tracking-wide mt-4 shadow-lg shadow-blue-200 transition-all disabled:opacity-70">
            {loading ? 'Вхід...' : 'Увійти'}
          </button>
          <div className="text-center mt-4 text-sm text-slate-400">
            Ще не з нами? <Link to="/register" className="text-blue-600 font-bold hover:underline">Зареєструвати бізнес</Link>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Login;