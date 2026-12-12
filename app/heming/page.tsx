'use client';

import { useRef, useState } from 'react';
import WorkspaceHeader from '@/components/WorkspaceHeader';
import BirthForm, { type BirthFormState } from '@/components/BirthForm';
import ReadingPanel, { type ReadingTopic } from '@/components/ReadingPanel';
import { formatBirthFormTime, formToBirthInfo } from '@/lib/ziwei/share';
import { isCompleteBirthForm, firstIncompletePartner } from '@/lib/shared/birth-form-validation';
import { useHistory } from '@/lib/ziwei/history';

const TOPICS: ReadingTopic[] = [
  { label: '相处', prompt: '两人各自更习惯怎样表达需求？遇到分歧时，可以用怎样一句话开始沟通？' },
  { label: '恋爱', prompt: '作为亲密伴侣，我们在期待和表达上有什么差异？给一个双方都能尝试的小练习。' },
  { label: '家人', prompt: '作为家人，相互关心时，怎样兼顾各自的空间和边界？' },
  { label: '合作', prompt: '如果共同做一个项目，我们可以怎样讨论分工、节奏和责任边界？' },
];

export default function HemingPage() {
  const [formA, setFormA] = useState<BirthFormState | null>(null);
  const [formB, setFormB] = useState<BirthFormState | null>(null);
  const [initialFormA, setInitialFormA] = useState<BirthFormState>();
  const [initialFormB, setInitialFormB] = useState<BirthFormState>();
  const [formKeyA, setFormKeyA] = useState(0);
  const [formKeyB, setFormKeyB] = useState(0);
  const { history, save: saveHistory } = useHistory();
  const [formError, setFormError] = useState('');
  const [activePerson, setActivePerson] = useState<'a' | 'b'>('a');
  const [validationSignalA, setValidationSignalA] = useState(0);
  const [validationSignalB, setValidationSignalB] = useState(0);
  const analysisRef = useRef<HTMLDivElement>(null);
  const readyA = isCompleteBirthForm(formA);
  const readyB = isCompleteBirthForm(formB);

  function validate() {
    const missing = firstIncompletePartner(formA, formB);
    if (missing) {
      const left = missing === 'a';
      setFormError('请先补全' + (left ? '甲方' : '乙方') + '的出生日期与时间。');
      setActivePerson(missing);
      (left ? setValidationSignalA : setValidationSignalB)(value => value + 1);
      return false;
    }
    if (!formA || !formB) return false;
    saveHistory(formA);
    saveHistory(formB);
    return true;
  }

  const loadRecentForm = (person: 'a' | 'b', form: BirthFormState) => {
    if (person === 'a') {
      setInitialFormA(form);
      setFormA(form);
      setFormKeyA(value => value + 1);
    } else {
      setInitialFormB(form);
      setFormB(form);
      setFormKeyB(value => value + 1);
    }
    setFormError('');
  };

  const recentFormPicker = (person: 'a' | 'b') => history.length > 0 && (
    <div className="heming-recent-forms" aria-label={`${person === 'a' ? '甲方' : '乙方'}最近生辰`}>
      <span>从最近命盘填入</span>
      <div>
        {history.slice(0, 4).map(entry => (
          <button
            key={`${person}-${entry.id}`}
            type="button"
            onClick={() => loadRecentForm(person, entry.form)}
            title={entry.label}
          >
            <span>{entry.form.name.trim() && entry.form.name.trim() + ' · '}{entry.form.year}.{entry.form.month}.{entry.form.day}</span>
            <small>{entry.form.gender === 'male' ? '男' : '女'} · {formatBirthFormTime(entry.form)}
              {(entry.form.city || entry.form.province) && ' · ' + (entry.form.city || entry.form.province)}
            </small>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <main className="mystic-page heming-page">
      <WorkspaceHeader />
      <div className="heming-body">
        <div className="workspace-page-heading">
          <h1>紫微合盘</h1>
          <p>两张命盘，各自的表达与相处方式</p>
        </div>
        <div className="heming-person-switch" role="group" aria-label="选择录入对象">
          <button type="button" aria-pressed={activePerson === 'a'} data-active={activePerson === 'a'} data-complete={readyA} onClick={() => setActivePerson('a')}>甲方资料{readyA ? ' · 已完成' : ''}</button>
          <button type="button" aria-pressed={activePerson === 'b'} data-active={activePerson === 'b'} data-complete={readyB} onClick={() => setActivePerson('b')}>乙方资料{readyB ? ' · 已完成' : ''}</button>
        </div>
        <div className="heming-grid">
          {/* 甲方 */}
          <section className="heming-person" data-mobile-active={activePerson === 'a'}>
            <span className="heming-person-name">甲方资料</span>
              {recentFormPicker('a')}
              <BirthForm
                key={`a-${formKeyA}`}
                hideSubmit
                initialData={initialFormA ?? undefined}
                onSubmit={() => {}}
                onFormSave={form => { setFormA(form); setFormError(''); }}
                validationSignal={validationSignalA}
              />
              <button type="button" className="heming-mobile-next" onClick={() => {
                if (!readyA) { setValidationSignalA(value => value + 1); return; }
                setActivePerson('b');
                requestAnimationFrame(() => document.querySelector('.heming-person-switch')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
              }}>
                下一步：填写乙方
              </button>
          </section>

          {/* 乙方 */}
          <section className="heming-person" data-mobile-active={activePerson === 'b'}>
            <span className="heming-person-name">乙方资料</span>
              {recentFormPicker('b')}
              <BirthForm
                key={`b-${formKeyB}`}
                hideSubmit
                initialData={initialFormB ?? undefined}
                onSubmit={() => {}}
                onFormSave={form => { setFormB(form); setFormError(''); }}
                validationSignal={validationSignalB}
              />
              <div className="heming-mobile-next-row">
                <button type="button" onClick={() => setActivePerson('a')}>返回甲方</button>
                <button type="button" onClick={() => {
                  if (!readyB || !readyA) { validate(); return; }
                  analysisRef.current?.scrollIntoView({ block: 'start' });
                }}>
                  选择合盘主题
                </button>
              </div>
          </section>
        </div>

        <div className="heming-analysis" ref={analysisRef}>
          {formError && <p role="alert" className="reading-warning">{formError}</p>}
          <ReadingPanel
            sessionKey={JSON.stringify([formA, formB])}
            incompleteForm={!readyA || !readyB}
            name="合盘" endpoint="/api/heming" scope="甲乙双方 · 本命盘" scopeKey="pair"
            topics={TOPICS}
            payload={{
              birthInfoA: readyA && formA ? formToBirthInfo(formA) : null,
              birthInfoB: readyB && formB ? formToBirthInfo(formB) : null,
            }}
            warning={formA?.unknownTime || formB?.unknownTime ? '有一方时辰不详，宫位仅作暂排参考。' : undefined}
            onBeforeSend={validate}
            facts={<div className="reading-facts">
              <strong>{readyA && readyB
                ? (formA?.name || '甲方') + ' 与 ' + (formB?.name || '乙方')
                : '甲方' + (readyA ? '已填写' : '待填写') + ' · 乙方' + (readyB ? '已填写' : '待填写')}</strong>
              <p>对照双方的宫位与星曜，讨论沟通与分工，不给关系打分。</p>
            </div>}
          />
        </div>
      </div>
    </main>
  );
}
