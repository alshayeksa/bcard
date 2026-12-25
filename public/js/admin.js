// Admin pages for the mobile apps: forced update and site address, messages, statistics.
import { getLang } from './i18n.js';
import { esc } from './card-core.js';
import { icon } from './icons.js';

const S = {
  ar: {
    'tab.names': 'الأسماء المميزة', 'tab.app': 'التطبيق', 'tab.messages': 'الرسائل', 'tab.stats': 'الإحصائيات',
    'app.title': 'إعدادات التطبيق', 'app.sub': 'التحديث الإلزامي لكل نظام، ورابط الموقع الذي يستخدمه التطبيق.',
    'site.h': 'رابط الموقع', 'site.label': 'عنوان الموقع (https)', 'site.hint': 'يستخدمه التطبيق للاتصال بالخادم ولروابط البطاقات. اتركه فارغًا ليبقى العنوان الحالي. عند تغيير الدومين أبقِ الدومين القديم يعمل حتى تلتقط التطبيقات العنوان الجديد.',
    'site.current': 'العنوان الحالي',
    'up.h': 'التحديث الإلزامي', 'up.ios': 'الآيفون', 'up.android': 'أندرويد', 'up.on': 'إلزامي مفعّل', 'up.off': 'إلزامي متوقف',
    'up.build': 'أقل رقم بناء مسموح', 'up.buildHint.ios': 'رقم البناء هو ما بين القوسين في TestFlight، مثل 1.0 (17) ← اكتب 17.', 'up.buildHint.android': 'رقم البناء هو versionCode في نسخة أندرويد.',
    'up.enable': 'تفعيل التحديث الإلزامي', 'up.url': 'رابط المتجر (زر «تحديث»)', 'up.note': 'فعّله بعد أن تصبح النسخة الجديدة متاحة في المتجر فقط، وإلا توقف المستخدمون عند شاشة التحديث.',
    'up.devices': 'أجهزة مسجّلة', 'up.range': 'أرقام البناء المستخدمة', 'up.none': 'لا توجد أجهزة بعد',
    'save': 'حفظ', 'saved': 'تم الحفظ، والتغيير يسري الآن.',
    'msg.title': 'رسائل التطبيق', 'msg.sub': 'رسالة توعية أو تسويق تظهر للمستخدم عند فتح التطبيق، مرة واحدة لكل جهاز.',
    'msg.new': 'رسالة جديدة', 'msg.edit': 'تعديل الرسالة', 'msg.titleAr': 'العنوان بالعربية', 'msg.titleEn': 'العنوان بالإنجليزية', 'msg.bodyAr': 'النص بالعربية', 'msg.bodyEn': 'النص بالإنجليزية',
    'msg.link': 'رابط الزر (اختياري، https)', 'msg.platform': 'تظهر على', 'msg.all': 'كل الأجهزة', 'msg.start': 'تبدأ (اختياري)', 'msg.end': 'تنتهي (اختياري)',
    'msg.send': 'نشر الرسالة', 'msg.update': 'حفظ التعديل', 'msg.cancel': 'إلغاء', 'msg.list': 'الرسائل', 'msg.none': 'لا توجد رسائل بعد.',
    'msg.live': 'تظهر الآن', 'msg.paused': 'متوقفة', 'msg.scheduled': 'مجدولة', 'msg.ended': 'انتهت', 'msg.seen': 'شاهدها', 'msg.clicks': 'ضغط الرابط',
    'msg.pause': 'إيقاف', 'msg.resume': 'تشغيل', 'msg.del': 'حذف', 'msg.delAsk': 'حذف هذه الرسالة؟', 'msg.delBody': 'ستختفي من التطبيقات وتُحذف أرقامها.', 'msg.oneLang': 'لغة واحدة تكفي؛ تظهر لمن لغته الأخرى أيضًا.',
    'msg.note': 'الرسالة تظهر داخل التطبيق وتصل كإشعار إلى من فعّل الإشعارات. الإشعار يُرسل مرة واحدة عند النشر أو عند وقت البدء، والتعديل لا يعيد إرساله.',
    'msg.pubAsk': 'نشر الرسالة وإرسال إشعارها؟', 'msg.pubNow': 'تظهر داخل التطبيق وتصل كإشعار إلى من فعّل الإشعارات ({n} جهازًا) حتى والتطبيق مغلق. الإشعار لا يمكن التراجع عنه.',
    'msg.pubLater': 'تُنشر عند وقت البدء، وحينها يُرسل إشعارها إلى من فعّل الإشعارات. يمكنك تعديلها أو حذفها قبل ذلك.', 'msg.pubOk': 'نشر وإرسال', 'msg.pubSent': 'نُشرت الرسالة وبدأ إرسال إشعارها', 'msg.pubScheduled': 'حُفظت الرسالة، وسيُرسل إشعارها عند وقت البدء',
    'msg.push': 'إرسال كإشعار', 'msg.pushAsk': 'إرسال هذه الرسالة كإشعار؟', 'msg.pushBody': 'تصل إلى كل من فعّل الإشعارات ({n} جهازًا) حتى والتطبيق مغلق. لا يمكن التراجع، ولا تُرسل الرسالة نفسها مرتين.',
    'msg.pushStarted': 'بدأ إرسال الإشعار', 'msg.pushed': 'أُرسلت كإشعار', 'msg.pushSent': 'قُبل', 'msg.pushFailed': 'تعذّر',
    'msg.pushDevices': 'الأجهزة التي فعّلتها', 'msg.pushReady': 'جاهز', 'msg.pushNotReady': 'مفاتيح الإرسال غير مضبوطة', 'msg.pushTitle': 'الإشعارات',
    'st.title': 'الإحصائيات', 'st.sub': 'الموقع والتطبيقات', 'st.d7': '7 أيام', 'st.d30': '30 يومًا', 'st.d90': '90 يومًا', 'st.csv': 'تصدير CSV',
    'st.users': 'المستخدمون', 'st.cards': 'البطاقات', 'st.views': 'مشاهدات البطاقات', 'st.saves': 'حفظ جهة الاتصال', 'st.contacts': 'بيانات تركها الزوار', 'st.devices': 'أجهزة التطبيق', 'st.active7': 'أجهزة نشطة (7 أيام)', 'st.requests': 'طلبات أسماء جديدة',
    'st.inRange': 'في المدة', 'st.all': 'الإجمالي',
    'st.cActive': 'الأجهزة النشطة يوميًا', 'st.cUsers': 'حسابات جديدة يوميًا', 'st.cViews': 'مشاهدات البطاقات يوميًا', 'st.cNewDev': 'أجهزة جديدة يوميًا',
    'st.platforms': 'حسب النظام', 'st.versions': 'حسب النسخة', 'st.countries': 'حسب الدولة', 'st.langs': 'لغة التطبيق', 'st.top': 'أكثر البطاقات مشاهدة', 'st.days': 'يومًا بيوم',
    'st.platform': 'النظام', 'st.version': 'النسخة', 'st.build': 'البناء', 'st.count': 'الأجهزة', 'st.active': 'نشطة', 'st.country': 'الدولة', 'st.lang': 'اللغة', 'st.card': 'البطاقة', 'st.day': 'اليوم',
    'st.newUsers': 'حسابات', 'st.newCards': 'بطاقات', 'st.newDev': 'أجهزة جديدة', 'st.empty': 'لا توجد بيانات بعد.', 'st.since': 'مشاهدات وحفظ اليوم-بيوم تُحسب من تاريخ إضافة هذه الصفحة.',
    'st.peak': 'الأعلى', 'st.total': 'المجموع', 'unknown': 'غير معروف',
  },
  en: {
    'tab.names': 'Premium names', 'tab.app': 'App', 'tab.messages': 'Messages', 'tab.stats': 'Statistics',
    'app.title': 'App settings', 'app.sub': 'Forced update per platform, and the site address the app uses.',
    'site.h': 'Site address', 'site.label': 'Site address (https)', 'site.hint': 'The app uses it to reach the server and for card links. Leave empty to keep the current address. When you change the domain, keep the old one working until the apps pick up the new address.',
    'site.current': 'Current address',
    'up.h': 'Forced update', 'up.ios': 'iPhone', 'up.android': 'Android', 'up.on': 'Forced update on', 'up.off': 'Forced update off',
    'up.build': 'Lowest build allowed', 'up.buildHint.ios': 'The build number is the one in brackets in TestFlight, e.g. 1.0 (17) → enter 17.', 'up.buildHint.android': 'The build number is the Android versionCode.',
    'up.enable': 'Turn on forced update', 'up.url': 'Store link (the “Update” button)', 'up.note': 'Turn it on only after the new build is available in the store, or users will be stuck on the update screen.',
    'up.devices': 'Registered devices', 'up.range': 'Builds in use', 'up.none': 'No devices yet',
    'save': 'Save', 'saved': 'Saved. The change is live now.',
    'msg.title': 'App messages', 'msg.sub': 'An awareness or marketing message shown when the app opens, once per device.',
    'msg.new': 'New message', 'msg.edit': 'Edit message', 'msg.titleAr': 'Title in Arabic', 'msg.titleEn': 'Title in English', 'msg.bodyAr': 'Text in Arabic', 'msg.bodyEn': 'Text in English',
    'msg.link': 'Button link (optional, https)', 'msg.platform': 'Show on', 'msg.all': 'All devices', 'msg.start': 'Starts (optional)', 'msg.end': 'Ends (optional)',
    'msg.send': 'Publish message', 'msg.update': 'Save changes', 'msg.cancel': 'Cancel', 'msg.list': 'Messages', 'msg.none': 'No messages yet.',
    'msg.live': 'Showing now', 'msg.paused': 'Paused', 'msg.scheduled': 'Scheduled', 'msg.ended': 'Ended', 'msg.seen': 'Seen', 'msg.clicks': 'Link taps',
    'msg.pause': 'Pause', 'msg.resume': 'Resume', 'msg.del': 'Delete', 'msg.delAsk': 'Delete this message?', 'msg.delBody': 'It disappears from the apps and its numbers are removed.', 'msg.oneLang': 'One language is enough; it is shown to the other language too.',
    'msg.note': 'The message shows inside the app and reaches everyone who turned notifications on. The notification is sent once, when published or at the start time; editing does not send it again.',
    'msg.pubAsk': 'Publish the message and send its notification?', 'msg.pubNow': 'It shows inside the app and reaches everyone who turned notifications on ({n} devices), even with the app closed. A notification cannot be taken back.',
    'msg.pubLater': 'It is published at its start time, and its notification is sent then. You can edit or delete it before that.', 'msg.pubOk': 'Publish and send', 'msg.pubSent': 'Published, sending its notification', 'msg.pubScheduled': 'Saved. Its notification is sent at the start time',
    'msg.push': 'Send as notification', 'msg.pushAsk': 'Send this message as a notification?', 'msg.pushBody': 'It reaches everyone who turned notifications on ({n} devices), even with the app closed. This cannot be undone, and a message is never sent twice.',
    'msg.pushStarted': 'Sending the notification', 'msg.pushed': 'Sent as notification', 'msg.pushSent': 'accepted', 'msg.pushFailed': 'failed',
    'msg.pushDevices': 'Notifications on', 'msg.pushReady': 'ready', 'msg.pushNotReady': 'sending keys are not set', 'msg.pushTitle': 'Notifications',
    'st.title': 'Statistics', 'st.sub': 'Site and apps', 'st.d7': '7 days', 'st.d30': '30 days', 'st.d90': '90 days', 'st.csv': 'Export CSV',
    'st.users': 'Users', 'st.cards': 'Cards', 'st.views': 'Card views', 'st.saves': 'Contact saves', 'st.contacts': 'Details left by visitors', 'st.devices': 'App devices', 'st.active7': 'Active devices (7 days)', 'st.requests': 'New name requests',
    'st.inRange': 'in range', 'st.all': 'Total',
    'st.cActive': 'Active devices per day', 'st.cUsers': 'New accounts per day', 'st.cViews': 'Card views per day', 'st.cNewDev': 'New devices per day',
    'st.platforms': 'By platform', 'st.versions': 'By version', 'st.countries': 'By country', 'st.langs': 'App language', 'st.top': 'Most viewed cards', 'st.days': 'Day by day',
    'st.platform': 'Platform', 'st.version': 'Version', 'st.build': 'Build', 'st.count': 'Devices', 'st.active': 'Active', 'st.country': 'Country', 'st.lang': 'Language', 'st.card': 'Card', 'st.day': 'Day',
    'st.newUsers': 'Accounts', 'st.newCards': 'Cards', 'st.newDev': 'New devices', 'st.empty': 'No data yet.', 'st.since': 'Day-by-day views and saves are counted from the day this page was added.',
    'st.peak': 'Peak', 'st.total': 'Total', 'unknown': 'Unknown',
  },
};
const a = (key) => S[getLang() === 'en' ? 'en' : 'ar'][key] ?? key;
const num = (n) => Number(n || 0).toLocaleString('en-US');
const platName = (p) => (p === 'ios' ? a('up.ios') : p === 'android' ? a('up.android') : p || a('unknown'));

export function adminTabs(active) {
  const tab = (id, key, ic) => `<a class="adm-tab${active === id ? ' on' : ''}" href="#admin${id ? '/' + id : ''}">${icon(ic, 16)}<span>${esc(a(key))}</span></a>`;
  return `<nav class="adm-tabs">${tab('', 'tab.names', 'sparkles')}${tab('app', 'tab.app', 'smartphone')}${tab('messages', 'tab.messages', 'megaphone')}${tab('stats', 'tab.stats', 'chart-column')}</nav>`;
}

const head = (title, sub, extra = '') => `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${extra}</div>`;

/* ------------------------------ app settings ----------------------------- */

async function appPage(ctx) {
  const d = await ctx.api('GET', '/admin/app');
  const dev = Object.fromEntries(d.devices.map((x) => [x.platform, x]));
  const card = (p) => {
    const s = d.settings[p];
    const info = dev[p];
    return `<section class="panel"><div class="panel-h">${icon('smartphone', 20)}<h2>${esc(a('up.' + p))}</h2><span class="chip ${s.on ? 'granted' : ''}">${esc(a(s.on ? 'up.on' : 'up.off'))}</span></div>
      <div class="adm-big"><b dir="ltr">${s.on ? num(s.build) : '—'}</b><span>${esc(a('up.build'))}</span></div>
      <div class="stack">
        <label class="field"><span class="label">${esc(a('up.build'))}</span><input class="input" name="${p}-build" dir="ltr" inputmode="numeric" pattern="[0-9]*" maxlength="9" style="max-width:200px" value="${s.build ? esc(s.build) : ''}"><span class="hint">${esc(a('up.buildHint.' + p))}</span></label>
        <label class="adm-check"><input type="checkbox" name="${p}-on"${s.on ? ' checked' : ''}><span>${esc(a('up.enable'))}</span></label>
        <label class="field"><span class="label">${esc(a('up.url'))}</span><input class="input" name="${p}-url" dir="ltr" type="url" maxlength="300" placeholder="https://" value="${esc(s.url)}"></label>
        <p class="hint">${esc(a('up.devices'))}: <b dir="ltr">${info ? num(info.n) : 0}</b>${info ? ` · ${esc(a('up.range'))}: <b dir="ltr">${info.minBuild === info.maxBuild ? num(info.maxBuild) : num(info.minBuild) + ' – ' + num(info.maxBuild)}</b>` : ''}</p>
      </div></section>`;
  };
  ctx.shell(`${adminTabs('app')}${head(a('app.title'), a('app.sub'))}
    <form id="adx-app" novalidate>
    <section class="panel"><div class="panel-h">${icon('globe', 20)}<h2>${esc(a('site.h'))}</h2></div>
      <label class="field"><span class="label">${esc(a('site.label'))}</span><input class="input" name="siteUrl" dir="ltr" type="url" maxlength="200" placeholder="${esc(d.origin)}" value="${esc(d.settings.siteUrl)}"></label>
      <p class="hint" style="margin-top:8px">${esc(a('site.current'))}: <b dir="ltr">${esc(d.settings.siteUrl || d.origin)}</b></p>
      <p class="hint" style="margin-top:6px">${esc(a('site.hint'))}</p></section>
    <h2 class="adm-group">${esc(a('up.h'))}</h2>
    <div class="adm-two">${card('ios')}${card('android')}</div>
    <p class="hint" style="margin:12px 2px">${esc(a('up.note'))}</p>
    <div><button type="submit" class="btn btn-primary">${esc(a('save'))}</button></div>
    </form>`);
  ctx.$('#adx-app').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const plat = (p) => ({ on: f[p + '-on'].checked, build: f[p + '-build'].value.trim() === '' ? 0 : Number(f[p + '-build'].value), url: f[p + '-url'].value.trim() });
    try {
      await ctx.api('POST', '/admin/app', { ios: plat('ios'), android: plat('android'), siteUrl: f.siteUrl.value.trim() });
      ctx.toast(a('saved'));
      ctx.rerender();
    } catch (ex) { ctx.toast(ctx.errText(ex), true); }
  });
}

/* -------------------------------- messages ------------------------------- */

const toLocal = (ts) => {
  if (!ts) return '';
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocal = (v) => (v ? Math.floor(new Date(v).getTime() / 1000) || 0 : 0);
let editingId = '';

async function messagesPage(ctx) {
  const d = await ctx.api('GET', '/admin/app');
  const cur = d.messages.find((m) => m.id === editingId) || null;
  if (!cur) editingId = '';
  const stateOf = (m) => (!m.active ? 'paused' : m.endsAt && m.endsAt <= d.now ? 'ended' : m.startsAt > d.now ? 'scheduled' : 'live');
  const chip = { live: 'granted', paused: 'rejected', ended: 'rejected', scheduled: '' };
  const when = (m) => [m.startsAt ? ctx.fmtDate(m.startsAt) : '', m.endsAt ? ctx.fmtDate(m.endsAt) : ''].filter(Boolean).join(' ← ');
  const push = d.push || { ios: { ready: false, devices: 0 }, android: { ready: false, devices: 0 } };
  const reach = (m) => ['ios', 'android'].filter((p) => (m.platform === 'all' || m.platform === p) && push[p].ready).reduce((n, p) => n + push[p].devices, 0);
  const canPush = (m) => ['ios', 'android'].some((p) => (m.platform === 'all' || m.platform === p) && push[p].ready);
  const pushLine = ['ios', 'android'].map((p) => `<span>${esc(platName(p))}: <b dir="ltr">${num(push[p].devices)}</b> · ${esc(a(push[p].ready ? 'msg.pushReady' : 'msg.pushNotReady'))}</span>`).join('');
  const list = d.messages.length ? d.messages.map((m) => {
    const st = stateOf(m);
    return `<div class="adm-row"><div style="min-width:0;flex:1">
        <b>${esc(m.title.ar || m.title.en)}</b> <span class="chip ${chip[st]}">${esc(a('msg.' + st))}</span> <span class="chip">${esc(m.platform === 'all' ? a('msg.all') : platName(m.platform))}</span>
        <div class="ct-note">${esc(m.body.ar || m.body.en)}</div>
        <div class="ct-meta"><span>${esc(ctx.fmtDate(m.createdAt))}</span>${when(m) ? `<span>${esc(when(m))}</span>` : ''}<span>${esc(a('msg.seen'))}: <b dir="ltr">${num(m.seen)}</b></span>${m.link ? `<span>${esc(a('msg.clicks'))}: <b dir="ltr">${num(m.clicks)}</b></span>` : ''}${m.pushedAt ? `<span>${esc(a('msg.pushed'))} ${esc(ctx.fmtDate(m.pushedAt))}: ${esc(a('msg.pushSent'))} <b dir="ltr">${num(m.pushSent)}</b> · ${esc(a('msg.pushFailed'))} <b dir="ltr">${num(m.pushFailed)}</b></span>` : ''}</div></div>
      <div class="ct-actions">${st === 'live' && !m.pushedAt && canPush(m) ? `<button type="button" class="btn btn-ghost btn-sm" data-x="push" data-id="${esc(m.id)}">${icon('megaphone', 16)}${esc(a('msg.push'))}</button>` : ''}<button type="button" class="btn btn-ghost btn-sm" data-x="edit" data-id="${esc(m.id)}">${esc(a('msg.edit'))}</button>
        <button type="button" class="btn btn-ghost btn-sm" data-x="toggle" data-id="${esc(m.id)}">${esc(a(m.active ? 'msg.pause' : 'msg.resume'))}</button>
        <button type="button" class="btn btn-ghost btn-sm btn-icon" data-x="del" data-id="${esc(m.id)}" aria-label="${esc(a('msg.del'))}" title="${esc(a('msg.del'))}">${icon('trash-2', 16)}</button></div></div>`;
  }).join('') : `<p class="hint">${esc(a('msg.none'))}</p>`;
  const v = cur || { title: { ar: '', en: '' }, body: { ar: '', en: '' }, link: '', platform: 'all', startsAt: 0, endsAt: 0 };
  const opt = (val, label) => `<option value="${val}"${v.platform === val ? ' selected' : ''}>${esc(label)}</option>`;
  ctx.shell(`${adminTabs('messages')}${head(a('msg.title'), a('msg.sub'))}
    <section class="panel"><div class="panel-h">${icon('megaphone', 20)}<h2>${esc(a(cur ? 'msg.edit' : 'msg.new'))}</h2></div>
      <form class="stack" id="adx-msg" novalidate>
        <div class="adm-two">
          <label class="field"><span class="label">${esc(a('msg.titleAr'))}</span><input class="input" name="titleAr" dir="rtl" maxlength="80" value="${esc(v.title.ar)}"></label>
          <label class="field"><span class="label">${esc(a('msg.titleEn'))}</span><input class="input" name="titleEn" dir="ltr" maxlength="80" value="${esc(v.title.en)}"></label>
          <label class="field"><span class="label">${esc(a('msg.bodyAr'))}</span><textarea class="textarea" name="bodyAr" dir="rtl" rows="4" maxlength="600">${esc(v.body.ar)}</textarea></label>
          <label class="field"><span class="label">${esc(a('msg.bodyEn'))}</span><textarea class="textarea" name="bodyEn" dir="ltr" rows="4" maxlength="600">${esc(v.body.en)}</textarea></label>
        </div>
        <p class="hint">${esc(a('msg.oneLang'))}</p>
        <label class="field"><span class="label">${esc(a('msg.link'))}</span><input class="input" name="link" dir="ltr" type="url" maxlength="300" placeholder="https://" value="${esc(v.link)}"></label>
        <div class="adm-three">
          <label class="field"><span class="label">${esc(a('msg.platform'))}</span><select class="select" name="platform">${opt('all', a('msg.all'))}${opt('ios', a('up.ios'))}${opt('android', a('up.android'))}</select></label>
          <label class="field"><span class="label">${esc(a('msg.start'))}</span><input class="input" name="startsAt" type="datetime-local" dir="ltr" value="${toLocal(v.startsAt)}"></label>
          <label class="field"><span class="label">${esc(a('msg.end'))}</span><input class="input" name="endsAt" type="datetime-local" dir="ltr" value="${toLocal(v.endsAt)}"></label>
        </div>
        <div class="up-actions"><button type="submit" class="btn btn-primary">${esc(a(cur ? 'msg.update' : 'msg.send'))}</button>${cur ? `<button type="button" class="btn btn-ghost" data-x="cancel">${esc(a('msg.cancel'))}</button>` : ''}</div>
        <p class="hint">${esc(a('msg.note'))}</p>
      </form></section>
    <section class="panel"><div class="panel-h">${icon('megaphone', 20)}<h2>${esc(a('msg.list'))}</h2></div><div class="ct-meta" style="margin-bottom:12px"><span><b>${esc(a('msg.pushTitle'))}</b> · ${esc(a('msg.pushDevices'))}</span>${pushLine}</div><div class="adm-list" id="adx-list">${list}</div></section>`);
  const body = (m, over = {}) => ({ id: m.id, titleAr: m.title.ar, titleEn: m.title.en, bodyAr: m.body.ar, bodyEn: m.body.en, link: m.link, platform: m.platform, startsAt: m.startsAt, endsAt: m.endsAt, active: m.active, ...over });
  ctx.$('#adx-msg').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.target).entries());
    try {
      const startsAt = fromLocal(f.startsAt);
      const draft = { platform: f.platform };
      const later = startsAt * 1000 > Date.now();
      // a new message is also a notification. Asked before anything is saved: a notification cannot be taken back
      const notifies = !cur && canPush(draft);
      if (notifies && !(await ctx.confirmDialog({ title: a('msg.pubAsk'), body: later ? a('msg.pubLater') : a('msg.pubNow').replace('{n}', num(reach(draft))), ok: a('msg.pubOk') }))) return;
      const saved = await ctx.api('POST', '/admin/message', { id: cur ? cur.id : undefined, titleAr: f.titleAr, titleEn: f.titleEn, bodyAr: f.bodyAr, bodyEn: f.bodyEn, link: f.link.trim(), platform: f.platform, startsAt: fromLocal(f.startsAt), endsAt: fromLocal(f.endsAt), active: cur ? cur.active : true });
      editingId = '';
      if (saved && saved.pushed) {
        ctx.toast(a('msg.pubSent'));
        // the numbers arrive as the batches finish
        setTimeout(() => { if (location.hash === '#admin/messages') ctx.rerender(); }, 4000);
      } else ctx.toast(a(notifies && later ? 'msg.pubScheduled' : 'saved'));
      ctx.rerender();
    } catch (ex) { ctx.toast(ctx.errText(ex), true); }
  });
  ctx.$('#adx-root').addEventListener('click', async (e) => {
    const el = e.target.closest('[data-x]');
    if (!el) return;
    const m = d.messages.find((x) => x.id === el.dataset.id);
    try {
      if (el.dataset.x === 'cancel') { editingId = ''; return ctx.rerender(); }
      if (!m) return;
      if (el.dataset.x === 'edit') { editingId = m.id; await ctx.rerender(); window.scrollTo(0, 0); return; }
      if (el.dataset.x === 'toggle') await ctx.api('POST', '/admin/message', body(m, { active: !m.active }));
      if (el.dataset.x === 'push') {
        if (!(await ctx.confirmDialog({ title: a('msg.pushAsk'), body: a('msg.pushBody').replace('{n}', num(reach(m))), ok: a('msg.push') }))) return;
        await ctx.api('POST', '/admin/push', { id: m.id });
        ctx.toast(a('msg.pushStarted'));
        // the numbers arrive as the batches finish
        setTimeout(() => { if (location.hash === '#admin/messages') ctx.rerender(); }, 4000);
      }
      if (el.dataset.x === 'del') {
        if (!(await ctx.confirmDialog({ title: a('msg.delAsk'), body: a('msg.delBody'), ok: a('msg.del'), danger: true }))) return;
        await ctx.api('POST', '/admin/message', { id: m.id, remove: true });
        if (editingId === m.id) editingId = '';
      }
      ctx.rerender();
    } catch (ex) { ctx.toast(ctx.errText(ex), true); }
  });
}

/* ------------------------------- statistics ------------------------------ */

let statsRange = 30;

function bars(days, key, color) {
  const max = Math.max(1, ...days.map((d) => d[key]));
  const w = 720, h = 150, pad = 4;
  const bw = (w - pad * 2) / days.length;
  const rects = days.map((d, i) => {
    const bh = Math.round((d[key] / max) * (h - 26));
    return `<rect x="${(pad + i * bw + bw * 0.14).toFixed(1)}" y="${h - 18 - bh}" width="${(bw * 0.72).toFixed(1)}" height="${Math.max(bh, d[key] ? 2 : 0)}" rx="${Math.min(4, bw * 0.3).toFixed(1)}" fill="${color}"><title>${d.day}: ${d[key]}</title></rect>`;
  }).join('');
  const total = days.reduce((s, d) => s + d[key], 0);
  return `<svg class="adm-chart" viewBox="0 0 ${w} ${h}" role="img" preserveAspectRatio="none"><line x1="0" y1="${h - 17.5}" x2="${w}" y2="${h - 17.5}" stroke="#E6E2D9"/>${rects}</svg>
    <div class="adm-axis" dir="ltr"><span>${days[0].day.slice(5)}</span><span>${days[days.length - 1].day.slice(5)}</span></div>
    <p class="hint"><span>${esc(a('st.total'))}: <b dir="ltr">${num(total)}</b></span> · <span>${esc(a('st.peak'))}: <b dir="ltr">${num(max === 1 && !total ? 0 : max)}</b></span></p>`;
}

function table(headers, rows) {
  if (!rows.length) return `<p class="hint">${esc(a('st.empty'))}</p>`;
  return `<div class="adm-table-wrap"><table class="adm-table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function share(rows, label) {
  const total = rows.reduce((s, r) => s + r.n, 0) || 1;
  if (!rows.length) return `<p class="hint">${esc(a('st.empty'))}</p>`;
  return `<div class="adm-shares">${rows.map((r) => `<div class="adm-share"><span>${esc(label(r.k))}</span><div class="adm-share-bar"><i style="width:${Math.max(2, Math.round((r.n / total) * 100))}%"></i></div><b dir="ltr">${num(r.n)}</b></div>`).join('')}</div>`;
}

function countryName(code) {
  if (!code || code === 'ZZ') return a('unknown');
  try { return new Intl.DisplayNames([getLang() === 'en' ? 'en' : 'ar'], { type: 'region' }).of(code) || code; } catch { return code; }
}

async function statsPage(ctx) {
  const d = await ctx.api('GET', '/admin/stats?range=' + statsRange);
  const sum = (k) => d.days.reduce((s, x) => s + x[k], 0);
  const kpi = (label, value, sub = '') => `<div class="adm-kpi"><span>${esc(label)}</span><b dir="ltr">${num(value)}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const inRange = (k) => `<span dir="ltr">+${num(sum(k))}</span> ${esc(a('st.inRange'))}`;
  const chips = [7, 30, 90].map((n) => `<button type="button" class="adm-tab${d.range === n ? ' on' : ''}" data-x="range" data-v="${n}">${esc(a('st.d' + n))}</button>`).join('');
  const panel = (title, ic, inner) => `<section class="panel"><div class="panel-h">${icon(ic, 20)}<h2>${esc(title)}</h2></div>${inner}</section>`;
  ctx.shell(`${adminTabs('stats')}${head(a('st.title'), a('st.sub'), `<button type="button" class="btn btn-ghost btn-sm" data-x="csv">${esc(a('st.csv'))}</button>`)}
    <div class="adm-tabs sub">${chips}</div>
    <div class="adm-kpis">
      ${kpi(a('st.users'), d.totals.users, inRange('users'))}${kpi(a('st.cards'), d.totals.cards, inRange('cards'))}
      ${kpi(a('st.views'), d.totals.views, inRange('views'))}${kpi(a('st.saves'), d.totals.saves, inRange('saves'))}
      ${kpi(a('st.devices'), d.totals.devices, inRange('newDevices'))}${kpi(a('st.active7'), d.totals.active7)}
      ${kpi(a('st.contacts'), d.totals.contacts, inRange('contacts'))}${kpi(a('st.requests'), d.totals.requests)}
    </div>
    <div class="adm-two">
      ${panel(a('st.cActive'), 'smartphone', bars(d.days, 'active', '#0A5C4C'))}
      ${panel(a('st.cNewDev'), 'smartphone', bars(d.days, 'newDevices', '#14A085'))}
      ${panel(a('st.cUsers'), 'user-plus', bars(d.days, 'users', '#E8B44C'))}
      ${panel(a('st.cViews'), 'chart-column', bars(d.days, 'views', '#3B6FD9'))}
    </div>
    <div class="adm-two">
      ${panel(a('st.platforms'), 'smartphone', table([a('st.platform'), a('st.count'), a('st.active7')], d.platforms.map((p) => [esc(platName(p.k)), `<span dir="ltr">${num(p.n)}</span>`, `<span dir="ltr">${num(p.active)}</span>`])))}
      ${panel(a('st.langs'), 'globe', share(d.langs, (k) => (k === 'en' ? 'English' : 'العربية')))}
      ${panel(a('st.versions'), 'smartphone', table([a('st.platform'), a('st.version'), a('st.build'), a('st.count')], d.versions.map((v) => [esc(platName(v.platform)), `<span dir="ltr">${esc(v.version || '—')}</span>`, `<span dir="ltr">${num(v.build)}</span>`, `<span dir="ltr">${num(v.n)}</span>`])))}
      ${panel(a('st.countries'), 'globe', share(d.countries, countryName))}
    </div>
    ${panel(a('st.top'), 'contact', table([a('st.card'), a('st.views'), a('st.saves')], d.topCards.map((c) => [`<a href="/${esc(c.slug)}" target="_blank" rel="noopener" dir="ltr">/${esc(c.slug)}</a>`, `<span dir="ltr">${num(c.views)}</span>`, `<span dir="ltr">${num(c.saves)}</span>`])))}
    ${panel(a('st.days'), 'chart-column', table([a('st.day'), a('st.newUsers'), a('st.newCards'), a('st.active'), a('st.newDev'), a('st.views'), a('st.saves')], [...d.days].reverse().map((x) => [`<span dir="ltr">${x.day}</span>`, x.users, x.cards, x.active, x.newDevices, x.views, x.saves].map((c, i) => (i ? `<span dir="ltr">${num(c)}</span>` : c)))) + `<p class="hint" style="margin-top:10px">${esc(a('st.since'))}</p>`)}`);
  ctx.$('#adx-root').addEventListener('click', (e) => {
    const el = e.target.closest('[data-x]');
    if (!el) return;
    if (el.dataset.x === 'range') { statsRange = Number(el.dataset.v); ctx.rerender(); }
    if (el.dataset.x === 'csv') {
      const lines = ['day,new_users,new_cards,active_devices,new_devices,card_views,contact_saves,visitor_details', ...d.days.map((x) => [x.day, x.users, x.cards, x.active, x.newDevices, x.views, x.saves, x.contacts].join(','))];
      ctx.download(`bcard-stats-${d.days[d.days.length - 1].day}.csv`, new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    }
  });
}

const PAGES = { app: appPage, messages: messagesPage, stats: statsPage };
export const isAdminPage = (name) => Object.prototype.hasOwnProperty.call(PAGES, name);

/** Draws one admin page. ctx.shell(html) puts it on screen inside #adx-root. */
export async function renderAdminPage(name, ctx) {
  try {
    await PAGES[name](ctx);
  } catch (ex) {
    ctx.toast(ctx.errText(ex), true);
  }
}
