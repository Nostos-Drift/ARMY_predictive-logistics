import React, { useState } from 'react';
import { Shield, Lock, User as UserIcon, LogIn, ArrowRight } from 'lucide-react';
import { api, UserSession } from '../api/client';
import { IndianArmyLogo } from '../components/IndianArmyLogo';

interface LoginProps {
  onLoginSuccess: (session: UserSession) => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('planner');
  const [password, setPassword] = useState('planner123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Automatic sign-in is a demo convenience and is off unless VITE_DEMO_AUTO_LOGIN=true.
  React.useEffect(() => {
    if (import.meta.env.VITE_DEMO_AUTO_LOGIN !== 'true') return;
    let mounted = true;
    api.login('planner', 'planner123')
      .then((session) => {
        if (mounted) onLoginSuccess(session);
      })
      .catch(() => {
        // Fallback to manual login form if backend is booting
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const session = await api.login(username, password);
      onLoginSuccess(session);
    } catch (err: any) {
      setError(err.message || 'Login failed. Verify credentials.');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (user: string, pass: string) => {
    setUsername(user);
    setPassword(pass);
    setLoading(true);
    setError(null);
    try {
      const session = await api.login(user, pass);
      onLoginSuccess(session);
    } catch (err: any) {
      setError(err.message || 'Quick login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f4ef] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white border border-[#d5d0c3] rounded-2xl p-8 shadow-xl space-y-6">
        {/* Emblem & Title */}
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 bg-[#ba834a]/12 border border-[#ba834a]/30 rounded-xl text-[#ba834a] mb-1 shadow-xs">
            <IndianArmyLogo className="w-12 h-12" />
          </div>
          <h1 className="text-xl font-bold text-[#212523] font-sans tracking-tight">
            Indian Army
          </h1>
          <p className="text-xs text-[#5a6851] font-sans">
            Predictive Logistics & Forward Supply Chain
          </p>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 border border-rose-300 text-rose-800 text-xs rounded-lg font-mono">
            {error}
          </div>
        )}

        {/* Credentials Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-mono text-[#4a5348] block mb-1">Username / Service ID</label>
            <div className="relative">
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg text-[#212523] font-mono text-xs focus:outline-none focus:border-[#5a6851]"
              />
              <UserIcon className="w-4 h-4 text-[#5a6851] absolute left-3 top-2.5" />
            </div>
          </div>

          <div>
            <label className="text-xs font-mono text-[#4a5348] block mb-1">Security Credential</label>
            <div className="relative">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-[#f5f4ef] border border-[#d5d0c3] rounded-lg text-[#212523] font-mono text-xs focus:outline-none focus:border-[#5a6851]"
              />
              <Lock className="w-4 h-4 text-[#5a6851] absolute left-3 top-2.5" />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-[#5a6851] hover:bg-[#4a5542] disabled:opacity-50 text-white rounded-lg text-xs font-bold font-mono flex items-center justify-center space-x-2 transition shadow-md"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'AUTHENTICATING...' : 'ENTER SECURE COP'}</span>
          </button>
        </form>

        {/* 1-Click Role Profiles for Demo */}
        <div className="pt-4 border-t border-[#d5d0c3]/60 space-y-2">
          <span className="text-[10px] font-mono uppercase text-[#6b7268] block text-center">
            Authorized Demonstration Roles
          </span>

          <button
            type="button"
            onClick={() => quickLogin('planner', 'planner123')}
            className="w-full p-2.5 bg-[#f5f4ef]/60 hover:bg-[#edebe2]/50 border border-[#d5d0c3] rounded-lg text-left transition flex items-center justify-between group text-xs"
          >
            <div>
              <div className="font-semibold text-[#212523] font-mono">Col. R. Sharma (Logistics Planner)</div>
              <div className="text-[10px] text-[#6b7268] font-mono">Full Sector GIS, Routing & Resupply Approval</div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#6b7268] group-hover:text-[#5a6851] transition" />
          </button>

          <button
            type="button"
            onClick={() => quickLogin('commander_alpha', 'alpha123')}
            className="w-full p-2.5 bg-[#f5f4ef]/60 hover:bg-[#edebe2]/50 border border-[#d5d0c3] rounded-lg text-left transition flex items-center justify-between group text-xs"
          >
            <div>
              <div className="font-semibold text-[#212523] font-mono">Maj. V. Singh (Field Commander)</div>
              <div className="text-[10px] text-[#6b7268] font-mono">Post Alpha Ruggedized PWA & Offline Sync</div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#6b7268] group-hover:text-[#5a6851] transition" />
          </button>

          <button
            type="button"
            onClick={() => quickLogin('admin', 'admin123')}
            className="w-full p-2.5 bg-[#f5f4ef]/60 hover:bg-[#edebe2]/50 border border-[#d5d0c3] rounded-lg text-left transition flex items-center justify-between group text-xs"
          >
            <div>
              <div className="font-semibold text-[#212523] font-mono">Lt. Col. A. Nair (Systems Admin)</div>
              <div className="text-[10px] text-[#6b7268] font-mono">Threshold Governance, Retraining & Ledger</div>
            </div>
            <ArrowRight className="w-4 h-4 text-[#6b7268] group-hover:text-[#5a6851] transition" />
          </button>
        </div>
      </div>
    </div>
  );
};
