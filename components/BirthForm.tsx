'use client';
import { useState, useMemo, useEffect, useId, useRef } from 'react';
import { ArrowRight, LoaderCircle } from 'lucide-react';
import { changeBirthCalendar, selectBirthBranch, withBirthLocation } from '@/lib/shared/birth-time-input';
import type { BirthInfo } from '@/lib/ziwei/types';
import { SHICHEN } from '@/lib/ziwei/constants';
import { PROVINCES } from '@/lib/ziwei/cities';
import { calcLongitudeAdjustedClock, calcTrueSolarBranch, formToBirthInfo } from '@/lib/ziwei/share';
import { MAX_BIRTH_YEAR, MIN_BIRTH_YEAR } from '@/lib/shared/date-limits';
import { isBirthFormInteger, isValidBirthClock, isValidBirthDate } from '@/lib/shared/birth-form-validation';

export interface BirthFormState {
  name: string;
  year: string;
  month: string;
  day: string;
  clockHour: string;
  clockMinute: string;
  timePrecision?: 'clock' | 'shichen';
  unknownTime: boolean;
  province: string;
  city: string;
  longitude: number;
  gender: 'male' | 'female';
}

interface BirthFormProps {
  onSubmit: (info: BirthInfo, form: BirthFormState) => void;
  loading?: boolean;
  initialData?: Partial<BirthFormState>;
  onFormSave?: (data: BirthFormState) => void;
  /** 隐藏内部「立即起盘」按钮（合盘等场景由父级统一触发） */
  hideSubmit?: boolean;
  submitLabel?: string;
  loadingLabel?: string;
  /** 父级统一提交时递增，触发行内校验并聚焦首个缺失字段。 */
  validationSignal?: number;
  /** 表单中展示的民用时间口径。普通起盘为北京时间，国外参考命例为出生地时间。 */
  timeBasisLabel?: string;
  /** 民用时区对应的标准经线，用于地方平太阳时校正。 */
  standardMeridian?: number;
}

const TIME_MODES = [['clock', '精确时间'], ['shichen', '只知时辰'], ['unknown', '时辰不详']] as const;

export default function BirthForm({
  onSubmit,
  loading,
  initialData,
  onFormSave,
  hideSubmit,
  submitLabel = '生成命盘',
  loadingLabel = '紫微起盘中…',
  validationSignal = 0,
  timeBasisLabel = '北京时间',
  standardMeridian = 120,
}: BirthFormProps) {
  const formId = useId();

  const [form, setForm] = useState<BirthFormState>({
    name: initialData?.name ?? '',
    year: initialData?.year ?? '',
    month: initialData?.month ?? '',
    day: initialData?.day ?? '',
    clockHour: initialData?.clockHour ?? '',
    clockMinute: initialData?.clockMinute ?? '',
    timePrecision: initialData?.timePrecision ?? 'clock',
    unknownTime: initialData?.unknownTime ?? false,
    province: initialData?.province ?? '',
    city: initialData?.city ?? '',
    longitude: initialData?.longitude ?? 120,
    gender: initialData?.gender ?? 'male',
  });

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const timeInputMode = form.unknownTime ? 'unknown' : form.timePrecision ?? 'clock';
  const clock = useRef(form.timePrecision === 'shichen' ? { clockHour: '', clockMinute: '' }
    : { clockHour: form.clockHour, clockMinute: form.clockMinute });
  const selectedBranch = useRef(form.timePrecision === 'shichen' && isValidBirthClock(form.clockHour, form.clockMinute)
    ? calcTrueSolarBranch(Number(form.clockHour), Number(form.clockMinute), form.longitude, standardMeridian) : null);

  // 表单状态变化时实时同步给父级（合盘等场景下父级靠这个收集双方数据）
  useEffect(() => {
    onFormSave?.({ ...form });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form]);

  const cityList = useMemo(() => {
    const prov = PROVINCES.find(p => p.name === form.province);
    return prov ? prov.cities : [];
  }, [form.province]);

  const clockTimeFilled = form.clockHour !== '' && form.clockMinute !== '';
  const hasClockTime = isValidBirthClock(form.clockHour, form.clockMinute);

  const branch = useMemo(() => {
    if (form.unknownTime || !hasClockTime) return null;
    return calcTrueSolarBranch(
      parseInt(form.clockHour, 10),
      parseInt(form.clockMinute, 10),
      form.longitude,
      standardMeridian,
    );
  }, [form.clockHour, form.clockMinute, form.longitude, form.unknownTime, hasClockTime, standardMeridian]);

  const offsetMin = Math.round((form.longitude - standardMeridian) * 4);
  const adjustedClock = useMemo(() => {
    if (!hasClockTime || form.unknownTime) return null;
    return calcLongitudeAdjustedClock(
      parseInt(form.clockHour, 10),
      parseInt(form.clockMinute, 10),
      form.longitude,
      standardMeridian,
    );
  }, [form.clockHour, form.clockMinute, form.longitude, form.unknownTime, hasClockTime, standardMeridian]);

  // ─── 校验逻辑 ───────────────────────────────────────────
  const y = Number(form.year);
  const m = Number(form.month);
  const hasValidYear = isBirthFormInteger(form.year, MIN_BIRTH_YEAR, MAX_BIRTH_YEAR);
  const hasValidMonth = isBirthFormInteger(form.month, 1, 12);
  const dayCount = hasValidMonth ? new Date(Date.UTC(hasValidYear ? y : 2000, m, 0)).getUTCDate() : 31;

  const errors = {
    year: !form.year ? '请填写出生年份'
      : !hasValidYear ? `请填写 ${MIN_BIRTH_YEAR}–${MAX_BIRTH_YEAR} 之间的整数年份`
      : '',
    month: !form.month ? '请选择月份' : !hasValidMonth ? '月份须为 1–12 的整数' : '',
    day: !form.day ? '请选择日期'
      : hasValidYear && hasValidMonth && !isValidBirthDate(form.year, form.month, form.day) ? '请填写有效的公历日期'
      : '',
    time: form.unknownTime || hasClockTime ? ''
      : clockTimeFilled ? '小时须为 0–23，分钟须为 0–59'
      : '请补全时、分，或者选择其他时间方式',
  };
  const hasError = Object.values(errors).some(Boolean);

  const validate = () => {
    setSubmitAttempted(true);
    if (!hasError) return true;
    const field = errors.year ? 'year' : errors.month ? 'month' : errors.day ? 'day' : 'time-panel';
    requestAnimationFrame(() => {
      const target = document.getElementById(formId + '-' + field);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'center' });
    });
    return false;
  };

  useEffect(() => {
    if (validationSignal > 0) validate();
    // A validation request is a one-off command, not a change listener.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [validationSignal]);

  const changeMode = (mode: typeof TIME_MODES[number][0]) => {
    if (mode === timeInputMode) return;
    if (timeInputMode === 'clock') clock.current = { clockHour: form.clockHour, clockMinute: form.clockMinute };
    setTouched(current => ({ ...current, time: false }));
    if (mode === 'unknown') setForm({ ...form, unknownTime: true });
    else if (mode === 'clock') setForm({ ...form, ...clock.current, unknownTime: false, timePrecision: 'clock' });
    else {
      const index = selectedBranch.current ?? branch;
      if (index !== null) selectedBranch.current = index;
      setForm(index !== null ? selectBirthBranch(form, index, standardMeridian)
        : { ...form, clockHour: '', clockMinute: '', unknownTime: false, timePrecision: 'shichen' });
    }
  };

  const error = (field: keyof typeof errors) => Boolean((touched[field] || submitAttempted) && errors[field]);
  const fieldProps = (field: keyof typeof errors) => ({
    'aria-invalid': error(field),
    'aria-describedby': error(field) ? formId + '-' + field + '-error' : undefined,
    onBlur: () => setTouched(current => ({ ...current, [field]: true })),
  });
  const fieldError = (field: keyof typeof errors) => error(field) &&
    <p key={field} role="alert" id={formId + '-' + field + '-error'} className="birth-error">{errors[field]}</p>;

  const dayOffset = adjustedClock?.dayOffset;
  const corrected = adjustedClock && [adjustedClock.clockHour, adjustedClock.clockMinute]
    .map(value => String(value).padStart(2, '0')).join(':');

  return (
    <form noValidate className="birth-form birth-editor" aria-label="生辰资料" autoComplete="off"
      onSubmit={event => {
        event.preventDefault();
        if (!loading && validate() && !hideSubmit) onSubmit(formToBirthInfo(form), form);
      }}>
      <div className="birth-person">
        <label>
          <span className="birth-label">称呼<small>选填</small></span>
          <input type="text" placeholder="姓名或昵称" maxLength={30} value={form.name}
            onChange={event => setForm({ ...form, name: event.target.value })} />
        </label>
        <div>
          <span className="birth-label" id={formId + '-gender'}>性别</span>
          <div className="birth-sex" role="radiogroup" aria-labelledby={formId + '-gender'}>
            {(['male', 'female'] as const).map(g => (
              <label key={g}>
                <input type="radio" name={formId + '-gender'} value={g} checked={form.gender === g}
                  onChange={() => setForm({ ...form, gender: g })} />
                {g === 'male' ? '男' : '女'}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div role="group" aria-labelledby={formId + '-date'}>
        <span className="birth-label" id={formId + '-date'}>出生日期<small>公历</small></span>
        <div className="birth-calendar">
          <input id={formId + '-year'} type="number" inputMode="numeric" min={MIN_BIRTH_YEAR} max={MAX_BIRTH_YEAR}
            placeholder="年份" aria-label="出生年份" value={form.year} {...fieldProps('year')}
            onChange={event => setForm(changeBirthCalendar(form, 'year', event.target.value))} />
          <select id={formId + '-month'} aria-label="出生月份" value={form.month} {...fieldProps('month')}
            onChange={event => setForm(changeBirthCalendar(form, 'month', event.target.value))}>
            <option value="">月份</option>
            {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1} 月</option>)}
          </select>
          <select id={formId + '-day'} aria-label="出生日期" value={form.day} {...fieldProps('day')}
            onChange={event => setForm({ ...form, day: event.target.value })}>
            <option value="">日期</option>
            {Array.from({ length: dayCount }, (_, i) => <option key={i} value={i + 1}>{i + 1} 日</option>)}
          </select>
        </div>
        {(['year', 'month', 'day'] as const).map(fieldError)}
      </div>
      <div role="group" aria-labelledby={formId + '-time'}>
        <span className="birth-label" id={formId + '-time'}>出生时间<small>{timeInputMode === 'clock' ? timeBasisLabel + ' · 24 小时制' : timeInputMode === 'shichen' ? '按当地时辰中点暂排' : '暂排'}</small></span>
        <div id={formId + '-time-panel'} className="birth-methods" role="group" aria-label="出生时间输入方式" tabIndex={-1}>
          {TIME_MODES.map(([mode, name]) => (
            <button key={mode} type="button" aria-pressed={timeInputMode === mode} onClick={() => changeMode(mode)}>{name}</button>
          ))}
        </div>
        {timeInputMode === 'clock' ? (
          <div className="birth-clock">
            <label>
              <input type="number" inputMode="numeric" min={0} max={23} step={1} placeholder="0–23"
                aria-label="出生小时" value={form.clockHour} {...fieldProps('time')}
                onChange={event => setForm({ ...form, clockHour: event.target.value })} />
              <span>时</span>
            </label>
            <span aria-hidden="true">:</span>
            <label>
              <input type="number" inputMode="numeric" min={0} max={59} step={1} placeholder="0–59"
                aria-label="出生分钟" value={form.clockMinute} {...fieldProps('time')}
                onChange={event => setForm({ ...form, clockMinute: event.target.value })} />
              <span>分</span>
            </label>
          </div>
        ) : timeInputMode === 'shichen' ? (
          <div role="group" aria-label="选择出生时辰" className="birth-branches">
            {SHICHEN.map(({ name, range }, index) => (
              <button key={name} type="button" aria-pressed={branch === index}
                onClick={() => {
                  selectedBranch.current = index;
                  setForm(selectBirthBranch(form, index, standardMeridian));
                }}>
                <b>{name}</b><small>{range.replaceAll(':00', '').replace('-', '–')}</small>
              </button>
            ))}
          </div>
        ) : <p className="birth-note">时辰未知，紫微宫位和八字时柱相关结论不确定。</p>}
        {fieldError('time')}
      </div>
      <div role="group" aria-labelledby={formId + '-place'}>
        <span className="birth-label" id={formId + '-place'}>出生地<small>选填{!form.city && !form.unknownTime ? ' · 未选城市按' + timeBasisLabel : ''}</small></span>
        <div className="birth-location">
          <select value={form.province} aria-label="出生省份或直辖市" onChange={event => {
            const province = event.target.value;
            const cities = PROVINCES.find(p => p.name === province)?.cities;
            const single = cities?.length === 1 ? cities[0] : null;
            setForm(withBirthLocation(form, { province, city: single?.name ?? '', longitude: single?.longitude ?? standardMeridian }, standardMeridian));
          }}>
            <option value="">省份 / 直辖市</option>
            {form.province && !PROVINCES.some(p => p.name === form.province) && <option>{form.province}</option>}
            {PROVINCES.map(p => <option key={p.name}>{p.name}</option>)}
          </select>
          <select value={form.city} aria-label="出生城市" disabled={!form.province}
            onChange={event => {
              const city = event.target.value;
              const longitude = cityList.find(c => c.name === city)?.longitude ?? standardMeridian;
              setForm(withBirthLocation(form, { province: form.province, city, longitude }, standardMeridian));
            }}>
            <option value="">{form.province ? '城市' : '先选省份'}</option>
            {form.city && !cityList.some(c => c.name === form.city) && <option>{form.city}</option>}
            {cityList.map(c => <option key={c.name}>{c.name}</option>)}
          </select>
        </div>
        {branch !== null && <p className="birth-note" role="status">
          {timeInputMode === 'clock' && form.city && <>地方平太阳时 {dayOffset ? dayOffset > 0 ? '次日 ' : '前日 ' : ''}{corrected}（{offsetMin > 0 ? '+' : ''}{offsetMin} 分钟） · </>}
          <strong>{SHICHEN[branch].name}</strong>
          {timeInputMode === 'shichen' ? ' · 仅知道时辰，不能确定精确时刻' : ' · ' + SHICHEN[branch].range}
        </p>}
      </div>
      {!hideSubmit && <button type="submit" className="birth-submit" disabled={loading}>
        {loading ? <><LoaderCircle size={17} className="animate-spin" />{loadingLabel}</> : <>{submitLabel}<ArrowRight size={17} /></>}
      </button>}
    </form>
  );
}
