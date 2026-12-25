import { randomId } from '@sys/core'
import { Area, Badge, Button, Check, Icon, Loaded, NumField, Page, TextField, TextPair, go, linkTo, useAction, useApi, useApp, useLoad } from '@sys/ui'
import { useState } from 'react'
import type { WrapMethods } from '../system'
import { PANELS, type Studio } from '../system/catalog'
import { CarArt } from './art'
import { readLogo } from './photostudio'
import { inkOn } from './site'

/** Look of the public studio, its branches, the embed code and the place where an AI picture service connects. */
export function StudioPage() {
  const { t } = useApp()
  const api = useApi<WrapMethods>()
  const data = useLoad(() => api('studio.get', {}), [])
  return <Page title={t('استوديو الموقع', 'Site studio')} sub={t('شكل صفحة المعاينة اللي بيشوفها الزبائن.', 'How the design page looks to customers.')}><Loaded from={data}>{d => <StudioForm value={d.studio} ai={d.ai} />}</Loaded></Page>
}
function StudioForm({ value, ai }: { value: Studio; ai: { name: string | null; used: number } }) {
  const { t, tx, me, toast, installed } = useApp()
  const api = useApi<WrapMethods>()
  const { busy, act } = useAction()
  const [f, set] = useState(value)
  const up = (p: Partial<Studio>) => set({ ...f, ...p })
  const slug = me.company!.slug
  const code = `<iframe src="${linkTo(`site-${slug}-embed`)}" style="width:100%;height:900px;border:0" title="${tx(me.company!.name).replace(/[&<>"]/g, '')}"></iframe>`
  const brand = f.color || '#005f6b'
  return <form onSubmit={e => { e.preventDefault(); void act(async () => { const { color, logo, title, branches, aiPrompt, aiMonthly } = f; await api('studio.save', { color, logo, title, branches, aiPrompt, aiMonthly }) }, t('انحفظ', 'Saved')) }}>
    <section className="panel"><h2>{t('الهوية', 'Branding')}</h2><div className="split"><div>
      <Check label={t('لون خاص بورشتنا', 'Our own colour')} value={!!f.color} onChange={on => up({ color: on ? '#005f6b' : '' })} />{f.color && <div className="field"><label htmlFor="studio-color">{t('اللون الأساسي', 'Main colour')}</label><input id="studio-color" type="color" value={f.color} onChange={e => up({ color: e.target.value })} /></div>}
      <div className="row"><label className="btn">{t('ارفع الشعار', 'Upload logo')}<input type="file" accept="image/*" onChange={async e => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; try { const logo = await readLogo(file, 320); logo.length > 200_000 ? toast(t('الشعار كبير، جرّب صورة أبسط', 'The logo is too large. Try a simpler picture'), true) : up({ logo }) } catch { toast(t('ما قدرنا نفتح هالصورة', 'Could not open this picture'), true) } }} /></label>{f.logo && <Button kind="danger" onClick={() => up({ logo: '' })}>{t('شيل الشعار', 'Remove logo')}</Button>}</div>
      <TextPair label={t('العنوان الكبير', 'Main heading')} value={f.title} onChange={title => up({ title })} /></div>
      <div className="brandview" style={{ background: brand, color: inkOn(brand) }}>{f.logo ? <img src={f.logo} alt="" /> : <b>{tx(me.company!.name)}</b>}<CarArt look={{ body: 'coupe', paint: '#d9dcdc', coats: [{ color: '#f1f2f0', finish: 'gloss', clear: false, parts: [...PANELS] }], tints: [] }} /><strong>{tx(f.title)}</strong></div></div></section>
    <section className="panel"><h2>{t('الفروع', 'Branches')}</h2><p className="muted">{t('إذا في أكتر من فرع، الزبون بيختار منهم.', 'With more than one branch, customers choose between them.')}</p>
      {f.branches.map((b, i) => { const ch = (p: object) => up({ branches: f.branches.map((x, k) => (k === i ? { ...x, ...p } : x)) }); return <div key={b.id} className="grid2 chrow"><TextPair label={t('الاسم', 'Name')} value={b.name} onChange={name => ch({ name })} /><TextPair label={t('العنوان', 'Address')} value={b.address} onChange={address => ch({ address })} /><TextField label={t('الهاتف', 'Phone')} type="tel" dir="ltr" value={b.phone} onChange={phone => ch({ phone })} /><Button small kind="danger" onClick={() => up({ branches: f.branches.filter((_, k) => k !== i) })}>{t('حذف', 'Remove')}</Button></div> })}
      <Button small onClick={() => up({ branches: [...f.branches, { id: randomId(), name: { ar: '', en: '' }, address: { ar: '', en: '' }, phone: '' }] })}><Icon name="plus" />{t('زيد فرع', 'Add branch')}</Button></section>
    <section className="panel"><h2>{t('حط الاستوديو جوا موقعك', 'Put the studio inside your website')}</h2><p>{t('انسخ هالكود والصقه بصفحة من موقعك. لازم مدير السيرفر يسمح لعنوان موقعك أول (EMBED_ORIGINS).', 'Copy this code into a page of your website. Your server admin must allow your site’s address first (EMBED_ORIGINS).')}</p>
      {installed ? <><pre dir="ltr"><code>{code}</code></pre><Button small onClick={() => navigator.clipboard.writeText(code).then(() => toast(t('انتسخ', 'Copied')), () => toast(t('ما قدرنا ننسخ', 'Could not copy'), true))}>{t('انسخ الكود', 'Copy code')}</Button></> : <p className="muted">{t('الكود بيطلع بالنسخة المركّبة على سيرفر.', 'The code appears in the version installed on a server.')}</p>} <Button small onClick={() => go(`site-${slug}-embed`)}>{t('شوف كيف بيطلع', 'See how it looks')}</Button></section>
    <section className="panel"><h2>{t('صور الذكاء الاصطناعي', 'AI pictures')} {ai.name ? <Badge tone="good">{ai.name}</Badge> : <Badge tone="warn">{t('مو موصول', 'Not connected')}</Badge>}</h2>
      <p>{ai.name ? t(`انعمل ${ai.used} صورة هالشهر.`, `${ai.used} pictures made this month.`) : t('حالياً الاستوديو بيرسم السيارة وبيلوّن صورة الزبون على جهازه. لما نختار خدمة صور بتنوصل هون، والزر بيطلع لحاله للزبائن.', 'Today the studio draws the car and recolours the customer’s photo on their device. Once a picture service is chosen and connected, customers get the button automatically.')}</p>
      <div className="grid2"><NumField label={t('أكبر عدد صور بالشهر', 'Most pictures per month')} hint={t('كل صورة إلها كلفة عند الخدمة', 'The service charges for each picture')} value={f.aiMonthly} onChange={n => up({ aiMonthly: Math.max(0, Math.round(n)) })} /><Area label={t('تعليمات ثابتة لكل صورة (بالإنكليزي)', 'Standing instructions for every picture')} value={f.aiPrompt} onChange={aiPrompt => up({ aiPrompt })} /></div></section>
    <div className="savebar"><Button type="submit" kind="main" disabled={busy}>{t('حفظ', 'Save')}</Button></div></form>
}
