import React from 'react';
import type { StatusStyle } from '../../map/presentation';

/** Status pill: glyph + text + colour, so meaning never depends on colour alone. */
export const StatusChip: React.FC<{ style: StatusStyle; prefix?: string; compact?: boolean }> = ({ style, prefix, compact }) => (
  <span className="status-chip" style={{ color: style.fg, background: style.bg }}>
    <span aria-hidden="true" className="status-chip__glyph">{style.glyph}</span>
    {prefix ? <span className="status-chip__prefix">{prefix}:</span> : null}
    <span>{compact ? style.short : style.label}</span>
  </span>
);
