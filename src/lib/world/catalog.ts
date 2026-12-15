// The curated library behind Our Little World. It is always available: when the planning
// companion is not configured, busy, or over today's allowance, these are what the app offers.
// Every entry is bilingual; selection by date is deterministic so both friends see the same thing.

export type Mood = "cozy" | "adventurous" | "creative" | "relaxing" | "spontaneous" | "nostalgic";
export type Budget = "free" | "affordable" | "flexible";
export type Place = "home" | "out";
export type Mode = "in_person" | "virtual";
export type Setting = "indoor" | "outdoor";
export type Cover = "stars" | "moon" | "picnic" | "cafe" | "film" | "books" | "art" | "music" | "city" | "sea" | "desert" | "kitchen" | "game" | "letter" | "road" | "camera";

export const MOODS: Mood[] = ["cozy", "adventurous", "creative", "relaxing", "spontaneous", "nostalgic"];
export const BUDGETS: Budget[] = ["free", "affordable", "flexible"];
export const COVERS: Cover[] = ["stars", "moon", "picnic", "cafe", "film", "books", "art", "music", "city", "sea", "desert", "kitchen", "game", "letter", "road", "camera"];

export interface L { en: string; ar: string }
export interface LList { en: string[]; ar: string[] }

export interface PlanIdea {
  key: string;
  title: L;
  description: L;
  steps: LList;
  prepare: LList;
  location?: L;
  mood: Mood;
  budget: Budget;
  place: Place;
  mode: Mode;
  setting: Setting;
  minutes: number;
  cover: Cover;
}

const p = (x: PlanIdea) => x;

export const ADVENTURES: PlanIdea[] = [
  p({ key: "star-picnic", cover: "stars", mood: "cozy", budget: "free", place: "out", mode: "in_person", setting: "outdoor", minutes: 150,
    title: { en: "A picnic under the stars", ar: "نزهة تحت النجوم" },
    description: { en: "Drive a little past the city lights, spread a blanket and find the constellations together.", ar: "ابتعدا قليلًا عن أضواء المدينة، افرشا بطانية وابحثا عن الأبراج معًا." },
    steps: { en: ["Pick a dark spot outside the city", "Pack warm drinks and snacks", "Lie back and name the stars you find", "Make one wish each"], ar: ["اختارا مكانًا مظلمًا خارج المدينة", "جهّزا مشروبات دافئة ووجبات خفيفة", "استلقيا وسمّيا النجوم التي تجدانها", "أمنية واحدة لكل منكما"] },
    prepare: { en: ["Blanket", "Thermos", "A star-map app", "Jacket"], ar: ["بطانية", "ترمس", "تطبيق خريطة النجوم", "جاكيت"] },
    location: { en: "The desert edge past Al Thumamah", ar: "أطراف البر بعد الثمامة" } }),
  p({ key: "slow-breakfast", cover: "cafe", mood: "relaxing", budget: "affordable", place: "out", mode: "in_person", setting: "indoor", minutes: 120,
    title: { en: "The slowest breakfast", ar: "أبطأ فطور" },
    description: { en: "No phones on the table, a café you've never tried, and nowhere to be until noon.", ar: "بلا جوالات على الطاولة، مقهى لم تجرباه، ولا شيء ينتظركما قبل الظهر." },
    steps: { en: ["Choose a new café the night before", "Order something you'd never usually pick", "Phones face-down until the bill"], ar: ["اختارا مقهى جديدًا من الليلة السابقة", "اطلبا شيئًا لا تختارانه عادة", "الجوالات مقلوبة حتى الحساب"] },
    prepare: { en: ["Book a table if it's the weekend"], ar: ["احجزا طاولة إن كان نهاية أسبوع"] } }),
  p({ key: "film-double", cover: "film", mood: "cozy", budget: "free", place: "home", mode: "virtual", setting: "indoor", minutes: 210,
    title: { en: "Long-distance double feature", ar: "فيلمان عن بُعد" },
    description: { en: "Press play at the same second, keep a call open, and rate everything out of ten.", ar: "اضغطا تشغيل في الثانية نفسها، أبقيا المكالمة مفتوحة، وقيّما كل شيء من عشرة." },
    steps: { en: ["Each picks one film the other hasn't seen", "Count down and press play together", "Intermission: snack report", "Final scores and a winner"], ar: ["كلٌّ منكما يختار فيلمًا لم يشاهده الآخر", "عدّ تنازلي وتشغيل معًا", "استراحة: تقرير الوجبات الخفيفة", "النتيجة النهائية والفائز"] },
    prepare: { en: ["Popcorn", "Headphones", "A blanket fort (optional, encouraged)"], ar: ["فشار", "سماعات", "خيمة بطانيات (اختيارية ومحبّذة)"] } }),
  p({ key: "museum-hunt", cover: "art", mood: "creative", budget: "affordable", place: "out", mode: "in_person", setting: "indoor", minutes: 150,
    title: { en: "A museum scavenger hunt", ar: "مطاردة كنوز في المتحف" },
    description: { en: "Give each other five secret things to find, then compare what you discovered.", ar: "أعطيا بعضكما خمسة أشياء سرية للبحث عنها، ثم قارنا ما وجدتماه." },
    steps: { en: ["Write 5 clues for each other", "Split up for 45 minutes", "Meet at the café and reveal finds", "Pick a favourite piece each"], ar: ["اكتبا ٥ تلميحات لبعضكما", "افترقا ٤٥ دقيقة", "التقيا في المقهى واكشفا ما وجدتما", "قطعة مفضلة لكل منكما"] },
    prepare: { en: ["Tickets", "A small notebook"], ar: ["تذاكر", "دفتر صغير"] },
    location: { en: "The National Museum", ar: "المتحف الوطني" } }),
  p({ key: "memory-lane", cover: "camera", mood: "nostalgic", budget: "free", place: "home", mode: "virtual", setting: "indoor", minutes: 90,
    title: { en: "Memory lane on a call", ar: "طريق الذكريات في مكالمة" },
    description: { en: "Each brings five old photos. Tell the story behind them — the real one.", ar: "كلٌّ منكما يحضر خمس صور قديمة. احكيا القصة خلفها — الحقيقية." },
    steps: { en: ["Pick five photos from different years", "Take turns: guess the year, then the story", "Choose one to recreate someday"], ar: ["اختارا خمس صور من سنوات مختلفة", "بالدور: خمّن السنة ثم القصة", "اختارا صورة لنعيد تصويرها يومًا ما"] },
    prepare: { en: ["Your photo album or camera roll"], ar: ["ألبوم صورك أو معرض الجوال"] } }),
  p({ key: "sunset-walk", cover: "desert", mood: "relaxing", budget: "free", place: "out", mode: "in_person", setting: "outdoor", minutes: 90,
    title: { en: "Golden-hour walk", ar: "مشية الساعة الذهبية" },
    description: { en: "Catch the sunset somewhere high, walk until the first star appears.", ar: "التقطا الغروب من مكان مرتفع، وامشيا حتى تظهر أول نجمة." },
    steps: { en: ["Check today's sunset time", "Meet 30 minutes before", "One photo each of the other, candid only", "Tea after"], ar: ["تحققا من وقت الغروب اليوم", "التقيا قبله بنصف ساعة", "صورة عفوية لكلٍّ منكما للآخر", "شاي بعدها"] },
    prepare: { en: ["Comfortable shoes", "Water"], ar: ["حذاء مريح", "ماء"] },
    location: { en: "Edge of the World viewpoint", ar: "إطلالة حافة العالم" } }),
  p({ key: "cook-swap", cover: "kitchen", mood: "creative", budget: "affordable", place: "home", mode: "virtual", setting: "indoor", minutes: 120,
    title: { en: "Same recipe, two kitchens", ar: "وصفة واحدة في مطبخين" },
    description: { en: "Cook the same dish at the same time on a video call. Compare results honestly.", ar: "اطبخا الطبق نفسه في الوقت نفسه بمكالمة فيديو. قارنا النتائج بصدق." },
    steps: { en: ["Choose a recipe together", "Shop for ingredients", "Cook side by side on video", "Taste test and toast"], ar: ["اختارا وصفة معًا", "اشتريا المكونات", "اطبخا جنبًا إلى جنب بالفيديو", "تذوّق ونخب"] },
    prepare: { en: ["Ingredients list", "Phone stand"], ar: ["قائمة المكونات", "حامل جوال"] } }),
  p({ key: "bookshop-date", cover: "books", mood: "cozy", budget: "affordable", place: "out", mode: "in_person", setting: "indoor", minutes: 120,
    title: { en: "Pick a book for each other", ar: "اختر كتابًا للآخر" },
    description: { en: "Twenty minutes, one bookshop, one book you think the other needs right now.", ar: "عشرون دقيقة، مكتبة واحدة، وكتاب تعتقد أن الآخر يحتاجه الآن." },
    steps: { en: ["Set a 20-minute timer", "Choose secretly", "Swap over coffee and explain why", "Write a note inside the cover"], ar: ["مؤقت عشرين دقيقة", "اختارا سرًا", "تبادلا مع القهوة واشرحا السبب", "اكتبا إهداءً داخل الغلاف"] },
    prepare: { en: ["A pen for the inscription"], ar: ["قلم للإهداء"] } }),
  p({ key: "road-trip", cover: "road", mood: "adventurous", budget: "flexible", place: "out", mode: "in_person", setting: "outdoor", minutes: 600,
    title: { en: "A tiny road trip", ar: "رحلة برية صغيرة" },
    description: { en: "One full day, one town you've never visited, a playlist you made for each other.", ar: "يوم كامل، بلدة لم تزوراها، وقائمة أغانٍ صنعها كلٌّ منكما للآخر." },
    steps: { en: ["Pick a town within three hours", "Each makes a 1-hour playlist", "Find the oldest café there", "Buy one silly souvenir"], ar: ["اختارا بلدة على بعد ثلاث ساعات", "قائمة أغانٍ ساعة من كل منكما", "ابحثا عن أقدم مقهى هناك", "اشتريا تذكارًا سخيفًا"] },
    prepare: { en: ["Fuel", "Snacks", "Offline maps", "Sunglasses"], ar: ["وقود", "وجبات خفيفة", "خرائط بلا إنترنت", "نظارات شمسية"] },
    location: { en: "AlUla, Ushaiger or Shaqra", ar: "العُلا أو أشيقر أو شقراء" } }),
  p({ key: "karaoke-night", cover: "music", mood: "spontaneous", budget: "free", place: "home", mode: "virtual", setting: "indoor", minutes: 60,
    title: { en: "Terrible karaoke night", ar: "ليلة كاريوكي سيئة" },
    description: { en: "The worse, the better. Dedications required.", ar: "كلما كان أسوأ كان أجمل. الإهداءات إلزامية." },
    steps: { en: ["Each picks three songs", "Dedicate each one", "Rate the drama, not the voice"], ar: ["ثلاث أغانٍ لكلٍّ منكما", "إهداء لكل أغنية", "قيّما الدراما لا الصوت"] },
    prepare: { en: ["Lyrics on screen", "A hairbrush microphone"], ar: ["الكلمات على الشاشة", "فرشاة شعر كميكروفون"] } }),
  p({ key: "pottery", cover: "art", mood: "creative", budget: "flexible", place: "out", mode: "in_person", setting: "indoor", minutes: 150,
    title: { en: "Make something with your hands", ar: "اصنعا شيئًا بأيديكما" },
    description: { en: "A pottery or painting class — then keep each other's creation.", ar: "ورشة فخار أو رسم — ثم يحتفظ كلٌّ منكما بما صنعه الآخر." },
    steps: { en: ["Book a beginner workshop", "Make something for the other", "Swap at the end"], ar: ["احجزا ورشة للمبتدئين", "اصنع شيئًا للآخر", "تبادلا في النهاية"] },
    prepare: { en: ["Clothes you don't mind ruining"], ar: ["ملابس لا يهم اتساخها"] } }),
  p({ key: "sea-day", cover: "sea", mood: "adventurous", budget: "flexible", place: "out", mode: "in_person", setting: "outdoor", minutes: 480,
    title: { en: "A day by the sea", ar: "يوم على البحر" },
    description: { en: "Snorkel, swim, or just sit with your feet in the water and talk until sunset.", ar: "غوص أو سباحة، أو مجرد جلوس والأقدام في الماء والحديث حتى الغروب." },
    steps: { en: ["Pick a beach", "Pack lunch", "One new thing: snorkel, kayak or paddleboard", "Sunset tea"], ar: ["اختارا شاطئًا", "جهّزا الغداء", "شيء جديد: غطس أو كاياك أو تجديف", "شاي الغروب"] },
    prepare: { en: ["Sunscreen", "Towels", "Swimwear", "Water shoes"], ar: ["واقي شمس", "مناشف", "ملابس سباحة", "أحذية ماء"] },
    location: { en: "Jeddah or Al Khobar corniche", ar: "كورنيش جدة أو الخبر" } }),
  p({ key: "letter-evening", cover: "letter", mood: "nostalgic", budget: "free", place: "home", mode: "virtual", setting: "indoor", minutes: 60,
    title: { en: "Write to our future selves", ar: "نكتب لنفسينا في المستقبل" },
    description: { en: "Candles, a call, and a letter each — sealed in Between Us until next year.", ar: "شموع، مكالمة، ورسالة من كل منكما — مختومة في «بيننا» حتى العام القادم." },
    steps: { en: ["Light a candle", "Write for 20 minutes in silence", "Seal it with an unlock date", "Say one thing you're proud of"], ar: ["أشعلا شمعة", "اكتبا ٢٠ دقيقة بصمت", "اختماها بموعد فتح", "قولا شيئًا تفخران به"] },
    prepare: { en: ["Candle", "Tea", "Quiet"], ar: ["شمعة", "شاي", "هدوء"] } }),
  p({ key: "game-night", cover: "game", mood: "spontaneous", budget: "free", place: "home", mode: "virtual", setting: "indoor", minutes: 90,
    title: { en: "Online game night", ar: "ليلة ألعاب أونلاين" },
    description: { en: "A browser game, a call, and a very serious trophy for the winner.", ar: "لعبة على المتصفح، مكالمة، وكأس جادة جدًا للفائز." },
    steps: { en: ["Pick three quick games", "Best of three wins", "Loser plans the next adventure"], ar: ["اختارا ثلاث ألعاب سريعة", "الأفضل من ثلاث", "الخاسر يخطط للمغامرة القادمة"] },
    prepare: { en: ["Laptop", "Snacks"], ar: ["لابتوب", "وجبات خفيفة"] } }),
  p({ key: "city-wander", cover: "city", mood: "spontaneous", budget: "affordable", place: "out", mode: "in_person", setting: "outdoor", minutes: 180,
    title: { en: "Let a coin decide", ar: "دع العملة تقرر" },
    description: { en: "Every corner, flip a coin: heads left, tails right. Stop wherever looks interesting.", ar: "عند كل زاوية، ارمي عملة: صورة يسار، كتابة يمين. توقفا حيث يبدو مثيرًا." },
    steps: { en: ["Start somewhere walkable", "Flip at every corner", "Try the first food stall you see", "Photo at the final stop"], ar: ["ابدآ من مكان صالح للمشي", "ارميا العملة عند كل زاوية", "جرّبا أول كشك طعام تريانه", "صورة عند المحطة الأخيرة"] },
    prepare: { en: ["A coin", "Comfortable shoes"], ar: ["عملة معدنية", "حذاء مريح"] },
    location: { en: "Al Balad, Jeddah or Diriyah", ar: "البلد في جدة أو الدرعية" } }),
  p({ key: "moon-tea", cover: "moon", mood: "relaxing", budget: "free", place: "home", mode: "virtual", setting: "outdoor", minutes: 45,
    title: { en: "Tea with the moon", ar: "شاي مع القمر" },
    description: { en: "Both step outside with tea at the same time and describe what the moon looks like from where you are.", ar: "اخرجا بالشاي في الوقت نفسه وصفا شكل القمر من حيث أنتما." },
    steps: { en: ["Make your favourite tea", "Find the moon", "Talk about the week, slowly"], ar: ["اصنعا شايكما المفضل", "ابحثا عن القمر", "تحدثا عن الأسبوع، ببطء"] },
    prepare: { en: ["Tea", "A balcony or rooftop"], ar: ["شاي", "شرفة أو سطح"] } }),
  p({ key: "picnic-park", cover: "picnic", mood: "cozy", budget: "affordable", place: "out", mode: "in_person", setting: "outdoor", minutes: 150,
    title: { en: "Pastry picnic in the park", ar: "نزهة معجنات في الحديقة" },
    description: { en: "Each brings one thing from a bakery the other has never tried.", ar: "كلٌّ منكما يحضر شيئًا من مخبز لم يجربه الآخر." },
    steps: { en: ["Pick a park with shade", "Bring a surprise pastry each", "Play a card game", "Plan the next one"], ar: ["اختارا حديقة فيها ظل", "معجنات مفاجئة من كل منكما", "لعبة ورق", "خططا للمرة القادمة"] },
    prepare: { en: ["Blanket", "Cards", "Cold drinks"], ar: ["بطانية", "ورق لعب", "مشروبات باردة"] },
    location: { en: "King Abdullah Park or Salam Park", ar: "حديقة الملك عبدالله أو حديقة السلام" } }),
  p({ key: "photo-walk", cover: "camera", mood: "creative", budget: "free", place: "out", mode: "virtual", setting: "outdoor", minutes: 60,
    title: { en: "A photo walk, apart", ar: "جولة تصوير، كلٌّ في مكانه" },
    description: { en: "Same list of five themes, different cities or streets. Share your best one each.", ar: "قائمة واحدة من خمسة مواضيع، في شوارع مختلفة. شاركا أفضل صورة لكل منكما." },
    steps: { en: ["Agree on five themes: blue, round, old, tiny, kind", "Walk for 40 minutes", "Swap photos and guess where"], ar: ["اتفقا على خمسة مواضيع: أزرق، دائري، قديم، صغير، لطيف", "امشيا ٤٠ دقيقة", "تبادلا الصور وخمّنا المكان"] },
    prepare: { en: ["Charged phone"], ar: ["جوال مشحون"] } }),
];

export const QUESTIONS: (L & { key: string })[] = [
  { key: "q_childhood", en: "What's a small thing from your childhood you still think about?", ar: "ما الشيء الصغير من طفولتك الذي ما زلت تفكر فيه؟" },
  { key: "q_proud", en: "What's something you did this month that you're quietly proud of?", ar: "ما الشيء الذي فعلته هذا الشهر وتفخر به بصمت؟" },
  { key: "q_comfort", en: "What's your comfort meal when the day goes wrong?", ar: "ما وجبتك المريحة حين يسوء اليوم؟" },
  { key: "q_song", en: "Which song would be the soundtrack of this week?", ar: "أي أغنية تكون موسيقى هذا الأسبوع؟" },
  { key: "q_dream_trip", en: "If we could leave tomorrow, where would we go?", ar: "لو استطعنا السفر غدًا، إلى أين نذهب؟" },
  { key: "q_first", en: "What do you remember about the first time we really talked?", ar: "ماذا تتذكر عن أول مرة تحدثنا فيها حقًا؟" },
  { key: "q_learn", en: "What would you learn if time and money didn't matter?", ar: "ماذا تتعلم لو لم يكن الوقت والمال مهمين؟" },
  { key: "q_small_joy", en: "What was the best small moment of your day?", ar: "ما أجمل لحظة صغيرة في يومك؟" },
  { key: "q_advice", en: "What advice would you give yourself from five years ago?", ar: "ما النصيحة التي تقدمها لنفسك قبل خمس سنوات؟" },
  { key: "q_laugh", en: "What's the last thing that made you laugh out loud?", ar: "ما آخر شيء أضحكك بصوت عالٍ؟" },
  { key: "q_place", en: "Describe a place where you feel completely calm.", ar: "صف مكانًا تشعر فيه بهدوء تام." },
  { key: "q_tradition", en: "What tradition should the two of us start?", ar: "ما العادة التي يجب أن نبدأها نحن الاثنين؟" },
  { key: "q_superpower", en: "Which tiny superpower would make your weekdays easier?", ar: "ما القوة الخارقة الصغيرة التي تسهّل أيام أسبوعك؟" },
  { key: "q_grateful", en: "What's one thing you're grateful for that you rarely say?", ar: "ما الشيء الذي تمتن له ونادرًا ما تقوله؟" },
  { key: "q_book", en: "Which book, film or series changed how you see something?", ar: "أي كتاب أو فيلم أو مسلسل غيّر نظرتك لشيء ما؟" },
  { key: "q_future_us", en: "Where do you picture us in ten years, on a random Tuesday?", ar: "أين تتخيلنا بعد عشر سنوات، في يوم ثلاثاء عادي؟" },
  { key: "q_scent", en: "Which smell instantly takes you somewhere else?", ar: "أي رائحة تأخذك فورًا إلى مكان آخر؟" },
  { key: "q_brave", en: "When did you last feel brave?", ar: "متى شعرت بالشجاعة آخر مرة؟" },
  { key: "q_rest", en: "What does a perfect lazy day look like for you?", ar: "كيف يبدو يوم الكسل المثالي بالنسبة لك؟" },
  { key: "q_us_song", en: "Which song reminds you of us?", ar: "أي أغنية تذكّرك بنا؟" },
  { key: "q_hobby", en: "Which hobby would you pick up again if you had an extra hour a day?", ar: "أي هواية تعود إليها لو كان لديك ساعة إضافية يوميًا؟" },
];

export const DAILY_CHALLENGES: (L & { key: string })[] = [
  { key: "c_voice_morning", en: "Send a 20-second voice note describing your morning.", ar: "أرسل رسالة صوتية ٢٠ ثانية تصفين فيها صباحك." },
  { key: "c_photo_sky", en: "Take a photo of the sky right now and share it.", ar: "صوّر السماء الآن وشاركها." },
  { key: "c_compliment", en: "Tell your friend one specific thing you admire about them.", ar: "أخبر صديقك بشيء محدد يعجبك فيه." },
  { key: "c_hum", en: "Hum a song by voice — they guess it.", ar: "دندن أغنية بصوتك — والآخر يخمّنها." },
  { key: "c_three_words", en: "Describe your day in exactly three words.", ar: "صف يومك بثلاث كلمات بالضبط." },
  { key: "c_desk", en: "Show what's on your desk or table right now.", ar: "أرِه ما على مكتبك أو طاولتك الآن." },
  { key: "c_memory", en: "Share a memory of the two of you they might have forgotten.", ar: "شارك ذكرى لكما ربما نسيها." },
  { key: "c_recommend", en: "Recommend one thing: a song, a snack, a show.", ar: "رشّح شيئًا واحدًا: أغنية، وجبة، أو مسلسل." },
  { key: "c_tiny_win", en: "Share one tiny win from today, however small.", ar: "شارك انتصارًا صغيرًا من اليوم مهما كان بسيطًا." },
  { key: "c_accent", en: "Record a voice note in your best dramatic narrator voice.", ar: "سجّل رسالة بصوت راوٍ درامي." },
  { key: "c_window", en: "What can you see from the nearest window? Describe it.", ar: "ماذا ترى من أقرب نافذة؟ صفه." },
  { key: "c_plan", en: "Suggest one thing we could do together this month.", ar: "اقترح شيئًا يمكننا فعله معًا هذا الشهر." },
  { key: "c_water", en: "Drink a glass of water and tell them you did. Cheers.", ar: "اشرب كوب ماء وأخبره. في صحتك." },
  { key: "c_old_photo", en: "Find a photo from exactly a year ago and share the story.", ar: "ابحث عن صورة من قبل سنة بالضبط وشارك قصتها." },
];

export const WEEKLY_CHALLENGES: (L & { key: string })[] = [
  { key: "w_voice_diary", en: "Keep a voice diary: one short note to them each day this week.", ar: "يوميات صوتية: رسالة قصيرة له كل يوم هذا الأسبوع." },
  { key: "w_new_place", en: "Try somewhere new this week and tell them about it.", ar: "جرّب مكانًا جديدًا هذا الأسبوع وأخبره عنه." },
  { key: "w_playlist", en: "Make them a 10-song playlist with a reason for each song.", ar: "اصنع له قائمة من ١٠ أغانٍ مع سبب لكل أغنية." },
  { key: "w_letter", en: "Write a letter to your future selves and seal it.", ar: "اكتب رسالة لنفسيكما في المستقبل واختمها." },
  { key: "w_plan", en: "Plan one adventure together and pick a date.", ar: "خططا لمغامرة واحدة واختارا موعدًا." },
  { key: "w_learn", en: "Learn one new thing and teach it to them by voice.", ar: "تعلّم شيئًا جديدًا وعلّمه إياه بصوتك." },
  { key: "w_thanks", en: "Thank three people this week and tell them who.", ar: "اشكر ثلاثة أشخاص هذا الأسبوع وأخبره من هم." },
];

export type SurpriseKind = "mini_challenge" | "deep_prompt" | "creative" | "virtual_date" | "spontaneous" | "nostalgic";
export const SURPRISES: (L & { key: string; kind: SurpriseKind })[] = [
  { key: "s_mini_1", kind: "mini_challenge", en: "In the next hour, send them a photo of something purple.", ar: "خلال الساعة القادمة، أرسل له صورة لشيء بنفسجي." },
  { key: "s_mini_2", kind: "mini_challenge", en: "Record a 15-second voice note using only questions.", ar: "سجّل رسالة صوتية ١٥ ثانية من أسئلة فقط." },
  { key: "s_mini_3", kind: "mini_challenge", en: "Text them the first emoji you see on your keyboard and explain it.", ar: "أرسل أول إيموجي تراه في لوحة المفاتيح واشرحه." },
  { key: "s_mini_4", kind: "mini_challenge", en: "Describe your outfit today like a fashion critic.", ar: "صف ملابسك اليوم كناقد أزياء." },
  { key: "s_deep_1", kind: "deep_prompt", en: "What's something you've never told anyone but would tell me?", ar: "ما الشيء الذي لم تخبر به أحدًا لكنك ستخبرني؟" },
  { key: "s_deep_2", kind: "deep_prompt", en: "When do you feel most like yourself?", ar: "متى تشعر أنك أنت تمامًا؟" },
  { key: "s_deep_3", kind: "deep_prompt", en: "What do you need more of this season?", ar: "ما الذي تحتاج المزيد منه في هذه المرحلة؟" },
  { key: "s_deep_4", kind: "deep_prompt", en: "What's a fear you've outgrown?", ar: "ما الخوف الذي تجاوزته؟" },
  { key: "s_creative_1", kind: "creative", en: "Draw their portrait in 60 seconds with your eyes closed. Send it.", ar: "ارسم وجهه في ٦٠ ثانية بعيون مغمضة. أرسله." },
  { key: "s_creative_2", kind: "creative", en: "Write a four-line poem about your week.", ar: "اكتب قصيدة من أربعة أسطر عن أسبوعك." },
  { key: "s_creative_3", kind: "creative", en: "Invent a secret handshake and describe it in a voice note.", ar: "اخترع مصافحة سرية وصفها برسالة صوتية." },
  { key: "s_creative_4", kind: "creative", en: "Make a tiny still life from whatever is near you and photograph it.", ar: "اصنع تكوينًا صغيرًا مما حولك وصوّره." },
  { key: "s_virtual_1", kind: "virtual_date", en: "Tonight: a 30-minute call where you both cook the same snack.", ar: "الليلة: مكالمة ٣٠ دقيقة تطبخان فيها الوجبة الخفيفة نفسها." },
  { key: "s_virtual_2", kind: "virtual_date", en: "Watch the same short film at the same time and voice-note reactions.", ar: "شاهدا الفيلم القصير نفسه معًا وتبادلا ردود الفعل صوتيًا." },
  { key: "s_virtual_3", kind: "virtual_date", en: "Window-shop online for each other with an imaginary budget of 500.", ar: "تسوّقا أونلاين لبعضكما بميزانية خيالية ٥٠٠." },
  { key: "s_virtual_4", kind: "virtual_date", en: "Read each other one page from the book you're reading.", ar: "اقرآ لبعضكما صفحة من الكتاب الذي تقرآنه." },
  { key: "s_spont_1", kind: "spontaneous", en: "Ask if they're free for a 10-minute walk call right now.", ar: "اسأله إن كان متفرغًا لمكالمة مشي عشر دقائق الآن." },
  { key: "s_spont_2", kind: "spontaneous", en: "Order their favourite drink to their door (or promise one).", ar: "اطلب مشروبه المفضل إلى بابه (أو عِده بواحد)." },
  { key: "s_spont_3", kind: "spontaneous", en: "Pick a date this month and put a mystery plan in the calendar.", ar: "اختر يومًا هذا الشهر وضع خطة غامضة في التقويم." },
  { key: "s_spont_4", kind: "spontaneous", en: "Send them a song you've never shared with anyone.", ar: "أرسل له أغنية لم تشاركها مع أحد." },
  { key: "s_nost_1", kind: "nostalgic", en: "What were we obsessed with the year we met?", ar: "بماذا كنا مهووسين في السنة التي تعارفنا فيها؟" },
  { key: "s_nost_2", kind: "nostalgic", en: "Find the oldest photo of the two of you and retell that day.", ar: "ابحث عن أقدم صورة لكما وأعد حكاية ذلك اليوم." },
  { key: "s_nost_3", kind: "nostalgic", en: "Which childhood snack would you bring back from extinction?", ar: "أي وجبة خفيفة من الطفولة تعيدها للحياة؟" },
  { key: "s_nost_4", kind: "nostalgic", en: "What's a phrase only the two of you understand?", ar: "ما العبارة التي لا يفهمها غيرنا؟" },
];

/** Stable index for a date string (YYYY-MM-DD), so both friends get the same item that day. */
export function dayIndex(day: string, salt = 0): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 16777619);
  return Math.abs(h);
}

export function pick<T>(list: T[], day: string, salt = 0): T {
  return list[dayIndex(day, salt) % list.length];
}

export function questionFor(day: string) { return pick(QUESTIONS, day, 1); }
export function dailyChallengeFor(day: string) { return pick(DAILY_CHALLENGES, day, 2); }
export function weeklyChallengeFor(weekStart: string) { return pick(WEEKLY_CHALLENGES, weekStart, 3); }

export function findPrompt(key: string | null | undefined): L | null {
  if (!key) return null;
  return [...QUESTIONS, ...DAILY_CHALLENGES, ...WEEKLY_CHALLENGES, ...SURPRISES].find((x) => x.key === key) ?? null;
}

export interface Filters { mood?: Mood; budget?: Budget; place?: Place; mode?: Mode; setting?: Setting; maxMinutes?: number }

export function matches(a: Pick<PlanIdea, "mood" | "budget" | "place" | "mode" | "setting" | "minutes">, f: Filters) {
  if (f.mood && a.mood !== f.mood) return false;
  if (f.budget) {
    const order: Budget[] = ["free", "affordable", "flexible"];
    if (order.indexOf(a.budget) > order.indexOf(f.budget)) return false;
  }
  if (f.place && a.place !== f.place) return false;
  if (f.mode && a.mode !== f.mode) return false;
  if (f.setting && a.setting !== f.setting) return false;
  if (f.maxMinutes && a.minutes > f.maxMinutes) return false;
  return true;
}
