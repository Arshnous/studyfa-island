/**
 * Studyfa Island — Ultra Pixel-Art Study Park Engine v3 (by Arshnous)
 * Handcrafted Stardew / Lo-Fi Studio-Ghibli inspired procedural pixel art:
 *   - 320×185 virtual pixel buffer rendered razor-sharp at 640×370 (exact 2× integer scale!)
 *   - Bayer 4×4 ordered dithering skies, 3-layer parallax horizon, shooting stars & sunbeams
 *   - Dark-outlined expressive characters (18×24), Persian rugs, swing-arm lamps, stacked books & pets
 *   - 'abadi'  : Enchanted campfire garden + ivy pergola + bulletin board + patrolling Mr. Abadi NPC with whip!
 *   - 'public' : Lakeside promenade with rounded pond, lotus, swimming koi, pier & distant lit skyline
 */
(() => {
  const VW = 320;
  const VH = 185;

  const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  const SKINS = ['#fde2c8', '#f1c29b', '#d99e73', '#a86e48', '#6f452c'];
  const SKIN_LABELS = ['روشن', 'گندمی', 'سبزه', 'برنزه', 'تیره'];

  const HAIR_COLORS = ['#1e1b26', '#5a3825', '#e4b34a', '#b84231', '#7c4dff', '#cbd5e1', '#38bdf8', '#f472b6'];
  const HAIR_COLOR_LABELS = ['مشکی', 'قهوه‌ای', 'طلایی', 'قرمز', 'بنفش', 'نقره‌ای', 'آبی', 'صورتی'];

  const HAIR_STYLES = ['کوتاه', 'بلند', 'فر', 'دم‌اسبی', 'مدرن', 'گوجه', 'چتری'];

  const OUTFITS = ['#10b981', '#6366f1', '#e11d48', '#f59e0b', '#ec4899', '#0ea5e9', '#475569', '#e2e8f0'];
  const OUTFIT_LABELS = ['زمردی', 'نیلی', 'شرابی', 'خردلی', 'صورتی', 'آسمانی', 'ذغالی', 'کرمی'];

  const OUTFIT_STYLES = ['هودی', 'راه‌راه', 'کت رسمی'];
  const EYE_STYLES = ['معمولی', 'مصمم', 'شاد', 'خواب‌آلود'];
  const ACCESSORIES = ['بدون', 'هدفون', 'عینک', 'کلاه', 'گوش گربه', 'شال‌گردن', 'آفتابی', 'گل سر'];
  const PETS = ['بدون', 'گربه', 'سگ', 'جغد', 'جوجه'];
  const PETS_LOCKED = true; // Temporarily locked for future rewards / premium unlock!

  const ABADI_LINES_LAZY = [
    'بیداری یا بیام بالا سرت؟!',
    'یه کم دیگه نخونی شلاقو می‌ارما!',
    'گوشیو بذار زمین تا نزدم تو سرت!',
    'کتک می‌خوای یا درس می‌خونی؟',
    'این چه وضعشه؟ پاشو سریع!',
    'حواسم هست که نمی‌خونیا!',
    'یالا که شلاقه! پاشو درستو بخون!',
    'چشاتو نبند، همه چی تو دوربینه!',
    'الان رقیبت ده تا تست زد، تو خوابی؟',
    'به خدا اسمِتو می‌ذارم تابلوی تنبلا!',
    'میزو گرم کردی یا درس می‌خونی؟!',
    'یک، دو، سه... تا شلاق نخوردی شروع کن!',
    'پت می‌خوای؟ پس شل نکن، ۷ روزه باید بترکونی!',
    'گربه، سگ، جغد یا جوجه؟ فقط مال قهرمانِ!',
    'بقیه دارن واسه پت می‌جنگن، تو چی؟!',
  ];
  const ABADI_LINES_STUDY = [
    'آفرین! شل نکنی چشمم روته!',
    'حواست پرت شه شلاق آماده‌ست!',
    'خوبه، ولی سرعتتو ببر بالا!',
    'اگه وایستی می‌زنما، ادامه بده!',
    'تستای امروز یادت نره!',
    'این شد! همین‌جوری بترکون!',
    'دمت گرم! ولی اگه پاشی استراحت کنی می‌فهمم!',
    'همین فرمون برو که قهرمان شی!',
    'باریکلا! یه لیوان آب بخور و ادامه بده!',
    'آره دیگه، باید ازت بترسن بقیه!',
    'این سرعت قشنگه، ولی کم نیاری یه وقت!',
    'اگه امشب بالای ۵ ساعت بزنی دمت گرم!',
    'نفر اول این ۷ روز یه پت خفن از من جایزه می‌گیره!',
    'همینجوری ادامه بدی پت جایزه‌تو گرفتی!',
  ];

  // 96 genuinely funny, relatable & textbook-verified 12th-grade Dini 3 dialogues (Lessons 1-5 from دینی.pdf)!
  const FARHANGIAN_DIALOGUES = [
    // ── درس ۱: هستی‌بخش (۲۰ دیالوگ) ──
    { ch: 'درس ۱', f: 'کارگر، اگه بی‌نهایت چرخ‌دنده بچرخه ولی موتور نباشه؟', k: 'میشه برنامه هفتگی من! همش می‌چرخه هیچی جلو نمیره!', pat: true },
    { ch: 'درس ۱', f: 'تسلسل علت‌ها چرا از نظر عقلی محاله قهرمان؟', k: 'چون اگه اولی نباشه هیچ‌کدوم نمیان، مثل حضور من اول صبح!', pat: false },
    { ch: 'درس ۱', f: 'مسجد گوهرشاد بعد ساخت از بنّا بی‌نیاز میشه، جهان چی؟', k: 'جهان مثل گوشی ۳ درصده، یه لحظه از مولّد جدا شه خاموشه!', pat: true },
    { ch: 'درس ۱', f: 'مثال مولّد برق و لامپ برای اثبات چیه کارگر؟', k: 'نیاز جهان تو بقا! یعنی خدا حتی الانم شارژمون می‌کنه!', pat: false },
    { ch: 'درس ۱', f: 'جامی گفت: ذات نایافته از هستی، بخش… ادامه بده!', k: 'منم بی‌خوابی کشیدم، الان انرژی نمی‌تونم ببخشم استاد!', pat: true },
    { ch: 'درس ۱', f: 'خشک ابری که بود ز آب تهی…', k: 'دقیقاً مثل خودکارم سر امتحان نهایی!', pat: false },
    { ch: 'درس ۱', f: 'کار بنّا تو ساختن مسجد واقعاً خلقت حساب میشه؟', k: 'نه استاد، فقط چینش و جابه‌جاییه؛ سنگ و گچو که نساخته!', pat: true },
    { ch: 'درس ۱', f: 'مولوی گفت: ما همه شیران ولی شیرِ عَلَم… یعنی چی؟', k: 'یعنی رو پرچمیم، باد بیاد حمله می‌کنیم! باد نباشه دراز می‌کشیم!', pat: false },
    { ch: 'درس ۱', f: 'آیه «کلّ یوم هو فی شأن» چی بهمون یادآوری می‌کنه؟', k: 'خدا هر لحظه دست‌اندرکار امریه، برعکس من که رو تختم!', pat: true },
    { ch: 'درس ۱', f: '«یا ایّها النّاس أنتم الفقراء الی الله» پیامش چیه؟', k: 'ما همه محتاج محضیم و فقط خدا غنیّ حمیده!', pat: false },
    { ch: 'درس ۱', f: 'افزایش خودشناسی چی میاره پسر گلم؟', k: 'درک بیشتر فقر و نیاز ← افزایش بندگی! آخ قربون نمودارش!', pat: true },
    { ch: 'درس ۱', f: 'چرا پیامبر با اون همه عظمت گفت «مرا چشم به‌هم‌زدنی به خودم وانگذار»؟', k: 'من که اگه یه ثانیه به خودم واگذار شم مستقیم میرم اینستا!', pat: false },
    { ch: 'درس ۱', f: '«الله نور السّماوات و الأرض» یعنی خدا مثل مهتابیه؟', k: 'استغفرالله استاد! یعنی خودش پیدا و آشکارکننده بقیه‌ست!', pat: true },
    { ch: 'درس ۱', f: 'دلی کز معرفت نور و صفا دید… بقیشو بگو!', k: 'به هر چیزی که دید اول خدا دید! حتی سر تست ریاضی!', pat: false },
    { ch: 'درس ۱', f: 'امام علی فرمود قبل و بعد و همراه هر چیزی چی دید؟', k: 'خدا رو! منم قبل و بعد آزمون فقط تراز منفی می‌بینم!', pat: true },
    { ch: 'درس ۱', f: 'چرا ذهن ما نمی‌تونه ذات و چیستی خدا رو بفهمه؟', k: 'چون ذهن ما محدوده، مثل ریختن اقیانوس تو استکان چایی!', pat: false },
    { ch: 'درس ۱', f: 'پیامبر فرمود در چی تفکر نکنیم کارگر؟', k: 'در ذات خدا! همین‌جوری مغزم رو فصل ۲ فیزیک هنگ کرده!', pat: true },
    { ch: 'درس ۱', f: 'با چشم مادی حتی کدوم نورها رو نمی‌بینیم؟', k: 'مادون‌قرمز و ماورای بنفش! چه برسه به خدا یا فرشته!', pat: false },
    { ch: 'درس ۱', f: 'پس خدا رو چطوری میشه دید؟ دنیا و آخرت!', k: 'با چشم قلب! نه با عینکِ ته‌استکانی من استاد!', pat: true },
    { ch: 'درس ۱', f: 'سعدی گفت: دوست نزدیک‌تر از من به من است…', k: 'وین عجب‌تر که من از وی دورم! دقیقاً مثل کتاب دینی‌م!', pat: false },

    // ── درس ۲: یگانهٔ بی‌همتا (۱۹ دیالوگ) ──
    { ch: 'درس ۲', f: 'مهم‌ترین اعتقاد دینی که روح همه احکامه چیه؟', k: 'توحید و یکتاپرستی! بدون اون بقیه مثل فایل بدون سیوه!', pat: true },
    { ch: 'درس ۲', f: 'با گفتن «لا إله إلّا الله» فقط یه شعار میدیم؟', k: 'نه بابا، کل حقوق اسلامی طرف به رسمیت شناخته میشه و زندگیش عوض میشه!', pat: false },
    { ch: 'درس ۲', f: 'توحید خالقیت رو تو یه جمله خلاصه کن ببینم!', k: 'فقط خدا خالقه و تو آفرینش هیچ شریکی نداره!', pat: true },
    { ch: 'درس ۲', f: 'وقتی خدا تنها خالقه، چرا تنها مالک هم هست؟', k: 'چون هر کی چیزی رو بسازه مال خودشه! منطقی‌تر از قیمت دلار!', pat: false },
    { ch: 'درس ۲', f: 'فرق توحید مالکیت با توحید ولایت چیه کارگر؟', k: 'مالکیت یعنی صاحبشه، ولایت یعنی فقط با اجازه اون میشه تصرف کرد!', pat: true },
    { ch: 'درس ۲', f: 'اگه خدا پیامبر رو ولیّ ما معرفی کنه یعنی ولایتشو واگذار کرده؟', k: 'نه! یعنی ایشون تو مسیر و مجرای ولایت خداست، نه رقیب!', pat: false },
    { ch: 'درس ۲', f: 'ربّ یعنی چی و چند بار تو قرآن اومده؟', k: 'مالکِ مدبّر و پرورش‌دهنده! بیش از ۹۰۰ بار اومده استاد!', pat: true },
    { ch: 'درس ۲', f: 'عبارت «ربّ العالمین» چند بار تو قرآن تکرار شده؟', k: 'بیش از ۴۰ بار! تازه تو هر نماز هم می‌گیمش!', pat: false },
    { ch: 'درس ۲', f: 'تو توحید ربوبیت پس باغبان و کشاورز کاره‌ای نیستن؟', k: 'چرا، ولی زارع اصلی و خالق قدرت اون باغبان خود خداست!', pat: true },
    { ch: 'درس ۲', f: 'چرا فرض دوتا یا چند خدا از ریشه غلطه؟', k: 'چون اگه یکی همه رو نساخته باشه پس ناقصه! دو تا مدیر تو یه کلاس!', pat: false },
    { ch: 'درس ۲', f: 'مثال دریای بی‌ساحل مال کدوم آیه و صفته کارگر؟', k: 'سوره رعد ۱۶، واحد قهّار! جای خالی واسه دریای دومی نمی‌ذاره!', pat: true },
    { ch: 'درس ۲', f: 'دعا و صدقه و صله‌رحم هرکدوم چه اثری دارن؟', k: 'دعا آمرزش، صدقه دفع بلا، صله‌رحم طول عمر! پکیج طلاییه!', pat: false },
    { ch: 'درس ۲', f: 'وقتی میرم پیش دکتر، دارم شرک می‌ورزم؟', k: 'نه استاد! خدا رابطه علیّت گذاشته؛ دکتر سبب مادیه به اذن خدا!', pat: true },
    { ch: 'درس ۲', f: 'توسّل به اولیای الهی کی میشه عین توحید و کی میشه شرک؟', k: 'به اذن خدا باشه توحیده، مستقل از خدا بدونی میشه شرک!', pat: false },
    { ch: 'درس ۲', f: 'توسّل فقط برای زمان زنده بودن پیامبره؟', k: 'نه، روح مطهر ایشون زنده‌ست مثل شهدا! بقره ۱۵۴!', pat: true },
    { ch: 'درس ۲', f: 'از قرآن یه مثال توسّل بیار جایزه ناز داری!', k: 'پسرهای یعقوب از پدرشون خواستن واسشون طلب آمرزش کنه!', pat: false },
    { ch: 'درس ۲', f: 'آیه ۶۴ سوره نساء درباره استغفار پیامبر چی میگه؟', k: 'اگه پیش پیامبر می‌اومدن و پیامبر دعا می‌کرد خدا توبه‌پذیر بود!', pat: true },
    { ch: 'درس ۲', f: 'کدوم جریان تندرو توسّل رو به غلط شرک می‌دونه؟', k: 'تکفیری‌ها! همونایی که بقیه مسلمونا رو الکی کافر می‌کنن!', pat: false },
    { ch: 'درس ۲', f: 'تبرک جستن به بارگاه اولیا رو علمای اسلام شرک می‌دونن؟', k: 'اصلاً و ابداً! جز همون تکفیری‌ها هیچ فرقه مسلمونی نمی‌گه!', pat: false },

    // ── درس ۳: توحید و سبک زندگی (۱۹ دیالوگ) ──
    { ch: 'درس ۳', f: 'تو بازار چطور یه کالا می‌خری کارگر؟ سبک زندگی هم همونه؟', k: 'دقیقاً! یه مغازه نمی‌رم، با فکر و دلیل بهترین جهان‌بینی رو برمی‌دارم!', pat: true },
    { ch: 'درس ۳', f: 'جهان‌بینی توحیدی یعنی فقط تو ذهنم بگم خدا هست؟', k: 'نه دیگه، توحید عملی یعنی رفتارت هم تو همون مسیر بچرخه!', pat: false },
    { ch: 'درس ۳', f: 'کی جلوی پادشاه حبشه آثار توحید عملی رو قشنگ توضیح داد؟', k: 'جعفربن ابی‌طالب پیش نجاشی! بدون پاورپوینت هم عالی بود!', pat: true },
    { ch: 'درس ۳', f: 'قبل اسلام مردم چطوری بودن که جعفر به نجاشی گفت؟', k: 'قوی ضعیفو می‌بلعید، بت می‌پرستیدن، پناه به بی‌پناه نمی‌دادن!', pat: false },
    { ch: 'درس ۳', f: 'توحید عملی چند بُعد داره و رابطه‌شون چطوره؟', k: 'فردی و اجتماعی! رابطه‌شون مثل من و کتابم دوسویه‌ست!', pat: true },
    { ch: 'درس ۳', f: 'آدم موحّد وقتی یه مشکل و سختی می‌بینه چیکار می‌کنه؟', k: 'بی‌حکمت نمی‌دونه، صبوره و پله موفقیتش می‌کنه! برعکس من که گریه می‌کنم!', pat: false },
    { ch: 'درس ۳', f: 'امام علی تو خطبه ۱۶۷ گفت حتی در برابر چیا مسئولیم؟', k: 'شهرها و آبادی‌ها و حتی چهارپایان! یعنی حیوون‌آزاری هم خط قرمزه!', pat: true },
    { ch: 'درس ۳', f: 'بت درون چیه و بت بیرون چیه پسر باهوش؟', k: 'بت درون هوای نفس، بت بیرون طاغوت و قدرت مادی! فرقان ۴۳!', pat: false },
    { ch: 'درس ۳', f: 'آیه «یعبد الله علی حرف» یعنی چه جور عبادتی کارگر؟', k: 'عبادت لب‌مرزی! خیر بیاد خوبه، امتحان سخت شه فرار می‌کنه!', pat: true },
    { ch: 'درس ۳', f: 'تهش اون آدمی که «علی حرف» عبادت می‌کنه چی گیرش میاد؟', k: 'خُسران المُبین! هم دنیا رو می‌بازه هم آخرتو!', pat: false },
    { ch: 'درس ۳', f: 'مهم‌ترین رکن یه جامعه توحیدی کدومه؟', k: 'حکومتش! بعدش اقتصاد و فرهنگ هم رنگ توحید می‌گیرن!', pat: true },
    { ch: 'درس ۳', f: 'جامعه توحیدی با دشمنان خدا و مسلمانان دوستی می‌کنه؟', k: 'نه، آیه ۱ ممتحنه! از مستضعفان حمایت می‌کنه و ظالمو پس می‌زنه!', pat: false },
    { ch: 'درس ۳', f: 'آدم امروزی دیگه بت سنگی نداره، پس از شرک آزاده؟', k: 'کجاش آزاده استاد! بتای جدید خیلی پیچیده‌تر و شیک‌ترن!', pat: true },
    { ch: 'درس ۳', f: 'اولین شرک مدرن تو جهان امروز چیه؟', k: 'طبیعتو ملک خودمون می‌دونیم و هر بلایی سر محیط‌زیست میاریم!', pat: false },
    { ch: 'درس ۳', f: 'کی قدیما عین قدرت‌طلبای امروز گفت «أنا ربکم الأعلى»؟', k: 'فرعون! نازعات ۲۴! عجب سقفی داشته اعتمادبه‌نفسش!', pat: true },
    { ch: 'درس ۳', f: 'دومین شرک جهان امروز چیه که گوشی منم توشه؟', k: 'غرق شدن تو هوی و هوس و زینت دنیا، جوری که جا واسه خدا نمی‌مونه!', pat: false },
    { ch: 'درس ۳', f: 'شهید مطهری گفت دنیا بده؟ یا یه چیز دیگه؟', k: 'گفت دنیا بد نیست، فقط کمه! آدمی واسه ۷۰ سال زندگی ساخته نشده!', pat: true },
    { ch: 'درس ۳', f: 'آیا میشه بُعد فردی توحیدو قبول داشت ولی اجتماعی‌شو نه؟', k: 'نه! این دو تا به هم وصلن، یکیش نباشه اون یکیم می‌لنگه!', pat: false },
    { ch: 'درس ۳', f: 'میزان تأثیر توحید عملی تو زندگی به چی بستگی داره؟', k: 'به درجه و شدت ایمان! ایمان قوی‌تر ← اثر عملی بیشتر!', pat: false },

    // ── درس ۴: فقط برای تو (۱۹ دیالوگ) ──
    { ch: 'درس ۴', f: '«قل انّ صلاتی و نسکی و محیای و مماتی…» ادامه بده!', k: 'لله ربّ العالمین! یعنی کل زندگیم فقط واسه توئه!', pat: true },
    { ch: 'درس ۴', f: 'پیامبر فرمود ورود شرک به دل از چی پنهان‌تره؟', k: 'از راه رفتن مورچه سیاه، شب تاریک، روی تخته سنگ سیاه! نینجا هم اینجوری نیست!', pat: false },
    { ch: 'درس ۴', f: 'حافظ چی گفت درباره مواظبت از دل؟', k: 'پاسبان حرم دل شده‌ام شب همه‌شب! آره استاد منم پاسبان یخچالم!', pat: true },
    { ch: 'درس ۴', f: 'اخلاص تو ارزش‌گذاری اعمال شبیه چیه؟', k: 'مثل عیار طلا! درصد خلوصش بره بالا ارزشش می‌ترکونه!', pat: false },
    { ch: 'درس ۴', f: 'هر عملی چند جزء داره و کدومش روحِ عمله؟', k: 'دو جزء؛ نیّت روحشه، شکل و ظاهر عمل کالبد بی‌جونش!', pat: true },
    { ch: 'درس ۴', f: '«نیّة المؤمن خیر من عمله» یعنی چی کارگر؟', k: 'نیّت مؤمن از عملش برتره! پس نیتت واسه کنکور پاک باشه!', pat: false },
    { ch: 'درس ۴', f: 'فرق «حُسن فاعلی» با «حُسن فعلی» رو تو یه جمله بگو!', k: 'فاعلی یعنی نیّت الهی، فعلی یعنی ظاهر و شیوه‌ش درست باشه!', pat: true },
    { ch: 'درس ۴', f: 'اگه یکی فقط واسه لاغر شدن روزه بگیره، کدوم حُسنو نداره؟', k: 'حُسن فاعلی نداره! یعنی ظاهرش روزه‌ست ولی نیّتش رژیمی‌یه!', pat: false },
    { ch: 'درس ۴', f: 'یه نفر واسه نماز جماعت رفت ولی مسجد بسته بود، ثواب داره؟', k: 'آره چون حُسن فاعلی داشته! خدا نیت پاکشو می‌خره!', pat: true },
    { ch: 'درس ۴', f: 'نقطه مقابل اخلاص چیه که کارو صفر می‌کنه؟', k: 'ریا! یعنی کارو واسه لایک و چشم مردم انجام بدی!', pat: false },
    { ch: 'درس ۴', f: 'اولین راه تقویت اخلاص چیه کارگر؟', k: 'افزایش معرفت به خدا! سعدی گفت هر که فکرت نکند نقش بود بر دیوار!', pat: true },
    { ch: 'درس ۴', f: 'کدوم نماز پیش خدا باارزش‌تره؟', k: 'نمازی که با معرفت و آگاهی باشه، نه حالت اتوپایلوت!', pat: false },
    { ch: 'درس ۴', f: 'امام علی فرمود «تمام اخلاص در چی جمع شده»؟', k: 'دوری از گناهان! چون گناه ریشه درخت اخلاصو می‌سوزونه!', pat: true },
    { ch: 'درس ۴', f: 'تو بین واجبات، کدومش واسه آزمون و تقویت اخلاص خاصه؟', k: 'روزه! حکمت ۲۵۲ نهج‌البلاغه! چون هیچ‌کس نمی‌فهمه واقعاً گرفتی یا نه!', pat: false },
    { ch: 'درس ۴', f: 'اگه ۴۰ روز کارت خالص برای خدا باشه چه اتفاقی میفته؟', k: 'چشمه‌های حکمت از دل رو زبون آدم جاری میشه! وای چه خفنه!', pat: true },
    { ch: 'درس ۴', f: 'مهم‌ترین میوه دوم درخت اخلاص چیه؟', k: 'نفوذناپذیری در برابر شیطان! حتی شیطان خودش اعتراف کرده!', pat: false },
    { ch: 'درس ۴', f: 'کدوم پیامبر مثال بارز مقام «مُخلَصین» تو قرآنه؟', k: 'حضرت یوسف! «برو این دام بر مرغی دگر نه»!', pat: true },
    { ch: 'درس ۴', f: 'میوه سوم اخلاص که تو ذهنمون هم نمیگنجه چیه؟', k: 'پاداش‌های وصف‌نشدنی و دیدار محبوب حقیقی! نهایِت آرزوی عارفان!', pat: false },
    { ch: 'درس ۴', f: '«فاعل الخیر خیر منه» یعنی چی پسر گل؟', k: 'انجام‌دهنده کار خوب از خود اون کار بهتره، شر هم برعکس!', pat: true },

    // ── درس ۵: قدرت پرواز (۱۹ دیالوگ) ──
    { ch: 'درس ۵', f: 'اختیار رو چطوری ثابت می‌کنیم؟ کلی برهان پیچیده لازمه؟', k: 'نه استاد، حقیقت وجدانیه! تو عمل حتی منکرش هم ازش استفاده می‌کنه!', pat: true },
    { ch: 'درس ۵', f: 'فرق ضربان قلبت با قدم زدن سمت یخچال چیه؟', k: 'ضربان غیر اختیاریه، ولی حمله به یخچال تماماً با اختیار خودمه!', pat: false },
    { ch: 'درس ۵', f: 'داستان دزد خرمای مولوی تو دفتر پنجم چی رو کوبید زمین؟', k: 'نظریه جبرو! تا چوب خورد گفت توبه کردم، اختیار است اختیار!', pat: true },
    { ch: 'درس ۵', f: 'سه تا شاهد وجدانی اختیار رو سریع بشمار!', k: 'تفکر و تصمیم، احساس رضایت یا پشیمانی، مسئولیت‌پذیری!', pat: false },
    { ch: 'درس ۵', f: '«این که فردا این کنم یا آن کنم» شاهد کدوم نشانه اختیاره؟', k: 'تفکر و تصمیم! مثل من که هر شب می‌گم فردا زیست بخونم یا فیزیک!', pat: true },
    { ch: 'درس ۵', f: '«هیچ گویی سنگ را فردا بیا؟» این بیت مال کدوم دلیله؟', k: 'مسئولیت‌پذیری! کسی از سنگ کلوخ که اختیار نداره مؤاخذه نمی‌کنه!', pat: false },
    { ch: 'درس ۵', f: '«انا هدیناه السبیل اما شاکراً و اما کفوراً» چی میگه؟', k: 'خدا راهو نشون داده، بقیش با ماست: سپاسگزار یا ناسپاس!', pat: true },
    { ch: 'درس ۵', f: 'معنای دقیق «قَدَر» و «تقدیر» چیه کارگر؟', k: 'اندازه و اندازه‌گرفتن! یعنی نقشه و ویژگی‌های جهان از علم خداست!', pat: false },
    { ch: 'درس ۵', f: 'خب پس «قَضا» چیه؟ حواست باشه قاطی نکنی!', k: 'به انجام رساندن و حتمی‌کردن! یعنی اجرا و تحققش به اراده خداست!', pat: true },
    { ch: 'درس ۵', f: 'نکته کنکوری! قضا و قدر تو عالم واقع از هم جدا میشن؟', k: 'نه استاد! فقط تفکیک ذهنیه؛ «کن فیکون» فاصله ندارن!', pat: false },
    { ch: 'درس ۵', f: 'اگه جهان قانونمند (قضا و قدر) نبود، اختیار چه وضعی داشت؟', k: 'بی‌معنا می‌شد! آب می‌خوردم شاید به جای تشنگی منفجر می‌شدم!', pat: true },
    { ch: 'درس ۵', f: 'امام علی وقتی از زیر دیوار کج بلند شد چی فرمود؟', k: 'از قضای الهی به قدر الهی پناه می‌برم! یعنی جای درستو انتخاب کن!', pat: false },
    { ch: 'درس ۵', f: 'آیا اختیار انسان بر خلاف تقدیر خداست؟', k: 'نه بابا! خود مختار بودن عین یکی از تقدیرای الهی واسه انسانه!', pat: true },
    { ch: 'درس ۵', f: 'مثال باغبان و خاک و آب و نور برای رویش گل چه نوع علتی‌ان؟', k: 'علل عرضی! هم‌ردیف و مستقل، مثل من و جزوه و قهوه!', pat: false },
    { ch: 'درس ۵', f: 'تو مثال نوشتن: روح ← اعصاب ← دست ← قلم، اینا چه علتی‌ان؟', k: 'علل طولی! هر مرتبه پایین‌تر وابسته به بالاییشه!', pat: true },
    { ch: 'درس ۵', f: 'پس اراده من با اراده خدا تو عرضه یا طول هم؟', k: 'در طول اراده خداست! هیچ منافاتی با هم ندارن!', pat: false },
    { ch: 'درس ۵', f: 'یه معلم آینده شاگردشو پیش‌بینی می‌کنه؛ علم خدا هم همینه؟', k: 'نه! علم خدا فقط آخر فیلمو نمی‌بینه، تک‌تک سکانس و انتخابای وسطشم می‌بینه!', pat: true },
    { ch: 'درس ۵', f: 'کسی که شکستاشو می‌ندازه گردن قضا و قدر چی کم داره؟', k: 'درک درست از اختیار! خودشو می‌زنه به بی‌خبری که تلاش نکنه!', pat: false },
    { ch: 'درس ۵', f: 'مثال دو نفر که با هم یه گلدونو بلند می‌کنن علل عرضیه یا طولی؟', k: 'عرضی! هر کدوم مستقیم و مستقل یه نیرو وارد می‌کنن!', pat: true },
  ];

  const MOBIN_LINES = [
    'جنگه!',
    'جنگیا کیان؟؟',
    'آدم حسابیا درس بخونید!',
    'کلاس انگیزشی منو می‌خواید؟',
  ];

  // Spacious 10 desk coordinates on 320×185 canvas
  const SEATS_ABADI = [
    { id: 0, x: 62, y: 101 },
    { id: 1, x: 112, y: 95 },
    { id: 2, x: 208, y: 95 },
    { id: 3, x: 264, y: 103 },
    { id: 4, x: 66, y: 154 },
    { id: 5, x: 114, y: 156 },
    { id: 6, x: 160, y: 164 },
    { id: 7, x: 216, y: 152 },
    { id: 8, x: 274, y: 148 },
    { id: 9, x: 160, y: 86 },
  ];

  const SEATS_PUBLIC = [
    { id: 0, x: 58, y: 98 },
    { id: 1, x: 114, y: 94 },
    { id: 2, x: 170, y: 94 },
    { id: 3, x: 226, y: 96 },
    { id: 4, x: 278, y: 104 },
    { id: 5, x: 132, y: 138 },
    { id: 6, x: 192, y: 142 },
    { id: 7, x: 252, y: 144 },
    { id: 8, x: 162, y: 166 },
    { id: 9, x: 274, y: 168 },
  ];

  const PALETTES = {
    morning: {
      sky: ['#4a90d9', '#7ec4ee', '#bce8f7', '#ffe8be'],
      mtn: '#739cb5', hillFar: '#4c8e6b', hillNear: '#3b7b56',
      grass: '#357845', grassMid: '#3f8a50', grassHi: '#56a360', grassDark: '#265c35',
      path: '#c4ab82', pathHi: '#d8c29e', pathEdge: '#8a7252',
      treeDark: '#164226', treeMid: '#246039', treeHi: '#3d884e', treeRim: '#9ce08f',
      cherryDark: '#a63e65', cherryMid: '#d96993', cherryHi: '#f9b3cc',
      waterDeep: '#1d5fa3', waterMid: '#3b82d6', waterLite: '#72b5f7', bank: '#255a36',
      celestial: '#fff4b8', halo: 'rgba(255,244,184,0.18)', isNight: false, lampGlow: 0.1,
      mist: 'rgba(255,245,220,0.22)', outline: '#1a2e22',
    },
    day: {
      sky: ['#1f6ec7', '#4ea7e8', '#8ad2f5', '#cceefb'],
      mtn: '#608fb0', hillFar: '#3d865e', hillNear: '#2e714b',
      grass: '#2e7240', grassMid: '#38854b', grassHi: '#4ea059', grassDark: '#1f532e',
      path: '#bfa276', pathHi: '#d4ba91', pathEdge: '#806848',
      treeDark: '#133d23', treeMid: '#205834', treeHi: '#367d46', treeRim: '#76c26c',
      cherryDark: '#a83e68', cherryMid: '#de6a96', cherryHi: '#fbc1d8',
      waterDeep: '#175496', waterMid: '#2b7bd4', waterLite: '#6ab4fa', bank: '#205431',
      celestial: '#ffe66d', halo: 'rgba(255,230,109,0.2)', isNight: false, lampGlow: 0.06,
      mist: 'rgba(220,245,255,0.12)', outline: '#13271a',
    },
    sunset: {
      sky: ['#1e1642', '#5b2a6e', '#c14b6a', '#f79c59'],
      mtn: '#3f2a52', hillFar: '#362e4b', hillNear: '#25393d',
      grass: '#214737', grassMid: '#295742', grassHi: '#3b6d4e', grassDark: '#163327',
      path: '#94745c', pathHi: '#b08e70', pathEdge: '#594235',
      treeDark: '#10241d', treeMid: '#1a382c', treeHi: '#30553e', treeRim: '#e69d5c',
      cherryDark: '#692544', cherryMid: '#a6446a', cherryHi: '#f08ea2',
      waterDeep: '#1d2b57', waterMid: '#483b6e', waterLite: '#d97a73', bank: '#173026',
      celestial: '#ffd080', halo: 'rgba(255,176,92,0.25)', isNight: true, lampGlow: 0.28,
      mist: 'rgba(247,160,100,0.16)', outline: '#121821',
    },
    night: {
      sky: ['#070b1e', '#0d1533', '#16244f', '#253769'],
      mtn: '#121e3b', hillFar: '#122238', hillNear: '#0e282c',
      grass: '#122e25', grassMid: '#183a2e', grassHi: '#245241', grassDark: '#0b1e19',
      path: '#5c4e43', pathHi: '#736254', pathEdge: '#352d28',
      treeDark: '#081814', treeMid: '#0e261f', treeHi: '#1b3f33', treeRim: '#4b7a8c',
      cherryDark: '#331630', cherryMid: '#592954', cherryHi: '#a35b8a',
      waterDeep: '#0c1f3a', waterMid: '#16345c', waterLite: '#2e5c8c', bank: '#0c211a',
      celestial: '#fff6cc', halo: 'rgba(255,240,180,0.2)', isNight: true, lampGlow: 0.42,
      mist: 'rgba(70,110,165,0.12)', outline: '#070b14',
    },
  };

  function hashName(name) {
    const s = String(name || '؟');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  function defaultAvatarFor(name) {
    const h = hashName(name);
    return {
      skin: h % SKINS.length,
      hairStyle: (h >>> 3) % HAIR_STYLES.length,
      hairColor: (h >>> 6) % HAIR_COLORS.length,
      outfit: (h >>> 9) % OUTFITS.length,
      outfitStyle: (h >>> 12) % OUTFIT_STYLES.length,
      eyes: 0,
      accessory: ((h >>> 14) % 8) < 5 ? (h >>> 17) % ACCESSORIES.length : 0,
      pet: 0,
    };
  }

  function clampAvatar(a, allowPetId = 0) {
    const d = a && typeof a === 'object' ? a : {};
    const rawPet = Math.max(0, Math.min(PETS.length - 1, Number(d.pet) || 0));
    const allowed = Math.max(0, Math.min(PETS.length - 1, Number(allowPetId) || 0));
    const petVal = !PETS_LOCKED ? rawPet : (rawPet > 0 && rawPet === allowed ? rawPet : 0);
    return {
      skin: Math.max(0, Math.min(SKINS.length - 1, Number(d.skin) || 0)),
      hairStyle: Math.max(0, Math.min(HAIR_STYLES.length - 1, Number(d.hairStyle) || 0)),
      hairColor: Math.max(0, Math.min(HAIR_COLORS.length - 1, Number(d.hairColor) || 0)),
      outfit: Math.max(0, Math.min(OUTFITS.length - 1, Number(d.outfit) || 0)),
      outfitStyle: Math.max(0, Math.min(OUTFIT_STYLES.length - 1, Number(d.outfitStyle) || 0)),
      eyes: Math.max(0, Math.min(EYE_STYLES.length - 1, Number(d.eyes) || 0)),
      accessory: Math.max(0, Math.min(ACCESSORIES.length - 1, Number(d.accessory) || 0)),
      pet: petVal,
    };
  }

  function serializeAvatar(a, allowPetId = 0) {
    const c = clampAvatar(a, allowPetId);
    return `s${c.skin}-h${c.hairStyle}-c${c.hairColor}-o${c.outfit}-u${c.outfitStyle}-e${c.eyes}-a${c.accessory}-p${c.pet}`;
  }

  function parseAvatar(str, fallbackName = '', allowPetId = 0) {
    const s = String(str || '').trim();
    const m2 = s.match(/^s(\d+)-h(\d+)-c(\d+)-o(\d+)-u(\d+)-e(\d+)-a(\d+)-p(\d+)$/);
    if (m2) {
      return clampAvatar({
        skin: Number(m2[1]), hairStyle: Number(m2[2]), hairColor: Number(m2[3]), outfit: Number(m2[4]),
        outfitStyle: Number(m2[5]), eyes: Number(m2[6]), accessory: Number(m2[7]), pet: Number(m2[8]),
      }, allowPetId);
    }
    const m1 = s.match(/^s(\d+)-h(\d+)-c(\d+)-o(\d+)-a(\d+)$/);
    if (m1) {
      return clampAvatar({
        skin: Number(m1[1]), hairStyle: Number(m1[2]), hairColor: Number(m1[3]), outfit: Number(m1[4]),
        accessory: Number(m1[5]), outfitStyle: 0, eyes: 0, pet: 0,
      }, allowPetId);
    }
    return defaultAvatarFor(fallbackName);
  }

  function autoTimeOfDay() {
    const hr = new Date().getHours();
    if (hr >= 6 && hr < 12) return 'morning';
    if (hr >= 12 && hr < 17) return 'day';
    if (hr >= 17 && hr < 20) return 'sunset';
    return 'night';
  }

  function hexRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function darken(hex, amt = 0.28) {
    const [r, g, b] = hexRgb(hex);
    return `rgb(${Math.max(0, Math.round(r * (1 - amt)))},${Math.max(0, Math.round(g * (1 - amt)))},${Math.max(0, Math.round(b * (1 - amt)))})`;
  }
  function lighten(hex, amt = 0.24) {
    const [r, g, b] = hexRgb(hex);
    const ch = (v) => Math.min(255, Math.round(v + (255 - v) * amt));
    return `rgb(${ch(r)},${ch(g)},${ch(b)})`;
  }

  const px = (ctx, x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  function drawDitheredSky(ctx, skyBands, height) {
    const n = skyBands.length;
    const segH = height / (n - 1);
    for (let y = 0; y < height; y++) {
      const fIdx = Math.min(n - 1.001, y / segH);
      const i = Math.floor(fIdx);
      const t = fIdx - i;
      const cA = skyBands[i], cB = skyBands[i + 1];
      if (t < 0.08) { px(ctx, 0, y, VW, 1, cA); continue; }
      if (t > 0.92) { px(ctx, 0, y, VW, 1, cB); continue; }
      px(ctx, 0, y, VW, 1, cA);
      ctx.fillStyle = cB;
      const thresh = t * 16;
      const by = y & 3;
      for (let x = 0; x < VW; x++) {
        if (BAYER4[by][x & 3] < thresh) ctx.fillRect(x, y, 1, 1);
      }
    }
  }

  function drawGlow(ctx, cx, cy, r, innerColor) {
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, r);
    g.addColorStop(0, innerColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(Math.round(cx - r), Math.round(cy - r), r * 2, r * 2);
  }

  function drawSoftDisc(ctx, cx, cy, r, color) {
    const r2 = r * r;
    ctx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const dxMax = Math.floor(Math.sqrt(Math.max(0, r2 - dy * dy)));
      ctx.fillRect(Math.round(cx - dxMax), Math.round(cy + dy), dxMax * 2 + 1, 1);
    }
  }

  function drawPet(ctx, x, y, petId, frame = 0) {
    const bob = Math.floor(frame / 6) % 2;
    const blink = (frame + petId * 9) % 28 === 0;
    px(ctx, x - 1, y, 8, 2, 'rgba(0,0,0,0.34)');
    if (petId === 1) { // Shaded Ginger Cat with wagging tail
      px(ctx, x - 1, y - 6 + bob, 7, 6, '#271a12');
      px(ctx, x, y - 5 + bob, 5, 4, '#f59e0b');
      px(ctx, x, y - 6 + bob, 1, 2, '#f59e0b');
      px(ctx, x + 4, y - 6 + bob, 1, 2, '#f59e0b');
      px(ctx, x + 1, y - 5 + bob, 3, 1, '#fbbf24');
      px(ctx, x + 1, y - 3 + bob, 3, 2, '#fef3c7');
      if (!blink) { px(ctx, x + 1, y - 4 + bob, 1, 1, '#1e1b26'); px(ctx, x + 3, y - 4 + bob, 1, 1, '#1e1b26'); }
      else { px(ctx, x + 1, y - 4 + bob, 1, 1, '#b45309'); px(ctx, x + 3, y - 4 + bob, 1, 1, '#b45309'); }
      px(ctx, x + 5, y - 4 - bob, 2, 1, '#d97706');
      px(ctx, x + 6, y - 6 + (bob ? 1 : 0), 1, 3, '#f59e0b');
    } else if (petId === 2) { // Cozy Puppy with floppy ears
      px(ctx, x - 2, y - 6 + bob, 9, 6, '#271a12');
      px(ctx, x, y - 5 + bob, 5, 4, '#b4743b');
      px(ctx, x - 1, y - 4 + bob, 2, 3, '#6b3e1d');
      px(ctx, x + 4, y - 4 + bob, 2, 3, '#6b3e1d');
      px(ctx, x + 1, y - 3 + bob, 3, 2, '#f3d5b5');
      px(ctx, x + 1, y - 4 + bob, 1, 1, '#1e1b26'); px(ctx, x + 3, y - 4 + bob, 1, 1, '#1e1b26');
      px(ctx, x + 2, y - 2 + bob, 1, 1, frame % 8 < 4 ? '#fb7185' : '#271a12');
    } else if (petId === 3) { // Snowy/Slate Owl
      px(ctx, x - 1, y - 7 + bob, 7, 7, '#141a24');
      px(ctx, x, y - 6 + bob, 5, 5, '#64748b');
      px(ctx, x + 1, y - 5 + bob, 3, 2, '#e2e8f0');
      px(ctx, x + 1, y - 3 + bob, 3, 2, '#94a3b8');
      px(ctx, x + 1, y - 5 + bob, 1, 1, blink ? '#475569' : '#fde047');
      px(ctx, x + 3, y - 5 + bob, 1, 1, blink ? '#475569' : '#fde047');
      px(ctx, x + 2, y - 4 + bob, 1, 1, '#f59e0b');
    } else if (petId === 4) { // Hopping Chick
      const hop = frame % 12 < 2 ? -2 : 0;
      px(ctx, x - 1, y - 5 + hop, 7, 5, '#422006');
      px(ctx, x, y - 4 + hop, 5, 3, '#fde047');
      px(ctx, x + 1, y - 5 + hop, 3, 1, '#fef08a');
      px(ctx, x + 1, y - 3 + hop, 1, 1, '#1e1b26');
      px(ctx, x + 3, y - 3 + hop, 1, 1, '#f97316');
      px(ctx, x + 1, y - 1 + hop, 1, 1, '#f97316');
      px(ctx, x + 3, y - 1 + hop, 1, 1, '#f97316');
    }
  }

  // Ultra Crisp Outlined 18×24 Pixel Character (centered cx, feet by)
  function drawCharacter(ctx, cx, by, avatarRaw, opts = {}) {
    const a = clampAvatar(avatarRaw, opts.allowPetId || 0);
    const skin = SKINS[a.skin];
    const skinSh = darken(skin, 0.16);
    const skinHi = lighten(skin, 0.14);
    const hair = HAIR_COLORS[a.hairColor];
    const hairSh = darken(hair, 0.28);
    const hairHi = lighten(hair, 0.28);
    const outfit = OUTFITS[a.outfit];
    const outfitSh = darken(outfit, 0.28);
    const outfitHi = lighten(outfit, 0.2);
    const ol = opts.outline || '#141722';

    const t = opts.frame || 0;
    const isStudying = Boolean(opts.isStudying);
    const bob = isStudying ? (Math.floor(t / 6) % 2) : (Math.floor(t / 12) % 2);
    const blink = (t + (opts.seed || 0) * 7) % 34 === 0;
    const x = Math.round(cx - 8);
    const y = Math.round(by - 22 + (isStudying ? bob : 0));

    ctx.save();
    if (opts.dim) ctx.globalAlpha = 0.62;

    if (!opts.seated) px(ctx, cx - 6, by - 1, 12, 3, 'rgba(0,0,0,0.34)');

    // Back hair silhouettes with outline
    if (a.hairStyle === 1) {
      px(ctx, x + 1, y + 4, 14, 12, ol);
      px(ctx, x + 2, y + 4, 12, 11, hair);
      px(ctx, x + 2, y + 12, 12, 3, hairSh);
    } else if (a.hairStyle === 3) { // Ponytail
      px(ctx, x + 12, y + 4 + bob, 4, 7, ol);
      px(ctx, x + 13, y + 5 + bob, 2, 5, hair);
      px(ctx, x + 12, y + 4, 2, 2, '#f43f5e');
    } else if (a.hairStyle === 5) { // Bun
      px(ctx, x + 5, y - 4, 6, 5, ol);
      px(ctx, x + 6, y - 3, 4, 3, hair);
      px(ctx, x + 6, y - 1, 4, 1, '#f472b6');
    }

    // Legs & sneakers (standing/preview)
    if (!opts.seated) {
      px(ctx, x + 4, y + 17, 4, 5, ol); px(ctx, x + 8, y + 17, 4, 5, ol);
      px(ctx, x + 5, y + 17, 2, 4, '#293042'); px(ctx, x + 9, y + 17, 2, 4, '#293042');
      px(ctx, x + 4, y + 20, 3, 2, '#f1f5f9'); px(ctx, x + 9, y + 20, 3, 2, '#f1f5f9');
      px(ctx, x + 4, y + 21, 3, 1, '#475569'); px(ctx, x + 9, y + 21, 3, 1, '#475569');
    }

    // Torso outline + shaded garment
    px(ctx, x + 2, y + 9, 12, 9, ol);
    px(ctx, x + 3, y + 10, 10, 7, outfit);
    px(ctx, x + 3, y + 10, 10, 1, outfitHi);
    px(ctx, x + 3, y + 15, 10, 2, outfitSh);
    // Arms + writing hands
    px(ctx, x + 1, y + 10, 2, 6, ol); px(ctx, x + 13, y + 10, 2, 6, ol);
    px(ctx, x + 2, y + 11, 1, 4, outfitSh); px(ctx, x + 13, y + 11, 1, 4, outfitSh);
    px(ctx, x + 2, y + 14 + (isStudying && t % 4 < 2 ? 1 : 0), 1, 2, skin);
    px(ctx, x + 13, y + 14 + (isStudying && t % 4 >= 2 ? 1 : 0), 1, 2, skin);

    if (a.outfitStyle === 0) { // Hoodie drawstrings + pocket
      px(ctx, x + 6, y + 10, 1, 3, '#f8fafc');
      px(ctx, x + 9, y + 10, 1, 2, '#f8fafc');
      px(ctx, x + 5, y + 14, 6, 2, outfitSh);
    } else if (a.outfitStyle === 1) { // Striped cozy sweater
      px(ctx, x + 3, y + 12, 10, 1, 'rgba(255,255,255,0.68)');
      px(ctx, x + 3, y + 14, 10, 1, 'rgba(255,255,255,0.52)');
    } else { // Blazer / Formal shirt + tie
      px(ctx, x + 6, y + 10, 4, 6, '#f8fafc');
      px(ctx, x + 7, y + 11, 2, 5, '#e11d48');
      px(ctx, x + 5, y + 10, 1, 2, '#cbd5e1'); px(ctx, x + 10, y + 10, 1, 2, '#cbd5e1');
    }

    // Scarf
    if (a.accessory === 5) {
      px(ctx, x + 3, y + 9, 10, 3, ol);
      px(ctx, x + 3, y + 10, 10, 2, '#ef4444');
      px(ctx, x + 4, y + 10, 8, 1, '#fca5a5');
      px(ctx, x + 9 + (bob ? 1 : 0), y + 11, 2, 5, '#b91c1c');
    }

    // Head outline + shaded face
    px(ctx, x + 2, y + 1, 12, 9, ol);
    px(ctx, x + 3, y + 2, 10, 7, skin);
    px(ctx, x + 3, y + 8, 10, 1, skinSh);
    px(ctx, x + 4, y + 2, 8, 1, skinHi);
    // Warm blush
    px(ctx, x + 3, y + 6, 2, 1, 'rgba(244,114,182,0.52)');
    px(ctx, x + 11, y + 6, 2, 1, 'rgba(244,114,182,0.52)');

    // Crisp expressive eyes
    if (blink || a.eyes === 3) {
      px(ctx, x + 4, y + 6, 3, 1, '#1e1b26');
      px(ctx, x + 9, y + 6, 3, 1, '#1e1b26');
    } else if (a.eyes === 1) { // Determined
      px(ctx, x + 4, y + 4, 3, 1, '#1e1b26'); px(ctx, x + 9, y + 4, 3, 1, '#1e1b26');
      px(ctx, x + 5, y + 5, 2, 2, '#1e1b26'); px(ctx, x + 9, y + 5, 2, 2, '#1e1b26');
      px(ctx, x + 5, y + 5, 1, 1, '#ffffff'); px(ctx, x + 9, y + 5, 1, 1, '#ffffff');
    } else if (a.eyes === 2) { // Happy ^ ^
      px(ctx, x + 4, y + 6, 1, 1, '#1e1b26'); px(ctx, x + 5, y + 5, 1, 1, '#1e1b26'); px(ctx, x + 6, y + 6, 1, 1, '#1e1b26');
      px(ctx, x + 9, y + 6, 1, 1, '#1e1b26'); px(ctx, x + 10, y + 5, 1, 1, '#1e1b26'); px(ctx, x + 11, y + 6, 1, 1, '#1e1b26');
    } else { // Standard sparkling anime-pixel eyes
      px(ctx, x + 5, y + 5, 2, 2, '#1e1b26'); px(ctx, x + 9, y + 5, 2, 2, '#1e1b26');
      px(ctx, x + 5, y + 5, 1, 1, '#ffffff'); px(ctx, x + 9, y + 5, 1, 1, '#ffffff');
    }

    // Hair with outline + shine arc
    px(ctx, x + 2, y - 1, 12, 4, ol);
    if (a.hairStyle === 0) { // Short classic
      px(ctx, x + 3, y + 0, 10, 3, hair);
      px(ctx, x + 2, y + 2, 2, 3, hair); px(ctx, x + 12, y + 2, 2, 3, hair);
      px(ctx, x + 5, y + 0, 4, 1, hairHi);
    } else if (a.hairStyle === 1) { // Long
      px(ctx, x + 3, y + 0, 10, 3, hair);
      px(ctx, x + 2, y + 2, 2, 5, hair); px(ctx, x + 12, y + 2, 2, 5, hair);
      px(ctx, x + 5, y + 0, 4, 1, hairHi);
    } else if (a.hairStyle === 2) { // Curly fluffy
      px(ctx, x + 3, y - 2, 10, 2, ol); px(ctx, x + 4, y - 1, 8, 2, hair);
      px(ctx, x + 1, y + 1, 14, 4, hair); px(ctx, x + 2, y + 4, 1, 1, hairSh); px(ctx, x + 13, y + 4, 1, 1, hairSh);
      px(ctx, x + 5, y + 0, 4, 1, hairHi);
    } else if (a.hairStyle === 3) { // Ponytail front
      px(ctx, x + 3, y + 0, 10, 3, hair); px(ctx, x + 2, y + 2, 1, 3, hair);
      px(ctx, x + 5, y + 0, 4, 1, hairHi);
    } else if (a.hairStyle === 4) { // Modern spiky
      px(ctx, x + 3, y - 2, 3, 2, ol); px(ctx, x + 8, y - 2, 3, 2, ol);
      px(ctx, x + 4, y - 1, 2, 2, hair); px(ctx, x + 8, y - 1, 2, 2, hair);
      px(ctx, x + 3, y + 1, 10, 2, hair); px(ctx, x + 5, y + 0, 4, 1, hairHi);
    } else if (a.hairStyle === 5) { // Bun front
      px(ctx, x + 3, y + 0, 10, 3, hair); px(ctx, x + 2, y + 2, 1, 3, hair); px(ctx, x + 13, y + 2, 1, 3, hair);
      px(ctx, x + 5, y + 0, 4, 1, hairHi);
    } else { // Bangs
      px(ctx, x + 3, y + 0, 10, 3, hair);
      px(ctx, x + 4, y + 3, 2, 1, hair); px(ctx, x + 8, y + 3, 2, 1, hair); px(ctx, x + 11, y + 3, 1, 1, hair);
      px(ctx, x + 5, y + 0, 4, 1, hairHi);
    }

    // Accessories
    if (a.accessory === 1) { // Studio Headphones
      px(ctx, x + 3, y - 2, 10, 2, '#1e293b');
      px(ctx, x + 1, y + 1, 2, 6, '#334155'); px(ctx, x + 13, y + 1, 2, 6, '#334155');
      px(ctx, x + 0, y + 3, 2, 4, '#38bdf8'); px(ctx, x + 14, y + 3, 2, 4, '#38bdf8');
      px(ctx, x + 0, y + 3, 1, 2, '#bae6fd'); px(ctx, x + 14, y + 3, 1, 2, '#bae6fd');
    } else if (a.accessory === 2) { // Round Glasses
      px(ctx, x + 4, y + 5, 3, 2, 'rgba(186,230,253,0.45)'); px(ctx, x + 9, y + 5, 3, 2, 'rgba(186,230,253,0.45)');
      px(ctx, x + 4, y + 4, 3, 1, '#0f172a'); px(ctx, x + 9, y + 4, 3, 1, '#0f172a'); px(ctx, x + 7, y + 5, 2, 1, '#0f172a');
    } else if (a.accessory === 3) { // Cozy Knit Beanie
      px(ctx, x + 2, y - 3, 12, 4, ol);
      px(ctx, x + 3, y - 2, 10, 3, '#ef4444');
      px(ctx, x + 3, y + 1, 10, 1, '#fecaca');
      px(ctx, x + 6, y - 4, 4, 2, '#fef2f2');
    } else if (a.accessory === 4) { // Cute Cat Ears
      px(ctx, x + 2, y - 4, 4, 4, ol); px(ctx, x + 10, y - 4, 4, 4, ol);
      px(ctx, x + 3, y - 3, 2, 3, '#f472b6'); px(ctx, x + 11, y - 3, 2, 3, '#f472b6');
      px(ctx, x + 3, y - 2, 1, 2, '#fce7f3'); px(ctx, x + 12, y - 2, 1, 2, '#fce7f3');
    } else if (a.accessory === 6) { // Sunglasses with glint
      px(ctx, x + 3, y + 4, 5, 3, '#0f172a'); px(ctx, x + 8, y + 4, 5, 3, '#0f172a');
      px(ctx, x + 4, y + 5, 1, 1, '#94a3b8'); px(ctx, x + 9, y + 5, 1, 1, '#94a3b8');
      px(ctx, x + 7, y + 5, 2, 1, '#0f172a');
    } else if (a.accessory === 7) { // Sakura Flower clip
      px(ctx, x + 11, y - 1, 3, 3, '#fb7185');
      px(ctx, x + 12, y + 0, 1, 1, '#fde047');
    }

    // Companion Pet
    if (a.pet > 0 && !opts.hidePet) {
      drawPet(ctx, opts.seated ? cx - 19 : cx + 9, opts.seated ? by + 1 : by - 1, a.pet, t);
    }

    // Sparkling #1 Crown
    if (opts.isKing) {
      const cy = y - (a.accessory === 3 || a.accessory === 4 || a.hairStyle === 5 ? 8 : 6);
      px(ctx, x + 4, cy + 1, 8, 4, '#451a03');
      px(ctx, x + 5, cy + 2, 6, 2, '#f59e0b');
      px(ctx, x + 5, cy, 1, 2, '#fde047'); px(ctx, x + 7, cy - 1, 2, 3, '#fde047'); px(ctx, x + 10, cy, 1, 2, '#fde047');
      if (t % 8 < 3) px(ctx, x + 7, cy - 2, 2, 1, '#ffffff');
    }

    // Rival target badge
    if (opts.isRival) {
      const ry = y - 5;
      px(ctx, cx + 8, ry, 2, 2, '#fb7185');
      px(ctx, cx + 9, ry - 1, 1, 4, '#fda4af');
      px(ctx, cx + 7, ry + 1, 4, 1, '#fda4af');
    }

    ctx.restore();
  }

  // Boss NPC Mr. Abadi with suit, crimson tie, glinting glasses, mustache & comic whip!
  function drawMrAbadi(ctx, cx, by, frame = 0, crack = false, facing = 1) {
    const step = Math.floor(frame / 4) % 2;
    const x = Math.round(cx - 8);
    const y = Math.round(by - 23);

    px(ctx, cx - 7, by - 1, 14, 3, 'rgba(0,0,0,0.46)');
    // Legs walking
    px(ctx, x + 4, y + 17 + (step ? 0 : 1), 3, 6, '#090d16');
    px(ctx, x + 9, y + 17 + (step ? 1 : 0), 3, 6, '#090d16');
    // Sharp charcoal-navy suit with outline + lapels + crimson tie
    px(ctx, x + 1, y + 9, 14, 10, '#090d16');
    px(ctx, x + 2, y + 10, 12, 8, '#1e293b');
    px(ctx, x + 6, y + 10, 4, 7, '#f8fafc');
    px(ctx, x + 7, y + 11, 2, 6, '#dc2626');
    px(ctx, x + 10, y + 12, 2, 2, '#fbbf24'); // Coach badge
    // Head
    px(ctx, x + 2, y + 1, 12, 9, '#090d16');
    px(ctx, x + 3, y + 2, 10, 7, '#f1c29b');
    px(ctx, x + 3, y + 0, 10, 3, '#090d16');
    px(ctx, x + 4, y + 0, 8, 2, '#1e1b26');
    // Stern brows + glinting glasses + classic mustache
    px(ctx, x + 4, y + 3, 3, 1, '#090d16'); px(ctx, x + 9, y + 3, 3, 1, '#090d16');
    px(ctx, x + 4, y + 4, 3, 2, '#0f172a'); px(ctx, x + 9, y + 4, 3, 2, '#0f172a');
    px(ctx, x + 7, y + 5, 2, 1, '#fbbf24');
    if (frame % 14 < 3) { px(ctx, x + 5, y + 4, 1, 1, '#bae6fd'); px(ctx, x + 10, y + 4, 1, 1, '#bae6fd'); }
    px(ctx, x + 5, y + 7, 6, 1, '#1e1b26');

    // Whip!
    const dir = facing >= 0 ? 1 : -1;
    const hx = dir > 0 ? x + 14 : x;
    px(ctx, hx, y + 13, 2, 2, '#f1c29b');
    px(ctx, hx + (dir > 0 ? 1 : -2), y + 10, 2, 4, '#78350f');
    if (crack) {
      for (let i = 0; i < 11; i++) {
        px(ctx, hx + dir * (2 + i), y + 9 - Math.round(Math.sin(i * 0.72) * 4), 2, 1, i % 2 ? '#451a03' : '#78350f');
      }
      const sx = hx + dir * 13, sy = y + 6;
      px(ctx, sx, sy, 3, 3, '#fde047');
      px(ctx, sx - 2, sy + 1, 2, 1, '#ef4444');
      px(ctx, sx + 3, sy - 1, 2, 1, '#ffffff');
      px(ctx, sx + 1, sy - 2, 1, 2, '#ef4444');
    } else {
      const sw = (frame % 6 < 3) ? 0 : 1;
      px(ctx, hx + dir * 2, y + 11 + sw, 4, 1, '#451a03');
      px(ctx, hx + dir * 5, y + 12 + sw, 2, 3, '#78350f');
    }
  }

  // Bespoke Handcrafted 12th-grade Dini Teacher NPC: Ostade Farhangian!
  // Richer 20×26 silhouette, herringbone blazer, gold-rimmed glasses, salt-and-pepper hair, open glowing "دینی ۳" book & 3 expressive poses!
  function drawOstadeFarhangian(ctx, cx, by, frame = 0, facing = -1, pose = 'idle', patTargetX = null, patTargetY = null) {
    const hover = Math.round(Math.sin(frame * 0.22) * 1.1);
    const x = Math.round(cx - 9);
    const y = Math.round(by - 25 + hover);
    const dir = facing >= 0 ? 1 : -1;
    const isPat = pose === 'patting';
    const isAsk = pose === 'asking';
    const blink = (frame + 5) % 38 === 0;

    // Soft warm academic aura behind teacher + faint ground shadow
    drawGlow(ctx, cx, y + 12, 16, isPat ? 'rgba(251,191,36,0.28)' : 'rgba(20,184,166,0.18)');
    px(ctx, cx - 7, by - 1, 14, 2, 'rgba(0,0,0,0.28)');
    // Subtle drifting golden scholar dust motes
    if (frame % 8 < 4) px(ctx, cx + (dir < 0 ? 10 : -11), y + 4 - (frame % 4), 1, 1, '#fde68a');
    if (frame % 12 < 5) px(ctx, cx + (dir < 0 ? 8 : -9), y + 18 - (frame % 3), 1, 1, '#99f6e4');

    // Neat slate trousers & dark brown oxford loafers
    px(ctx, x + 4, y + 19, 4, 6, '#0a0f18');
    px(ctx, x + 10, y + 19, 4, 6, '#0a0f18');
    px(ctx, x + 5, y + 19, 2, 4, '#334155');
    px(ctx, x + 11, y + 19, 2, 4, '#334155');
    px(ctx, x + 4, y + 23, 4, 2, '#451a03'); // oxford shoe L
    px(ctx, x + 10, y + 23, 4, 2, '#451a03'); // oxford shoe R

    // Herringbone emerald-teal academic blazer with dark outline, lapels, cream shirt & gold pocket square!
    px(ctx, x + 1, y + 10, 16, 11, '#0a0f18');
    px(ctx, x + 2, y + 11, 14, 9, '#0d5c55');
    px(ctx, x + 2, y + 11, 14, 1, '#14b8a6'); // shoulder rim highlight
    // Subtle vertical herringbone texture lines
    px(ctx, x + 4, y + 13, 1, 6, '#0a4641');
    px(ctx, x + 13, y + 13, 1, 6, '#0a4641');
    // Lapels + cream mandarin-collar shirt + brass buttons
    px(ctx, x + 6, y + 11, 6, 8, '#fef3c7');
    px(ctx, x + 6, y + 11, 1, 5, '#093c38');
    px(ctx, x + 11, y + 11, 1, 5, '#093c38');
    px(ctx, x + 8, y + 12, 2, 1, '#f59e0b'); // antique gold collar pin
    px(ctx, x + 8, y + 15, 2, 1, '#d97706'); // brass button
    px(ctx, x + 8, y + 17, 2, 1, '#b45309');
    // Pocket square accent (gold silk)
    const pqX = dir < 0 ? x + 4 : x + 12;
    px(ctx, pqX, y + 14, 2, 1, '#fde047');

    // Outer arm holding signature open glowing "دینی ۳" book with crimson bookmark ribbon!
    const bkX = dir < 0 ? x + 14 : x - 2;
    px(ctx, bkX - 1, y + 11, 8, 7, '#0a0f18');
    px(ctx, bkX, y + 12, 6, 5, '#78350f'); // leather cover
    px(ctx, bkX + 1, y + 11, 4, 4, '#fef9c3'); // glowing open pages!
    px(ctx, bkX + 3, y + 11, 1, 5, '#b91c1c'); // crimson silk bookmark!
    if (frame % 14 < 3) px(ctx, bkX + 2, y + 10, 2, 1, '#fef08a'); // subtle turning page glint

    // Head with crisp dark outline, cheek shading & warm beard
    px(ctx, x + 2, y + 1, 14, 10, '#0a0f18');
    px(ctx, x + 3, y + 2, 12, 8, '#f1c29b');
    px(ctx, x + 4, y + 2, 10, 1, '#fde2c8'); // forehead highlight
    px(ctx, x + 3, y + 6, 2, 1, 'rgba(244,114,182,0.38)'); // warm rosy cheek
    px(ctx, x + 13, y + 6, 2, 1, 'rgba(244,114,182,0.38)');

    // Distinguished side-parted salt-and-pepper hair!
    px(ctx, x + 2, y - 1, 14, 4, '#0a0f18');
    px(ctx, x + 3, y + 0, 12, 3, '#1f2937');
    px(ctx, x + 5, y + 0, 4, 1, '#475569'); // subtle sheen
    px(ctx, x + 3, y + 2, 2, 2, '#94a3b8'); // distinguished silver temple L
    px(ctx, x + 13, y + 2, 2, 2, '#94a3b8'); // silver temple R
    px(ctx, x + 10, y + 0, 1, 2, '#0a0f18'); // neat side part

    // Expressive animated eyebrows!
    const browUp = isAsk ? -1 : 0;
    px(ctx, x + 4, y + 3 + browUp, 3, 1, '#334155');
    px(ctx, x + 11, y + 3 + browUp, 3, 1, '#334155');

    // Antique gold-rimmed round glasses + lenses + gleam
    px(ctx, x + 4, y + 4, 4, 3, '#d97706'); // gold rim L
    px(ctx, x + 10, y + 4, 4, 3, '#d97706'); // gold rim R
    px(ctx, x + 8, y + 5, 2, 1, '#fbbf24'); // gold bridge
    px(ctx, x + 5, y + 5, 2, 1, '#e0f2fe');
    px(ctx, x + 11, y + 5, 2, 1, '#e0f2fe');
    if (isPat) {
      // Cozy happy ^ ^ eyes while patting Kargar!
      px(ctx, x + 5, y + 4, 2, 1, '#0f172a');
      px(ctx, x + 11, y + 4, 2, 1, '#0f172a');
      px(ctx, x + 4, y + 5, 1, 1, '#0f172a'); px(ctx, x + 7, y + 5, 1, 1, '#0f172a');
      px(ctx, x + 10, y + 5, 1, 1, '#0f172a'); px(ctx, x + 13, y + 5, 1, 1, '#0f172a');
    } else if (blink) {
      px(ctx, x + 5, y + 5, 2, 1, '#1e293b');
      px(ctx, x + 11, y + 5, 2, 1, '#1e293b');
    } else {
      px(ctx, x + 5 + (dir > 0 ? 1 : 0), y + 5, 1, 1, '#0f172a');
      px(ctx, x + 11 + (dir > 0 ? 1 : 0), y + 5, 1, 1, '#0f172a');
      if (frame % 16 < 3) { px(ctx, x + 5, y + 4, 1, 1, '#ffffff'); px(ctx, x + 11, y + 4, 1, 1, '#ffffff'); }
    }

    // Neatly trimmed salt-and-pepper beard & warm animated smile
    px(ctx, x + 4, y + 8, 10, 2, '#334155');
    px(ctx, x + 3, y + 7, 2, 2, '#475569');
    px(ctx, x + 13, y + 7, 2, 2, '#475569');
    px(ctx, x + 6, y + 7, 6, 1, '#1e293b'); // neat mustache
    px(ctx, x + 7, y + 8, 4, 1, isAsk && frame % 6 < 3 ? '#7f1d1d' : '#fca5a5'); // talking/smiling mouth

    // Pose 1: Expressive teaching finger raised when asking!
    if (isAsk && !isPat) {
      const fx = dir > 0 ? x + 15 : x + 0;
      const fBob = frame % 8 < 4 ? 0 : -1;
      px(ctx, fx - 1, y + 10, 3, 5, '#0a0f18');
      px(ctx, fx, y + 11, 2, 4, '#0d5c55');
      px(ctx, fx, y + 8 + fBob, 2, 3, '#fde2c8');
      // Tiny glowing golden exclamation spark beside teacher's finger
      px(ctx, fx + (dir > 0 ? 3 : -3), y + 6 + fBob, 1, 3, '#fbbf24');
      px(ctx, fx + (dir > 0 ? 3 : -3), y + 10 + fBob, 1, 1, '#fef08a');
    }

    // Pose 2: Signature cozy animated pixel head-patting arm reaching right onto Kargar's head!
    if (isPat && patTargetX != null && patTargetY != null) {
      const patBob = Math.floor(frame / 2) % 2 === 0 ? 0 : 2;
      const sx0 = dir > 0 ? x + 15 : x + 2;
      const sy0 = y + 12;
      const tx = Math.round(patTargetX);
      const ty = Math.round(patTargetY + patBob);
      const steps = 8;
      // Dark outline pass first so the arm pops sharply over any desk/bg
      for (let i = 0; i <= steps; i++) {
        const ax = Math.round(sx0 + ((tx - sx0) * i) / steps);
        const ay = Math.round(sy0 + ((ty - sy0) * i) / steps);
        px(ctx, ax - 2, ay - 2, 4, 4, '#0a0f18');
      }
      for (let i = 0; i <= steps; i++) {
        const ax = Math.round(sx0 + ((tx - sx0) * i) / steps);
        const ay = Math.round(sy0 + ((ty - sy0) * i) / steps);
        px(ctx, ax - 1, ay - 1, 2, 2, i < steps - 1 ? '#14b8a6' : '#fef3c7');
      }
      // Cute warm palm resting softly on Kargar's hair
      px(ctx, tx - 3, ty - 1, 7, 3, '#0a0f18');
      px(ctx, tx - 2, ty, 5, 1, '#fde2c8');
      // Soft floating twin pixel hearts & golden sparkles rising off Kargar's head!
      const rise = (frame % 14) >> 1;
      const hy = ty - 6 - Math.min(6, rise);
      const hx = tx + (frame % 14 < 7 ? -4 : 2);
      px(ctx, hx, hy, 1, 1, '#fb7185');
      px(ctx, hx + 2, hy, 1, 1, '#fb7185');
      px(ctx, hx, hy + 1, 3, 1, '#fb7185');
      px(ctx, hx + 1, hy + 2, 1, 1, '#fb7185');
      // Second soft pink sparkle dot + gold twinkle
      px(ctx, tx + 5, ty - 4 - (rise % 4), 1, 1, '#fde047');
      px(ctx, tx - 6, ty - 3 - ((rise + 2) % 4), 1, 1, '#fda4af');
    }
  }

  // Stationary Corner Motivational NPC: Mobin Piri standing beside a growing seed ("بذر")!
  function drawMobinPiri(ctx, cx, by, frame = 0) {
    const wave = Math.floor(frame / 6) % 2;
    const x = Math.round(cx - 8);
    const y = Math.round(by - 23);

    // Shadow under Mobin + soil mound for seed
    px(ctx, cx - 7, by - 1, 14, 3, 'rgba(0,0,0,0.42)');
    // Cute soil mound + growing seed sprout right beside him!
    const sx = cx + 10, sy = by - 2;
    px(ctx, sx - 4, sy + 1, 9, 3, '#3b2514');
    px(ctx, sx - 3, sy, 7, 2, '#5c3a21');
    px(ctx, sx - 1, sy - 1, 3, 2, '#facc15'); // Bright golden seed
    px(ctx, sx, sy - 5 - (wave ? 1 : 0), 1, 5, '#22c55e');
    px(ctx, sx - 2, sy - 6 - (wave ? 1 : 0), 2, 2, '#4ade80');
    px(ctx, sx + 1, sy - 5 - (wave ? 1 : 0), 2, 2, '#86efac');

    // Legs
    px(ctx, x + 4, y + 17, 3, 6, '#090d16');
    px(ctx, x + 9, y + 17, 3, 6, '#090d16');
    px(ctx, x + 5, y + 17, 2, 5, '#1e293b');
    px(ctx, x + 9, y + 17, 2, 5, '#1e293b');
    // Warm teal motivational hoodie
    px(ctx, x + 1, y + 9, 14, 9, '#090d16');
    px(ctx, x + 2, y + 10, 12, 7, '#0f766e');
    px(ctx, x + 5, y + 10, 6, 6, '#14b8a6');
    px(ctx, x + 7, y + 12, 2, 2, '#fde047'); // Coach badge
    // Raised cheering hand gesturing toward the seed
    px(ctx, x + 14, y + 8 - wave, 2, 4, '#0f766e');
    px(ctx, x + 14, y + 7 - wave, 2, 2, '#f1c29b');
    // Head + neat dark hair + friendly determined eyes + smile
    px(ctx, x + 2, y + 1, 12, 9, '#090d16');
    px(ctx, x + 3, y + 2, 10, 7, '#f1c29b');
    px(ctx, x + 3, y + 0, 10, 3, '#090d16');
    px(ctx, x + 4, y + 0, 8, 2, '#292524');
    px(ctx, x + 5, y + 4, 2, 2, '#0f172a');
    px(ctx, x + 9, y + 4, 2, 2, '#0f172a');
    px(ctx, x + 6, y + 7, 4, 1, '#9a3412');
  }

  function renderAvatarPreview(canvas, avatar, allowPetId = 0) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    const off = document.createElement('canvas');
    off.width = 34; off.height = 32;
    const ox = off.getContext('2d');
    ox.imageSmoothingEnabled = false;
    // Cozy meadow pedestal
    drawSoftDisc(ox, 16, 28, 10, 'rgba(34,197,94,0.22)');
    px(ox, 8, 27, 16, 2, 'rgba(52,211,153,0.34)');
    drawCharacter(ox, 14, 28, avatar, { frame: Math.floor(Date.now() / 180), isStudying: true, seated: false, allowPetId: Number(allowPetId) || 0 });
    ctx.drawImage(off, 0, 0, W, H);
  }

  function renderPetPreview(canvas, petId, frame = null) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width, H = canvas.height;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, W, H);
    const off = document.createElement('canvas');
    off.width = 16; off.height = 16;
    const ox = off.getContext('2d');
    ox.imageSmoothingEnabled = false;
    const f = frame != null ? frame : Math.floor(Date.now() / 160);
    drawGlow(ox, 8, 10, 7, 'rgba(251,191,36,0.28)');
    drawPet(ox, 5, 13, Math.max(1, Math.min(4, Number(petId) || 1)), f);
    ctx.drawImage(off, 0, 0, W, H);
  }

  // Glowing golden cushion + rotating prize pet beside the Abadi campfire so everyone sees Mr. Abadi's pet giveaway!
  function drawPrizePedestal(ctx, cx, by, frame = 0) {
    const petId = (Math.floor(frame / 28) % 4) + 1;
    drawGlow(ctx, cx, by - 5, 17, 'rgba(251,191,36,0.32)');
    px(ctx, cx - 7, by + 1, 14, 3, 'rgba(0,0,0,0.42)');
    px(ctx, cx - 6, by - 2, 12, 4, '#78350f');
    px(ctx, cx - 5, by - 3, 10, 2, '#f59e0b');
    px(ctx, cx - 4, by - 4, 8, 1, '#fef08a');
    drawPet(ctx, cx - 3, by - 4, petId, frame);
    if (frame % 10 < 5) {
      px(ctx, cx - 6, by - 11, 1, 1, '#fde047');
      px(ctx, cx + 6, by - 9, 1, 1, '#ffffff');
    }
  }

  function drawPine(ctx, x, by, pal, sway = 0, scale = 1) {
    // Soft ground shadow
    px(ctx, x - Math.round(9 * scale), by - 1, Math.round(20 * scale), 3, 'rgba(0,0,0,0.25)');
    // Bark trunk
    px(ctx, x - 2, by - 6, 4, 7, '#3f2718');
    px(ctx, x - 1, by - 6, 1, 6, '#5c3c24');
    // 4 scalloped lush pine tiers with rim light!
    for (let t = 0; t < 4; t++) {
      const tw = Math.round((22 - t * 4) * scale);
      const ty = by - 6 - Math.round(t * 7 * scale);
      const sx = t >= 2 ? sway : 0;
      for (let r = 0; r < 9; r++) {
        const w = Math.max(2, Math.round(tw * (1 - r / 9.2)));
        const col = r < 2 ? pal.treeDark : r > 5 ? pal.treeHi : pal.treeMid;
        px(ctx, x - Math.floor(w / 2) + sx, ty - r, w, 1, col);
        if (r > 3) px(ctx, x + Math.floor(w / 2) - 1 + sx, ty - r, 1, 1, pal.treeRim);
      }
    }
  }

  function drawCherryTree(ctx, x, by, pal, sway = 0) {
    px(ctx, x - 10, by - 1, 22, 3, 'rgba(0,0,0,0.25)');
    px(ctx, x - 2, by - 11, 5, 12, '#3d2518');
    px(ctx, x - 1, by - 11, 1, 10, '#5e3c28');
    drawSoftDisc(ctx, x - 5 + sway, by - 16, 8, pal.cherryDark);
    drawSoftDisc(ctx, x + 5 + sway, by - 15, 7, pal.cherryDark);
    drawSoftDisc(ctx, x + sway, by - 20, 9, pal.cherryMid);
    drawSoftDisc(ctx, x - 4 + sway, by - 18, 6, pal.cherryMid);
    drawSoftDisc(ctx, x + 4 + sway, by - 19, 5, pal.cherryHi);
    drawSoftDisc(ctx, x - 2 + sway, by - 23, 4, pal.cherryHi);
  }

  function drawBulletinBoard(ctx, x, y) {
    px(ctx, x - 10, y + 1, 20, 3, 'rgba(0,0,0,0.3)');
    px(ctx, x - 8, y - 6, 2, 8, '#452b18'); px(ctx, x + 6, y - 6, 2, 8, '#452b18');
    px(ctx, x - 10, y - 16, 20, 12, '#3f2718');
    px(ctx, x - 9, y - 15, 18, 10, '#855834');
    px(ctx, x - 8, y - 14, 16, 8, '#a6764c');
    // Pinned mini notes!
    px(ctx, x - 7, y - 13, 5, 5, '#fef3c7'); px(ctx, x - 5, y - 13, 1, 1, '#ef4444');
    px(ctx, x - 1, y - 12, 6, 4, '#d1fae5'); px(ctx, x + 2, y - 12, 1, 1, '#10b981');
    px(ctx, x + 5, y - 13, 2, 5, '#bae6fd');
  }

  function drawBench(ctx, x, y) {
    px(ctx, x - 11, y + 1, 22, 2, 'rgba(0,0,0,0.28)');
    px(ctx, x - 9, y - 2, 2, 4, '#334155'); px(ctx, x + 7, y - 2, 2, 4, '#334155');
    px(ctx, x - 11, y - 6, 22, 2, '#6b4226'); px(ctx, x - 11, y - 3, 22, 2, '#855330');
    px(ctx, x - 10, y - 6, 20, 1, '#9e6840');
  }

  function drawDesk(ctx, x, y, opts = {}) {
    const pal = opts.pal;
    // Ornate Top-3 woven Persian rug with border & fringe!
    if (opts.rank >= 1 && opts.rank <= 3) {
      const base = opts.rank === 1 ? '#92400e' : opts.rank === 2 ? '#475569' : '#7c2d12';
      const trim = opts.rank === 1 ? '#fbbf24' : opts.rank === 2 ? '#e2e8f0' : '#f59e0b';
      const core = opts.rank === 1 ? '#b45309' : opts.rank === 2 ? '#64748b' : '#9a3412';
      px(ctx, x - 17, y - 6, 34, 12, base);
      px(ctx, x - 15, y - 5, 30, 10, trim);
      px(ctx, x - 14, y - 4, 28, 8, core);
      px(ctx, x - 2, y - 2, 4, 4, trim);
      px(ctx, x - 18, y - 5, 1, 1, trim); px(ctx, x - 18, y - 2, 1, 1, trim); px(ctx, x - 18, y + 1, 1, 1, trim); px(ctx, x - 18, y + 4, 1, 1, trim);
      px(ctx, x + 17, y - 5, 1, 1, trim); px(ctx, x + 17, y - 2, 1, 1, trim); px(ctx, x + 17, y + 1, 1, 1, trim); px(ctx, x + 17, y + 4, 1, 1, trim);
    }

    if (opts.empty && opts.hovered) {
      px(ctx, x - 14, y - 8, 28, 12, 'rgba(52,211,153,0.22)');
      px(ctx, x - 14, y - 8, 28, 1, '#34d399'); px(ctx, x - 14, y + 3, 28, 1, '#34d399');
      px(ctx, x - 14, y - 8, 1, 12, '#34d399'); px(ctx, x + 13, y - 8, 1, 12, '#34d399');
    }

    // Ground shadow
    px(ctx, x - 14, y + 2, 28, 3, 'rgba(0,0,0,0.34)');
    // Modesty panel & side drawer with brass knob
    px(ctx, x - 12, y - 2, 24, 5, '#3b2213');
    px(ctx, x + 4, y - 1, 7, 3, '#58341e'); px(ctx, x + 7, y, 1, 1, '#fbbf24');
    // Legs
    px(ctx, x - 12, y - 1, 2, 5, '#2b180d'); px(ctx, x + 10, y - 1, 2, 5, '#2b180d');
    // Beveled oak tabletop
    px(ctx, x - 14, y - 8, 28, 7, '#2b180d');
    px(ctx, x - 13, y - 7, 26, 5, '#7c4d2b');
    px(ctx, x - 13, y - 7, 26, 2, '#a36a3c');
    px(ctx, x - 12, y - 7, 10, 1, '#bd8252'); // woodgrain highlight
    px(ctx, x - 13, y - 3, 26, 1, '#54321a');

    if (opts.isStudying) {
      // Warm additive lamp light pool!
      if (pal.lampGlow > 0) {
        const grd = ctx.createRadialGradient(x - 8, y - 11, 2, x - 8, y - 8, 24);
        grd.addColorStop(0, `rgba(253,224,71,${pal.lampGlow + 0.16})`);
        grd.addColorStop(0.55, `rgba(251,191,36,${pal.lampGlow * 0.4})`);
        grd.addColorStop(1, 'rgba(253,224,71,0)');
        ctx.fillStyle = grd;
        ctx.fillRect(x - 32, y - 32, 48, 48);
      }
      // Articulated brass swing-arm desk lamp
      px(ctx, x - 11, y - 8, 4, 2, '#92400e');
      px(ctx, x - 10, y - 12, 1, 4, '#cbd5e1');
      px(ctx, x - 9, y - 14, 3, 1, '#cbd5e1');
      px(ctx, x - 8, y - 13, 4, 2, '#f59e0b');
      px(ctx, x - 7, y - 11, 2, 1, '#fef08a');

      // Open spiral notebook + page flutter
      px(ctx, x - 3, y - 7, 9, 4, '#e2e8f0');
      px(ctx, x + 1, y - 7, 1, 4, '#64748b');
      px(ctx, x - 2, y - 6, 2, 1, '#94a3b8'); px(ctx, x + 3, y - 6, 2, 1, '#94a3b8');
      if (opts.frame % 22 < 3) px(ctx, x + 2, y - 8, 4, 1, '#ffffff');

      // Stacked mini textbooks on right corner
      px(ctx, x + 7, y - 7, 4, 2, '#e11d48');
      px(ctx, x + 7, y - 9, 4, 2, '#2563eb');
      px(ctx, x + 8, y - 10, 3, 1, '#10b981');

      // Steaming tea mug
      px(ctx, x - 5, y - 7, 2, 3, '#f8fafc');
      const sy = Math.floor(opts.frame / 4) % 4;
      px(ctx, x - 5, y - 9 - sy, 1, 1, 'rgba(255,255,255,0.68)');
      px(ctx, x - 4, y - 10 - ((sy + 1) % 3), 1, 1, 'rgba(255,255,255,0.42)');
    }

    // Personal Focus Bonsai/Plant growing on YOUR desk (0% -> 100%)
    if (opts.isMe && opts.goalPct >= 0) {
      const p = opts.goalPct;
      const px0 = x + 11;
      px(ctx, px0, y - 10, 4, 3, '#b84c28'); px(ctx, px0 - 1, y - 11, 6, 1, '#de744b');
      if (p < 15) px(ctx, px0 + 1, y - 12, 2, 1, '#a3e635');
      else if (p < 45) { px(ctx, px0 + 1, y - 14, 1, 3, '#15803d'); px(ctx, px0, y - 14, 2, 1, '#4ade80'); px(ctx, px0 + 2, y - 13, 1, 1, '#22c55e'); }
      else if (p < 80) { px(ctx, px0 + 1, y - 16, 1, 5, '#15803d'); drawSoftDisc(ctx, px0 + 1, y - 17, 3, '#22c55e'); px(ctx, px0, y - 18, 2, 2, '#86efac'); }
      else {
        px(ctx, px0 + 1, y - 17, 1, 6, '#5c3c24');
        drawSoftDisc(ctx, px0 + 1, y - 19, 4, p >= 100 ? '#16a34a' : '#22c55e');
        drawSoftDisc(ctx, px0, y - 20, 2, p >= 100 ? '#86efac' : '#4ade80');
        px(ctx, px0 - 2, y - 19, 1, 1, p >= 100 ? '#fde047' : '#f472b6');
        px(ctx, px0 + 4, y - 18, 1, 1, p >= 100 ? '#fde047' : '#f472b6');
        px(ctx, px0 + 1, y - 22, 1, 1, p >= 100 ? '#fde047' : '#fda4af');
        if (p >= 100 && opts.frame % 10 < 5) px(ctx, px0 + 1, y - 23, 1, 1, '#ffffff');
      }
    }
  }

  class PixelPark {
    constructor(canvas, opts = {}) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.off = document.createElement('canvas');
      this.off.width = VW; this.off.height = VH;
      this.octx = this.off.getContext('2d');
      this.octx.imageSmoothingEnabled = false;

      this.parkId = 'abadi';
      this.timeOverride = null;
      this.weather = 'none';
      this.weatherOverride = null;
      this.weatherSeed = Math.floor(Math.random() * 10000);
      this.onlyOnline = false;
      this.users = [];
      this.mySeat = -1;
      this.goalPct = 0;
      this.selectedName = '';
      this.hoveredSeat = -1;
      this.hoveredUser = '';
      this.onSelectUser = opts.onSelectUser || (() => {});
      this.onSelectSeat = opts.onSelectSeat || (() => {});

      this.abadi = { x: 118, y: 122, targetIdx: 0, pauseFrames: 0, facing: 1, line: '', crack: false };
      this.farhangian = {
        x: 196, y: 92, facing: -1, visible: false,
        dialogIdx: Math.floor(Math.random() * FARHANGIAN_DIALOGUES.length),
        order: Array.from({ length: FARHANGIAN_DIALOGUES.length }, (_, i) => i).sort(() => Math.random() - 0.5),
        orderPos: 0,
        tick: 0,
        fLine: '', kLine: '', ch: '',
        kargarX: 196, kargarY: 95,
        isPatting: false,
        pose: 'asking',
      };

      this.frame = 0;
      this.raf = null;
      this.lastTick = 0;
      this.stars = Array.from({ length: 42 }, (_, i) => ({ x: hashName('st' + i) % VW, y: (hashName('sy' + i) % 48) + 2, phase: i * 5, big: i % 9 === 0 }));
      this.rain = Array.from({ length: 46 }, (_, i) => ({ x: hashName('rx' + i) % VW, y: hashName('ry' + i) % VH, spd: 2.5 + (i % 3) * 0.7 }));
      this.snow = Array.from({ length: 42 }, (_, i) => ({ x: hashName('snx' + i) % VW, y: hashName('sny' + i) % VH, spd: 0.45 + (i % 3) * 0.25, sz: i % 5 === 0 ? 2 : 1, ph: i * 0.9 }));
      this.leaves = Array.from({ length: 18 }, (_, i) => ({ x: hashName('lx' + i) % VW, y: 40 + (hashName('ly' + i) % 130), col: i % 3 === 0 ? '#fda4af' : i % 3 === 1 ? '#f9a8d4' : '#86efac' }));
      this.fireflies = Array.from({ length: 14 }, (_, i) => ({ x: 16 + (hashName('fx' + i) % 288), y: 74 + (hashName('fy' + i) % 92), phase: i * 1.1 }));
      this.smoke = Array.from({ length: 5 }, (_, i) => ({ life: i * 4 }));
      this.hitBoxes = [];

      this._bindPointer();
    }

    _getCanvasCoords(e) {
      const r = this.canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / Math.max(1, r.width)) * VW, y: ((e.clientY - r.top) / Math.max(1, r.height)) * VH };
    }
    _hitTest(mx, my) {
      for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
        const b = this.hitBoxes[i];
        if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) return b;
      }
      return null;
    }
    _bindPointer() {
      this.canvas.addEventListener('mousemove', (e) => {
        const { x, y } = this._getCanvasCoords(e);
        const hit = this._hitTest(x, y);
        this.hoveredUser = hit?.kind === 'user' ? hit.user.name : '';
        this.hoveredSeat = hit?.kind === 'seat' ? hit.seatId : -1;
        this.canvas.style.cursor = hit ? 'pointer' : 'default';
      });
      this.canvas.addEventListener('mouseleave', () => { this.hoveredUser = ''; this.hoveredSeat = -1; });
      this.canvas.addEventListener('click', (e) => {
        const { x, y } = this._getCanvasCoords(e);
        const hit = this._hitTest(x, y);
        if (!hit) { this.selectedName = ''; this.onSelectUser(null); return; }
        if (hit.kind === 'user') { this.selectedName = hit.user.name; this.onSelectUser(hit.user); }
        else if (hit.kind === 'seat') { this.onSelectSeat(hit.seatId); }
      });
    }

    _getEffectiveWeather() {
      if (this.weatherOverride) return this.weatherOverride;
      if (this.weather === 'rain' || this.weather === 'wind' || this.weather === 'fireplace' || this.weather === 'snow' || this.weather === 'fog') {
        return this.weather;
      }
      // Smooth auto random weather rotating every 2 minutes so the park always feels alive!
      const slot = Math.floor(Date.now() / (2 * 60 * 1000));
      const h = hashName(`w:${slot}:${this.weatherSeed}`) % 100;
      if (h < 28) return 'clear';
      if (h < 53) return 'rain';
      if (h < 75) return 'snow';
      if (h < 90) return 'wind';
      return 'fog';
    }

    getEnvInfo() {
      const tod = this.timeOverride || autoTimeOfDay();
      const weather = this._getEffectiveWeather();
      const todLabels = { morning: '🌅 صبح', day: '☀️ روز', sunset: '🌇 غروب', night: '🌙 شب' };
      const weatherLabels = {
        clear: tod === 'night' ? '✨ صاف' : 'صاف',
        rain: '🌧️ بارانی',
        snow: '❄️ برفی',
        wind: '🍃 نسیم',
        fog: '🌫️ مه‌آلود',
        fireplace: '🔥 دنج',
      };
      return {
        tod,
        todLabel: todLabels[tod] || '🌙 شب',
        weather,
        weatherLabel: weatherLabels[weather] || 'صاف',
      };
    }

    setState(next = {}) {
      if (next.parkId) this.parkId = next.parkId;
      if (next.timeOverride !== undefined) this.timeOverride = next.timeOverride;
      if (next.weather !== undefined) this.weather = next.weather;
      if (next.weatherOverride !== undefined) this.weatherOverride = next.weatherOverride;
      if (next.onlyOnline !== undefined) this.onlyOnline = Boolean(next.onlyOnline);
      if (Array.isArray(next.users)) this.users = next.users;
      if (typeof next.mySeat === 'number') this.mySeat = next.mySeat >= 0 ? (next.mySeat % 10) : -1;
      if (typeof next.goalPct === 'number') this.goalPct = next.goalPct;
      if (next.selectedName !== undefined) this.selectedName = next.selectedName;
      this.renderOnce();
    }

    start() {
      if (this.raf) return;
      const loop = (ts) => {
        if (!this.raf) return;
        if (ts - this.lastTick >= 125) { this.lastTick = ts; this.frame++; this.renderOnce(); }
        this.raf = requestAnimationFrame(loop);
      };
      this.raf = requestAnimationFrame(loop);
    }
    stop() { if (this.raf) { cancelAnimationFrame(this.raf); this.raf = null; } }

    _assignSeats(seats) {
      const filtered = this.onlyOnline ? this.users.filter((u) => u.isStudying) : this.users;
      // Strictly deterministic order across ALL clients (NO `isMe` bias!) so everyone sees the EXACT same seat map!
      const sorted = filtered.slice().sort((a, b) => {
        const ac = Number(Boolean(a.parkSeatChosen && typeof a.parkSeat === 'number' && a.parkSeat >= 0));
        const bc = Number(Boolean(b.parkSeatChosen && typeof b.parkSeat === 'number' && b.parkSeat >= 0));
        if (ac !== bc) return bc - ac;
        if (a.isStudying !== b.isStudying) return b.isStudying ? 1 : -1;
        const td = (b.todayMinutes || 0) - (a.todayMinutes || 0);
        if (td !== 0) return td;
        return String(a.name || '').localeCompare(String(b.name || ''), 'fa');
      });

      const capped = sorted.slice(0, seats.length);
      const used = new Set();
      const placedMap = new Map();

      // Pass 1: Honored explicit chosen seats FIRST so nobody kicks someone off their chosen desk!
      // In Public Park ('public'), always honor the real Studyfa /park seat (never overwrite with Abadi Park's mySeat!).
      for (const u of capped) {
        const pref = this.parkId === 'public'
          ? (typeof u.parkSeat === 'number' && u.parkSeat >= 0 ? u.parkSeat : -1)
          : (u.isMe ? this.mySeat : (typeof u.parkSeat === 'number' && u.parkSeat >= 0 ? u.parkSeat : -1));
        if (pref >= 0 && pref < seats.length && !used.has(pref)) {
          used.add(pref);
          u.assignedSeat = pref;
          placedMap.set(u, seats[pref]);
        }
      }
      // Pass 2: Place remaining users (unassigned or tie-collided) into first free desk deterministically!
      for (const u of capped) {
        if (placedMap.has(u)) continue;
        for (let i = 0; i < seats.length; i++) {
          if (!used.has(i)) {
            used.add(i);
            u.assignedSeat = i;
            placedMap.set(u, seats[i]);
            break;
          }
        }
      }
      const placed = Array.from(placedMap.entries()).map(([user, seat]) => ({ seat, user }));
      return { placed, used };
    }

    _stepAbadi(placed) {
      if (this.parkId !== 'abadi' || !placed.length) { this.abadi.line = ''; this.abadi.crack = false; return; }
      const target = placed[this.abadi.targetIdx % placed.length];
      const tx = Math.max(26, Math.min(VW - 26, target.seat.x + (target.seat.x >= 160 ? -34 : 34)));
      const ty = Math.max(88, Math.min(156, target.seat.y));
      if (this.abadi.pauseFrames > 0) {
        this.abadi.pauseFrames--;
        this.abadi.facing = target.seat.x >= this.abadi.x ? 1 : -1;
        this.abadi.crack = (this.abadi.pauseFrames > 14 && this.abadi.pauseFrames % 6 < 3);
        if (this.abadi.pauseFrames === 0) {
          this.abadi.targetIdx = (this.abadi.targetIdx + 1) % placed.length;
          this.abadi.line = ''; this.abadi.crack = false;
        }
        return;
      }
      const dx = tx - this.abadi.x, dy = ty - this.abadi.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= 4) {
        this.abadi.x = tx; this.abadi.y = ty;
        this.abadi.facing = target.seat.x >= tx ? 1 : -1;
        this.abadi.pauseFrames = 32;
        const pool = target.user.isStudying ? ABADI_LINES_STUDY : ABADI_LINES_LAZY;
        this.abadi.line = pool[(this.frame + this.abadi.targetIdx) % pool.length];
      } else {
        this.abadi.facing = dx >= 0 ? 1 : -1;
        this.abadi.x += (dx / dist) * 4.2;
        this.abadi.y += (dy / dist) * 4.2;
        this.abadi.crack = false;
      }
    }

    _stepFarhangian(placed) {
      const o = this.farhangian;
      if (this.parkId !== 'abadi') { o.visible = false; o.fLine = ''; o.kLine = ''; o.isPatting = false; return; }
      // Strictly follow Hadi Kargar wherever he sits in Mr. Abadi's Park!
      const kargar = placed.find((p) => /کارگر|kargar/i.test(String(p.user?.name || '')))
        || placed.find((p) => /هادی|hadi/i.test(String(p.user?.name || '')));
      if (!kargar) {
        o.visible = false; o.fLine = ''; o.kLine = ''; o.isPatting = false;
        return;
      }
      o.visible = true;
      o.kargarX = kargar.seat.x;
      o.kargarY = kargar.seat.y;
      // Hover/stand right above-beside Kargar's head (flip side smartly so he stays inside canvas & clear of neighbors!)
      const onLeftSide = kargar.seat.x >= 245;
      o.facing = onLeftSide ? 1 : -1;
      o.x = Math.max(20, Math.min(VW - 20, kargar.seat.x + (onLeftSide ? -18 : 18)));
      o.y = Math.max(58, kargar.seat.y - 8);

      // Natural comic-strip dialogue cycle (~12.5s per pair at 8fps = 100 frames) with shuffled order!
      const rawIdx = (o.order && o.order.length === FARHANGIAN_DIALOGUES.length)
        ? o.order[o.orderPos % o.order.length]
        : (o.dialogIdx % FARHANGIAN_DIALOGUES.length);
      const pair = FARHANGIAN_DIALOGUES[rawIdx];
      const phase = o.tick % 100;
      o.ch = pair.ch;
      if (phase < 46) {
        o.fLine = pair.f;
        o.kLine = '';
        o.isPatting = Boolean(pair.pat && phase >= 26);
        o.pose = o.isPatting ? 'patting' : 'asking';
      } else if (phase < 88) {
        o.fLine = '';
        o.kLine = pair.k;
        o.isPatting = Boolean(pair.pat || phase % 24 < 14);
        o.pose = o.isPatting ? 'patting' : 'idle';
      } else {
        o.fLine = '';
        o.kLine = '';
        o.isPatting = Boolean(pair.pat);
        o.pose = o.isPatting ? 'patting' : 'idle';
      }
      o.tick++;
      if (o.tick % 100 === 0) {
        o.orderPos = (o.orderPos + 1) % FARHANGIAN_DIALOGUES.length;
        o.dialogIdx = (o.dialogIdx + 1) % FARHANGIAN_DIALOGUES.length;
      }
    }

    renderOnce() {
      const ctx = this.octx;
      const tod = this.timeOverride || autoTimeOfDay();
      const pal = PALETTES[tod] || PALETTES.night;
      const f = this.frame;
      const sway = f % 20 < 10 ? 0 : 1;
      const seats = this.parkId === 'public' ? SEATS_PUBLIC : SEATS_ABADI;

      // 1. Bayer 4×4 Ordered-Dithered Sky
      drawDitheredSky(ctx, pal.sky, 68);

      if (pal.isNight) {
        for (const s of this.stars) {
          const on = ((f + s.phase) % 18) < 12;
          if (s.big && on) {
            px(ctx, s.x, s.y, 1, 1, '#ffffff');
            px(ctx, s.x - 1, s.y, 1, 1, 'rgba(255,255,255,0.45)');
            px(ctx, s.x + 1, s.y, 1, 1, 'rgba(255,255,255,0.45)');
            px(ctx, s.x, s.y - 1, 1, 1, 'rgba(255,255,255,0.45)');
            px(ctx, s.x, s.y + 1, 1, 1, 'rgba(255,255,255,0.45)');
          } else px(ctx, s.x, s.y, 1, 1, on ? '#f8fafc' : 'rgba(255,255,255,0.38)');
        }
        // Occasional shooting star!
        const shT = f % 58;
        if (shT < 9) {
          const sx = 40 + shT * 10, sy = 8 + shT * 3;
          px(ctx, sx, sy, 2, 1, '#ffffff');
          px(ctx, sx - 3, sy - 1, 3, 1, 'rgba(255,255,255,0.5)');
          px(ctx, sx - 6, sy - 2, 3, 1, 'rgba(255,255,255,0.22)');
        }
        // Smooth soft halo + detailed crescent moon
        drawGlow(ctx, 268, 22, 22, pal.halo);
        const moonRows = [
          '   #####  ', '  ######  ', ' ######   ', ' #####    ', ' #####    ',
          ' #####    ', ' ######   ', ' #######  ', '  ######  ', '   ####   ',
        ];
        moonRows.forEach((row, ry) => {
          for (let rx = 0; rx < row.length; rx++) if (row[rx] === '#') px(ctx, 263 + rx, 17 + ry, 1, 1, ry < 2 ? '#ffffff' : pal.celestial);
        });
      } else {
        // Sun + smooth atmospheric glow + 2-speed parallax pixel clouds
        drawGlow(ctx, 268, 22, 28, pal.halo);
        drawSoftDisc(ctx, 268, 22, 9, pal.celestial);
        const c1 = ((30 + Math.floor(f / 5)) % (VW + 50)) - 30;
        const c2 = ((165 + Math.floor(f / 9)) % (VW + 50)) - 30;
        for (const [ccx, ccy, sc] of [[c1, 20, 1], [c2, 13, 0.8]]) {
          const w = Math.round(28 * sc);
          px(ctx, ccx, ccy + 3, w, 5, 'rgba(255,255,255,0.88)');
          px(ctx, ccx + 4, ccy, w - 8, 4, 'rgba(255,255,255,0.95)');
          px(ctx, ccx + 2, ccy + 7, w - 4, 2, 'rgba(203,213,225,0.65)');
        }
      }

      // 2. 3-Layer Atmospheric Mountain & Rolling Hill Horizon
      for (let x = 0; x < VW; x += 2) {
        const mH = Math.round(48 + Math.sin(x * 0.018) * 11 + Math.sin(x * 0.05) * 4);
        px(ctx, x, mH, 2, 32, pal.mtn);
        const h1 = Math.round(56 + Math.sin(x * 0.022 + 0.7) * 6);
        px(ctx, x, h1, 2, 26, pal.hillFar);
        const h2 = Math.round(64 + Math.cos(x * 0.028 + 1.4) * 4);
        px(ctx, x, h2, 2, 20, pal.hillNear);
      }

      // Distant cozy library/town skyline silhouette for Public park!
      if (this.parkId === 'public') {
        for (const [bx, bw, bh] of [[96, 14, 18], [112, 10, 13], [125, 16, 22], [144, 12, 15], [160, 18, 19], [220, 14, 17]]) {
          px(ctx, bx, 64 - bh, bw, bh, pal.mtn);
          if (pal.isNight) {
            for (let wy = 66 - bh; wy < 60; wy += 5) {
              for (let wx = bx + 3; wx < bx + bw - 3; wx += 4) {
                if ((wx + wy) % 3 !== 0) px(ctx, wx, wy, 2, 2, 'rgba(253,224,71,0.58)');
              }
            }
          }
        }
      }

      // Soft horizon mist band
      px(ctx, 0, 62, VW, 7, pal.mist);

      // 3. Textured Meadow Grass with tufts & wildflowers
      px(ctx, 0, 68, VW, VH - 68, pal.grass);
      for (let y = 70; y < VH; y += 7) {
        for (let x = ((y * 3) % 19); x < VW; x += 21) {
          px(ctx, x, y, 4, 1, pal.grassMid);
          px(ctx, x + 2, y - 1, 1, 1, pal.grassHi);
          px(ctx, x + 9, y + 3, 3, 1, pal.grassDark);
        }
      }

      // 4. Park-Specific Rich Landmarks
      if (this.parkId === 'abadi') {
        // Textured Cobblestone Path & Plaza
        px(ctx, 140, 68, 40, VH - 68, pal.pathEdge);
        px(ctx, 142, 68, 36, VH - 68, pal.path);
        px(ctx, 114, 100, 92, 32, pal.pathEdge);
        px(ctx, 116, 102, 88, 28, pal.path);
        for (let sy = 72; sy < VH; sy += 6) {
          for (let sx = 144 + ((sy / 6) % 2) * 4; sx < 176; sx += 9) {
            px(ctx, sx, sy, 6, 4, pal.pathHi);
          }
        }
        for (let sy = 104; sy < 128; sy += 6) {
          for (let sx = 118 + ((sy / 6) % 2) * 5; sx < 200; sx += 11) {
            px(ctx, sx, sy, 7, 4, pal.pathHi);
          }
        }
        // Wooden Fence with mossy cap
        for (let x = 6; x < VW; x += 16) {
          if (x > 130 && x < 186) continue;
          px(ctx, x, 63, 3, 9, '#3d2518'); px(ctx, x + 1, 63, 1, 8, '#6b4226');
          px(ctx, x, 66, 16, 2, '#6b4226'); px(ctx, x, 66, 16, 1, '#8c5a37');
        }
        // Grand Ivy Pergola Archway + Hanging Lanterns
        px(ctx, 130, 44, 5, 28, '#3d2518'); px(ctx, 131, 45, 2, 26, '#6b4226');
        px(ctx, 185, 44, 5, 28, '#3d2518'); px(ctx, 186, 45, 2, 26, '#6b4226');
        px(ctx, 124, 42, 72, 5, '#54321a'); px(ctx, 126, 43, 68, 2, '#8c5a37');
        // Climbing green vines + tiny pink flowers on pergola
        for (const [vx, vy] of [[130, 46], [134, 42], [148, 41], [166, 42], [184, 45], [188, 52], [131, 56]]) {
          px(ctx, vx, vy, 4, 3, pal.treeHi); px(ctx, vx + 1, vy + 1, 1, 1, '#f472b6');
        }
        // Hanging glowing fairy lights draped across two ornate posts
        px(ctx, 22, 52, 2, 22, '#1e293b'); px(ctx, 296, 52, 2, 22, '#1e293b');
        const lcols = ['#fde047', '#fb923c', '#a7f3d0', '#f9a8d4'];
        for (let i = 0; i < 20; i++) {
          const lx = 24 + i * 14;
          const sag = Math.round(Math.sin((i / 19) * Math.PI) * 8);
          px(ctx, lx, 54 + sag, 14, 1, '#334155');
          const lc = pal.isNight || this.weather === 'fireplace' ? lcols[i % 4] : '#cbd5e1';
          if (pal.isNight) drawGlow(ctx, lx + 1, 56 + sag, 6, 'rgba(253,224,71,0.22)');
          px(ctx, lx, 55 + sag, 2, 2, lc);
        }

        // Storytelling Props: Bulletin board + cozy bench!
        drawBulletinBoard(ctx, 84, 78);
        drawBench(ctx, 240, 82);

        // Grand Stone-Ring Campfire with billowing smoke & multi-ring warm glow!
        const fx = 160, fy = 114;
        const glowR = this.weather === 'fireplace' ? 46 : (pal.isNight ? 38 : 18);
        const grd = ctx.createRadialGradient(fx, fy - 2, 2, fx, fy - 2, glowR);
        grd.addColorStop(0, this.weather === 'fireplace' ? 'rgba(251,146,60,0.52)' : (pal.isNight ? 'rgba(251,146,60,0.38)' : 'rgba(251,146,60,0.16)'));
        grd.addColorStop(0.55, 'rgba(249,115,22,0.12)');
        grd.addColorStop(1, 'rgba(251,146,60,0)');
        ctx.fillStyle = grd; ctx.fillRect(fx - glowR, fy - glowR, glowR * 2, glowR * 2);
        // Stone ring
        px(ctx, fx - 10, fy, 20, 4, '#334155');
        for (const sx of [-9, -5, -1, 3, 7]) px(ctx, fx + sx, fy + (sx % 2 ? 0 : 1), 3, 2, '#94a3b8');
        // Crossed logs
        px(ctx, fx - 7, fy - 2, 14, 3, '#451a03'); px(ctx, fx - 5, fy - 1, 10, 1, '#9a3412');
        // Multi-layered animated flames
        const fh = f % 4 < 2 ? 0 : 1;
        px(ctx, fx - 5, fy - 7 - fh, 10, 6 + fh, '#ea580c');
        px(ctx, fx - 3, fy - 9 + fh, 6, 6, '#f97316');
        px(ctx, fx - 2, fy - 7, 4, 4, '#fbbf24');
        px(ctx, fx - 1, fy - 5 - fh, 2, 3, '#fef08a');
        // Rising embers + translucent smoke puffs
        px(ctx, fx + ((f * 3) % 9) - 4, fy - 12 - (f % 8), 1, 1, '#fed7aa');
        px(ctx, fx - ((f * 2) % 7) + 3, fy - 10 - ((f + 3) % 7), 1, 1, '#fef08a');
        for (const sm of this.smoke) {
          const sl = (f + sm.life) % 20;
          px(ctx, fx + Math.round(Math.sin(sl * 0.5) * 3), fy - 11 - sl, 3, 2, `rgba(203,213,225,${Math.max(0.05, 0.24 - sl * 0.011)})`);
        }
        // Mr. Abadi's 7-Day Contest Prize Pet Cushion right next to the campfire!
        drawPrizePedestal(ctx, 134, 121, f);
      } else {
        // Lakeside Public Study Park (Organic pond + koi fish + reeds + wooden pier + streetlamps!)
        const pCx = 56, pCy = 144;
        px(ctx, 20, 114, 68, 56, pal.bank); px(ctx, 12, 122, 84, 40, pal.bank);
        px(ctx, 22, 117, 64, 50, pal.waterDeep); px(ctx, 15, 125, 78, 34, pal.waterDeep);
        px(ctx, 22, 123, 64, 38, pal.waterMid); px(ctx, 28, 129, 50, 26, pal.waterLite);
        // Animated koi fish gliding gently!
        const kx = 34 + Math.round(Math.sin(f * 0.14) * 14);
        const ky = 142 + Math.round(Math.cos(f * 0.1) * 5);
        px(ctx, kx, ky, 4, 2, '#f97316'); px(ctx, kx + 1, ky, 1, 1, '#fef3c7');
        // Shimmer reflections & lotus pads
        const shX = 28 + (f % 8) * 2;
        px(ctx, shX, 132, 9, 1, 'rgba(255,255,255,0.48)'); px(ctx, shX + 18, 150, 8, 1, 'rgba(255,255,255,0.34)');
        px(ctx, 28, 148, 8, 4, '#22c55e'); px(ctx, 30, 147, 3, 2, '#f472b6');
        px(ctx, 64, 128, 7, 3, '#16a34a'); px(ctx, 67, 127, 2, 1, '#fde047');
        // Swaying cattails / reeds
        for (const [rx, ry] of [[18, 122], [22, 166], [80, 166]]) {
          px(ctx, rx + sway, ry - 8, 1, 9, '#15803d'); px(ctx, rx + sway, ry - 8, 2, 3, '#78350f');
        }
        // Wooden Pier with posts & tiny glowing dock lantern
        px(ctx, 88, 136, 16, 12, '#3b2213');
        px(ctx, 88, 137, 15, 3, '#8c5a37'); px(ctx, 88, 141, 15, 3, '#7c4d2b'); px(ctx, 88, 145, 15, 2, '#6b4226');
        px(ctx, 88, 147, 3, 5, '#2b180d'); px(ctx, 100, 147, 3, 5, '#2b180d');
        if (pal.isNight) drawGlow(ctx, 90, 132, 13, 'rgba(253,224,71,0.26)');
        px(ctx, 89, 131, 3, 3, '#fde047');

        // Cobblestone Promenade & Victorian Streetlamps
        px(ctx, 102, 74, 210, 16, pal.pathEdge); px(ctx, 104, 76, 206, 12, pal.path);
        px(ctx, 110, 112, 198, 11, pal.pathEdge); px(ctx, 112, 114, 194, 7, pal.path);
        for (const lx of [104, 198, 294]) {
          px(ctx, lx, 50, 3, 28, '#1e293b'); px(ctx, lx - 3, 47, 9, 4, '#334155');
          px(ctx, lx - 2, 48, 7, 3, pal.isNight ? '#fef08a' : '#e2e8f0');
          if (pal.isNight) drawGlow(ctx, lx + 1, 50, 26, 'rgba(253,224,71,0.24)');
        }
        drawBench(ctx, 240, 82);
      }

      // 5. Lush Pine + Blossom Corner Trees
      drawCherryTree(ctx, 20, 80, pal, sway);
      drawPine(ctx, 42, 76, pal, 0, 0.9);
      drawPine(ctx, 286, 76, pal, sway, 1.0);
      drawCherryTree(ctx, 304, 86, pal, sway);
      drawPine(ctx, 14, 112, pal, sway, 0.8);

      // Flower patches
      for (const [fx, fy, fc] of [[78, 80, '#fde047'], [238, 78, '#f472b6'], [190, 174, '#f8fafc'], [56, 172, '#fde047'], [246, 172, '#a78bfa'], [134, 176, '#fb7185']]) {
        if (this.parkId === 'public' && fx < 104) continue;
        px(ctx, fx, fy, 2, 1, fc); px(ctx, fx, fy + 1, 1, 2, '#22c55e');
        px(ctx, fx + 3, fy + 1, 1, 1, '#fef3c7');
      }

      // 6. Seats, Outlined Characters & Desks (back-to-front y-order!)
      const { placed } = this._assignSeats(seats);
      this._stepAbadi(placed);
      this._stepFarhangian(placed);
      const seatToUser = new Map(placed.map((p) => [p.seat.id, p.user]));
      const orderedSeats = seats.slice().sort((a, b) => a.y - b.y);
      this.hitBoxes = [];

      for (const seat of orderedSeats) {
        const user = seatToUser.get(seat.id) || null;
        if (!user) {
          const isHov = this.hoveredSeat === seat.id;
          drawDesk(ctx, seat.x, seat.y, { pal, empty: true, hovered: isHov, frame: f });
          if (isHov) {
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 1;
            ctx.strokeRect(seat.x - 14, seat.y - 10, 28, 14);
          }
          this.hitBoxes.push({ kind: 'seat', seatId: seat.id, x: seat.x - 19, y: seat.y - 16, w: 38, h: 26 });
          continue;
        }
        const userAllowPet = Number(user.allowedPetId) || 0;
        const resolvedAvatar = user.avatar || defaultAvatarFor(user.name);
        drawCharacter(ctx, seat.x, seat.y + 4, resolvedAvatar, {
          frame: f, seed: seat.id, seated: true, isStudying: Boolean(user.isStudying), dim: !user.isStudying,
          isKing: user.rank === 1 && (user.todayMinutes || 0) > 0, isRival: Boolean(user.isRival), outline: pal.outline,
          allowPetId: userAllowPet, hidePet: true,
        });
        drawDesk(ctx, seat.x, seat.y, { pal, empty: false, rank: user.rank || 0, isStudying: Boolean(user.isStudying), isMe: Boolean(user.isMe), goalPct: this.goalPct, frame: f });
        const safeUserAvatar = clampAvatar(resolvedAvatar, userAllowPet);
        if (safeUserAvatar.pet > 0) {
          drawPet(ctx, seat.x - 20, seat.y + 2, safeUserAvatar.pet, f);
        }

        if (this.selectedName === user.name || this.hoveredUser === user.name) {
          const bc = this.selectedName === user.name ? '#34d399' : '#f8fafc';
          px(ctx, seat.x - 15, seat.y - 26, 4, 1, bc); px(ctx, seat.x + 11, seat.y - 26, 4, 1, bc);
          px(ctx, seat.x - 15, seat.y - 26, 1, 4, bc); px(ctx, seat.x + 14, seat.y - 26, 1, 4, bc);
        }
        px(ctx, seat.x - 13, seat.y - 8, 3, 3, user.isStudying ? '#34d399' : '#64748b');
        this.hitBoxes.push({ kind: 'user', user, seatId: seat.id, x: seat.x - 16, y: seat.y - 28, w: 32, h: 36 });
      }

      // Boss NPC Mr. Abadi & lovable Dini teacher Ostade Farhangian (Abadi Park ONLY!)
      if (this.parkId === 'abadi') {
        drawMrAbadi(ctx, this.abadi.x, this.abadi.y, f, this.abadi.crack, this.abadi.facing);
        this.hitBoxes.push({
          kind: 'user',
          user: { name: 'آقای ابدی', isNpc: true, isStudying: true, activeLesson: 'ناظر پارک با شلاق!', todayMinutes: 0, lessonsText: 'حواسش به همه دانش‌آموزای کلاس هست 😄', streakDays: 0, avatar: { skin: 1, hairStyle: 0, hairColor: 0, outfit: 6, outfitStyle: 2, eyes: 1, accessory: 2, pet: 0 } },
          x: this.abadi.x - 10, y: this.abadi.y - 24, w: 20, h: 26,
        });
        if (this.farhangian.visible) {
          drawOstadeFarhangian(ctx, this.farhangian.x, this.farhangian.y, f, this.farhangian.facing, this.farhangian.pose || (this.farhangian.isPatting ? 'patting' : 'asking'), this.farhangian.kargarX, this.farhangian.kargarY - 17);
          this.hitBoxes.push({
            kind: 'user',
            user: { name: 'استاد فرهنگیان', isNpc: true, isStudying: true, activeLesson: 'دبیر دینی دوازدهم (درس ۱ تا ۵)', todayMinutes: 0, lessonsText: 'همیشه بالای سر کارگره، سرشو ناز می‌کنه و با دیالوگ‌های فان دینی ۳ درس می‌ده!', streakDays: 0, avatar: { skin: 1, hairStyle: 0, hairColor: 5, outfit: 0, outfitStyle: 2, eyes: 2, accessory: 2, pet: 0 } },
            x: this.farhangian.x - 10, y: this.farhangian.y - 25, w: 20, h: 27,
          });
        }
        // Stationary corner motivational NPC: Mobin Piri next to the growing seed!
        const mx = 18, my = 134;
        drawMobinPiri(ctx, mx, my, f);
        this.hitBoxes.push({
          kind: 'user',
          user: { name: 'مبین پیری', isNpc: true, isStudying: true, activeLesson: 'مربی انگیزشی کنار بذر!', todayMinutes: 0, lessonsText: 'ثابت گوشه پارک کنار بذر — همیشه آماده کلاس انگیزشی! 🔥', streakDays: 0, avatar: { skin: 1, hairStyle: 0, hairColor: 0, outfit: 0, outfitStyle: 0, eyes: 2, accessory: 0, pet: 0 } },
          x: mx - 10, y: my - 24, w: 26, h: 26,
        });
      }

      // 7. Real-Time + Random Dynamic Weather (clear / rain / snow / wind / fog) & Fireflies
      const effWeather = this._getEffectiveWeather();
      if (effWeather === 'rain') {
        px(ctx, 0, 0, VW, VH, pal.isNight ? 'rgba(15,23,42,0.16)' : 'rgba(51,65,85,0.14)');
        for (const d of this.rain) {
          const drawX = (((d.x - Math.floor(f * d.spd)) % VW) + VW) % VW;
          const ry = (d.y + Math.floor(f * d.spd * 2.4)) % VH;
          px(ctx, drawX, ry, 1, 4, 'rgba(186,230,253,0.72)');
          if (ry > 165) px(ctx, drawX - 1, ry + 4, 3, 1, 'rgba(186,230,253,0.42)');
        }
      } else if (effWeather === 'snow') {
        px(ctx, 0, 0, VW, VH, pal.isNight ? 'rgba(15,23,42,0.12)' : 'rgba(226,232,240,0.08)');
        for (const sn of this.snow) {
          const sy = (sn.y + Math.floor(f * sn.spd * 2.2)) % VH;
          const sx = (((sn.x + Math.round(Math.sin(f * 0.16 + sn.ph) * 4)) % VW) + VW) % VW;
          px(ctx, sx, sy, sn.sz, sn.sz, sn.sz > 1 ? '#f8fafc' : 'rgba(241,245,249,0.86)');
        }
      } else if (effWeather === 'wind') {
        for (const lf of this.leaves) px(ctx, (lf.x + f * 2) % VW, lf.y + Math.round(Math.sin((f + lf.x) * 0.14) * 3), 2, 1, lf.col);
      } else if (effWeather === 'fog') {
        const mx = Math.round(Math.sin(f * 0.05) * 14);
        px(ctx, 0, 74, VW, 18, 'rgba(226,232,240,0.09)');
        px(ctx, mx - 20, 108, VW + 40, 16, 'rgba(203,213,225,0.08)');
        px(ctx, -mx, 142, VW + 20, 14, 'rgba(226,232,240,0.08)');
      }
      if (pal.isNight || effWeather === 'fireplace' || effWeather === 'fog') {
        for (const ff of this.fireflies) {
          const pulse = Math.sin(f * 0.35 + ff.phase);
          if (pulse <= 0.15) continue;
          const fx = ff.x + Math.round(Math.sin(f * 0.18 + ff.phase) * 4);
          const fy = ff.y + Math.round(Math.cos(f * 0.15 + ff.phase) * 3);
          if (pulse > 0.65) px(ctx, fx - 1, fy - 1, 3, 3, 'rgba(254,240,138,0.22)');
          px(ctx, fx, fy, 1, 1, '#fef08a');
        }
      }

      // Subtle atmospheric vignette
      const vig = ctx.createRadialGradient(VW / 2, VH / 2, 95, VW / 2, VH / 2, 195);
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, pal.isNight ? 'rgba(4,7,18,0.38)' : 'rgba(10,20,16,0.16)');
      ctx.fillStyle = vig; ctx.fillRect(0, 0, VW, VH);

      // 8. Integer 4× Crisp Pixel-Art Scale + High-DPI Sharp Vector Persian Badges & Comic Bubble!
      const out = this.ctx;
      out.imageSmoothingEnabled = false;
      out.clearRect(0, 0, this.canvas.width, this.canvas.height);
      out.drawImage(this.off, 0, 0, this.canvas.width, this.canvas.height);

      const sx = this.canvas.width / VW;
      const sy = this.canvas.height / VH;
      const ui = this.canvas.width / 640; // 2.0 at 1280×740
      out.textAlign = 'center';
      out.textBaseline = 'middle';

      const fa = (x) => String(x).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
      // Subtle hovered empty desk badge (`بشین • میز X`) so users know desks are clickable & synced!
      if (this.hoveredSeat >= 0) {
        const hs = seats.find((s) => s.id === this.hoveredSeat);
        if (hs) {
          const hx = Math.round(hs.x * sx);
          const hy = Math.round((hs.y - 14) * sy);
          const txt = `بشین • میز ${fa(hs.id + 1)}`;
          out.font = `800 ${Math.round(11.5 * ui)}px Vazirmatn, Tahoma, sans-serif`;
          const hw = out.measureText(txt).width + Math.round(18 * ui);
          const hh = Math.round(20 * ui);
          const drawHx = Math.max(hw / 2 + 6, Math.min(this.canvas.width - hw / 2 - 6, hx));
          out.save();
          out.shadowColor = 'rgba(0,0,0,0.6)';
          out.shadowBlur = Math.round(4 * ui);
          out.fillStyle = 'rgba(6,78,59,0.96)';
          out.beginPath(); out.roundRect(drawHx - hw / 2, hy - hh / 2, hw, hh, Math.round(7 * ui)); out.fill();
          out.restore();
          out.strokeStyle = '#34d399';
          out.lineWidth = Math.max(1.4, 1.6 * ui);
          out.stroke();
          out.fillStyle = '#ecfdf5';
          out.direction = 'rtl';
          out.fillText(txt, drawHx, hy + Math.round(0.6 * ui));
          out.direction = 'ltr';
        }
      }

      for (const { seat, user } of placed) {
        const lx = Math.round(seat.x * sx);
        const ly = Math.round((seat.y + 11) * sy);
        const fullTag = String(user.name || '').trim();
        out.font = `800 ${Math.round(12.5 * ui)}px Vazirmatn, Tahoma, sans-serif`;
        const tw = Math.max(Math.round(48 * ui), out.measureText(fullTag).width + Math.round(18 * ui));
        const th = Math.round(21 * ui);
        const drawLx = Math.max(tw / 2 + 6, Math.min(this.canvas.width - tw / 2 - 6, lx));
        out.save();
        out.shadowColor = 'rgba(0,0,0,0.65)';
        out.shadowBlur = Math.round(4 * ui);
        out.fillStyle = user.isMe ? 'rgba(6,78,59,0.96)' : (user.isStudying ? 'rgba(9,13,24,0.95)' : 'rgba(15,23,42,0.90)');
        out.beginPath(); out.roundRect(drawLx - tw / 2, ly - th / 2, tw, th, Math.round(7 * ui)); out.fill();
        out.restore();
        if (this.selectedName === user.name || user.isMe) {
          out.strokeStyle = '#34d399';
          out.lineWidth = Math.max(1.5, 1.8 * ui);
          out.stroke();
        } else {
          out.strokeStyle = user.isStudying ? 'rgba(52,211,153,0.45)' : 'rgba(148,163,184,0.38)';
          out.lineWidth = Math.max(1, 1.1 * ui);
          out.stroke();
        }
        out.fillStyle = user.isStudying ? '#ffffff' : '#e2e8f0';
        out.fillText(fullTag, drawLx, ly + Math.round(0.6 * ui));

        const faTime = user.isStudying
          ? (formatElapsedShort(user.elapsed) || formatStudyBadgeTime(user.todayMinutes))
          : user.isPaused
          ? (formatElapsedShort(user.elapsed) || formatStudyBadgeTime(user.todayMinutes))
          : formatStudyBadgeTime(user.todayMinutes);
        const topLabel = user.isStudying
          ? [user.activeLesson, faTime].filter(Boolean).join(' • ')
          : user.isPaused
          ? ['مکث', user.activeLesson, faTime].filter(Boolean).join(' • ')
          : faTime;
        if (topLabel) {
          const bTxt = String(topLabel).trim();
          const isKargarWithTeacher = Boolean(this.farhangian.visible && Math.abs(seat.x - this.farhangian.kargarX) < 1 && Math.abs(seat.y - this.farhangian.kargarY) < 1);
          const by = Math.round((seat.y - (isKargarWithTeacher ? 45 : 31)) * sy);
          out.font = `900 ${Math.round(13.5 * ui)}px Vazirmatn, Tahoma, sans-serif`;
          const bw = Math.max(Math.round(46 * ui), out.measureText(bTxt).width + Math.round(20 * ui));
          const bh = Math.round(22 * ui);
          const drawBx = Math.max(bw / 2 + 6, Math.min(this.canvas.width - bw / 2 - 6, lx));
          out.save();
          out.shadowColor = 'rgba(0,0,0,0.72)';
          out.shadowBlur = Math.round(5 * ui);
          out.fillStyle = user.isStudying ? 'rgba(4,40,28,0.96)' : 'rgba(15,23,42,0.93)';
          out.beginPath(); out.roundRect(drawBx - bw / 2, by - bh / 2, bw, bh, Math.round(8 * ui)); out.fill();
          out.restore();
          out.strokeStyle = user.isStudying ? '#34d399' : '#94a3b8';
          out.lineWidth = Math.max(1.5, 1.8 * ui);
          out.stroke();
          out.fillStyle = user.isStudying ? '#6ee7b7' : '#f1f5f9';
          out.direction = 'rtl';
          out.fillText(bTxt, drawBx, by + Math.round(0.8 * ui));
          out.direction = 'ltr';
        }
      }

      if (this.parkId === 'abadi') {
        const ax = Math.round(this.abadi.x * sx);
        const ay = Math.round(this.abadi.y * sy);
        out.font = `800 ${Math.round(11.5 * ui)}px Vazirmatn, Tahoma, sans-serif`;
        const nw = out.measureText('آقای ابدی').width + Math.round(16 * ui);
        const nh = Math.round(19 * ui);
        const nDrawX = Math.max(nw / 2 + 6, Math.min(this.canvas.width - nw / 2 - 6, ax));
        const nDrawY = ay + Math.round(16 * ui);
        out.save();
        out.shadowColor = 'rgba(0,0,0,0.68)';
        out.shadowBlur = Math.round(4 * ui);
        out.fillStyle = 'rgba(127,29,29,0.96)';
        out.beginPath(); out.roundRect(nDrawX - nw / 2, nDrawY - nh / 2, nw, nh, Math.round(6 * ui)); out.fill();
        out.restore();
        out.strokeStyle = '#fbbf24'; out.lineWidth = Math.max(1.4, 1.6 * ui); out.stroke();
        out.fillStyle = '#fef08a';
        out.fillText('آقای ابدی', nDrawX, nDrawY + Math.round(0.5 * ui));

        if (this.abadi.line) {
          out.font = `800 ${Math.round(13.5 * ui)}px Vazirmatn, Tahoma, sans-serif`;
          const btxt = this.abadi.line;
          const bw = Math.min(this.canvas.width - 28, out.measureText(btxt).width + Math.round(28 * ui));
          const bh = Math.round(32 * ui);
          const bx = Math.max(bw / 2 + 10, Math.min(this.canvas.width - bw / 2 - 10, ax));
          const by = Math.max(Math.round(32 * ui), ay - Math.round(70 * ui));
          out.save();
          out.shadowColor = 'rgba(0,0,0,0.55)';
          out.shadowBlur = Math.round(6 * ui);
          out.fillStyle = 'rgba(254,243,199,0.98)';
          out.beginPath(); out.roundRect(bx - bw / 2, by - bh / 2, bw, bh, Math.round(12 * ui)); out.fill();
          out.restore();
          out.strokeStyle = '#92400e';
          out.lineWidth = Math.max(2, 2.2 * ui);
          out.stroke();
          out.beginPath();
          const tailX = Math.max(bx - bw / 2 + 16, Math.min(bx + bw / 2 - 16, ax));
          out.moveTo(tailX - 7 * ui, by + bh / 2 - 1); out.lineTo(tailX, by + bh / 2 + 8 * ui); out.lineTo(tailX + 7 * ui, by + bh / 2 - 1);
          out.closePath(); out.fill();
          out.fillStyle = '#451a03';
          out.direction = 'rtl';
          out.fillText(btxt, bx, by + Math.round(0.6 * ui));
          out.direction = 'ltr';
        }

        // Ostade Farhangian badge + cozy auto-wrapped RTL comic bubbles anchored right ABOVE him & Kargar!
        if (this.farhangian.visible) {
          const ox = Math.round(this.farhangian.x * sx);
          const oy = Math.round(this.farhangian.y * sy);
          const kx = Math.round(this.farhangian.kargarX * sx);
          const ky = Math.round(this.farhangian.kargarY * sy);
          out.font = `800 ${Math.round(9.8 * ui)}px Vazirmatn, Tahoma, sans-serif`;
          const fnw = out.measureText('استاد فرهنگیان').width + Math.round(14 * ui);
          const fnh = Math.round(17 * ui);
          const fDrawX = Math.max(fnw / 2 + 6, Math.min(this.canvas.width - fnw / 2 - 6, ox));
          const fDrawY = Math.max(Math.round(16 * ui), oy + Math.round(12 * ui));
          const badgeOff = this.farhangian.facing > 0 ? Math.round(13 * ui) : -Math.round(13 * ui);
          const bX = Math.max(fnw / 2 + 6, Math.min(this.canvas.width - fnw / 2 - 6, fDrawX + badgeOff));
          out.save();
          out.shadowColor = 'rgba(0,0,0,0.58)';
          out.shadowBlur = Math.round(4 * ui);
          out.fillStyle = 'rgba(6,78,59,0.96)';
          out.beginPath(); out.roundRect(bX - fnw / 2, fDrawY - fnh / 2, fnw, fnh, Math.round(6 * ui)); out.fill();
          out.restore();
          out.strokeStyle = '#fbbf24'; out.lineWidth = Math.max(1.3, 1.5 * ui); out.stroke();
          out.fillStyle = '#fef08a';
          out.fillText('استاد فرهنگیان', bX, fDrawY + Math.round(0.5 * ui));

          const wrapFaLines = (text, maxW, fontSpec) => {
            out.font = fontSpec;
            const words = String(text || '').trim().split(/\s+/).filter(Boolean);
            const lines = [];
            let cur = '';
            for (const w of words) {
              const cand = cur ? `${cur} ${w}` : w;
              if (cur && out.measureText(cand).width > maxW) {
                lines.push(cur);
                cur = w;
              } else {
                cur = cand;
              }
            }
            if (cur) lines.push(cur);
            return lines;
          };

          const drawComicBubble = ({ text, speaker, anchorX, bottomY, bg, border, fg, pillBg, pillFg }) => {
            let fontPx = Math.round(10.8 * ui);
            let lines = wrapFaLines(text, Math.round(244 * ui), `800 ${fontPx}px Vazirmatn, Tahoma, sans-serif`);
            if (lines.length > 2) {
              fontPx = Math.round(9.9 * ui);
              lines = wrapFaLines(text, Math.round(272 * ui), `800 ${fontPx}px Vazirmatn, Tahoma, sans-serif`);
            }
            if (lines.length > 3) lines = lines.slice(0, 3);
            out.font = `800 ${fontPx}px Vazirmatn, Tahoma, sans-serif`;
            const maxLineW = Math.max(...lines.map((l) => out.measureText(l).width), Math.round(92 * ui));
            out.font = `900 ${Math.round(8.8 * ui)}px Vazirmatn, Tahoma, sans-serif`;
            const pillW = out.measureText(speaker).width + Math.round(16 * ui);
            const pillH = Math.round(16 * ui);
            const lineH = Math.round(fontPx * 1.48);
            const padX = Math.round(15 * ui);
            const padTop = Math.round(13 * ui);
            const padBot = Math.round(9 * ui);
            const bw = Math.min(this.canvas.width - 24, Math.max(maxLineW + padX * 2, pillW + Math.round(20 * ui)));
            const bh = padTop + lines.length * lineH + padBot;
            const bx = Math.max(bw / 2 + 12, Math.min(this.canvas.width - bw / 2 - 12, anchorX));
            // Anchor snugly right above the character's lifted badge — NEVER flying way up in the empty sky!
            const byBottom = Math.max(bh + Math.round(16 * ui), bottomY);
            const byTop = byBottom - bh;

            out.save();
            out.shadowColor = 'rgba(0,0,0,0.52)';
            out.shadowBlur = Math.round(7 * ui);
            out.fillStyle = bg;
            out.beginPath(); out.roundRect(bx - bw / 2, byTop, bw, bh, Math.round(12 * ui)); out.fill();
            out.restore();
            out.strokeStyle = border;
            out.lineWidth = Math.max(1.8, 2 * ui);
            out.stroke();

            // Tail pointing right down at speaker's head/badge
            const tailX = Math.max(bx - bw / 2 + 18, Math.min(bx + bw / 2 - 18, anchorX));
            out.fillStyle = bg;
            out.beginPath();
            out.moveTo(tailX - 6 * ui, byBottom - 1);
            out.lineTo(tailX, byBottom + 7 * ui);
            out.lineTo(tailX + 6 * ui, byBottom - 1);
            out.closePath();
            out.fill();
            out.strokeStyle = border;
            out.lineWidth = Math.max(1.5, 1.8 * ui);
            out.beginPath();
            out.moveTo(tailX - 6 * ui, byBottom);
            out.lineTo(tailX, byBottom + 7 * ui);
            out.lineTo(tailX + 6 * ui, byBottom);
            out.stroke();

            // Crisp speaker + chapter mini-pill on top-right corner (prevents RTL parenthesis glitches!)
            const pillX = bx + bw / 2 - pillW - Math.round(10 * ui);
            const pillY = byTop - Math.round(pillH * 0.56);
            out.fillStyle = pillBg;
            out.beginPath(); out.roundRect(pillX, pillY, pillW, pillH, Math.round(999)); out.fill();
            out.strokeStyle = border;
            out.lineWidth = Math.max(1, 1.2 * ui);
            out.stroke();
            out.fillStyle = pillFg;
            out.font = `900 ${Math.round(8.8 * ui)}px Vazirmatn, Tahoma, sans-serif`;
            out.direction = 'rtl';
            out.fillText(speaker, pillX + pillW / 2, pillY + pillH / 2 + Math.round(0.4 * ui));

            // Wrapped clean RTL lines
            out.fillStyle = fg;
            out.font = `800 ${fontPx}px Vazirmatn, Tahoma, sans-serif`;
            out.direction = 'rtl';
            lines.forEach((ln, idx) => {
              const ly = byTop + padTop + idx * lineH + lineH * 0.42;
              out.fillText(ln, bx, ly);
            });
            out.direction = 'ltr';
          };

          // Bottom anchor right above Kargar's lifted lesson badge (`seat.y - 45`) with cozy 12px gap!
          const liftedBadgeTop = Math.round((this.farhangian.kargarY - 45) * sy) - Math.round(11 * ui);
          const cozyBottomY = liftedBadgeTop - Math.round(10 * ui);
          if (this.farhangian.fLine) {
            drawComicBubble({
              text: this.farhangian.fLine,
              speaker: `استاد فرهنگیان • ${this.farhangian.ch}`,
              anchorX: ox,
              bottomY: cozyBottomY,
              bg: 'rgba(255,253,245,0.98)',
              border: '#0f766e',
              fg: '#064e3b',
              pillBg: '#065f46',
              pillFg: '#fef08a',
            });
          } else if (this.farhangian.kLine) {
            drawComicBubble({
              text: this.farhangian.kLine,
              speaker: 'محمد هادی کارگر',
              anchorX: kx,
              bottomY: cozyBottomY,
              bg: 'rgba(240,249,255,0.98)',
              border: '#0284c7',
              fg: '#0c4a6e',
              pillBg: '#0369a1',
              pillFg: '#e0f2fe',
            });
          }
        }

        // Mobin Piri corner NPC badge + motivational comic bubble cycling his 4 quotes!
        const mx = Math.round(18 * sx);
        const my = Math.round(134 * sy);
        out.font = `800 ${Math.round(10.5 * ui)}px Vazirmatn, Tahoma, sans-serif`;
        const mnw = out.measureText('مبین پیری').width + Math.round(14 * ui);
        const mnh = Math.round(18 * ui);
        const mDrawX = Math.max(mnw / 2 + 6, Math.min(this.canvas.width - mnw / 2 - 6, mx));
        const mDrawY = my + Math.round(15 * ui);
        out.save();
        out.shadowColor = 'rgba(0,0,0,0.55)';
        out.shadowBlur = Math.round(4 * ui);
        out.fillStyle = 'rgba(4,47,46,0.95)';
        out.beginPath(); out.roundRect(mDrawX - mnw / 2, mDrawY - mnh / 2, mnw, mnh, Math.round(6 * ui)); out.fill();
        out.restore();
        out.strokeStyle = '#2dd4bf'; out.lineWidth = Math.max(1.3, 1.5 * ui); out.stroke();
        out.fillStyle = '#99f6e4';
        out.fillText('مبین پیری', mDrawX, mDrawY + Math.round(0.5 * ui));

        const mobinPhase = f % 48;
        if (mobinPhase < 34) {
          const mbtxt = MOBIN_LINES[Math.floor(f / 48) % MOBIN_LINES.length];
          out.font = `800 ${Math.round(11.5 * ui)}px Vazirmatn, Tahoma, sans-serif`;
          const mbw = Math.min(this.canvas.width - 28, out.measureText(mbtxt).width + Math.round(22 * ui));
          const mbh = Math.round(27 * ui);
          const mbx = Math.max(mbw / 2 + 8, Math.min(this.canvas.width - mbw / 2 - 8, mx + Math.round(24 * ui)));
          const mby = Math.max(Math.round(28 * ui), my - Math.round(68 * ui));
          out.save();
          out.shadowColor = 'rgba(0,0,0,0.5)';
          out.shadowBlur = Math.round(5 * ui);
          out.fillStyle = 'rgba(4,47,46,0.96)';
          out.beginPath(); out.roundRect(mbx - mbw / 2, mby - mbh / 2, mbw, mbh, Math.round(10 * ui)); out.fill();
          out.restore();
          out.strokeStyle = '#2dd4bf';
          out.lineWidth = Math.max(1.5, 1.7 * ui);
          out.stroke();
          out.beginPath();
          const mTailX = Math.max(mbx - mbw / 2 + 12, Math.min(mbx + mbw / 2 - 12, mx));
          out.moveTo(mTailX - 6 * ui, mby + mbh / 2 - 1); out.lineTo(mTailX, mby + mbh / 2 + 7 * ui); out.lineTo(mTailX + 6 * ui, mby + mbh / 2 - 1);
          out.closePath(); out.fill();
          out.fillStyle = '#ccfbf1';
          out.direction = 'rtl';
          out.fillText(mbtxt, mbx, mby + Math.round(0.5 * ui));
          out.direction = 'ltr';
        }
      }
    }
  }

  const formatStudyBadgeTime = (mins) => {
    const n = Math.max(0, Math.round(Number(mins) || 0));
    if (!n) return '';
    const fa = (x) => String(x).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
    const h = Math.floor(n / 60), r = n % 60;
    if (h > 0 && r > 0) return `${fa(h)}س ${fa(r)}د`;
    if (h > 0) return `${fa(h)}س`;
    return `${fa(r)}د`;
  };

  const formatElapsedShort = (raw) => {
    const s = String(raw || '').trim();
    if (!s || s === '00:00:00') return '';
    const fa = (x) => String(x).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
    return `\u2066${fa(s.replace(/^00:/, ''))}\u2069`;
  };

  window.PixelPark = {
    PixelPark, renderAvatarPreview, renderPetPreview, defaultAvatarFor, clampAvatar, serializeAvatar, parseAvatar,
    SKINS, SKIN_LABELS, HAIR_STYLES, HAIR_COLORS, HAIR_COLOR_LABELS,
    OUTFITS, OUTFIT_LABELS, OUTFIT_STYLES, EYE_STYLES, ACCESSORIES, PETS, PETS_LOCKED,
  };
})();
