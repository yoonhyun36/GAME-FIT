'use client';

import { CheckCircle2, FlaskConical, Info, Sparkles } from 'lucide-react';
import { useDataMode } from '@/components/providers/ModeProvider';
import { cn } from '@/lib/cn';

/**
 * 데이터 출처 표시 (모드에 따라 자동 전환)
 * - demo: 이 영역의 데이터 (데모 모드 = 가상 데이터 / 실데이터 모드 = 수집된 실제 데이터)
 * - sim: 예측값 (데모 = 가상 데이터 시뮬레이션 / 실데이터 = 실데이터 기반 규칙 예측, 성능 검증 전)
 * - public: 메타데이터 (데모 = 공개 정보 참고 / 실데이터 = Steam 스토어 정보)
 * label 은 데모 모드에서, liveLabel 은 실데이터 모드에서 기본 문구 대신 쓴다.
 */
export function DataTag({ kind, className, label, liveLabel }: { kind: 'demo' | 'sim' | 'public'; className?: string; label?: string; liveLabel?: string }) {
  const { mode } = useDataMode();
  const live = mode === 'live';
  const map = {
    demo: live
      ? { text: '실데이터', icon: CheckCircle2, cls: 'border-success/40 text-success bg-success-soft/60', title: '판매처에서 수집한 실제 데이터입니다 (출처·수집 시각 표시)' }
      : { text: '데모 데이터', icon: FlaskConical, cls: 'border-warning/40 text-warning bg-warning-soft/60', title: '실제 가격이 아닌 가상 데모 데이터입니다' },
    sim: live
      ? { text: '규칙 기반 예측 · 검증 전', icon: Sparkles, cls: 'border-primary/40 text-primary bg-primary-soft/70', title: '실제 가격 이력으로 계산한 규칙 기반 예측이며, 실데이터 성능 검증이 끝나지 않았습니다' }
      : { text: '예측 시뮬레이션', icon: Sparkles, cls: 'border-primary/40 text-primary bg-primary-soft/70', title: '가상 데이터로 계산한 규칙 기반 예측이며 실제 성능이 검증되지 않았습니다' },
    public: live
      ? { text: 'Steam 스토어 정보', icon: Info, cls: 'border-border text-muted bg-elevated', title: 'Steam 한국 스토어에서 수집한 메타데이터입니다' }
      : { text: '공개 정보 참고', icon: Info, cls: 'border-border text-muted bg-elevated', title: '공개 정보를 참고한 메타데이터이며 정확성 검증이 필요합니다' },
  }[kind];
  const Icon = map.icon;
  return (
    <span title={map.title} className={cn('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium leading-4', map.cls, className)}>
      <Icon size={11} aria-hidden />
      {(live ? liveLabel : label) ?? map.text}
    </span>
  );
}

/** 데모 모드에서만 보여줄 내용 */
export function DemoOnly({ children }: { children: React.ReactNode }) {
  return useDataMode().mode === 'demo' ? <>{children}</> : null;
}

/** 실데이터 모드에서만 보여줄 내용 */
export function LiveOnly({ children }: { children: React.ReactNode }) {
  return useDataMode().mode === 'live' ? <>{children}</> : null;
}
