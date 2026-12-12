'use client';

/**
 * 命盘分享卡 — 真正的 12 宫命盘缩略图
 *
 * 设计：左侧 12 宫缩略命盘 + 右侧关键信息
 * 浏览器原生中文字体，不依赖 SSR
 */

import type { ReactNode } from 'react';
import type { BaziChart } from '@/lib/bazi/types';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { ZIWEI_BRANCH_LAYOUT } from '@/lib/ziwei/constants';

const BRANCH_NAMES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

export interface ShareBirth {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
  unknownTime?: boolean;
  timeLabel?: string;
  gender: 'male' | 'female';
  city?: string;
}

interface ShareCardProps {
  birth: ShareBirth;
  name?: string;
}

function ShareCardFrame({ birth, name, bazi, children }: ShareCardProps & { bazi?: boolean; children: ReactNode }) {
  // 卡片尺寸：680x420（适合微信缩略 + 朋友圈）
  return (
    <div data-share-card="" style={{
      width: '680px',
      height: '420px',
      background: 'linear-gradient(135deg, #eef5f6 0%, #dfeaec 60%, #cfdde0 100%)',
      padding: '20px 28px',
      fontFamily: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Microsoft JhengHei", sans-serif',
      position: 'relative',
      boxSizing: 'border-box',
      borderRadius: '8px',
      overflow: 'hidden',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {/* 顶部 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px', position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '34px', height: '34px', borderRadius: '8px',
            background: 'linear-gradient(135deg, #2f7188 0%, #174d63 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'white', fontSize: '15px', fontWeight: 700,
          }}>{bazi ? '八' : '紫'}</div>
          <div>
            <div style={{ fontSize: '15px', color: '#102027', fontWeight: 600, letterSpacing: 0, lineHeight: 1.2 }}>{bazi ? '四柱八字' : '紫微命盘'}</div>
            <div style={{ fontSize: '9px', color: '#6e8389', letterSpacing: 0, marginTop: '2px' }}>玄枢 · {bazi ? 'BA ZI' : 'ZI WEI'}</div>
          </div>
        </div>
        <div style={{ maxWidth: '460px', textAlign: 'right', whiteSpace: 'nowrap' }}>
          <div style={{ fontSize: '13px', color: '#405760', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {birth.year}年{birth.month}月{birth.day}日 · {birth.unknownTime ? (bazi ? '时辰不详' : '时辰不详 · 暂排') : birth.timeLabel ?? `${birth.hour.padStart(2,'0')}:${birth.minute.padStart(2,'0')}`}
            <span style={{ margin: '0 4px', color: '#2f7188' }}>·</span>
            {birth.gender === 'male' ? '男命' : '女命'}
            {birth.city && <><span style={{ margin: '0 4px', color: '#2f7188' }}>·</span>{birth.city}</>}
          </div>
          <div style={{ fontSize: '12px', color: '#2f7188', marginTop: '2px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {name || '玄枢命理工作台'}
          </div>
        </div>
      </div>
      {children}
    </div>
  );
}

export function BaziShareCardCanvas({ chart, birth, name }: ShareCardProps & { chart: BaziChart }) {
  const luck = chart.luck;
  const two = (value: number) => String(value).padStart(2, '0');
  const uncertain = chart.pillars.some(pillar => pillar.isApproximate) || birth.unknownTime;
  return (
    <ShareCardFrame birth={birth} name={name} bazi>
      <div className="share-pillars">
        {chart.pillars.map(pillar => {
          const pending = pillar.isApproximate || (pillar.key === 'time' && birth.unknownTime);
          return (
            <div key={pillar.key} className="share-pillar">
              <span>{pillar.label}</span>
              {pending ? <strong className="share-pending">待确认</strong> : <>
                <strong>{pillar.stem}</strong>
                <strong>{pillar.branch}</strong>
                <span>{chart.pillars[2].isApproximate ? '十神待核' : pillar.key === 'day' ? '日主' : pillar.tenGodStem}</span>
              </>}
            </div>
          );
        })}
      </div>
      <div className="share-observation">
        <strong>观察时刻</strong>
        {luck.currentYear}年{luck.currentMonth}月{luck.currentDay}日 {two(luck.currentHour)}:{two(luck.currentMinute)}
      </div>
      <div className="share-timing">
        {uncertain ? '出生时间待核实，未确定的柱位不作定论。'
          : luck.auxiliaryPillars.map(item => <span key={item.key}>{item.label} <strong>{item.ganZhi}</strong></span>)}
      </div>
    </ShareCardFrame>
  );
}

export default function ShareCardCanvas({ chart, birth, name, highlight }: ShareCardProps & { chart: ZiweiChart; highlight?: string }) {
  const mingPalace = chart.palaces.find(p => p.branch === chart.mingGongBranch);
  const mingMajorStars = mingPalace?.stars.filter(s => s.type === 'major').map(s => s.name) ?? [];
  const mingStarStr = mingMajorStars.length > 0 ? mingMajorStars.join('·') : '空宫';
  const mingBranchName = BRANCH_NAMES[chart.mingGongBranch] || '';
  const shenBranchName = BRANCH_NAMES[chart.shenGongBranch] || '';
  const dx = chart.daXians?.[chart.currentDaXianIndex];

  const cells = ZIWEI_BRANCH_LAYOUT.map(slot => {
    const palace = chart.palaces.find(p => p.branch === slot.branch);
    const majors = palace?.stars.filter(s => s.type === 'major') ?? [];
    const isMing = palace?.branch === chart.mingGongBranch;
    const isShen = palace?.branch === chart.shenGongBranch;
    return { ...slot, palace, majors, isMing, isShen };
  });

  return (
    <ShareCardFrame birth={birth} name={name}>
      {/* 主体：左 12 宫格子 + 右关键信息 */}
      <div style={{ display: 'flex', gap: '16px', flex: 1, position: 'relative', zIndex: 1, minHeight: 0 }}>
        {/* 左：12 宫缩略命盘 */}
        <div style={{
          width: '300px',
          height: '288px',
          background: 'rgba(255,255,255,0.5)',
          border: '1px solid rgba(47,113,136,0.3)',
          borderRadius: '8px',
          padding: '6px',
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gridTemplateRows: 'repeat(4, 1fr)',
          gap: '3px',
          position: 'relative',
        }}>
          {cells.map((cell, i) => {
            return (
              <div key={i} style={{
                gridRow: cell.row + 1,
                gridColumn: cell.col + 1,
                background: cell.isMing ? 'rgba(47,113,136,0.16)' : 'rgba(255,255,255,0.55)',
                border: cell.isMing
                  ? '1.5px solid #2f7188'
                  : '0.5px solid rgba(47,113,136,0.2)',
                borderRadius: '4px',
                padding: '4px 5px',
                display: 'flex',
                flexDirection: 'column',
                position: 'relative',
                overflow: 'hidden',
              }}>
                {/* 宫名 + 地支 */}
                <div style={{
                  fontSize: '8px',
                  color: cell.isMing ? '#174d63' : '#6e8389',
                  letterSpacing: '0.05em',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}>
                  <span style={{ fontWeight: cell.isMing ? 700 : 400 }}>
                    {cell.palace?.name || ''}
                    {cell.isShen ? '·身' : ''}
                  </span>
                  <span style={{ fontSize: '7px', opacity: 0.7 }}>{BRANCH_NAMES[cell.branch]}</span>
                </div>
                {/* 主星 */}
                <div style={{
                  marginTop: '2px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1px',
                  flex: 1,
                  justifyContent: 'center',
                }}>
                  {cell.majors.length > 0 ? cell.majors.slice(0, 2).map((s, j) => (
                    <div key={j} style={{
                      fontSize: '11px',
                      fontWeight: 600,
                      color: cell.isMing ? '#174d63' : '#102027',
                      letterSpacing: '0.02em',
                      lineHeight: 1.1,
                    }}>
                      {s.name}{s.siHua ? <span style={{ fontSize: '8px', color: '#8f3f50', marginLeft: '1px' }}>{s.siHua}</span> : ''}
                    </div>
                  )) : (
                    <div style={{ fontSize: '9px', color: '#6e8389', fontStyle: 'italic' }}>空宫</div>
                  )}
                </div>
              </div>
            );
          })}

          {/* 中央说明区（占据 4 个格子）*/}
          <div style={{
            gridRow: '2 / 4',
            gridColumn: '2 / 4',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(47,113,136,0.06)',
            border: '0.5px dashed rgba(47,113,136,0.3)',
            borderRadius: '4px',
          }}>
            <div style={{ fontSize: '8px', color: '#6e8389', letterSpacing: 0, marginBottom: '4px' }}>ZI WEI</div>
            <div style={{ fontSize: '14px', color: '#102027', fontWeight: 600, letterSpacing: 0 }}>紫微斗数</div>
            <div style={{ fontSize: '10px', color: '#405760', marginTop: '6px' }}>命宫 · {mingBranchName}</div>
            <div style={{ fontSize: '10px', color: '#405760' }}>身宫 · {shenBranchName}</div>
            <div style={{ fontSize: '10px', color: '#405760', marginTop: '4px', fontWeight: 600 }}>{chart.wuxingJuName}</div>
          </div>
        </div>

        {/* 右：关键信息 */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          {/* 命宫主星 */}
          <div>
            <div style={{ fontSize: '10px', color: '#6e8389', letterSpacing: 0, marginBottom: '2px' }}>命宫 · {mingBranchName}</div>
            <div style={{
              fontSize: '52px',
              fontWeight: 800,
              color: '#174d63',
              letterSpacing: '0.03em',
              lineHeight: 1,
              marginBottom: '12px',
            }}>{mingStarStr}</div>

            {/* 高亮 */}
            {highlight && (
              <div style={{
                fontSize: '12px',
                color: '#405760',
                fontWeight: 500,
                padding: '8px 10px',
                background: 'rgba(255,255,255,0.5)',
                borderLeft: '3px solid #2f7188',
                borderRadius: '4px',
                letterSpacing: '0.04em',
                marginBottom: '12px',
              }}>{highlight}</div>
            )}
          </div>

          {/* 当前大限 + slogan */}
          <div>
            {dx && (
              <div style={{
                fontSize: '11px',
                color: '#102027',
                marginBottom: '10px',
                letterSpacing: '0.05em',
              }}>
                <span style={{ color: '#6e8389' }}>当前大限 </span>
                <span style={{ fontWeight: 600 }}>{dx.startAge}–{dx.endAge} 岁 · {dx.palaceName}</span>
              </div>
            )}
            <div style={{
              padding: '10px 12px',
              background: 'linear-gradient(135deg, rgba(47,113,136,0.14) 0%, rgba(63,116,111,0.07) 100%)',
              border: '1px solid rgba(47,113,136,0.3)',
              borderRadius: '6px',
            }}>
              <div style={{ fontSize: '11px', color: '#102027', fontWeight: 600, letterSpacing: 0, lineHeight: 1.4 }}>
                紫微为门 · 天地人为路
              </div>
              <div style={{ fontSize: '10px', color: '#174d63', fontWeight: 600, letterSpacing: 0, lineHeight: 1.4, marginTop: '2px' }}>
                盘面有据 · 解读有边界
              </div>
              <div style={{ fontSize: '8px', color: '#6e8389', letterSpacing: 0, marginTop: '4px' }}>
                玄枢命理工作台
              </div>
            </div>
          </div>
        </div>
      </div>
    </ShareCardFrame>
  );
}

/** 截图工具：把上面的 div 转成 PNG dataURL */
export async function captureShareCard(node: HTMLElement): Promise<string | null> {
  try {
    const html2canvas = (await import('html2canvas')).default;
    if (!node.isConnected) return null;
    const canvas = await html2canvas(node, {
      scale: 2,
      // Export the full-size card, not the scaled mobile preview.
      onclone: (_, card) => { card.style.transform = 'none'; },
      backgroundColor: null,
      logging: false,
    });
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function downloadDataURL(dataURL: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataURL;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
