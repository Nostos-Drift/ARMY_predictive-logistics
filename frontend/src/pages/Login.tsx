import React, { useState } from 'react';
import { Shield, Lock, User as UserIcon, LogIn, ArrowRight } from 'lucide-react';
import { api, UserSession } from '../api/client';

interface LoginProps {
  onLoginSuccess: (session: UserSession) => void;
}

export const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('planner');
  const [password, setPassword] = useState('planner123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <div className="min-h-screen bg-command-bg flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-command-card border border-command-border rounded-2xl p-8 shadow-2xl space-y-6">
        {/* Emblem & Title */}
        <div className="text-center space-y-2">
          <div className="inline-flex p-3 bg-sky-500/10 border border-sky-500/30 rounded-2xl text-sky-400 mb-2">
            <Shield className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-bold font-mono tracking-wide text-slate-100">
            TACTICAL PREDICTIVE LOGISTICS
          </h1>
          <p className="text-xs text-slate-400">
            Forward Formations Autonomous Supply & Disruption Anticipation COP
          </p>
        </div>

        {error && (
          <div className="p-3 bg-red-950/60 border border-red-700/60 text-red-300 text-xs rounded-lg font-mono">
            {error}
          </div>
        )}

        {/* Credentials Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-300 block mb-1">Username / Service ID</label>
            <div className="relative">
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-command-border rounded-lg text-slate-100 font-mono text-xs focus:outline-none focus:border-sky-500"
              />
              <UserIcon className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-300 block mb-1">Security Credential</label>
            <div className="relative">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-900 border border-command-border rounded-lg text-slate-100 font-mono text-xs focus:outline-none focus:border-sky-500"
              />
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-lg text-xs font-bold font-mono flex items-center justify-center space-x-2 transition shadow-lg"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'AUTHENTICATING...' : 'ENTER SECURE COP'}</span>
          </button>
        </form>

        {/* 1-Click Role Profiles for Demo */}
        <div className="pt-4 border-t border-command-border space-y-2.5">
          <span className="text-[10px] font-mono uppercase text-slate-500 block text-center">
            One-Click Demo Role Profiles
          </span>

          <button
            type="button"
            onClick={() => quickLogin('planner', 'planner123')}
            className="w-full p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-command-border rounded-xl text-left transition flex items-center justify-between group text-xs"
          >
            <div>
              <div className="font-semibold text-slate-200">Col. R. Sharma (Logistics Planner)</div>
              <div className="text-[10px] text-slate-400 font-mono">Role: Full Sector COP, Routing & Approval</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 transition" />
          </button>

          <button
            type="button"
            onClick={() => quickLogin('commander_alpha', 'alpha123')}
            className="w-full p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-command-border rounded-xl text-left transition flex items-center justify-between group text-xs"
          >
            <div>
              <div className="font-semibold text-slate-200">Maj. V. Singh (Field Commander)</div>
              <div className="text-[10px] text-slate-400 font-mono">Role: Post Alpha Mobile PWA & Offline Sync</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 transition" />
          </button>

          <button
            type="button"
            onClick={() => quickLogin('admin', 'admin123')}
            className="w-full p-2.5 bg-slate-900/80 hover:bg-slate-800 border border-command-border rounded-xl text-left transition flex items-center justify-between group text-xs"
          >
            <div>
              <div className="font-semibold text-slate-200">Lt. Col. A. Nair (Systems Admin)</div>
              <div className="text-[10px] text-slate-400 font-mono">Role: Thresholds, Learning Loop & Audit</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 transition" />
          </button>
        </div>
      </div>
    </div>
  );
};
