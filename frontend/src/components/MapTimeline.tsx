import React from 'react';
import {
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Zap,
} from 'lucide-react';
import { useLogistics } from '../context/LogisticsContext';

export const MapTimeline: React.FC = () => {
  const {
    timelineDay,
    setTimelineDay,
    isTimelinePlaying,
    setIsTimelinePlaying,
    setCurrentTab
  } = useLogistics();

  const maxDays = 28;

  const handleStep = (delta: number) => {
    setTimelineDay((prev) => Math.min(maxDays, Math.max(0, prev + delta)));
  };

  const handleMilestoneClick = (day: number) => {
    setTimelineDay(day);
  };

  return (
    <div className="w-full bg-white/95 backdrop-blur-md border border-[#d5d0c3] rounded-lg px-3 py-2 shadow-md flex items-center justify-between gap-4 select-none font-sans text-xs text-[#212523]">
      {/* Left: Playback & Date Selector */}
      <div className="flex items-center space-x-1.5 flex-shrink-0">
        {/* Play/Pause Button */}
        <button
          onClick={() => setIsTimelinePlaying((prev) => !prev)}
          className={`w-7 h-7 rounded flex items-center justify-center transition border ${
            isTimelinePlaying
              ? 'bg-[#ba834a]/15 border-[#ba834a] text-[#ba834a]'
              : 'bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 border-[#d5d0c3] text-[#212523]'
          }`}
          title={isTimelinePlaying ? 'Pause Time-Series Projection' : 'Play Time-Series Projection'}
        >
          {isTimelinePlaying ? (
            <Pause className="w-3.5 h-3.5 fill-current" />
          ) : (
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          )}
        </button>

        {/* Step Backwards */}
        <button
          onClick={() => handleStep(-1)}
          disabled={timelineDay <= 0}
          className="w-7 h-7 rounded bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 border border-[#d5d0c3] text-[#212523] flex items-center justify-center disabled:opacity-40 transition"
          title="Step back 1 day"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        {/* Step Forwards */}
        <button
          onClick={() => handleStep(1)}
          disabled={timelineDay >= maxDays}
          className="w-7 h-7 rounded bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 border border-[#d5d0c3] text-[#212523] flex items-center justify-center disabled:opacity-40 transition"
          title="Step forward 1 day"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {/* Date Selector Pill (Day 0  15 Oct 2024  10:30 ▾) */}
        <button
          onClick={() => setTimelineDay(0)}
          className="flex items-center space-x-2 px-2.5 py-1 bg-[#f5f4ef] hover:bg-[#d5d0c3]/50 border border-[#d5d0c3] rounded text-xs font-mono text-[#212523] transition"
          title="Reset to Day 0 (Current Baseline)"
        >
          <span className="font-bold text-[#212523]">Day {timelineDay}</span>
          <span className="text-[#212523]/70">15 Oct 2024</span>
          <span className="text-[#212523]/50">10:30</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#212523]/50" />
        </button>
      </div>

      {/* Middle: Interactive Scrubber with Milestone Nodes */}
      <div className="flex-1 max-w-2xl px-4 flex flex-col justify-center">
        <div className="relative flex items-center">
          {/* Background Connecting Rail */}
          <div className="w-full h-1 bg-[#d5d0c3] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#5a6851] transition-all duration-200"
              style={{ width: `${(timelineDay / maxDays) * 100}%` }}
            />
          </div>

          {/* Range input slider overlaid for smooth scrubbing */}
          <input
            type="range"
            min={0}
            max={maxDays}
            step={1}
            value={timelineDay}
            onChange={(e) => setTimelineDay(Number(e.target.value))}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
          />

          {/* Interactive Milestone Tick Marks */}
          {/* Day 0: Today */}
          <button
            onClick={() => handleMilestoneClick(0)}
            className="absolute -top-1 w-3 h-3 rounded-full bg-[#5a6851] border-2 border-white z-10 hover:scale-125 transition shadow-xs"
            style={{ left: '0%' }}
            title="Today (Baseline Assessment)"
          />

          {/* Day 7: +7d */}
          <button
            onClick={() => handleMilestoneClick(7)}
            className="absolute -top-1 w-3 h-3 rounded-full bg-[#5a6851] border-2 border-white z-10 hover:scale-125 transition shadow-xs"
            style={{ left: `${(7 / maxDays) * 100}%` }}
            title="+7 Days: Normal Logistics Transit"
          />

          {/* Day 14: +14d (Critical Threshold) */}
          <button
            onClick={() => handleMilestoneClick(14)}
            className="absolute -top-1.5 w-4 h-4 rounded-full bg-[#c0392b] border-2 border-white z-10 shadow-xs flex items-center justify-center hover:scale-125 transition"
            style={{ left: `${(14 / maxDays) * 100}%` }}
            title="+14 Days: Pass Closure Critical Threshold"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
          </button>

          {/* Day 21: +21d (Amber) */}
          <button
            onClick={() => handleMilestoneClick(21)}
            className="absolute -top-1 w-3 h-3 rounded-full bg-[#ba834a] border-2 border-white z-10 hover:scale-125 transition shadow-xs"
            style={{ left: `${(21 / maxDays) * 100}%` }}
            title="+21 Days: Forward Post Critical Rations"
          />

          {/* Day 28: +28d (Muted) */}
          <button
            onClick={() => handleMilestoneClick(28)}
            className="absolute -top-1 w-3 h-3 rounded-full bg-[#212523]/50 border-2 border-white z-10 hover:scale-125 transition shadow-xs"
            style={{ left: '100%', transform: 'translateX(-100%)' }}
            title="+28 Days: Winter Stockpile Expiry Limit"
          />
        </div>

        {/* Milestone Labels */}
        <div className="relative w-full text-[10px] font-mono text-[#212523]/70 mt-2">
          <span
            onClick={() => handleMilestoneClick(0)}
            className="absolute left-0 cursor-pointer hover:text-[#212523]"
          >
            Today
          </span>
          <span
            onClick={() => handleMilestoneClick(7)}
            className="absolute cursor-pointer hover:text-[#212523]"
            style={{ left: `${(7 / maxDays) * 100}%`, transform: 'translateX(-50%)' }}
          >
            +7d
          </span>
          <span
            onClick={() => handleMilestoneClick(14)}
            className="absolute cursor-pointer text-[#c0392b] font-bold"
            style={{ left: `${(14 / maxDays) * 100}%`, transform: 'translateX(-50%)' }}
          >
            +14d
          </span>
          <span
            onClick={() => handleMilestoneClick(21)}
            className="absolute cursor-pointer hover:text-[#212523]"
            style={{ left: `${(21 / maxDays) * 100}%`, transform: 'translateX(-50%)' }}
          >
            +21d
          </span>
          <span
            onClick={() => handleMilestoneClick(28)}
            className="absolute right-0 cursor-pointer hover:text-[#212523]"
          >
            +28d
          </span>
        </div>
      </div>

      {/* Right: Run Simulation Action Button */}
      <div className="flex-shrink-0">
        <button
          onClick={() => setCurrentTab('scenarios')}
          className="flex items-center space-x-2 px-3 py-1.5 bg-[#5a6851] hover:bg-[#5a6851]/90 border border-[#5a6851] text-white rounded text-xs font-mono font-semibold transition shadow-xs group"
        >
          <Zap className="w-3.5 h-3.5 text-white group-hover:scale-110 transition" />
          <span>Run Simulation</span>
        </button>
      </div>
    </div>
  );
};
