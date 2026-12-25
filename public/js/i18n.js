// UI strings and language switching for the landing page and the app.
const S = {
  ar: {
    'nav.login': 'تسجيل الدخول', 'nav.start': 'ابدأ مجاناً', 'nav.lang': 'English', 'nav.dashboard': 'لوحة التحكم',
    'hero.badge': 'بطاقة أعمال رقمية · عربي وإنجليزي',
    'hero.h1a': 'بطاقة أعمالك،', 'hero.h1b': 'في رابط واحد.',
    'hero.sub': 'أنشئ بطاقة أعمال رقمية أنيقة بالعربية والإنجليزية خلال دقيقة. شاركها برمز QR أو رابط، ودَع من يقابلك يحفظ بياناتك في هاتفه بضغطة واحدة.',
    'hero.cta': 'أنشئ بطاقتك الآن', 'hero.cta2': 'شاهد المزايا', 'hero.note': 'مجاناً · بدون تطبيق · تعمل على كل الهواتف',
    'f.title': 'كل ما تحتاجه بطاقة أعمال حديثة', 'f.sub': 'مصمّمة للسوق العربي من أول سطر، وليست ترجمة لمنتج أجنبي.',
    'f1.t': 'لغتان في بطاقة واحدة', 'f1.d': 'اكتب بياناتك بالعربية والإنجليزية، والزائر يبدّل بينهما بضغطة مع اتجاه صحيح للنص.',
    'f2.t': 'حفظ في جهات الاتصال', 'f2.d': 'زر واحد يضيف اسمك وأرقامك وبريدك وصورتك إلى هاتف iPhone أو Android.',
    'f3.t': 'رمز QR ورابط قصير', 'f3.d': 'رابط باسمك ورمز QR جاهز للطباعة أو العرض من شاشة هاتفك.',
    'f4.t': 'شاركها صورة', 'f4.d': 'نزّل بطاقتك صورة أنيقة فيها بياناتك ورمز QR، أو أرسلها مباشرة من هاتفك.',
    'f5.t': 'أكثر من رقم وأكثر من بطاقة', 'f5.d': 'أضف عدة أرقام وبُرُد ومواقع، وأنشئ بطاقة لكل دور أو شركة.',
    'f6.t': 'إحصاءات واضحة', 'f6.d': 'اعرف كم مرة فُتحت بطاقتك وكم مرة حُفظت بياناتك.',
    'h.title': 'ثلاث خطوات فقط', 'h1.t': 'سجّل', 'h1.d': 'اسمك وبريدك وكلمة مرور. لا شيء أكثر.',
    'h2.t': 'املأ بياناتك', 'h2.d': 'أضف المسمى الوظيفي وجهة العمل والأرقام والصورة، وشاهد المعاينة مباشرة.',
    'h3.t': 'شارك', 'h3.d': 'أرسل الرابط أو اعرض رمز QR. بطاقتك تتحدّث فور تعديلها.',
    'cta.t': 'جاهز لبطاقتك الرقمية؟', 'cta.d': 'دقيقة واحدة تكفي لإنشائها.', 'foot.rights': 'بطاقات أعمال رقمية',

    'auth.loginT': 'مرحباً بعودتك', 'auth.loginS': 'سجّل الدخول لإدارة بطاقاتك.', 'auth.signupT': 'أنشئ حسابك', 'auth.signupS': 'بطاقتك الأولى تُنشأ تلقائياً بعد التسجيل.',
    'auth.name': 'الاسم الكامل', 'auth.email': 'البريد الإلكتروني', 'auth.password': 'كلمة المرور', 'auth.passHint': '8 أحرف على الأقل',
    'auth.login': 'تسجيل الدخول', 'auth.signup': 'إنشاء الحساب', 'auth.toSignup': 'ليس لديك حساب؟', 'auth.toSignupL': 'أنشئ حساباً', 'auth.toLogin': 'لديك حساب؟', 'auth.toLoginL': 'سجّل الدخول',
    'auth.side': 'بطاقة واحدة تعرّف بك بالعربية والإنجليزية.', 'auth.welcome': 'تم إنشاء حسابك. أكمل بيانات بطاقتك ثم احفظ', 'auth.show': 'إظهار', 'auth.hide': 'إخفاء',

    'app.cards': 'بطاقاتي', 'app.contacts': 'جهات الاتصال', 'app.settings': 'الإعدادات', 'app.logout': 'خروج',
    'cards.title': 'بطاقاتي', 'cards.sub': 'أنشئ وعدّل وشارك بطاقاتك.', 'cards.new': 'بطاقة جديدة', 'cards.views': 'مشاهدة', 'cards.saves': 'حفظ', 'cards.leads': 'جهة اتصال',
    'cards.edit': 'تعديل', 'cards.view': 'عرض', 'cards.share': 'مشاركة', 'cards.delete': 'حذف', 'cards.untitled': 'بطاقة بدون اسم',
    'cards.confirmDel': 'حذف هذه البطاقة نهائياً؟ سيتوقف رابطها عن العمل.', 'cards.deleted': 'حُذفت البطاقة', 'cards.limit': 'وصلت إلى الحد الأقصى لعدد البطاقات (10).',
    'share.title': 'شارك بطاقتك', 'share.copy': 'نسخ الرابط', 'share.copied': 'تم نسخ الرابط', 'share.png': 'تنزيل PNG', 'share.svg': 'تنزيل SVG', 'share.open': 'فتح البطاقة',

    'ed.back': 'بطاقاتي', 'ed.save': 'حفظ', 'ed.saving': 'جارٍ الحفظ…', 'ed.saved': 'تم الحفظ', 'ed.dirty': 'تغييرات غير محفوظة', 'ed.clean': 'كل التغييرات محفوظة', 'ed.view': 'عرض البطاقة', 'ed.preview': 'معاينة', 'ed.editing': 'تعديل',
    'ed.leave': 'لديك تغييرات غير محفوظة. هل تريد المغادرة دون حفظ؟',
    'ed.sImages': 'الصورة والشعار', 'ed.photo': 'الصورة الشخصية', 'ed.logo': 'شعار الجهة', 'ed.photoHint': 'تظهر في الدائرة فوق الاسم', 'ed.logoHint': 'يظهر صغيراً في زاوية البطاقة', 'ed.upload': 'رفع صورة', 'ed.change': 'تغيير', 'ed.remove': 'إزالة', 'ed.uploading': 'جارٍ الرفع…',
    'ed.sBasic': 'المعلومات الأساسية', 'ed.name': 'الاسم', 'ed.jobTitle': 'المسمى الوظيفي', 'ed.company': 'الشركة / جهة العمل', 'ed.dept': 'القسم',
    'ed.ar': 'بالعربية', 'ed.en': 'English', 'ed.optional': 'اختياري',
    'ed.sPhones': 'أرقام الهاتف', 'ed.addPhone': 'إضافة رقم', 'ed.wa': 'واتساب', 'ed.phonePh': '+966 5X XXX XXXX',
    'ed.sEmails': 'البريد الإلكتروني', 'ed.addEmail': 'إضافة بريد',
    'ed.sLinks': 'المواقع والروابط', 'ed.addLink': 'إضافة رابط', 'ed.linkLabel': 'الوصف (مثل: الموقع الرسمي)',
    'ed.sAddress': 'العنوان', 'ed.address': 'العنوان', 'ed.map': 'رابط الخريطة', 'ed.mapPh': 'رابط Google Maps',
    'ed.sSocial': 'الشبكات الاجتماعية', 'ed.socialPh': 'اسم المستخدم أو الرابط',
    'ed.sBio': 'نبذة', 'ed.bio': 'نبذة قصيرة',
    'ed.sLook': 'المظهر والرابط', 'ed.theme': 'لون البطاقة', 'ed.defLang': 'اللغة الافتراضية للبطاقة', 'ed.slug': 'رابط البطاقة', 'ed.slugHint': 'أحرف إنجليزية صغيرة وأرقام وشرطة، من 4 إلى 30 حرفاً. الأقصر والأسماء الشائعة روابط مميزة.',
    'ed.slugOk': 'الرابط متاح', 'ed.slugTaken': 'الرابط مستخدم، اختر غيره', 'ed.slugBad': 'صيغة الرابط غير صحيحة',
    't.mobile': 'جوال', 't.work': 'عمل', 't.home': 'منزل', 't.fax': 'فاكس', 't.personal': 'شخصي',

    'ct.title': 'جهات الاتصال', 'ct.sub': 'من ترك بياناته عبر زر «تبادل جهات الاتصال» في بطاقاتك.', 'ct.empty': 'لا توجد جهات اتصال بعد', 'ct.emptyD': 'شارك بطاقتك، وستظهر هنا بيانات من يبادلك التواصل.',
    'ct.export': 'تصدير CSV', 'ct.save': 'حفظ', 'ct.delete': 'حذف', 'ct.confirmDel': 'حذف جهة الاتصال هذه؟', 'ct.from': 'عبر',
    'ct.cName': 'الاسم', 'ct.cPhone': 'الجوال', 'ct.cEmail': 'البريد', 'ct.cCompany': 'الشركة', 'ct.cNote': 'ملاحظة', 'ct.cDate': 'التاريخ', 'ct.cCard': 'البطاقة',

    'set.title': 'الإعدادات', 'set.profile': 'الحساب', 'set.uiLang': 'لغة الواجهة', 'set.saveProfile': 'حفظ', 'set.profileSaved': 'تم تحديث الحساب',
    'set.password': 'تغيير كلمة المرور', 'set.current': 'كلمة المرور الحالية', 'set.next': 'كلمة المرور الجديدة', 'set.changePass': 'تغيير كلمة المرور', 'set.passChanged': 'تم تغيير كلمة المرور',
    'set.danger': 'حذف الحساب', 'set.dangerD': 'يحذف حسابك وبطاقاتك نهائياً. لا يمكن التراجع.', 'set.delete': 'حذف حسابي نهائياً', 'set.confirmPass': 'اكتب كلمة المرور للتأكيد', 'set.deleted': 'تم حذف الحساب',
    'pr.premium': 'رابط مميز محجوز للبيع', 'pr.price': 'السعر', 'pr.sar': 'ريال', 'pr.onRequest': 'السعر عند الطلب', 'pr.request': 'اطلب هذا الاسم', 'pr.blocked': 'هذا الاسم محجوز وغير متاح للتسجيل',
    'pr.suggest': 'متاح الآن:', 'pr.use': 'استخدمه', 'pr.reqTitle': 'طلب رابط مميز', 'pr.reqBody': 'سنتواصل معك لإتمام الشراء. اترك رقم جوالك ليسهل الوصول إليك.', 'pr.phone': 'رقم الجوال', 'pr.note': 'ملاحظة (اختياري)',
    'pr.send': 'إرسال الطلب', 'pr.sent': 'تم إرسال طلبك، سنتواصل معك قريباً', 'pr.granted': 'روابط مميزة ممنوحة لك:',
    'ad.nav': 'الإدارة', 'ad.title': 'الأسماء المميزة', 'ad.sub': 'طلبات الشراء، الأسعار، والحجز والمنح.', 'ad.requests': 'طلبات الشراء', 'ad.noReq': 'لا توجد طلبات بعد.', 'ad.grant': 'منح', 'ad.reject': 'رفض', 'ad.del': 'حذف',
    'ad.st.new': 'جديد', 'ad.st.granted': 'مُنح', 'ad.st.rejected': 'مرفوض', 'ad.taken': 'الاسم مأخوذ', 'ad.prices': 'أسعار الفئات (ريال)', 'ad.priceHint': 'اترك السعر فارغاً ليظهر للمستخدم «السعر عند الطلب».', 'ad.save': 'حفظ', 'ad.saved': 'تم الحفظ',
    'ad.cat.short1': 'حرف واحد', 'ad.cat.short2': 'حرفان', 'ad.cat.short3': 'ثلاثة أحرف', 'ad.cat.numeric': 'أرقام من 4 خانات', 'ad.cat.name': 'أسماء شائعة', 'ad.cat.job': 'مناصب ومهن', 'ad.cat.place': 'مدن ودول', 'ad.cat.generic': 'كلمات عامة', 'ad.cat.brand': 'جهات وعلامات (غير معروضة للبيع)',
    'ad.rule': 'بالقاعدة', 'ad.names': 'اسم', 'ad.tools': 'فحص اسم، حجزه أو تسعيره', 'ad.slug': 'الاسم (الرابط)', 'ad.category': 'الفئة', 'ad.priceOne': 'سعر خاص (اختياري)', 'ad.check': 'فحص', 'ad.reserve': 'حجز / تسعير', 'ad.unreserve': 'إلغاء الحجز',
    'ad.grantTo': 'منح اسم لمستخدم', 'ad.email': 'بريد المستخدم', 'ad.grants': 'الأسماء الممنوحة', 'ad.noGrants': 'لم يُمنح أي اسم بعد.', 'ad.used': 'مستخدم', 'ad.unused': 'لم يُستخدم بعد', 'ad.revoke': 'سحب المنح',
    'ad.r.free': 'عادي ومتاح للجميع', 'ad.r.system': 'محجوز للنظام', 'ad.r.usedBy': 'مستخدم من', 'ad.r.premium': 'مميز', 'ad.r.grantedTo': 'ممنوح لـ', 'ad.totals': 'المستخدمون / البطاقات',
    'common.cancel': 'إلغاء', 'common.confirm': 'تأكيد', 'common.close': 'إغلاق', 'common.loading': 'جارٍ التحميل…',

    'e.slug_premium': 'هذا رابط مميز محجوز للبيع. اطلبه أو اختر غيره', 'e.slug_blocked': 'هذا الاسم محجوز وغير متاح', 'e.request_exists': 'سبق أن طلبت هذا الاسم وطلبك قيد المراجعة', 'e.forbidden': 'غير مصرّح', 'e.user_not_found': 'لا يوجد مستخدم مسجّل بهذا البريد', 'e.price_invalid': 'السعر غير صحيح', 'e.not_premium': 'هذا الاسم ليس مميزاً',
    'e.name_invalid': 'اكتب اسمك (حرفان على الأقل)', 'e.email_invalid': 'البريد الإلكتروني غير صحيح', 'e.password_short': 'كلمة المرور قصيرة (8 أحرف على الأقل)', 'e.email_taken': 'هذا البريد مسجّل مسبقاً، سجّل الدخول',
    'e.bad_credentials': 'البريد أو كلمة المرور غير صحيحة', 'e.rate_limited': 'محاولات كثيرة، انتظر قليلاً ثم حاول', 'e.wrong_password': 'كلمة المرور الحالية غير صحيحة', 'e.unauthorized': 'انتهت الجلسة، سجّل الدخول من جديد',
    'e.slug_taken': 'رابط البطاقة مستخدم، اختر غيره', 'e.slug_invalid': 'صيغة رابط البطاقة غير صحيحة', 'e.card_limit': 'وصلت إلى الحد الأقصى لعدد البطاقات (10).', 'e.invalid_card': 'راجع الحقول المظللة',
    'e.name_required': 'الاسم مطلوب بإحدى اللغتين', 'e.phone_invalid': 'رقم هاتف غير صحيح', 'e.url_invalid': 'رابط غير صحيح', 'e.social_invalid': 'اسم مستخدم أو رابط غير صحيح', 'e.too_many': 'عدد العناصر أكبر من المسموح',
    'e.url_invalid': 'الرابط غير صالح. يجب أن يبدأ بـ https://', 'e.build_invalid': 'رقم البناء غير صالح', 'e.push_done': 'هذه الرسالة أُرسلت كإشعار من قبل', 'e.push_not_live': 'الرسالة ليست ظاهرة الآن (متوقفة أو مجدولة أو منتهية)', 'e.push_unconfigured': 'مفاتيح إرسال الإشعارات غير مضبوطة لهذه المنصة', 'e.message_invalid': 'اكتب عنوانًا ونصًا للرسالة، وتأكد أن وقت النهاية بعد البداية', 'e.message_limit': 'وصلت الحد الأقصى للرسائل. احذف رسائل قديمة', 'e.bad_request': 'طلب غير صالح', 'e.image_invalid': 'ملف الصورة غير مدعوم. استخدم JPG أو PNG', 'e.image_too_large': 'الصورة كبيرة جداً', 'e.network': 'تعذّر الاتصال بالخادم، تحقق من الإنترنت', 'e.server_error': 'حدث خطأ غير متوقع، حاول مرة أخرى', 'e.not_found': 'العنصر غير موجود',
  },
  en: {
    'nav.login': 'Log in', 'nav.start': 'Start free', 'nav.lang': 'العربية', 'nav.dashboard': 'Dashboard',
    'hero.badge': 'Digital business card · Arabic & English',
    'hero.h1a': 'Your business card,', 'hero.h1b': 'in one link.',
    'hero.sub': 'Create an elegant digital business card in Arabic and English in a minute. Share it by QR code or link, and let people save your details to their phone in one tap.',
    'hero.cta': 'Create your card', 'hero.cta2': 'See the features', 'hero.note': 'Free · No app needed · Works on every phone',
    'f.title': 'Everything a modern business card needs', 'f.sub': 'Built for Arabic and English from the first line, not translated as an afterthought.',
    'f1.t': 'Two languages, one card', 'f1.d': 'Write your details in Arabic and English. Visitors switch in one tap, with correct text direction.',
    'f2.t': 'Save to contacts', 'f2.d': 'One button adds your name, numbers, email and photo to an iPhone or Android phone.',
    'f3.t': 'QR code and short link', 'f3.d': 'A link with your name and a QR code ready to print or show from your screen.',
    'f4.t': 'Share it as an image', 'f4.d': 'Download your card as a clean image with your details and QR code, or send it straight from your phone.',
    'f5.t': 'Several numbers, several cards', 'f5.d': 'Add multiple phones, emails and websites, and create a card for each role or company.',
    'f6.t': 'Clear stats', 'f6.d': 'See how often your card was opened and how often your contact was saved.',
    'h.title': 'Just three steps', 'h1.t': 'Sign up', 'h1.d': 'Your name, email and a password. Nothing more.',
    'h2.t': 'Fill in your details', 'h2.d': 'Add your job title, company, numbers and photo, and watch the live preview.',
    'h3.t': 'Share', 'h3.d': 'Send the link or show the QR code. Your card updates the moment you edit it.',
    'cta.t': 'Ready for your digital card?', 'cta.d': 'One minute is all it takes.', 'foot.rights': 'Digital business cards',

    'auth.loginT': 'Welcome back', 'auth.loginS': 'Log in to manage your cards.', 'auth.signupT': 'Create your account', 'auth.signupS': 'Your first card is created right after you sign up.',
    'auth.name': 'Full name', 'auth.email': 'Email', 'auth.password': 'Password', 'auth.passHint': 'At least 8 characters',
    'auth.login': 'Log in', 'auth.signup': 'Create account', 'auth.toSignup': 'No account yet?', 'auth.toSignupL': 'Create one', 'auth.toLogin': 'Already have an account?', 'auth.toLoginL': 'Log in',
    'auth.side': 'One card that introduces you in Arabic and English.', 'auth.welcome': 'Account created. Complete your card, then save', 'auth.show': 'Show', 'auth.hide': 'Hide',

    'app.cards': 'My cards', 'app.contacts': 'Contacts', 'app.settings': 'Settings', 'app.logout': 'Log out',
    'cards.title': 'My cards', 'cards.sub': 'Create, edit and share your cards.', 'cards.new': 'New card', 'cards.views': 'views', 'cards.saves': 'saves', 'cards.leads': 'contacts',
    'cards.edit': 'Edit', 'cards.view': 'View', 'cards.share': 'Share', 'cards.delete': 'Delete', 'cards.untitled': 'Untitled card',
    'cards.confirmDel': 'Delete this card permanently? Its link will stop working.', 'cards.deleted': 'Card deleted', 'cards.limit': 'You reached the maximum number of cards (10).',
    'share.title': 'Share your card', 'share.copy': 'Copy link', 'share.copied': 'Link copied', 'share.png': 'Download PNG', 'share.svg': 'Download SVG', 'share.open': 'Open card',

    'ed.back': 'My cards', 'ed.save': 'Save', 'ed.saving': 'Saving…', 'ed.saved': 'Saved', 'ed.dirty': 'Unsaved changes', 'ed.clean': 'All changes saved', 'ed.view': 'View card', 'ed.preview': 'Preview', 'ed.editing': 'Edit',
    'ed.leave': 'You have unsaved changes. Leave without saving?',
    'ed.sImages': 'Photo and logo', 'ed.photo': 'Profile photo', 'ed.logo': 'Company logo', 'ed.photoHint': 'Shown in the circle above your name', 'ed.logoHint': 'Shown small in the corner of the card', 'ed.upload': 'Upload', 'ed.change': 'Change', 'ed.remove': 'Remove', 'ed.uploading': 'Uploading…',
    'ed.sBasic': 'Basic information', 'ed.name': 'Name', 'ed.jobTitle': 'Job title', 'ed.company': 'Company / organisation', 'ed.dept': 'Department',
    'ed.ar': 'بالعربية', 'ed.en': 'English', 'ed.optional': 'Optional',
    'ed.sPhones': 'Phone numbers', 'ed.addPhone': 'Add number', 'ed.wa': 'WhatsApp', 'ed.phonePh': '+966 5X XXX XXXX',
    'ed.sEmails': 'Email', 'ed.addEmail': 'Add email',
    'ed.sLinks': 'Websites and links', 'ed.addLink': 'Add link', 'ed.linkLabel': 'Label (e.g. Official website)',
    'ed.sAddress': 'Address', 'ed.address': 'Address', 'ed.map': 'Map link', 'ed.mapPh': 'Google Maps link',
    'ed.sSocial': 'Social networks', 'ed.socialPh': 'Username or link',
    'ed.sBio': 'About', 'ed.bio': 'Short bio',
    'ed.sLook': 'Appearance and link', 'ed.theme': 'Card colour', 'ed.defLang': 'Default card language', 'ed.slug': 'Card link', 'ed.slugHint': 'Lowercase English letters, digits and hyphens, 4 to 30 characters. Shorter links and common names are premium.',
    'ed.slugOk': 'Link is available', 'ed.slugTaken': 'That link is taken, pick another', 'ed.slugBad': 'That link format is not valid',
    't.mobile': 'Mobile', 't.work': 'Work', 't.home': 'Home', 't.fax': 'Fax', 't.personal': 'Personal',

    'ct.title': 'Contacts', 'ct.sub': 'People who left their details through “Exchange contact” on your cards.', 'ct.empty': 'No contacts yet', 'ct.emptyD': 'Share your card and the people who exchange details with you will appear here.',
    'ct.export': 'Export CSV', 'ct.save': 'Save', 'ct.delete': 'Delete', 'ct.confirmDel': 'Delete this contact?', 'ct.from': 'via',
    'ct.cName': 'Name', 'ct.cPhone': 'Mobile', 'ct.cEmail': 'Email', 'ct.cCompany': 'Company', 'ct.cNote': 'Note', 'ct.cDate': 'Date', 'ct.cCard': 'Card',

    'set.title': 'Settings', 'set.profile': 'Account', 'set.uiLang': 'Interface language', 'set.saveProfile': 'Save', 'set.profileSaved': 'Account updated',
    'set.password': 'Change password', 'set.current': 'Current password', 'set.next': 'New password', 'set.changePass': 'Change password', 'set.passChanged': 'Password changed',
    'set.danger': 'Delete account', 'set.dangerD': 'Permanently deletes your account and cards. This cannot be undone.', 'set.delete': 'Delete my account', 'set.confirmPass': 'Enter your password to confirm', 'set.deleted': 'Account deleted',
    'pr.premium': 'Premium link, reserved for sale', 'pr.price': 'Price', 'pr.sar': 'SAR', 'pr.onRequest': 'Price on request', 'pr.request': 'Request this name', 'pr.blocked': 'This name is reserved and not available',
    'pr.suggest': 'Available now:', 'pr.use': 'Use it', 'pr.reqTitle': 'Request a premium link', 'pr.reqBody': 'We will contact you to complete the purchase. Leave your mobile number so we can reach you.', 'pr.phone': 'Mobile number', 'pr.note': 'Note (optional)',
    'pr.send': 'Send request', 'pr.sent': 'Request sent. We will contact you soon', 'pr.granted': 'Premium links granted to you:',
    'ad.nav': 'Admin', 'ad.title': 'Premium names', 'ad.sub': 'Purchase requests, prices, reserving and granting.', 'ad.requests': 'Purchase requests', 'ad.noReq': 'No requests yet.', 'ad.grant': 'Grant', 'ad.reject': 'Reject', 'ad.del': 'Delete',
    'ad.st.new': 'New', 'ad.st.granted': 'Granted', 'ad.st.rejected': 'Rejected', 'ad.taken': 'Name is taken', 'ad.prices': 'Category prices (SAR)', 'ad.priceHint': 'Leave a price empty to show users “Price on request”.', 'ad.save': 'Save', 'ad.saved': 'Saved',
    'ad.cat.short1': 'One character', 'ad.cat.short2': 'Two characters', 'ad.cat.short3': 'Three characters', 'ad.cat.numeric': '4-digit numbers', 'ad.cat.name': 'Common names', 'ad.cat.job': 'Titles and professions', 'ad.cat.place': 'Cities and countries', 'ad.cat.generic': 'Generic words', 'ad.cat.brand': 'Organisations and brands (not for sale)',
    'ad.rule': 'by rule', 'ad.names': 'names', 'ad.tools': 'Check, reserve or price a name', 'ad.slug': 'Name (link)', 'ad.category': 'Category', 'ad.priceOne': 'Own price (optional)', 'ad.check': 'Check', 'ad.reserve': 'Reserve / price', 'ad.unreserve': 'Unreserve',
    'ad.grantTo': 'Grant a name to a user', 'ad.email': "User's email", 'ad.grants': 'Granted names', 'ad.noGrants': 'No names granted yet.', 'ad.used': 'in use', 'ad.unused': 'not used yet', 'ad.revoke': 'Revoke',
    'ad.r.free': 'Ordinary, open to everyone', 'ad.r.system': 'Reserved by the system', 'ad.r.usedBy': 'Used by', 'ad.r.premium': 'Premium', 'ad.r.grantedTo': 'Granted to', 'ad.totals': 'Users / cards',
    'common.cancel': 'Cancel', 'common.confirm': 'Confirm', 'common.close': 'Close', 'common.loading': 'Loading…',

    'e.slug_premium': 'That is a premium link reserved for sale. Request it or pick another', 'e.slug_blocked': 'That name is reserved and not available', 'e.request_exists': 'You already requested this name and it is under review', 'e.forbidden': 'Not allowed', 'e.user_not_found': 'No registered user has that email', 'e.price_invalid': 'That price is not valid', 'e.not_premium': 'That name is not premium',
    'e.name_invalid': 'Enter your name (at least 2 characters)', 'e.email_invalid': 'That email address is not valid', 'e.password_short': 'Password is too short (at least 8 characters)', 'e.email_taken': 'That email is already registered. Log in instead',
    'e.bad_credentials': 'Wrong email or password', 'e.rate_limited': 'Too many attempts. Wait a little and try again', 'e.wrong_password': 'The current password is wrong', 'e.unauthorized': 'Your session ended. Log in again',
    'e.slug_taken': 'That card link is taken, pick another', 'e.slug_invalid': 'That card link format is not valid', 'e.card_limit': 'You reached the maximum number of cards (10).', 'e.invalid_card': 'Check the highlighted fields',
    'e.name_required': 'A name is required in at least one language', 'e.phone_invalid': 'Phone number is not valid', 'e.url_invalid': 'Link is not valid', 'e.social_invalid': 'Username or link is not valid', 'e.too_many': 'Too many items',
    'e.url_invalid': 'Invalid link. It must start with https://', 'e.build_invalid': 'Invalid build number', 'e.push_done': 'This message was already sent as a notification', 'e.push_not_live': 'The message is not showing now (paused, scheduled or ended)', 'e.push_unconfigured': 'Notification keys are not set for this platform', 'e.message_invalid': 'Enter a title and text, and make sure the end time is after the start', 'e.message_limit': 'Message limit reached. Delete old messages', 'e.bad_request': 'Invalid request', 'e.image_invalid': 'Unsupported image file. Use JPG or PNG', 'e.image_too_large': 'The image is too large', 'e.network': 'Could not reach the server. Check your connection', 'e.server_error': 'Something went wrong. Please try again', 'e.not_found': 'Item not found',
  },
};

let current = 'ar';
try {
  const saved = localStorage.getItem('bcard.lang');
  current = saved === 'ar' || saved === 'en' ? saved : /^en/i.test(navigator.language || '') ? 'en' : 'ar';
} catch { /* storage blocked: keep Arabic */ }

const listeners = [];
export const getLang = () => current;
export const t = (key) => S[current][key] ?? S.ar[key] ?? key;
export const onLang = (fn) => listeners.push(fn);

export function applyI18n(root = document) {
  document.documentElement.lang = current;
  document.documentElement.dir = current === 'ar' ? 'rtl' : 'ltr';
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

export function setLang(lang) {
  current = lang === 'en' ? 'en' : 'ar';
  try { localStorage.setItem('bcard.lang', current); } catch { /* ignore */ }
  applyI18n();
  listeners.forEach((fn) => fn(current));
}
