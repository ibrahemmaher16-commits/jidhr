<div align="center">

# 🌿 جِذر (Jidhr 2.0)

**منصة ويب عربية للقراءة المنهجية، وبناء الوعي، والسكينة النفسية**  
*Arabic-First Systematic Reading, Knowledge-Building & Calm Study Web Platform*

[![Live Platform](https://img.shields.io/badge/Live_Platform-Jidhr_2.0-0E4D3B?style=for-the-badge&logo=googlecloud&logoColor=white)](https://jidhr-web-693542605153.europe-west2.run.app)
![React 19](https://img.shields.io/badge/React_19-TypeScript-0F172A?style=for-the-badge&logo=react&logoColor=61DAFB)
![Cloud Run](https://img.shields.io/badge/Google_Cloud_Run-Firestore-1E293B?style=for-the-badge&logo=firebase&logoColor=FFCA28)

**[← افتح منصة «جِذر ٢.٠» المباشرة](https://jidhr-web-693542605153.europe-west2.run.app)**

</div>

---

## عن «جِذر» | About Jidhr

«جِذر ٢.٠» منصة ويب عربية متكاملة صُمِّمت لتجاوز القراءة العشوائية وتشتّت الشاشات، وتحويل القراءة اليومية إلى **بناء معرفي متراكم وسكينة حقيقية**:

- **مسارات منهجية متدرّجة:** سبعة مسارات تأسيسية تغطي كسر التشتّت، البناء المنهجي، الذوق واللغة، الوعي الفكري والسنن، الأصول والتزكية، فقه النفس والسكينة، وواحة الشعر والأدب.
- **كتب كاملة خفيفة التحميل:** نصوص عربية محقّقة مقسّمة إلى حزم خفيفة (١٥ صفحة لكل حزمة) لفتحٍ فوري وتقليبٍ سلس دون ثِقَل.
- **قارئ عربي تحريري فاخر:** ٤ ثيمات مريحة للعين، ٣ خطوط عربية أصيلة، وضع التركيز الغامر، عارض أبيات شعرية بصدرٍ وعجز، حفظ دقيق لموضع الصفحة والسطر، ومؤقت سكينة هادئ.
- **تظليل حيّ ومعجم فوري:** تظليل ملوّن داخل النص (فائدة، قاعدة، سؤال، اقتباس) + شرح فوري للمفردات التراثية عند التحديد.
- **التثبيت المتباعد والخزانة المعرفية:** تحويل المصطلحات إلى بطاقات مراجعة متباعدة (`SM-2`)، وتصدير الفوائد إلى `Markdown / Obsidian`.
- **اختبارات، شهادات، ومجالس مدارسة:** اختبارات فهم للمحطات والكتب، شهادات إتمام عربية، بوصلة الدوائر الأربع للوعي، ومجالس قراءة جماعية.

---

## البنية التقنية | Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite 6, Modern CSS3 (RTL-Native) |
| **Backend** | Node.js 22, Express, Compression, Security Headers & Rate Limiting |
| **Auth & Database** | Firebase Authentication (Google + Email/Password) & Cloud Firestore |
| **Hosting** | Google Cloud Run (`europe-west2`) |

---

## التشغيل المحلي | Local Development

```bash
# Install dependencies
npm install

# Run development server (Vite + API)
npm run dev

# Type-check & build for production
npx tsc --noEmit && npm run build

# Start production server
node server.js
```

---

## التواصل | Contact

Built by **Ibrahim Maher** — [ibrahemmaher16@gmail.com](mailto:ibrahemmaher16@gmail.com)  
Live Web App: [https://jidhr-web-693542605153.europe-west2.run.app](https://jidhr-web-693542605153.europe-west2.run.app)
