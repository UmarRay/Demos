import { dayOf, type Calc, type Out, type Text } from '@sys/core'
import { Badge, Button, CopyLink, Empty, Icon, Loaded, Modal, Page, Pick, StateBadge, TextField, go, linkTo, useAction, useApi, useApp, useLoad, useRoute, waLink } from '@sys/ui'
import { useEffect, useRef, useState } from 'react'
import type { StandMethods } from '../system'
import type { Catalog } from '../system/catalog'
import { m } from '../system/engine'
import { emptyBrief } from '../system/generate'
import type { Design } from '../system/input'
import type { Concept, Origin, ProjectState } from '../system/project'
import { BriefForm, DELIVER, GOAL, NEED } from './brief'
import { StandFields, useCatalog, useModel } from './fields'
import { reference } from './pictures'
import { PlanDrawing, Schedule } from './plan'
import { Snap, Stage, VIEW_NAMES, type StageHandle } from './stage'
import { modelOf } from './three/model'

const T = (ar: string, en: string): Text => ({ ar, en })
const STATE: Record<ProjectState, [Text, 'good' | 'warn' | 'bad' | 'info' | 'mute']> = {
  brief: [T('بريف', 'Brief'), 'mute'], ideas: [T('عم نصمّم', 'Designing'), 'info'], shared: [T('عند الزبون', 'With the customer'), 'warn'], chosen: [T('الزبون اختار', 'Customer chose'), 'good'], quoted: [T('صار عرض سعر', 'Quoted'), 'good'], closed: [T('مسكّر', 'Closed'), 'mute'],
}
const ORIGIN: Record<Origin, Text> = { generated: T('من البريف', 'From the brief'), refined: T('تعديل بالكلام', 'Changed by words'), manual: T('تعديل يدوي', 'Changed by hand'), visitor: T('من موقع الزبائن', 'From the public site') }

export function ProjectsPage() {
  const id = useRoute()[2]
  return id && id !== 'new' ? <ProjectPage id={id} key={id} /> : <ProjectList start={id === 'new'} />
}

function ProjectList({ start }: { start: boolean }) {
  const { t, tx, date } = useApp()
  const api = useApi<StandMethods>()
  const list = useLoad(() => api('projects.list', {}), [])
  const people = useLoad(() => api('customers.list', {}), [])
  const cat = useCatalog()
  const { busy, act } = useAction()
  const [f, setF] = useState<ProjectState | 'all'>('all')
  const [q, setQ] = useState('')
  const [make, setMake] = useState({ customerId: '', name: '' })
  const today = dayOf(new Date())
  return <Page title={t('المشاريع', 'Projects')} sub={t('من البريف للفكرة اللي بيختارها الزبون.', 'From the brief to the idea the customer picks.')} actions={<Button kind="main" onClick={() => go('app-projects-new')}><Icon name="plus" />{t('مشروع جديد', 'New project')}</Button>}>
    <div className="filters"><input type="search" aria-label={t('بحث', 'Search')} placeholder={t('دوّر بالاسم أو الزبون أو المعرض', 'Search name, customer or show')} value={q} onChange={e => setQ(e.target.value)} />
      <div className="chips">{(['all', ...Object.keys(STATE)] as (ProjectState | 'all')[]).map(s => <button key={s} type="button" aria-pressed={f === s} onClick={() => setF(s)}>{s === 'all' ? t('الكل', 'All') : tx(STATE[s][0])}</button>)}</div></div>
    <Loaded from={list}>{all => { const rows = all.filter(p => (f === 'all' || p.state === f) && `${p.name} ${p.customer} ${p.event}`.toLowerCase().includes(q.toLowerCase())); return rows.length ? <div className="cards">{rows.map(p => <a key={p.id} href={`#app-projects-${p.id}`} className="card">
      {p.cover && cat.data ? <Snap model={modelOf(cat.data, p.cover)} /> : <span className="snap blank">{m(p.width)} × {m(p.depth)} {t('م', 'm')}</span>}
      <div><h2>{p.name}</h2><p>{p.customer}{p.event && ` · ${p.event}`}</p><div className="row"><StateBadge map={STATE} k={p.state} />{p.waiting && <Badge tone="bad">{t('كتب الزبون', 'Customer wrote')}</Badge>}</div>
        <small>{p.ideas === 0 ? t('لسا ما في أفكار', 'No ideas yet') : t(`${p.ideas} أفكار`, `${p.ideas} ideas`)}{p.due && p.state !== 'quoted' && p.state !== 'closed' && <> · <span className={p.due < today ? 'late' : ''}>{t('التصميم لازم', 'Design due')} {date(p.due)}</span></>}</small></div></a>)}</div>
      : <Empty>{all.length ? t('ما في مشاريع بهالبحث', 'No projects match') : t('ابدأ بمشروع، عبّي البريف، وبتطلع الأفكار.', 'Start a project, fill in the brief, and ideas appear.')}</Empty> }}</Loaded>
    {start && <Modal title={t('مشروع جديد', 'New project')} onClose={() => go('app-projects')}><form onSubmit={e => { e.preventDefault(); void act(async () => go(`app-projects-${(await api('projects.create', { ...make, brief: { ...emptyBrief(), event: make.name, brand: people.data?.find(c => c.id === make.customerId)?.name.slice(0, 40) ?? '' } })).id}`)) }}>
      <Pick label={t('الزبون', 'Customer')} value={make.customerId} onChange={customerId => setMake({ ...make, customerId })} items={[{ id: '', label: t('اختار', 'Choose') }, ...(people.data ?? []).map(c => ({ id: c.id, label: c.name }))]} />
      <p className="muted"><a href="#app-customers-new">{t('زبون جديد', 'New customer')}</a></p>
      <TextField label={t('لأي معرض؟', 'For which show?')} value={make.name} onChange={name => setMake({ ...make, name })} maxLength={200} required />
      <footer className="row end"><Button type="submit" kind="main" disabled={busy || !make.customerId}>{t('ابدأ المشروع', 'Start project')}</Button></footer></form></Modal>}
  </Page>
}

type Data = Out<StandMethods['projects.get']>
function ProjectPage({ id }: { id: string }) {
  const api = useApi<StandMethods>()
  const data = useLoad(() => api('projects.get', { id }), [id])
  const credits = useLoad(() => api('credits.mine', {}), [])
  const cat = useCatalog()
  return <Loaded from={data}>{d => <Loaded from={cat}>{c => <Loaded from={credits}>{k => <Workspace d={d} cat={c} credits={k} reload={async () => { await Promise.all([data.reload(), credits.reload()]) }} />}</Loaded>}</Loaded>}</Loaded>
}

function Workspace({ d, cat, credits, reload }: { d: Data; cat: Catalog; credits: Out<StandMethods['credits.mine']>; reload(): Promise<void> }) {
  const { t, tx, date, money, me, lang, installed, toast } = useApp()
  const api = useApi<StandMethods>()
  const { busy, act } = useAction()
  const { project: p, concepts, customer } = d
  const id = p.id
  const [pick, setPick] = useState(p.chosenId ?? concepts.at(-1)?.id ?? '')
  const c = concepts.find(x => x.id === pick) ?? concepts.at(-1)
  const [open, setOpen] = useState<'brief' | 'edit' | 'compare' | 'plan' | null>(null)
  const [words, setWords] = useState('')
  const [said, setSaid] = useState<Text[]>([])
  const [reply, setReply] = useState('')
  const stage = useRef<StageHandle>(null)
  const model = useModel(cat, c?.design)
  const closed = p.closed
  const b = p.brief
  const make = (count: number) => act(async () => { await api('projects.ideas', { id, count }); setPick(''); await reload() })
  const share = (x: Concept, shared: boolean) => act(async () => { await api('concepts.update', { id, conceptId: x.id, name: x.name, shared }); await reload() })
  const link = `site-${me.company!.slug}-show-${id}-${p.token}`
  const shared = concepts.filter(x => x.shared).length
  const parent = c?.parentId ? concepts.find(x => x.id === c.parentId) : undefined
  const message = lang === 'ar' ? `أهلين ${customer.name}، هي أفكار الستاند تبعكم: ${linkTo(link)}` : `Hi ${customer.name}, here are the ideas for your stand: ${linkTo(link)}`
  return <Page title={<>{p.name} <StateBadge map={STATE} k={d.state} /></>} sub={<><a href={`#app-customer-${customer.id}`}>{customer.name}</a> · {p.number}</>} actions={<>
    <Button onClick={() => setOpen('brief')}>{t('البريف', 'Brief')}</Button>
    {shared > 0 && <>{installed && <CopyLink hash={link} label={t('انسخ رابط الزبون', 'Copy customer link')} />}{installed && customer.phone && <a className="btn plain" target="_blank" rel="noreferrer" href={waLink(customer.phone, message)}>{t('ابعته واتساب', 'Send on WhatsApp')}</a>}<Button onClick={() => go(link)}>{t('شوفه متل الزبون', 'View as customer')}</Button></>}
    {!closed && <Button kind={concepts.length ? 'plain' : 'main'} disabled={busy} onClick={() => make(concepts.length ? 3 : 4)}>{concepts.length ? t('3 أفكار جديدة', '3 more ideas') : t('اعمل 4 أفكار', 'Make 4 ideas')}</Button>}</>}>
    <p className="engine">{credits.ai ? t('الأفكار من خدمة ذكاء اصطناعي موصولة.', 'Ideas come from a connected AI service.') : t('الأفكار من مولّد تجريبي بيشتغل بقواعد ثابتة على كتالوجك، مو ذكاء اصطناعي.', 'Ideas come from a demo generator that follows fixed rules over your catalog. It is not AI.')} {t(`رصيدك ${credits.left}`, `Credits left: ${credits.left}`)}{credits.cap !== null && ` · ${t(`استعملت ${credits.used} من حدّك ${credits.cap} هالشهر`, `You used ${credits.used} of your ${credits.cap} this month`)}`}</p>
    {p.chosenId && <div className="notice good"><p>{t(`الزبون اختار الفكرة ${concepts.find(x => x.id === p.chosenId)?.name} بـ ${date(p.chosenAt)}.`, `The customer chose idea ${concepts.find(x => x.id === p.chosenId)?.name} on ${date(p.chosenAt)}.`)}</p>{d.quotes.map(q => <a key={q.id} href={`#app-quote-${q.id}`}>{t('افتح العرض', 'Open quote')} {q.number}</a>)}</div>}
    <div className="workspace"><div>
      {c && model ? <>
        <Stage model={model} watermark={credits.watermark} name={`${p.number}-${c.name}`} pieces={model.plan.pieces.map(x => tx(cat.items.find(i => i.id === x.itemId)?.name))} exports={installed} onReady={h => { stage.current = h }} />
        {!closed && <form className="refine" onSubmit={e => { e.preventDefault(); void act(async () => {
          const r = await api('projects.refine', { id, conceptId: c.id, text: words })
          if (r.conceptId) { setPick(r.conceptId); setWords(''); setSaid(r.refused); await reload(); toast(t('صارت فكرة جديدة، والقديمة محفوظة', 'Saved as a new idea. The old one is kept')) }
          else setSaid(r.refused.length ? r.refused : [T('ما فهمنا الطلب، وما انخصم رصيد. جرّب: لون، إضاءة، أرضية، ارتفاع، طابع، أو ضيف وشيل قطعة.', 'We did not understand that, and no credit was used. Try a colour, lighting, floor, height, style, or adding and removing a piece.')])
        }) }}><label htmlFor="refine">{t(`شو بدك تغيّر بالفكرة ${c.name}؟`, `What should change in idea ${c.name}?`)}</label>
          <div className="row"><input id="refine" value={words} maxLength={200} onChange={e => setWords(e.target.value)} placeholder={t('مثلاً: أرضية خشب، إضاءة مسرحية، ضيف شاشة', 'For example: wood floor, dramatic lighting, add a screen')} required /><Button type="submit" kind="main" disabled={busy}>{t('عدّل', 'Change it')}</Button></div>
          {said.map((x, i) => <p key={i} className="problem" role="status">{tx(x)}</p>)}</form>}
      </> : <div className="stage3d flat"><Empty action={!closed && <Button kind="main" disabled={busy} onClick={() => make(4)}>{t('اعمل 4 أفكار', 'Make 4 ideas')}</Button>}>{t('راجع البريف، وبعدها خلّي الأفكار تطلع: كل وحدة بطابع وتوزيع مختلف.', 'Check the brief, then let the ideas out: each has its own style and layout.')}</Empty></div>}
      {concepts.length > 0 && <ul className="ideas" aria-label={t('الأفكار', 'Ideas')}>{concepts.map(x => <li key={x.id} ref={x.id === c?.id ? el => el?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) : undefined}><button type="button" aria-pressed={x.id === c?.id} onClick={() => { setPick(x.id); setSaid([]) }}><Snap model={modelOf(cat, x.design)} /><b>{t('فكرة', 'Idea')} {x.name}</b><small>{x.id === p.chosenId ? t('اختيار الزبون', 'Customer’s choice') : x.shared ? t('ظاهرة للزبون', 'Shared') : tx(ORIGIN[x.origin])}</small></button></li>)}</ul>}
    </div>
    <aside>
      {c && <IdeaPanel key={c.id} c={c} parent={parent} d={d} photo={credits.photo} busy={busy} act={act} reload={reload} share={share} show={setOpen} picture={() => stage.current?.picture(1400)} onGone={() => setPick('')} />}
      <section className="panel"><div className="row between"><h2>{t('البريف', 'Brief')}</h2><Button small kind="quiet" onClick={() => setOpen('brief')}>{t('تعديل', 'Edit')}</Button></div><dl className="facts tight">
        {([[t('المعرض', 'Show'), [b.event, b.venue].filter(Boolean).join('، ')], [t('التواريخ', 'Dates'), b.from && `${date(b.from)} – ${date(b.to)}`], [t('تسليم الستاند', 'Handover'), date(b.handover || undefined)], [t('التصميم لازم', 'Design due'), date(b.due || undefined)],
          [t('المساحة', 'Space'), `${m(b.width)} × ${m(b.depth)} ${t('م', 'm')}`], [t('الأهداف', 'Goals'), b.goals.map(g => tx(GOAL[g])).join(t('، ', ', '))], [t('المطلوب', 'Needs'), b.needs.map(g => tx(NEED[g])).join(t('، ', ', '))], [t('التسليمات', 'Hand over'), b.deliverables.map(g => tx(DELIVER[g])).join(t('، ', ', '))],
          [t('الجمهور', 'Audience'), b.audience], [t('الميزانية', 'Budget'), b.budget ? money(b.budget) : '']] as const).filter(x => x[1]).map(([k, v]) => <div key={k} className="contents"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>{b.notes && <p>{b.notes}</p>}</section>
      <Files d={d} reload={reload} />
      <section className="panel"><h2>{t('المحادثة مع الزبون', 'Messages with the customer')}</h2>{p.messages.length ? <ul className="chat">{p.messages.map((x, i) => <li key={i} className={x.from}>{x.text}<small>{x.by} · {date(x.at)}</small></li>)}</ul> : <p className="muted">{t('تعليقات الزبون من صفحة الأفكار بتوصل لهون.', 'Comments from the ideas page arrive here.')}</p>}
        {shared > 0 && <form className="row" onSubmit={e => { e.preventDefault(); void act(async () => { await api('projects.reply', { id, text: reply }); setReply(''); await reload() }) }}><input aria-label={t('رد', 'Reply')} placeholder={t('اكتب ردك', 'Write a reply')} value={reply} onChange={e => setReply(e.target.value)} required /><Button type="submit" disabled={busy}>{t('رد', 'Reply')}</Button></form>}</section>
      <Button kind="quiet" small disabled={busy} onClick={() => act(async () => { await api('projects.save', { id, name: p.name, brief: b, closed: !closed }); await reload() })}>{closed ? t('افتح المشروع من جديد', 'Reopen project') : t('سكّر المشروع', 'Close project')}</Button>
    </aside></div>
    {open === 'brief' && <BriefForm cat={cat} name={p.name} brief={b} busy={busy} onClose={() => setOpen(null)} onSave={(name, brief) => act(async () => { await api('projects.save', { id, name, brief, closed }); setOpen(null); await reload() }, t('انحفظ', 'Saved'))} />}
    {open === 'edit' && c && <HandEditor cat={cat} start={c.design} busy={busy} onClose={() => setOpen(null)} onSave={design => act(async () => { const r = await api('projects.edit', { id, conceptId: c.id, design }); setPick(r.conceptId); setSaid([]); setOpen(null); await reload() }, t('انحفظت كفكرة جديدة', 'Saved as a new idea'))} />}
    {open === 'compare' && c && parent && <Modal wide title={t('قبل وبعد', 'Before and after')} onClose={() => setOpen(null)}><div className="compare">{[parent, c].map(x => <section key={x.id}><h3>{t('فكرة', 'Idea')} {x.name}</h3>{(['left', 'eye', 'top'] as const).map(v => <figure key={v}><Snap model={modelOf(cat, x.design)} view={v} w={720} h={450} /><figcaption>{tx(VIEW_NAMES[v])}</figcaption></figure>)}</section>)}</div></Modal>}
    {open === 'plan' && model && <Modal wide title={t('المخطط الأرضي', 'Floor plan')} onClose={() => setOpen(null)}><PlanDrawing model={model} /><Schedule model={model} cat={cat} /></Modal>}
  </Page>
}

function IdeaPanel({ c, parent, d, photo, busy, act, reload, share, show, picture, onGone }: { c: Concept; parent?: Concept; d: Data; photo: boolean; busy: boolean; act: ReturnType<typeof useAction>['act']; reload(): Promise<void>; share(c: Concept, on: boolean): unknown; show(x: 'edit' | 'compare' | 'plan'): void; picture(): string | undefined; onGone(): void }) {
  const { t, tx, money } = useApp()
  const api = useApi<StandMethods>()
  const p = d.project, id = p.id
  const calc = useLoad<Calc>(() => api('quotes.price', { input: { type: 'stand', design: c.design, event: p.brief.event, handover: p.brief.handover } }), [c.id])
  const photos = d.photos.filter(x => x.conceptId === c.id)
  const over = calc.data && p.brief.budget > 0 && calc.data.unitPrice > p.brief.budget
  return <section className="panel idea"><h2>{t('فكرة', 'Idea')} {c.name}</h2>
    <p className="price">{calc.data ? money(calc.data.unitPrice) : '…'}</p>
    {over && <p className="problem">{t('فوق ميزانية الزبون بـ', 'Over the customer’s budget by')} {money(calc.data!.unitPrice - p.brief.budget)}</p>}
    {calc.data?.problems.map((x, i) => <p key={i} className="problem">{tx(x)}</p>)}
    {c.prompt && <p className="muted">«{c.prompt}»</p>}{c.changes.length > 0 && <ul className="changes">{c.changes.map((x, i) => <li key={i}>{tx(x)}</li>)}</ul>}
    {!p.closed && <Button kind="main" className="full" disabled={busy} onClick={() => act(async () => go(`app-quote-${(await api('projects.quote', { id, conceptId: c.id })).id}`))}>{t('اعمل عرض سعر منها', 'Make a quote from it')}</Button>}
    <label className="check"><input type="checkbox" checked={c.shared} disabled={busy} onChange={e => share(c, e.target.checked)} /><span>{t('ظاهرة على صفحة الزبون', 'Show on the customer’s page')}</span></label>
    <div className="row">{!p.closed && <Button small onClick={() => show('edit')}>{t('عدّل بإيدك', 'Edit by hand')}</Button>}<Button small onClick={() => show('plan')}>{t('المخطط', 'Plan')}</Button>{parent && <Button small onClick={() => show('compare')}>{t('قبل وبعد', 'Before and after')}</Button>}
      {c.id !== p.chosenId && <Button small kind="danger" disabled={busy} onClick={() => act(async () => { await api('concepts.remove', { id, conceptId: c.id }); onGone(); await reload() })}>{t('حذف', 'Remove')}</Button>}</div>
    <div className="photo"><h3>{t('صورة واقعية بالذكاء الاصطناعي', 'Realistic AI picture')}</h3>{photos.map(x => <img key={x.id} src={x.data} alt={t('صورة مولّدة بالذكاء الاصطناعي', 'AI-generated picture')} />)}
      {photo ? <Button small disabled={busy} onClick={() => { const guide = picture(); if (guide) void act(async () => { await api('concepts.photo', { id, conceptId: c.id, guide }); await reload() }) }}>{t('ولّد صورة من هالزاوية', 'Make a picture from this view')}</Button>
        : <p className="muted">{t('مو موصولة لسا. بتشتغل لما نختار خدمة توليد صور ونوصلها.', 'Not connected yet. It works once a picture service is chosen and connected.')}</p>}</div>
  </section>
}

function Files({ d, reload }: { d: Data; reload(): Promise<void> }) {
  const { t, installed } = useApp()
  const api = useApi<StandMethods>()
  const { busy, act } = useAction()
  const [shown, setShown] = useState<{ name: string; data: string } | null>(null)
  const get = (id: string) => act(async () => {
    const f = await api('files.get', { id })
    if (f.data.startsWith('data:image/')) return setShown(f)
    const a = document.createElement('a'); a.href = f.data; a.download = f.name; a.click()
  })
  return <section className="panel"><h2>{t('المراجع', 'References')}</h2><p className="muted">{t('سكتشات، مودبورد، دليل الهوية، مخطط المنظّم. للاطلاع: المولّد التجريبي ما بيقراها.', 'Sketches, moodboard, brand guide, the organiser’s plan. For people to look at: the demo generator does not read them.')}</p>
    <ul className="files">{d.files.map(f => <li key={f.id}>{f.picture || installed ? <button type="button" onClick={() => get(f.id)}>{f.name}</button> : <span>{f.name}</span>}<button type="button" className="iconbtn" aria-label={`${t('حذف', 'Remove')} ${f.name}`} disabled={busy} onClick={() => act(async () => { await api('files.remove', { id: f.id }); await reload() })}><Icon name="close" /></button></li>)}</ul>
    <label className="btn plain small"><Icon name="upload" />{t('ارفع ملف', 'Upload a file')}<input type="file" className="hidden" accept="image/*,application/pdf" disabled={busy} onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void act(async () => { await api('files.add', { id: d.project.id, name: f.name.slice(0, 200), data: await reference(f) }); await reload() }) }} /></label>
    {shown && <Modal wide title={shown.name} onClose={() => setShown(null)}><img className="refimg" src={shown.data} alt={shown.name} /></Modal>}</section>
}

export function HandEditor({ cat, start, busy, onSave, onClose }: { cat: Catalog; start: Design; busy: boolean; onSave(d: Design): void; onClose(): void }) {
  const { t, tx, money, say } = useApp()
  const api = useApi<StandMethods>()
  const [d, set] = useState(start)
  const [calc, setCalc] = useState<{ ok?: Calc; error?: unknown }>({})
  const model = useModel(cat, d)!
  useEffect(() => { let live = true; api('quotes.price', { input: { type: 'stand', design: d, event: '', handover: '' } }).then(ok => { if (live) setCalc({ ok }) }, error => { if (live) setCalc({ error }) }); return () => { live = false } }, [d]) // eslint-disable-line
  return <Modal wide title={t('عدّل بإيدك', 'Edit by hand')} onClose={onClose}><div className="editor"><div><StandFields cat={cat} value={d} onChange={set} /></div>
    <aside><Snap model={model} w={680} h={440} /><p className="price">{calc.ok ? money(calc.ok.unitPrice) : '…'}</p>{calc.error !== undefined && <p className="problem">{say(calc.error)}</p>}{calc.ok?.problems.map((x, i) => <p key={i} className="problem">{tx(x)}</p>)}<PlanDrawing model={model} /></aside></div>
    <footer className="row end"><Button onClick={onClose}>{t('إلغاء', 'Cancel')}</Button><Button kind="main" disabled={busy || !calc.ok} onClick={() => onSave(d)}>{t('احفظها كفكرة جديدة', 'Save as a new idea')}</Button></footer></Modal>
}
