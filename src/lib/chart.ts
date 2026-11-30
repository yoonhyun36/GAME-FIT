'use client';

import { useTheme } from '@/components/providers/AppStore';

export function useChartColors() {
  const theme = useTheme();
  const dark = theme === 'dark';
  return {
    grid: dark ? '#262b38' : '#e5e7ef',
    axis: dark ? '#94a3b8' : '#64748b',
    text: dark ? '#f8fafc' : '#0f172a',
    actual: dark ? '#e2e8f0' : '#1e293b',
    primary: '#6366f1',
    band: '#6366f1',
    success: dark ? '#22c55e' : '#16a34a',
    danger: dark ? '#ef4444' : '#dc2626',
    warning: dark ? '#f59e0b' : '#ca7008',
    info: dark ? '#38bdf8' : '#0284c7',
    sale: dark ? 'rgba(34,197,94,0.10)' : 'rgba(22,163,74,0.10)',
    tooltipBg: dark ? '#191d27' : '#ffffff',
    tooltipBorder: dark ? '#2a303f' : '#e0e4ec',
    series: dark
      ? ['#a5b4fc', '#f9a8d4', '#fcd34d', '#67e8f9', '#fdba74', '#86efac']
      : ['#4f46e5', '#db2777', '#b45309', '#0891b2', '#c2410c', '#15803d'],
  };
}
