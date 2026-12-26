// One table of interface texts for both native apps.
// Writes android/.../L10nTable.kt and ios/Bcard/L10nTable.swift, then checks that every key used in the
// Kotlin and Swift sources exists.   Usage: node scripts/gen-app-strings.mjs
import fs from 'node:fs';
import path from 'node:path';

// key: [Arabic, English]
const S = {
  'app.tagline': ['بطاقة أعمالك الرقمية', 'Your digital business card'],
  'app.sub': ['أنشئ بطاقتك بالعربية والإنجليزية وشاركها برابط أو رمز QR', 'Create your card in Arabic and English and share it by link or QR code'],
  'app.retry': ['إعادة المحاولة', 'Try again'],
  'app.offline': ['تعذّر الاتصال', 'No connection'],
  'app.offlineBody': ['تحقق من اتصالك بالإنترنت ثم أعد المحاولة.', 'Check your internet connection and try again.'],

  'c.cancel': ['إلغاء', 'Cancel'],
  'c.ok': ['موافق', 'OK'],
  'c.save': ['حفظ', 'Save'],
  'c.delete': ['حذف', 'Delete'],
  'c.back': ['رجوع', 'Back'],
  'c.close': ['إغلاق', 'Close'],
  'c.copy': ['نسخ', 'Copy'],
  'c.copied': ['تم النسخ', 'Copied'],
  'c.more': ['المزيد', 'More'],
  'c.arabic': ['العربية', 'Arabic'],
  'c.english': ['الإنجليزية', 'English'],
  'c.send': ['إرسال', 'Send'],

  'auth.login': ['تسجيل الدخول', 'Log in'],
  'auth.signup': ['إنشاء حساب', 'Create account'],
  'auth.name': ['الاسم', 'Name'],
  'auth.email': ['البريد الإلكتروني', 'Email'],
  'auth.password': ['كلمة المرور', 'Password'],
  'auth.passwordHint': ['8 أحرف على الأقل', 'At least 8 characters'],
  'auth.show': ['إظهار كلمة المرور', 'Show password'],
  'auth.hide': ['إخفاء كلمة المرور', 'Hide password'],
  'auth.loginTitle': ['مرحباً بعودتك', 'Welcome back'],
  'auth.signupTitle': ['أنشئ بطاقتك في دقيقة', 'Create your card in a minute'],
  'auth.toSignup': ['ليس لديك حساب؟ أنشئ حساباً', 'No account? Create one'],
  'auth.toLogin': ['لديك حساب؟ سجّل الدخول', 'Have an account? Log in'],
  'auth.terms': ['حسابك يعمل في التطبيق وعلى الموقع', 'Your account works in the app and on'],

  'up.title': ['يتوفر تحديث ضروري', 'An update is required'],
  'up.body': ['حدّث bcard لتواصل استخدام بطاقاتك ومشاركتها.', 'Update bcard to keep using and sharing your cards.'],
  'up.button': ['تحديث', 'Update'],
  'up.noLink': ['حدّث التطبيق من المتجر ثم افتحه من جديد.', 'Update the app from the store, then open it again.'],
  'msg.open': ['عرض التفاصيل', 'View details'],
  'push.askTitle': ['تفعيل الإشعارات؟', 'Turn on notifications?'],
  'push.askBody': ['نرسل لك تنبيهات مهمة وعروضًا من bcard. يمكنك إيقافها متى شئت من الإعدادات.', 'We send important notices and offers from bcard. You can turn them off any time in Settings.'],
  'push.enable': ['تفعيل', 'Turn on'],
  'push.later': ['ليس الآن', 'Not now'],
  'push.denied': ['الإشعارات موقوفة من إعدادات الجهاز. فعّلها هناك أولًا.', 'Notifications are off in the device settings. Turn them on there first.'],
  'push.channel': ['رسائل bcard', 'bcard messages'],
  'set.notifications': ['الإشعارات', 'Notifications'],
  'set.push': ['إشعارات bcard', 'bcard notifications'],
  'set.pushHint': ['تنبيهات مهمة وعروض. يمكنك إيقافها في أي وقت.', 'Important notices and offers. You can turn them off any time.'],

  'tab.cards': ['بطاقاتي', 'My cards'],
  'tab.settings': ['الإعدادات', 'Settings'],

  'home.new': ['بطاقة جديدة', 'New card'],
  'home.empty': ['لا توجد بطاقات بعد', 'No cards yet'],
  'home.emptyBody': ['أنشئ بطاقتك الأولى وشاركها خلال دقيقة.', 'Create your first card and share it in a minute.'],
  'home.views': ['مشاهدة', 'views'],
  'home.saves': ['حفظ', 'saves'],
  'home.open': ['عرض', 'View'],
  'home.edit': ['تعديل', 'Edit'],
  'home.share': ['مشاركة', 'Share'],
  'home.untitled': ['بطاقة بلا اسم', 'Untitled card'],
  'home.hello': ['أهلاً', 'Hello'],

  'card.save': ['حفظ جهة الاتصال', 'Save contact'],
  'card.saveAr': ['حفظ جهة الاتصال بالعربية', 'Save contact in Arabic'],
  'card.saveEn': ['حفظ جهة الاتصال بالإنجليزية', 'Save contact in English'],
  'card.call': ['اتصال', 'Call'],
  'card.whatsapp': ['واتساب', 'WhatsApp'],
  'card.email': ['بريد', 'Email'],
  'card.website': ['الموقع', 'Website'],
  'card.address': ['العنوان', 'Address'],
  'card.yourName': ['اسمك هنا', 'Your name'],
  'card.shareCard': ['مشاركة البطاقة', 'Share card'],
  'card.shareLink': ['مشاركة الرابط', 'Share link'],
  'card.copyLink': ['نسخ الرابط', 'Copy link'],
  'card.qr': ['رمز QR', 'QR code'],
  'card.qrCaption': ['امسح الرمز لفتح البطاقة', 'Scan to open the card'],
  'card.openWeb': ['فتح في المتصفح', 'Open in browser'],
  'card.delete': ['حذف البطاقة', 'Delete card'],
  'card.deleteAsk': ['حذف هذه البطاقة؟', 'Delete this card?'],
  'card.deleteBody': ['سيتوقف رابطها عن العمل ولا يمكن التراجع.', 'Its link will stop working. This cannot be undone.'],
  'card.deleted': ['حُذفت البطاقة', 'Card deleted'],
  'card.saveImage': ['حفظ الصورة في المعرض', 'Save image to gallery'],
  'card.imageSaved': ['حُفظت صورة البطاقة في المعرض', 'Card image saved to your gallery'],
  'card.imageFailed': ['تعذّر حفظ الصورة', 'Could not save the image'],
  'card.preview': ['معاينة', 'Preview'],
  'card.previewNote': ['معاينة قبل الحفظ', 'Preview before saving'],
  'card.noApp': ['لا يوجد تطبيق يفتح هذا', 'No app can open this'],
  'card.preparing': ['جارٍ التجهيز…', 'Preparing…'],

  't.mobile': ['جوال', 'Mobile'],
  't.work': ['عمل', 'Work'],
  't.home': ['منزل', 'Home'],
  't.fax': ['فاكس', 'Fax'],
  't.personal': ['شخصي', 'Personal'],

  'ed.title': ['تعديل البطاقة', 'Edit card'],
  'ed.saved': ['تم حفظ البطاقة', 'Card saved'],
  'ed.discardAsk': ['تجاهل التغييرات؟', 'Discard changes?'],
  'ed.discardBody': ['لديك تغييرات لم تُحفظ.', 'You have unsaved changes.'],
  'ed.discard': ['تجاهل', 'Discard'],
  'ed.keep': ['متابعة التعديل', 'Keep editing'],
  'ed.sBasic': ['البيانات الأساسية', 'Basic details'],
  'ed.fieldsLang': ['لغة الحقول', 'Fields language'],
  'ed.langNote': ['اكتب بياناتك باللغتين ليختار الزائر لغته. لغة واحدة تكفي.', 'Fill both languages so visitors can choose. One language is enough.'],
  'ed.name': ['الاسم الكامل', 'Full name'],
  'ed.jobTitle': ['المسمى الوظيفي', 'Job title'],
  'ed.company': ['الشركة / جهة العمل', 'Company'],
  'ed.dept': ['القسم', 'Department'],
  'ed.bio': ['نبذة مختصرة', 'Short bio'],
  'ed.address': ['العنوان', 'Address'],
  'ed.map': ['رابط الموقع على الخريطة', 'Map link'],
  'ed.sImages': ['الصورة والشعار', 'Photo and logo'],
  'ed.photo': ['الصورة الشخصية', 'Profile photo'],
  'ed.photoHint': ['تظهر في الدائرة فوق الاسم', 'Shown in the circle above the name'],
  'ed.logo': ['شعار الجهة', 'Company logo'],
  'ed.logoHint': ['يظهر في زاوية أعلى البطاقة', 'Shown in the top corner of the card'],
  'ed.choose': ['اختيار صورة', 'Choose image'],
  'ed.change': ['تغيير', 'Change'],
  'ed.remove': ['إزالة', 'Remove'],
  'ed.uploading': ['جارٍ الرفع…', 'Uploading…'],
  'ed.sPhones': ['أرقام الهاتف', 'Phone numbers'],
  'ed.phone': ['رقم الهاتف', 'Phone number'],
  'ed.addPhone': ['إضافة رقم', 'Add number'],
  'ed.wa': ['متاح على واتساب', 'Available on WhatsApp'],
  'ed.sEmails': ['البريد الإلكتروني', 'Email addresses'],
  'ed.addEmail': ['إضافة بريد', 'Add email'],
  'ed.sLinks': ['الروابط', 'Links'],
  'ed.link': ['الرابط', 'Link'],
  'ed.linkLabel': ['العنوان الظاهر (اختياري)', 'Label (optional)'],
  'ed.addLink': ['إضافة رابط', 'Add link'],
  'ed.sSocials': ['حسابات التواصل', 'Social accounts'],
  'ed.socialHint': ['اسم المستخدم أو الرابط', 'Username or link'],
  'ed.sLook': ['المظهر والرابط', 'Appearance and link'],
  'ed.theme': ['لون البطاقة', 'Card colour'],
  'ed.defLang': ['لغة البطاقة الافتراضية', 'Default card language'],
  'ed.slug': ['رابط البطاقة', 'Card link'],
  'ed.slugHint': ['أحرف إنجليزية صغيرة وأرقام وشرطة، من 4 إلى 30. الروابط الأقصر والأسماء الشائعة مميزة.', 'Lowercase English letters, digits and hyphens, 4 to 30 characters. Shorter links and common names are premium.'],
  'ed.slugChecking': ['جارٍ التحقق…', 'Checking…'],
  'ed.slugOk': ['الرابط متاح', 'This link is available'],
  'ed.type': ['النوع', 'Type'],
  'ed.max': ['وصلت إلى الحد الأقصى', 'Maximum reached'],

  'pr.premium': ['رابط مميز محجوز للبيع', 'Premium link, reserved for sale'],
  'pr.price': ['السعر', 'Price'],
  'pr.sar': ['ريال', 'SAR'],
  'pr.onRequest': ['السعر عند الطلب', 'Price on request'],
  'pr.request': ['اطلب هذا الاسم', 'Request this name'],
  'ed.slugHintApp': ['أحرف إنجليزية صغيرة وأرقام وشرطة، من 4 إلى 30.', 'Lowercase English letters, digits and hyphens, 4 to 30 characters.'],
  'pr.reserved': ['هذا الرابط محجوز. اختر رابطًا آخر', 'This link is reserved. Choose another one'],
  'pr.blocked': ['هذا الاسم محجوز وغير متاح للتسجيل', 'This name is reserved and not available'],
  'pr.suggest': ['متاح الآن:', 'Available now:'],
  'pr.use': ['استخدمه', 'Use it'],
  'pr.reqTitle': ['طلب رابط مميز', 'Request a premium link'],
  'pr.reqBody': ['سنتواصل معك لإتمام الشراء. اترك رقم جوالك لنتواصل معك.', 'We will contact you to complete the purchase. Leave your mobile number so we can reach you.'],
  'pr.phone': ['رقم الجوال', 'Mobile number'],
  'pr.note': ['ملاحظة (اختياري)', 'Note (optional)'],
  'pr.sent': ['تم إرسال طلبك، سنتواصل معك', 'Your request was sent. We will contact you'],
  'pr.mine': ['طلبات الروابط المميزة', 'Premium link requests'],
  'pr.none': ['لا توجد طلبات', 'No requests'],
  'pr.st.new': ['قيد المراجعة', 'Under review'],
  'pr.st.granted': ['تمت الموافقة', 'Approved'],
  'pr.st.rejected': ['مرفوض', 'Declined'],
  'pr.granted': ['ممنوح لك', 'Granted to you'],
  'pr.used': ['مستخدم', 'In use'],

  'set.account': ['الحساب', 'Account'],
  'set.name': ['الاسم', 'Name'],
  'set.editName': ['تعديل الاسم', 'Edit name'],
  'set.nameSaved': ['تم حفظ الاسم', 'Name saved'],
  'set.language': ['لغة التطبيق', 'App language'],
  'set.security': ['الأمان', 'Security'],
  'set.changePw': ['تغيير كلمة المرور', 'Change password'],
  'set.currentPw': ['كلمة المرور الحالية', 'Current password'],
  'set.newPw': ['كلمة المرور الجديدة', 'New password'],
  'set.pwChanged': ['تم تغيير كلمة المرور', 'Password changed'],
  'set.logout': ['تسجيل الخروج', 'Log out'],
  'set.logoutAsk': ['تسجيل الخروج من هذا الجهاز؟', 'Log out of this device?'],
  'set.logoutBody': ['ستحتاج إلى بريدك وكلمة المرور للدخول مجددًا.', 'You will need your email and password to log in again.'],
  'set.delete': ['حذف الحساب', 'Delete account'],
  'set.deleteBody': ['سيُحذف حسابك وجميع بطاقاتك وصورك نهائياً، وتتوقف روابطها عن العمل. اكتب كلمة المرور للتأكيد.', 'Your account, all your cards and images will be deleted permanently and their links will stop working. Enter your password to confirm.'],
  'set.deleted': ['تم حذف الحساب', 'Account deleted'],
  'set.about': ['حول', 'About'],
  'set.privacy': ['سياسة الخصوصية', 'Privacy policy'],
  'set.terms': ['شروط الاستخدام', 'Terms of use'],
  'set.support': ['الدعم والمساعدة', 'Help and support'],
  'auth.agree': ['بمتابعتك فأنت توافق على', 'By continuing you agree to the'],
  'auth.and': ['و', 'and'],
  'set.website': ['الموقع', 'Website'],
  'set.version': ['الإصدار', 'Version'],
  'set.danger': ['منطقة الخطر', 'Danger zone'],

  'e.name_invalid': ['اكتب اسمك (حرفان على الأقل)', 'Enter your name (at least 2 characters)'],
  'e.email_invalid': ['البريد الإلكتروني غير صحيح', 'That email address is not valid'],
  'e.password_short': ['كلمة المرور قصيرة (8 أحرف على الأقل)', 'Password is too short (at least 8 characters)'],
  'e.email_taken': ['هذا البريد مسجّل مسبقاً، سجّل الدخول', 'That email is already registered. Log in instead'],
  'e.bad_credentials': ['البريد أو كلمة المرور غير صحيحة', 'Wrong email or password'],
  'e.rate_limited': ['محاولات كثيرة، انتظر قليلاً ثم حاول', 'Too many attempts. Wait a little and try again'],
  'e.wrong_password': ['كلمة المرور الحالية غير صحيحة', 'The current password is wrong'],
  'e.unauthorized': ['انتهت الجلسة، سجّل الدخول من جديد', 'Your session ended. Log in again'],
  'e.slug_taken': ['رابط البطاقة مستخدم، اختر غيره', 'That card link is taken, pick another'],
  'e.slug_invalid': ['صيغة رابط البطاقة غير صحيحة', 'That card link format is not valid'],
  'e.slug_premium': ['هذا رابط مميز محجوز للبيع. اطلبه أو اختر غيره', 'That is a premium link reserved for sale. Request it or pick another'],
  'e.slug_blocked': ['هذا الاسم محجوز وغير متاح', 'That name is reserved and not available'],
  'e.request_exists': ['سبق أن طلبت هذا الاسم وطلبك قيد المراجعة', 'You already requested this name and it is under review'],
  'e.not_premium': ['هذا الاسم ليس مميزاً', 'That name is not premium'],
  'e.card_limit': ['وصلت إلى الحد الأقصى لعدد البطاقات (10).', 'You reached the maximum number of cards (10).'],
  'e.invalid_card': ['راجع الحقول المظللة', 'Check the highlighted fields'],
  'e.name_required': ['الاسم مطلوب بإحدى اللغتين', 'A name is required in at least one language'],
  'e.phone_invalid': ['رقم هاتف غير صحيح', 'Phone number is not valid'],
  'e.url_invalid': ['رابط غير صحيح', 'Link is not valid'],
  'e.social_invalid': ['اسم مستخدم أو رابط غير صحيح', 'Username or link is not valid'],
  'e.too_many': ['عدد العناصر أكبر من المسموح', 'Too many items'],
  'e.image_invalid': ['ملف الصورة غير مدعوم. استخدم JPG أو PNG', 'Unsupported image file. Use JPG or PNG'],
  'e.image_too_large': ['الصورة كبيرة جداً', 'The image is too large'],
  'e.network': ['تعذّر الاتصال بالخادم، تحقق من الإنترنت', 'Could not reach the server. Check your connection'],
  'e.server_error': ['حدث خطأ غير متوقع، حاول مرة أخرى', 'Something went wrong. Please try again'],
  'e.not_found': ['العنصر غير موجود', 'Item not found'],
};

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const q = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\$/g, '\\$') + '"';
const qs = (s) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
const keys = Object.keys(S);
for (const k of keys) if (!Array.isArray(S[k]) || S[k].length !== 2 || !S[k][0] || !S[k][1]) throw new Error('bad entry ' + k);

const kt = `package ai.alshaye.bcard

// مولَّد من scripts/gen-app-strings.mjs. لا تعدّله يدويًا.
internal val L10N_TABLE: Map<String, Array<String>> = hashMapOf(
${keys.map((k) => `    ${q(k)} to arrayOf(${q(S[k][0])}, ${q(S[k][1])}),`).join('\n')}
)
`;
const swift = `// مولَّد من scripts/gen-app-strings.mjs. لا تعدّله يدويًا.
let l10nTable: [String: [String]] = [
${keys.map((k) => `    ${qs(k)}: [${qs(S[k][0])}, ${qs(S[k][1])}],`).join('\n')}
]
`;
const ktFile = path.join(root, 'android/app/src/main/java/ai/alshaye/bcard/L10nTable.kt');
const swiftFile = path.join(root, 'ios/Bcard/L10nTable.swift');
fs.writeFileSync(ktFile, kt);
if (fs.existsSync(path.dirname(swiftFile))) fs.writeFileSync(swiftFile, swift);

// Every key the sources ask for must exist. Dynamic keys are built from these prefixes.
const dynamic = ['e.', 't.', 'pr.st.'];
function walk(dir, ext, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (f.name !== 'build') walk(p, ext, out); } else if (p.endsWith(ext) && !p.includes('L10nTable')) out.push(p);
  }
  return out;
}
const used = new Set();
let missing = 0;
for (const file of [...walk(path.join(root, 'android/app/src/main'), '.kt'), ...walk(path.join(root, 'ios/Bcard'), '.swift')]) {
  const src = fs.readFileSync(file, 'utf8');
  // Any quoted text shaped like a key counts, so keys chosen by an if/else are checked too. A trailing dot is a prefix.
  for (const m of src.matchAll(/"((?:app|c|auth|tab|home|card|ed|pr|set|up|msg|push|t|e)\.[a-zA-Z0-9_.]*[a-zA-Z0-9_])"/g)) {
    used.add(m[1]);
    if (!S[m[1]]) { missing++; console.log(`MISSING ${m[1]}  (${path.relative(root, file)})`); }
  }
}
const unused = keys.filter((k) => !used.has(k) && !dynamic.some((d) => k.startsWith(d)));
console.log(`${keys.length} texts written. ${used.size} keys used in sources, ${missing} missing, ${unused.length} unused${unused.length ? ': ' + unused.join(', ') : ''}`);
process.exit(missing ? 1 : 0);
