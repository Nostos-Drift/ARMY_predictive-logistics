import React, { useState, useEffect } from 'react';
import {
  Menu,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  ChevronDown
} from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';
import { IndianArmyLogo } from './IndianArmyLogo';

export const TopNav: React.FC<{ onToggleSidebar?: () => void }> = ({ onToggleSidebar }) => {
  const {
    theme,
    toggleTheme,
    session,
    logout,
    alerts,
    setIsAlertsOpen,
    setIsSearchOpen,
  } = useLogistics();

  const unackAlerts = alerts.filter((a) => !a.is_acknowledged);

  // Formatted date and time matching the screenshot "15 Oct 2026   14:30"
  const [timeStr, setTimeStr] = useState('15 Oct 2026  14:30');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      // Use military/tactical operational date
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      setTimeStr(`15 Oct 2026  ${hours}:${minutes}`);
    };
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="sticky top-0 z-50 h-14 bg-white border-b border-[#d5d0c3] px-4 flex items-center justify-between select-none shadow-xs">
      {/* Left: Hamburger + Indian Army Insignia & Title */}
      <div className="flex items-center space-x-3">
        <button
          onClick={onToggleSidebar}
          className="p-1.5 -ml-1 text-[#4a5348] hover:text-[#212523] hover:bg-[#edebe2] rounded-md transition"
          title="Toggle Navigation Menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Indian Army Crest Logo & Title */}
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-md bg-[#ba834a]/12 border border-[#ba834a]/30 flex items-center justify-center shadow-xs">
            <IndianArmyLogo className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-[#212523] font-sans leading-none">
              Indian Army
            </h1>
            <p className="text-[11px] text-[#5a6851] font-sans tracking-normal leading-tight mt-0.5">
              Predictive Logistics & Forward Supply Chain
            </p>
          </div>
        </div>
      </div>

      {/* Center-Right: Search Input Box */}
      <div className="flex-1 max-w-md mx-4 hidden md:block">
        <div
          onClick={() => setIsSearchOpen(true)}
          className="relative flex items-center w-full px-3 py-1.5 bg-[#f5f4ef] hover:bg-[#edebe2] border border-[#d5d0c3] hover:border-[#bbb4a2] rounded-lg text-[#212523] text-xs cursor-pointer transition shadow-2xs"
        >
          <Search className="w-3.5 h-3.5 text-[#5a6851] mr-2 flex-shrink-0" />
          <span className="truncate text-[#747d72]">Search post / location / convoy...</span>
        </div>
      </div>

      {/* Far Right: Clock, Status, Notification Bell, Theme & Profile */}
      <div className="flex items-center space-x-4">
        {/* Date, Time & Systems Operational Indicator */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:space-x-4 text-right">
          <div className="text-xs font-semibold text-[#212523] tracking-tight">
            {timeStr}
          </div>
          <div className="flex items-center space-x-1.5 text-xs text-[#212523] font-medium">
            <span className="w-2 h-2 rounded-full bg-[#5a6851] inline-block animate-pulse" />
            <span>All Systems Operational</span>
          </div>
        </div>

        {/* Tactical Notifications Bell */}
        <button
          onClick={() => setIsAlertsOpen((prev) => !prev)}
          className="relative p-1.5 text-[#212523] hover:bg-[#edebe2] rounded-md border border-[#d5d0c3] transition"
          title="Operational Warnings & Alerts"
        >
          <Bell className="w-4 h-4 text-[#4a5348]" />
          {unackAlerts.length > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#ba834a] text-[#f5f4ef] text-[9px] font-bold font-mono flex items-center justify-center shadow-xs">
              {unackAlerts.length}
            </span>
          )}
        </button>

        {/* Theme Toggle Button */}
        <button
          onClick={toggleTheme}
          className="p-1.5 text-[#212523] hover:bg-[#edebe2] rounded-md border border-[#d5d0c3] transition"
          title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-[#ba834a]" /> : <Moon className="w-4 h-4 text-[#5a6851]" />}
        </button>

        {/* User Profile Pill */}
        <div className="flex items-center space-x-2 pl-2 border-l border-[#d5d0c3]">
          <div className="w-7 h-7 rounded-full bg-[#5a6851] text-[#f5f4ef] text-xs font-bold flex items-center justify-center shadow-2xs">
            {session?.name ? session.name.split(' ').map((n) => n[0]).join('').slice(0, 2) : 'RS'}
          </div>
          <button
            onClick={logout}
            className="p-1 text-[#747d72] hover:text-[#c0392b] hover:bg-[#edebe2] rounded transition"
            title="Log out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
