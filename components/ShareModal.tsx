'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import type { BirthFormState } from './BirthForm';
import type { BaziChart } from '@/lib/bazi/types';
import type { ZiweiChart } from '@/lib/ziwei/types';
import { buildChartShareLink, copyChartShareLink, formatBirthFormTime } from '@/lib/ziwei/share';
import ShareCardCanvas, { BaziShareCardCanvas, captureShareCard, downloadDataURL, type ShareBirth } from './ShareCardCanvas';
import '@/app/share.css';

export type ShareModalProps = {
  open: boolean;
  onClose: () => void;
  shareUrl: string;
} & (
  | { mode?: 'ziwei'; chart: ZiweiChart | null; birth: ShareBirth; highlight?: string }
  | { mode: 'bazi'; chart: BaziChart | null; form: BirthFormState }
);

export default function ShareModal(props: ShareModalProps) {
  // Name consent and the manual copy field belong to one opening of one chart.
  return props.open ? <ShareDialog key={props.shareUrl} {...props} /> : null;
}

function ShareDialog(props: ShareModalProps) {
  const { onClose, shareUrl } = props;
  const [includeName, setIncludeName] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'pending' | 'copied' | 'manual'>('idle');
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const manualRef = useRef<HTMLTextAreaElement>(null);
  const link = typeof window === 'undefined' ? null : buildChartShareLink(shareUrl, window.location.origin, includeName);
  const busy = downloading || copyState === 'pending';
  const birth: ShareBirth = props.mode === 'bazi' ? {
    year: props.form.year, month: props.form.month, day: props.form.day,
    hour: props.form.clockHour, minute: props.form.clockMinute, unknownTime: props.form.unknownTime,
    timeLabel: formatBirthFormTime(props.form), gender: props.form.gender, city: props.form.city,
  } : props.birth;

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const frame = requestAnimationFrame(() => closeButtonRef.current?.focus());
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? []);
      if (focusable.length === 0) {
        event.preventDefault();
        dialogRef.current?.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    const fit = () => preview.style.setProperty('--share-scale', String(preview.clientWidth / 680));
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(fit);
    observer.observe(preview);
    return () => observer.disconnect();
  }, [props.chart]);

  useEffect(() => {
    if (copyState === 'manual') {
      manualRef.current?.focus();
      manualRef.current?.select();
    } else if (copyState === 'copied') {
      const timer = window.setTimeout(() => setCopyState('idle'), 2000);
      return () => window.clearTimeout(timer);
    }
  }, [copyState, includeName]);

  const copyLink = async () => {
    if (!link || busy) return;
    setCopyState('pending');
    setCopyState(await copyChartShareLink(link.url) ? 'copied' : 'manual');
  };

  const downloadImage = async () => {
    const card = previewRef.current?.querySelector<HTMLElement>('[data-share-card]');
    if (!card || busy) return;
    setDownloading(true);
    setDownloadError('');
    try {
      const dataURL = await captureShareCard(card);
      if (!card.isConnected) return;
      if (!dataURL) {
        setDownloadError('分享图暂时没有生成，请稍后重试。');
        return;
      }
      downloadDataURL(dataURL, props.mode === 'bazi' ? '八字命盘.png' : '紫微命盘.png');
    } catch {
      setDownloadError('分享图暂时没有生成，请稍后重试。');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="share-overlay" onClick={onClose}
    >
      <div
        ref={dialogRef} tabIndex={-1} className="share-dialog" role="dialog" aria-modal="true"
        aria-labelledby="share-modal-title" aria-describedby="share-privacy"
        onClick={event => event.stopPropagation()}
      >
        <div className="share-heading">
          <h2 id="share-modal-title">{props.mode === 'bazi' ? '分享八字命盘' : '分享紫微命盘'}</h2>
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="关闭分享窗口" title="关闭">
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p id="share-privacy">
          {link?.isReference
            ? '链接保留公开命例的编号、版本和观察范围，可识别对应人物。分享图含生辰信息。'
            : '即使不带姓名，链接仍含生辰、性别及已填写的出生地、经度等信息，分享图也会显示生辰。请只发给信任的人。'}
        </p>
        {link?.hasName && (
          <label className="share-name">
            <input
              type="checkbox" checked={includeName} disabled={busy}
              onChange={event => {
                setIncludeName(event.target.checked);
                if (copyState !== 'manual') setCopyState('idle');
              }}
            />
            本次分享包含姓名{props.chart ? '（链接和图片）' : ''}
          </label>
        )}
        {props.chart && (
          <div className="share-preview" ref={previewRef}>
            {props.mode === 'bazi'
              ? <BaziShareCardCanvas chart={props.chart} birth={birth} name={link?.name} />
              : <ShareCardCanvas chart={props.chart} birth={birth} name={link?.name}
                  highlight={!includeName && (link?.hasName || props.chart.birthInfo.name) ? undefined : props.highlight} />}
          </div>
        )}
        <div className="share-actions">
          {props.chart && (
            <button type="button" onClick={downloadImage} disabled={busy}>
              <Download size={17} aria-hidden="true" />{downloading ? '正在生成' : '下载分享图'}
            </button>
          )}
          <button type="button" onClick={copyLink} disabled={!link || busy} aria-live="polite">
            {copyState === 'copied' ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}
            {copyState === 'copied' ? '链接已复制' : copyState === 'pending' ? '正在复制' : '复制命盘链接'}
          </button>
        </div>
        {link && copyState === 'manual' && (
          <label className="share-manual">
            <span role="status">未能自动复制，请手动复制下方链接。</span>
            <textarea
              ref={manualRef} readOnly rows={3} value={link.url} aria-label="命盘分享链接"
              onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()}
            />
          </label>
        )}
        {!link && <p role="alert">未能生成分享链接，请重新打开命盘后再试。</p>}
        {downloadError && <p role="alert">{downloadError}</p>}
      </div>
    </div>
  );
}
