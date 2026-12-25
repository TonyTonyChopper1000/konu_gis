'use client';
import { Check } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { CONSENT, enquirySchema, type Enquiry } from '@/lib/enquiry';
import { istNow } from '@/lib/scene/sun';
import { Panel, Segmented } from '../ui/bits';

const TIMES = [600, 690, 780, 900, 990, 1080], hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const shown = (d: string) => new Intl.DateTimeFormat('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(d));
export type EnquiryKind = Enquiry['kind'];
/** Enquiries and visit requests. A visit is a request: KONU confirms it, the page never says it is booked. */
export function EnquiryPanel({ open, onClose, subject, start, note }: { open: boolean; onClose: () => void; subject: { kind: Enquiry['subjectKind']; id: string; name: string }; start: 'enquiry' | 'visit'; note?: string }) {
  return <Panel open={open} onClose={onClose} title={start === 'visit' ? 'Ask for a visit' : 'Ask KONU'}><Form subject={subject} start={start} note={note} onDone={onClose} /></Panel>;
}
function Form({ subject, start, note, onDone }: { subject: { kind: Enquiry['subjectKind']; id: string; name: string }; start: 'enquiry' | 'visit'; note?: string; onDone: () => void }) {
  const id = useId(), [opened] = useState(() => Date.now()), form = useRef<HTMLFormElement>(null), [errors, setErrors] = useState<Record<string, string>>({}), [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [how, setHow] = useState<'visit' | 'video'>('visit'), [day, setDay] = useState<string | null>(null), [time, setTime] = useState<number | null>(null), visit = start === 'visit';
  const [days] = useState(() => { const t = Date.parse(`${istNow().day}T00:00:00Z`); return Array.from({ length: 10 }, (_, i) => new Date(t + (i + 1) * 86_400_000).toISOString().slice(0, 10)); });
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); const f = new FormData(form.current!), text = (k: string) => String(f.get(k) ?? '');
    const body = { subjectKind: subject.kind, subjectId: subject.id, kind: visit ? how : 'enquiry', name: text('name'), phone: text('phone'), email: text('email'), message: text('message'), slot: visit && day && time !== null ? `${day}T${hhmm(time)}:00+05:30` : undefined, consent: f.get('consent') === 'on', website: text('website'), openedMs: Date.now() - opened };
    const p = enquirySchema.safeParse(body), bad: Record<string, string> = p.success ? {} : Object.fromEntries(p.error.issues.map((i) => [String(i.path[0]), i.message])); if (visit && !body.slot) bad.slot = 'Pick a day and a time';
    setErrors(bad); if (Object.keys(bad).length) { setTimeout(() => (form.current?.querySelector('[aria-invalid=true]') as HTMLElement | null)?.focus(), 0); return; }
    setState('busy');
    try { const r = await fetch('/api/enquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const j = (await r.json()) as { error?: string; fields?: Record<string, string> }; if (r.ok) { setState('done'); return; } setErrors({ ...j.fields, form: j.error ?? 'It was not sent. Try again.' }); } catch { setErrors({ form: 'You seem to be offline. Nothing was sent.' }); }
    setState('idle');
  };
  if (state === 'done') return <div className="pop py-10 text-center"><span className="mx-auto grid size-14 place-items-center rounded-full bg-accent-soft text-accent"><Check size={28} aria-hidden /></span><h3 className="mt-4 text-2xl" role="status">{visit ? 'Visit requested' : 'Enquiry sent'}</h3><p className="mx-auto mt-2 max-w-[36ch]">{visit && day && time !== null ? `You asked for ${shown(day)} at ${hhmm(time)}. KONU will confirm the time with you.` : 'KONU will contact you about it.'}</p><button type="button" className="btn mt-6" onClick={onDone}>Close</button></div>;
  const field = (k: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement>) => <div><label htmlFor={`${id}${k}`} className="mb-1 block text-sm font-medium">{label}</label><input id={`${id}${k}`} name={k} className="field" aria-invalid={!!errors[k]} aria-describedby={errors[k] ? `${id}${k}e` : undefined} {...props} />{errors[k] ? <p id={`${id}${k}e`} className="mt-1 text-sm text-low">{errors[k]}</p> : null}</div>;
  return (
    <form ref={form} onSubmit={send} noValidate className="grid grid-cols-1 gap-4" data-testid="enquiry"><p>About <b>{subject.name}</b></p>
      {visit ? <><div><Segmented label="How to visit" value={how} onChange={setHow} options={[{ id: 'visit', label: 'In person' }, { id: 'video', label: 'By video' }]} /></div>
        <div className="min-w-0"><p className="mb-2 text-sm font-medium">Day</p><div className="scroll-x -mx-1 flex gap-2 px-1 py-1" role="group" aria-label="Day">{days.map((d) => <button key={d} type="button" className="chip flex-none" aria-pressed={day === d} onClick={() => setDay(d)}>{shown(d)}</button>)}</div></div>
        <div><p className="mb-2 text-sm font-medium">Time, India</p><div className="flex flex-wrap gap-2" role="group" aria-label="Time">{TIMES.map((t) => <button key={t} type="button" className="chip" aria-pressed={time === t} onClick={() => setTime(t)}>{hhmm(t)}</button>)}</div>{errors.slot ? <p className="mt-2 text-sm text-low">{errors.slot}</p> : null}</div></> : null}
      {field('name', 'Name', { autoComplete: 'name', maxLength: 80 })}{field('phone', 'Mobile number', { type: 'tel', autoComplete: 'tel', inputMode: 'tel' })}{field('email', 'Email (optional)', { type: 'email', autoComplete: 'email' })}
      <div><label htmlFor={`${id}m`} className="mb-1 block text-sm font-medium">Message (optional)</label><textarea id={`${id}m`} name="message" rows={3} maxLength={800} className="field" defaultValue={note} /></div>
      <div className="absolute -left-[9999px]" aria-hidden><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <div><label className="flex items-start gap-3 text-sm"><input type="checkbox" name="consent" className="mt-0.5 size-5 flex-none accent-[var(--accent)]" aria-invalid={!!errors.consent} />{CONSENT}</label>{errors.consent ? <p className="mt-1 text-sm text-low">{errors.consent}</p> : null}</div>
      {errors.form ? <p role="alert" className="rounded-lg bg-sunk p-3 text-low">{errors.form}</p> : null}
      <button type="submit" className="btn btn-main" disabled={state === 'busy'}>{state === 'busy' ? 'Sending' : visit ? 'Ask for this visit' : 'Send enquiry'}</button>
    </form>
  );
}
