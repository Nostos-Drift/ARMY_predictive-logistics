// Shared presentation for statuses and quantities. Status meaning lives on the
// backend (inventory_contract.py); this file only decides how each is shown.
import type { InventoryStatus, ProposalStatus, SupplyOutcome } from '../types/supply';

export const COLORS = {
  ink: '#1f2421',
  inkMuted: '#5b625d',
  inkFaint: '#868d88',
  line: '#dcdcd5',
  lineStrong: '#c2c3b9',
  surface: '#ffffff',
  canvas: '#f6f6f2',
  olive: '#4f5d45',
  oliveSoft: '#e8ebe2',
  amber: '#9a6a1f',
  amberSoft: '#f7eedc',
  red: '#b3261e',
  redSoft: '#f9e5e3',
  blue: '#2f5d7c',
  blueSoft: '#e3edf3',
  grey: '#6b716c',
  greySoft: '#eeefeb',
};

export interface StatusStyle {
  label: string;
  short: string;
  fg: string;
  bg: string;
  glyph: string; // shape cue so status is never conveyed by colour alone
}

export const INVENTORY_STATUS: Record<InventoryStatus, StatusStyle> = {
  sufficient: { label: 'Sufficient', short: 'OK', fg: COLORS.olive, bg: COLORS.oliveSoft, glyph: '✓' },
  low: { label: 'Low stock', short: 'Low', fg: COLORS.amber, bg: COLORS.amberSoft, glyph: '▼' },
  critical: { label: 'Critical', short: 'Critical', fg: COLORS.red, bg: COLORS.redSoft, glyph: '!' },
  out_of_stock: { label: 'Out of stock', short: 'Out', fg: COLORS.red, bg: COLORS.redSoft, glyph: '∅' },
  unknown: { label: 'Unknown', short: 'Unknown', fg: COLORS.grey, bg: COLORS.greySoft, glyph: '?' },
};

export const STATUS_SEVERITY: Record<InventoryStatus, number> = {
  out_of_stock: 0, critical: 1, low: 2, unknown: 3, sufficient: 4,
};

export const OUTCOME_STYLE: Record<SupplyOutcome, StatusStyle> = {
  full: { label: 'Full coverage', short: 'Full', fg: COLORS.olive, bg: COLORS.oliveSoft, glyph: '✓' },
  partial: { label: 'Partial coverage', short: 'Partial', fg: COLORS.amber, bg: COLORS.amberSoft, glyph: '◐' },
  unavailable: { label: 'No eligible supplier', short: 'None', fg: COLORS.red, bg: COLORS.redSoft, glyph: '×' },
  no_shortage: { label: 'No shortage', short: 'No need', fg: COLORS.olive, bg: COLORS.oliveSoft, glyph: '✓' },
};

export const PROPOSAL_STATUS: Record<ProposalStatus, StatusStyle> = {
  pending_approval: { label: 'Pending approval', short: 'Pending', fg: COLORS.blue, bg: COLORS.blueSoft, glyph: '…' },
  approved: { label: 'Approved · stock reserved', short: 'Approved', fg: COLORS.olive, bg: COLORS.oliveSoft, glyph: '✓' },
  received: { label: 'Received', short: 'Received', fg: COLORS.olive, bg: COLORS.oliveSoft, glyph: '✓' },
  rejected: { label: 'Rejected', short: 'Rejected', fg: COLORS.grey, bg: COLORS.greySoft, glyph: '×' },
  cancelled: { label: 'Cancelled', short: 'Cancelled', fg: COLORS.grey, bg: COLORS.greySoft, glyph: '×' },
  stale: { label: 'Stale · recalculate', short: 'Stale', fg: COLORS.amber, bg: COLORS.amberSoft, glyph: '↻' },
};

const UNIT_ABBR: Record<string, string> = { litres: 'L', kilolitres: 'kL' };

export function unitLabel(unit: string): string {
  return UNIT_ABBR[unit] ?? unit;
}

export function fmtQty(value: number | null | undefined, unit?: string, divisible = true): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const text = value.toLocaleString(undefined, { maximumFractionDigits: divisible ? 1 : 0 });
  return unit ? `${text} ${unitLabel(unit)}` : text;
}

export function fmtKm(km: number | null | undefined): string {
  if (km === null || km === undefined) return '—';
  return `${km.toLocaleString(undefined, { maximumFractionDigits: km < 10 ? 1 : 0 })} km`;
}

export function fmtAge(hours: number | null | undefined): string {
  if (hours === null || hours === undefined) return 'unknown';
  if (hours < 1) return 'under an hour ago';
  if (hours < 48) return `${Math.round(hours)} h ago`;
  return `${(hours / 24).toFixed(1)} days ago`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return 'not available';
  const d = new Date(iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return 'not available';
  return d.toLocaleString(undefined, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function ageHoursFrom(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const d = new Date(iso.endsWith('Z') || /[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return null;
  return Math.max(0, (Date.now() - d.getTime()) / 3_600_000);
}

export const LOCATION_TYPE_LABEL: Record<string, string> = {
  depot: 'Logistics depot',
  forward_post: 'Forward post',
  transit_node: 'Transit node',
};

export function shortLocationName(name: string): string {
  return name
    .replace(/ (Logistics Depot|Logistics Hub|Supply Depot|Air Logistics Base|Corps Logistics Depot|Logistics Centre)$/, '')
    .replace(/^Eastern Command Depot /, '')
    .replace(/ (Glacier Post|Forward Post|High Altitude Post|Frontier Post|Valley Post|Sector Post|Alpine Post|Pass Post|Border Post|Easternmost Post|Advanced Landing Post|Advance Post|Post)$/, '')
    .replace(/ \(DBO\)$/, '');
}

export function shortFacilityName(name: string): string {
  return name.replace(/ Canteen Supply Point$/, '');
}
