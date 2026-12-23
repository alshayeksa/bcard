// Generates migrations/seed_premium.sql: names that are reserved as premium links.
// Rule-based categories (1-3 characters, 4-digit numbers) are handled in code, not listed here.
import fs from 'node:fs';
const L = {
  name: `mohammed mohammad muhammad mohamed mohamad muhammed ahmed ahmad abdullah abdallah abdulaziz abdulrahman abdelrahman abdulrahim abdulkarim abdulmajeed abdulmalik abdulelah abdullatif abdulwahab
    khalid khaled fahad fahd faisal faysal saud sultan salman saleh salih saad saeed said sami samir sameer salem salim turki talal tariq tarek thamer nasser naser nawaf naif nayef majed majid mansour mishal meshal mishari
    bandar badr bader bassam basil yousef yousuf yusuf youssef yasser yaser yazeed yazid ibrahim ismail ishaq omar umar othman osman usman hassan hasan hussein hussain husain hamad hamed hamza hani hisham hatem
    waleed walid wael ziyad ziad zaid zayed rayan ryan rakan rashed rashid riyad mazen mazin maher marwan mustafa moustafa mahmoud mahmud adel adil anas amer amr ammar ayman aiman ali alaa essam emad imad
    jaber jamal jasser jawad karim kareem kamal qasim kassem ghazi ghanem musaed mutaib mohsen muhannad murad nabil nader nizar tamim taha younis yahya zakaria fawaz firas feras fouad dhafer daifallah
    sara sarah noura nora norah noor nour fatima fatimah aisha aysha maryam mariam mona muna maha hind hanan huda hoda reem rim lama lamia layla laila lina leen dana dalal dina amal amani asma abeer arwa
    rana rania razan ruba rahaf raghad ghada jawaher joud jood jana haifa hessa hissa munira mashael manal mai may nada najla nouf shahad shaima shaikha wafa yara zainab zeinab khadija latifa lulwa
    john james robert michael william david richard joseph thomas charles daniel matthew anthony mark paul steven andrew george kevin brian edward peter alex alexander adam sam samuel henry jack oliver harry noah liam lucas
    mary patricia jennifer linda elizabeth susan jessica karen nancy lisa emma olivia sophia emily anna maria laura julia kate sophie
    alshaye alsaud alrajhi alotaibi alqahtani alghamdi alzahrani aldosari alharbi alshehri almutairi alanazi alshammari alsubaie alomari alamri albalawi aljohani alyami almalki alsharif alkhaldi`,
  job: `ceo cfo cto coo cmo cio ciso founder cofounder owner president chairman director manager admin administrator boss chief head lead partner principal executive officer
    doctor dentist surgeon nurse pharmacist therapist physician clinic lawyer attorney advocate judge notary engineer architect designer developer programmer coder analyst consultant advisor adviser
    accountant auditor banker broker trader investor realtor agent teacher professor trainer coach mentor tutor lecturer student author writer editor journalist reporter photographer
    artist musician singer actor producer pilot captain chef barista driver mechanic electrician plumber contractor builder tailor barber stylist
    sales marketing finance legal human-resources recruiter recruitment hiring secretary assistant receptionist supervisor coordinator specialist expert freelancer entrepreneur
    mudeer modeer tabeeb doktor muhami muhandis mustashar mohami`,
  place: `saudi saudi-arabia saudiarabia riyadh jeddah jiddah makkah mecca madinah medina dammam khobar alkhobar dhahran jubail yanbu tabuk abha khamis hail qassim buraydah unaizah taif najran jazan jizan baha aljouf arar sakaka hofuf alahsa ahsa qatif neom diriyah alula
    kuwait bahrain manama qatar doha emirates dubai abudhabi abu-dhabi sharjah ajman oman muscat yemen sanaa iraq baghdad jordan amman syria damascus lebanon beirut palestine jerusalem quds gaza
    egypt cairo alexandria sudan khartoum libya tripoli tunisia tunis algeria algiers morocco rabat casablanca marrakech turkey istanbul ankara iran tehran pakistan india china japan korea
    london paris berlin madrid rome moscow newyork new-york washington california texas canada toronto australia sydney europe africa asia america gulf khaleej arab arabia middle-east mena`,
  generic: `business businesses card cards bcard vcard company corp corporation group holding office work jobs career careers info information infos hello contact contacts official verified vip gold premium pro plus elite prime
    sales support service services customer customers client clients team staff member members partner partners shop store market mall trade trading invest investment money bank banking pay payment wallet
    tech technology software digital online internet web website site app apps mobile phone email mail news media press blog video photo design creative studio agency consulting consultancy academy school university
    health medical hospital pharmacy care beauty fashion food restaurant cafe coffee travel tourism hotel real-estate realestate property cars auto law legal security energy oil gas
    smart future vision vision2030 leader leaders king prince sheikh shaikh emir royal government gov ministry king-salman islam muslim quran allah love life world global international arabic english
    best first number one free cheap deal offer`,
  brand: `aramco saudi-aramco sabic stc mobily zain alrajhi al-rajhi alrajhibank snb alahli ncb riyadbank riyad-bank sabb alinma albilad aljazira samba maaden saudia flynas flyadeal riyadhair riyadh-air pif misk kacst kaust ksu kfupm
    absher tawakkalna nafath sdaia zatca monshaat mcit moh moe moi mofa sama cma gosi hrsdf neom-company redsea roshn qiddiya almarai savola jarir extra panda othaim tamimi nahdi aldawaa bupa tawuniya elm thiqah tamara tabby stcpay urpay
    emirates etihad etisalat du emaar adnoc mubadala qatar-airways qnb ooredoo kfh nbk agility careem talabat noon namshi souq
    google alphabet gmail youtube android apple iphone microsoft windows office365 azure amazon aws meta facebook instagram whatsapp twitter tiktok snapchat linkedin telegram netflix spotify tesla spacex openai chatgpt anthropic claude gemini nvidia intel amd samsung huawei xiaomi sony lg nokia ibm oracle sap cisco dell hp lenovo adobe salesforce uber airbnb paypal visa mastercard amex stripe
    toyota honda nissan hyundai kia ford bmw mercedes audi lexus porsche ferrari cocacola coca-cola pepsi nestle mcdonalds starbucks kfc ikea nike adidas zara hm gucci rolex louis-vuitton chanel dior
    cloudflare github hihello linktree fifa uefa nba un who unesco`,
};
const seen = new Set();
const rows = [];
for (const [cat, text] of Object.entries(L)) {
  for (const w of text.split(/\s+/).filter(Boolean)) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/.test(w)) throw new Error('bad slug ' + w);
    if (seen.has(w)) continue;
    seen.add(w);
    rows.push(`('${w}','${cat}')`);
  }
}
let sql = '';
for (let i = 0; i < rows.length; i += 100) sql += `INSERT OR IGNORE INTO premium_names (slug, category) VALUES ${rows.slice(i, i + 100).join(',')};\n`;
fs.writeFileSync('migrations/seed_premium.sql', sql);
const counts = {}; for (const r of rows) { const c = r.split("'")[3]; counts[c] = (counts[c] || 0) + 1; }
console.log(rows.length, 'names', JSON.stringify(counts));
