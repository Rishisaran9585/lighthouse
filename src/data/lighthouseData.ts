export type CategoryName =
  | 'Inspirational'
  | 'Wisdom'
  | 'Healing'
  | 'Society'
  | 'Faith'
  | 'Poetic Psalms'
  | 'Questions';

export type AppRoute =
  | 'home'
  | 'about'
  | 'articles'
  | 'article'
  | 'category'
  | 'bible-study'
  | 'daily-verse'
  | 'prayers'
  | 'videos'
  | 'gallery'
  | 'communities'
  | 'contact'
  | 'privacy'
  | 'accessibility'
  | 'admin';

export interface ArticleRecord {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: CategoryName;
  author: string;
  publishedDate: string;
  readTime: string;
  imageUrl: string;
  scriptureRefs: string[];
  subheadings: string[];
  isOriginal: boolean;
  featured: boolean;
  status: 'published' | 'draft' | 'scheduled';
  views: number;
  updatedAt: string;
}

export interface CategoryRecord {
  id: string;
  name: CategoryName;
  slug: string;
  description: string;
  imageUrl: string;
  order: number;
  featured: boolean;
}

export interface DailyVerseRecord {
  id: string;
  reference: string;
  text: string;
  reflection: string;
  chapterSummary: string;
  scheduledDate: string;
  isToday: boolean;
}

export interface PrayerRecord {
  id: string;
  title: string;
  category: string;
  body: string;
  scriptureRef: string;
  featured: boolean;
}

export interface VideoRecord {
  id: string;
  title: string;
  description: string;
  category: string;
  videoUrl: string;
  thumbnailUrl: string;
  duration: string;
  publishedDate: string;
  featured: boolean;
  published: boolean;
}

export interface CommunityRecord {
  id: string;
  name: string;
  description: string;
  topic: string;
  memberCount: number;
  announcement: string;
}

export interface CommentRecord {
  id: string;
  articleId: string;
  articleTitle: string;
  authorUid: string;
  authorName: string;
  body: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface QuestionRecord {
  id: string;
  name: string;
  email?: string;
  category: string;
  question: string;
  answer?: string;
  status: 'pending' | 'answered';
  createdAt: string;
}

export interface MediaRecord {
  id: string;
  title: string;
  altText: string;
  folder: string;
  url: string;
  source: 'editorial' | 'ai-generated' | 'uploaded';
  createdAt: string;
}

export interface BibleBookStudy {
  id: string;
  testament: 'Old Testament' | 'New Testament';
  group: string;
  title: string;
  introduction: string;
  context: string;
  chapterHighlights: string[];
  keyVerse: string;
  themes: string[];
  reflectionQuestions: string[];
}

export interface SiteSettingsRecord {
  siteName: string;
  tagline: string;
  contactEmail: string;
  submissionsEmail: string;
  featuredArticleSlug: string;
  bibleTranslation: string;
}

export const PHOTOS = {
  headerLighthouseSky: '/src/assets/images/header_lighthouse_crisp_sky_1797679103641.jpg',
  heroLighthouse: '/src/assets/images/lighthouse_desert_sea_1797574248389.jpg',
  aboutSunrise: '/src/assets/images/pillars_sea_horizon_1797574248689.jpg',
  inspirational: '/src/assets/images/desert_dawn_coast_1797574248182.jpg',
  wisdom: '/src/assets/images/bible_greek_pillar_1797574249186.jpg',
  healing: '/src/assets/images/olive_limestone_courtyard_1797574250629.jpg',
  faithPsalms: '/src/assets/images/psalms_ocean_scripture_1797574249949.jpg',
  theRestoration: '/src/assets/images/the_restoration_temple_1797673461675.jpg',
  theCreationWithin: '/src/assets/images/the_creation_within_1797673462766.jpg',
  questions: '/src/assets/images/questions_stone_dialogue_1797680312158.jpg',
};

export const INITIAL_SETTINGS: SiteSettingsRecord = {
  siteName: 'LighthouseKeyes',
  tagline: 'Where the Word Sparks Dialogue',
  contactEmail: 'info@lighthousekeyes.com',
  submissionsEmail: 'writeto@lighthousekeyes.com',
  featuredArticleSlug: 'the-restoration',
  bibleTranslation: 'English Standard Version (ESV) · Scripture Study Reference',
};

export const INITIAL_CATEGORIES: CategoryRecord[] = [
  {
    id: 'inspirational',
    name: 'Inspirational',
    slug: 'inspirational',
    description: 'Stories and reflections that encourage hope, courage, and a stronger relationship with God.',
    imageUrl: PHOTOS.inspirational,
    order: 1,
    featured: true,
  },
  {
    id: 'wisdom',
    name: 'Wisdom',
    slug: 'wisdom',
    description: 'Explore biblical wisdom, theological reflections, and moral discernment for everyday life.',
    imageUrl: PHOTOS.wisdom,
    order: 2,
    featured: true,
  },
  {
    id: 'healing',
    name: 'Healing',
    slug: 'healing',
    description: 'Reflections on repentance, forgiveness, redemption, restoration, and spiritual healing.',
    imageUrl: PHOTOS.healing,
    order: 3,
    featured: true,
  },
  {
    id: 'society',
    name: 'Society',
    slug: 'society',
    description: 'Explore faith in the context of culture, humanity, relationships, and contemporary life.',
    imageUrl: PHOTOS.aboutSunrise,
    order: 4,
    featured: true,
  },
  {
    id: 'faith',
    name: 'Faith',
    slug: 'faith',
    description: 'Biblical reflections and spiritual perspectives that help us understand our walk with God.',
    imageUrl: PHOTOS.heroLighthouse,
    order: 5,
    featured: true,
  },
  {
    id: 'poetic-psalms',
    name: 'Poetic Psalms',
    slug: 'poetic-psalms',
    description: 'Poetry, praise, prayer, and honest expressions of faith inspired by the Psalms.',
    imageUrl: PHOTOS.faithPsalms,
    order: 6,
    featured: true,
  },
  {
    id: 'questions',
    name: 'Questions',
    slug: 'questions',
    description: 'Thoughtful biblical and spiritual questions inviting readers to explore Scripture together.',
    imageUrl: PHOTOS.questions,
    order: 7,
    featured: false,
  },
];

// Preserved 10 Original Articles from Lighthouse Keyes REA archive
export const ORIGINAL_ARTICLES: ArticleRecord[] = [
  {
    id: 'art-1-the-restoration',
    title: 'The Restoration',
    slug: 'the-restoration',
    excerpt:
      'Explore the biblical story of restoration through Joshua son of Jehozadak, Zerubbabel, and the rebuilding of the Second Temple—pointing toward greater spiritual glory.',
    category: 'Inspirational',
    author: 'Pramod Creohub',
    publishedDate: '2026-02-11',
    readTime: '4 min read',
    imageUrl: PHOTOS.theRestoration,
    scriptureRefs: ['Zechariah 3:1–10', 'Haggai 2:6–9', 'Ezra 3:10–13'],
    subheadings: [
      'The Restoration of Joshua',
      'The Promise of Greater Glory',
      'The Future Glory of the Temple',
      "Reflecting on the Second Temple's Dedication",
      'The Journey of Faith',
      'Embracing the Promise',
      'Conclusion: A Call to Action',
    ],
    isOriginal: true,
    featured: true,
    status: 'published',
    views: 428,
    updatedAt: '2026-02-11T09:00:00Z',
    content: `## The Restoration of Joshua
In Zechariah 3, Joshua son of Jehozadak stands before the angel of the Lord clothed in filthy garments—an image of a weary community returning from exile and confronting its own brokenness. Rather than discarding His servant, God commands that the stained garments be removed and replaced with clean vestments, signifying mercy that restores before demanding strength.

## The Promise of Greater Glory
Alongside Joshua, Zerubbabel led the rebuilding of the Second Temple amid modest resources and open discouragement. When elders wept because the new foundation looked small compared to Solomon's house, the prophet spoke a word of endurance through Haggai 2:9: the latter glory of this house shall be greater than the former.

## The Future Glory of the Temple
What appeared humble in stone was destined to welcome the Messiah Himself. The promise of greater glory was never measured by gold plating or architectural scale, but by the living presence of Jesus Christ walking its courts and bringing peace to weary hearts.

## Reflecting on the Second Temple's Dedication
At the dedication of the Second Temple, tears of grief and shouts of joy mingled together. Faith rarely waits for ideal conditions; it begins laying stones in faith while trusting God with the unseen harvest.

## The Journey of Faith
Like the pilgrim moving from shadow toward light, restoration unfolds step by step. Every believer who feels disqualified by past failure can look to Joshua's cleansing and remember that God's grace writes a fresh beginning.

## Embracing the Promise
To embrace restoration today is to trade despair for patient obedience, trusting that small acts of faithfulness are woven into God's enduring design.

## Conclusion: A Call to Action
Step forward in hope. Allow the Word to remove what weighs down your spirit, and rebuild your daily walk upon the unshakable promise of Christ.`,
  },
  {
    id: 'art-2-jesus-the-great-warrior',
    title: 'Jesus the Great Warrior',
    slug: 'jesus-the-great-warrior',
    excerpt:
      'Contrasting earthly conquerors like Alexander the Great and Achilles with Christ—whose triumph came through the living Word, the cleansing of the Temple, and Genesis 3:15.',
    category: 'Inspirational',
    author: 'Pramod Creohub',
    publishedDate: '2025-07-11',
    readTime: '4 min read',
    imageUrl: PHOTOS.heroLighthouse,
    scriptureRefs: ['Genesis 3:15', 'John 2:13–17', 'Revelation 19:11–16'],
    subheadings: [
      'Earthly Conquerors vs. Spiritual Victory',
      'The Power of the Word Rather Than the Sword',
      'The Cleansing of the Temple',
      'The Promise of Genesis 3:15',
    ],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 312,
    updatedAt: '2025-07-11T10:00:00Z',
    content: `## Earthly Conquerors vs. Spiritual Victory
History celebrates conquerors such as Alexander the Great and mythical heroes like Achilles for campaigns won with iron and ambition. Yet their empires dissolved almost as quickly as they rose, leaving human pride untouched at its root.

## The Power of the Word Rather Than the Sword
Jesus of Nazareth carried no army and seized no throne by force. Instead, He confronted darkness with the piercing truth of the Word—disarming principalities not by shedding the blood of enemies, but by offering His own life in sacrificial love.

## The Cleansing of the Temple
When Jesus overturned the money changers' tables in the Temple courts, He revealed fierce devotion for the house of prayer. True spiritual courage defends sacred truth without surrendering to cruelty.

## The Promise of Genesis 3:15
From the earliest promise in Genesis 3:15—that the seed of the woman would crush the serpent's head—Scripture points to Christ as the victorious deliverer who overcomes evil at its source and opens peace for all who follow Him.`,
  },
  {
    id: 'art-3-banality-of-evil',
    title: "The Banality of Evil in JESUS' Execution Saves Us",
    slug: 'the-banality-of-evil-in-jesus-execution-saves-us',
    excerpt:
      'Reflections bridging Hannah Arendt, Oppenheimer, Noah’s ark, and Pontius Pilate in John 19—discovering moral wakefulness and resurrection hope.',
    category: 'Wisdom',
    author: 'Pramod Creohub',
    publishedDate: '2025-12-18',
    readTime: '3 min read',
    imageUrl: PHOTOS.wisdom,
    scriptureRefs: ['John 19:1–16', 'Genesis 6:5–14', 'Romans 5:8–10'],
    subheadings: [
      'Hannah Arendt and Moral Responsibility',
      'The Shadow of Detached Compliance',
      'Pontius Pilate and John 19',
      'Hope Through the Resurrection',
    ],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 274,
    updatedAt: '2025-12-18T11:00:00Z',
    content: `## Hannah Arendt and Moral Responsibility
Philosopher Hannah Arendt observed how devastating injustice often unfolds not only through dramatic malice, but through ordinary individuals who stop thinking critically and merely follow procedures—what she termed the banality of evil.

## The Shadow of Detached Compliance
From monumental historical turning points like the Manhattan Project and Oppenheimer's sobering reflections to the quiet apathy of Noah's generation before the flood, humanity repeatedly faces the danger of separating technical duty from conscience.

## Pontius Pilate and John 19
In John 19, Pontius Pilate stands before Jesus recognizing His innocence yet washing his hands to preserve political comfort. Routine bureaucratic compromise became the earthly instrument of the crucifixion.

## Hope Through the Resurrection
Yet what human indifference meant for quiet disposal, God transformed into the centerpiece of redemption. The resurrection of Christ awakens human conscience and offers grace even to those who wake from moral sleep.`,
  },
  {
    id: 'art-4-dancing-christ',
    title: 'DANCING CHRIST: The way of Sufies, Bauls......',
    slug: 'dancing-christ-the-way-of-sufies-bauls',
    excerpt:
      'A personal reflection sparked by seeing an image of a laughing Christ—exploring joy, worship across Indian cultural expression, and living devotion.',
    category: 'Wisdom',
    author: 'Pramod Creohub',
    publishedDate: '2025-10-15',
    readTime: '1 min read',
    imageUrl: PHOTOS.faithPsalms,
    scriptureRefs: ['Psalm 149:3', 'Luke 10:21', '2 Samuel 6:14'],
    subheadings: ['Encountering the Laughing Christ', 'Joy in Devotional Expression'],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 198,
    updatedAt: '2025-10-15T08:00:00Z',
    content: `## Encountering the Laughing Christ
Seeing an artistic portrayal of a laughing Christ invites a quiet shift in perspective: faith is not solely solemn endurance, for the Gospel announces tidings of great joy.

## Joy in Devotional Expression
Across Indian spiritual heritage, singers and wanderers like the Bauls and Sufi poets expressed longing for the Divine through music and uninhibited movement. When believers encounter Christ's grace, worship likewise overflows into authentic, living gladness.`,
  },
  {
    id: 'art-5-judas-redemption-through-judah',
    title: "Judas' Redemption through Judah",
    slug: 'judas-redemption-through-judah',
    excerpt:
      'Tracing the contrast between Judas Iscariot’s jealousy over Mary’s jar of nard and Judah’s transformation in Genesis when he offered himself for Benjamin.',
    category: 'Healing',
    author: 'Pramod Creohub',
    publishedDate: '2025-12-22',
    readTime: '2 min read',
    imageUrl: PHOTOS.healing,
    scriptureRefs: ['John 12:1–8', 'Genesis 44:18–34', '2 Corinthians 7:10'],
    subheadings: [
      'The Money Box and Jealousy',
      'Judah’s Transformation in Genesis',
      'Humility, Repentance, and Redemption',
    ],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 245,
    updatedAt: '2025-12-22T09:00:00Z',
    content: `## The Money Box and Jealousy
When Mary poured precious nard over Jesus' feet, Judas Iscariot objected under the cloak of charity while guarding his own attachment to the money box. Unchecked resentment quietly hollowed out his loyalty.

## Judah's Transformation in Genesis
Centuries earlier, Judah—bearing the very name from which Judas derives—helped sell his brother Joseph for silver. Yet years later in Genesis 44, confronted by Joseph in Egypt, Judah stepped forward and offered to take Benjamin's place as a slave rather than break his father's heart.

## Humility, Repentance, and Redemption
Where betrayal ends in isolation, true repentance turns outward in sacrificial love. Judah's story reminds every wounded heart that no failure places us beyond the healing reach of God when pride gives way to humility.`,
  },
  {
    id: 'art-6-prophecy-line-of-credit',
    title: 'Prophecy: An advance given by God – A Line of Credit for the Poor',
    slug: 'prophecy-an-advance-given-by-god',
    excerpt:
      'Understanding biblical prophecy as God’s advance promise—an unfailing spiritual line of credit sustaining the poor and weary through hardship.',
    category: 'Healing',
    author: 'Pramod Creohub',
    publishedDate: '2025-12-18',
    readTime: '2 min read',
    imageUrl: PHOTOS.inspirational,
    scriptureRefs: ['Luke 4:18–19', 'Isaiah 61:1–3', '2 Corinthians 1:20'],
    subheadings: [
      'Prophecy as an Advance Promise',
      'Hope During Hardship',
      'Promise and Fulfillment',
    ],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 215,
    updatedAt: '2025-12-18T14:00:00Z',
    content: `## Prophecy as an Advance Promise
In everyday life, a line of credit provides sustaining resources before full payment arrives. In Scripture, prophecy functions as God's trustworthy advance—a pledge spoken into dark seasons long before its visible fulfillment.

## Hope During Hardship
For the poor, the overlooked, and those enduring prolonged hardship, messianic prophecy proclaims that present scarcity does not have the final word.

## Promise and Fulfillment
Every promise of God finds its "Yes" in Christ, assuring believers that what God speaks ahead of time will certainly stand when the appointed hour comes.`,
  },
  {
    id: 'art-7-remnant-sojourner',
    title: 'Remnant Sojourner',
    slug: 'remnant-sojourner',
    excerpt:
      'Drawing from Greenland 2: Migration, Romans 9:27–29, Isaiah 40, Psalm 119:19, and The Pilgrim’s Progress to reflect on community and perseverance.',
    category: 'Society',
    author: 'Creo Hub',
    publishedDate: '2026-01-28',
    readTime: '3 min read',
    imageUrl: PHOTOS.aboutSunrise,
    scriptureRefs: ['Romans 9:27–29', 'Isaiah 40:28–31', 'Psalm 119:19'],
    subheadings: [
      'The Journey of the Remnant',
      'A Call to Reflection',
      'The Fragility of Life',
      'The Need for Guidance',
      'Embracing the Journey',
      'The Power of Community',
      'Finding Strength in Faith',
      'Conclusion: A Path Forward',
    ],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 289,
    updatedAt: '2026-01-28T12:00:00Z',
    content: `## The Journey of the Remnant
Stories of families searching for refuge amid upheaval—such as the Garrity family's trek in Greenland 2: Migration—echo an enduring biblical theme: the faithful remnant navigating an uncertain world as sojourners rather than permanent residents.

## A Call to Reflection
Psalm 119:19 confesses, "I am a sojourner on the earth; hide not your commandments from me." Recognizing our pilgrim status reshapes how we value possessions, borders, and neighboring lives.

## The Fragility of Life & Need for Guidance
When earthly structures prove fragile, Isaiah 40 reminds travelers that the Creator neither faints nor grows weary, offering guidance like the light in John Bunyan's The Pilgrim's Progress.

## The Power of Community
No sojourner crosses the wilderness alone. Romans 9 speaks of a preserved remnant bound together by grace—supporting the vulnerable, sharing wisdom, and walking forward together toward God's promised renewal.`,
  },
  {
    id: 'art-8-the-creation-within',
    title: 'The Creation Within',
    slug: 'the-creation-within',
    excerpt:
      'A meditative parable exploring Genesis: light entering the mind, human desires, the Flood washing away falsity, and the seventh day of spiritual rest.',
    category: 'Faith',
    author: 'Mahesh S',
    publishedDate: '2025-12-19',
    readTime: '1 min read',
    imageUrl: PHOTOS.theCreationWithin,
    scriptureRefs: ['Genesis 1:1–2:3', '2 Corinthians 4:6', 'Hebrews 4:9–11'],
    subheadings: [
      'Light Entering the Mind',
      'The Six Days and the Seventh Rest',
    ],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 204,
    updatedAt: '2025-12-19T08:00:00Z',
    content: `## Light Entering the Mind
In the beginning, God spoke light into formless darkness. Viewed as an inner parable of renewal, the dawn of Genesis mirrors truth awakening the human mind when God shines within.

## The Six Days and the Seventh Rest
Each stage of creation—from separating light from shadow to the washing away of falsehood and the eventual stillness of the seventh day—reflects the patient spiritual transformation of a soul learning to rest in God's peace.`,
  },
  {
    id: 'art-9-psalm-88-jonah-jesus',
    title: 'On Psalm 88, Jonah, and Jesus — A Cry from the Depths',
    slug: 'on-psalm-88-jonah-and-jesus-a-cry-from-the-depths',
    excerpt:
      'Reflections on Psalm 88’s honest darkness, Jonah’s prayer beneath the waves, and Christ’s silence in the tomb before resurrection dawn.',
    category: 'Poetic Psalms',
    author: 'Pramod Creohub',
    publishedDate: '2025-11-21',
    readTime: '1 min read',
    imageUrl: PHOTOS.heroLighthouse,
    scriptureRefs: ['Psalm 88:1–18', 'Jonah 2:1–9', 'Matthew 12:40'],
    subheadings: ['Psalm 88 and Honest Lament', 'From the Depths to Resurrection'],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 267,
    updatedAt: '2025-11-21T16:00:00Z',
    content: `## Psalm 88 and Honest Lament
Psalm 88 stands unique in the Psalter because it closes without an immediate happy refrain—ending with darkness as its closest companion. Scripture preserves it so grieving believers know that honest lament is still faithful prayer.

## From the Depths to Resurrection
Jonah cried out from the belly of the deep, and Jesus Himself entered the silence of the tomb for three days. Divine silence is never divine abandonment; beneath every deep, resurrection awaits.`,
  },
  {
    id: 'art-10-a-poem-of-praise',
    title: 'A Poem of Praise',
    slug: 'a-poem-of-praise',
    excerpt:
      'A personal poem of thanksgiving recalling Christ rescuing the soul from darkness, Peter on the waves, St. Paul’s grace, and Psalm 139.',
    category: 'Poetic Psalms',
    author: 'Pramod Creohub',
    publishedDate: '2025-09-09',
    readTime: '1 min read',
    imageUrl: PHOTOS.inspirational,
    scriptureRefs: ['Psalm 139:1–14', 'Matthew 14:29–31', 'Acts 9:1–18'],
    subheadings: ['Rescued from the Waves', 'Psalm 139 Thanksgiving'],
    isOriginal: true,
    featured: false,
    status: 'published',
    views: 231,
    updatedAt: '2025-09-09T10:00:00Z',
    content: `## Rescued from the Waves
When waves rise high and footing disappears like Peter stepping onto the Sea of Galilee, a single cry—"Lord, save me"—meets an outstretched hand.

## Psalm 139 Thanksgiving
Like Paul stopped on the Damascus road and the Psalmist marvelling under Psalm 139, every rescued heart learns to sing: where can I go from Your Spirit, and where can I flee from Your steadfast love?`,
  },
];

export const INITIAL_DAILY_VERSES: DailyVerseRecord[] = [
  {
    id: 'verse-today',
    reference: 'Psalm 23:1',
    text: 'The Lord is my shepherd; I shall not want.',
    reflection:
      'God does not merely inspect our journey from a distance; like a faithful shepherd, He leads ahead, provides for today’s need, and guards us through quiet pastures and dark valleys alike.',
    chapterSummary: 'Psalm 23 traces the believer’s confidence from green pastures and still waters through the valley of shadow to the Father’s table.',
    scheduledDate: '2026-12-17',
    isToday: true,
  },
  {
    id: 'verse-prev-1',
    reference: 'Psalm 119:105',
    text: 'Your word is a lamp to my feet and a light to my path.',
    reflection:
      'A lamp illuminates the next steady step rather than the entire horizon—inviting daily trust as Scripture guides our decisions.',
    chapterSummary: 'Psalm 119 celebrates the wisdom, clarity, and comfort of God’s written Word across every season of life.',
    scheduledDate: '2026-12-16',
    isToday: false,
  },
  {
    id: 'verse-prev-2',
    reference: 'Isaiah 40:31',
    text: 'But they who wait for the Lord shall renew their strength; they shall mount up with wings like eagles.',
    reflection:
      'Waiting upon God is active hope—anchoring weary hearts in His unfailing power when human endurance runs thin.',
    chapterSummary: 'Isaiah 40 opens with words of comfort to exiles, lifting their eyes to the Creator who never grows weary.',
    scheduledDate: '2026-12-15',
    isToday: false,
  },
];

export const INITIAL_PRAYERS: PrayerRecord[] = [
  {
    id: 'prayer-guidance',
    title: 'A Prayer for Guidance',
    category: 'Morning Prayers',
    scriptureRef: 'Psalm 119:105',
    featured: true,
    body: `Heavenly Father,\n\nGuide our thoughts, words, and actions today. Help us to walk in truth, show kindness to others, and remain faithful through every challenge.\n\nGive us wisdom when we face difficult decisions and courage when the path ahead seems uncertain.\n\nMay Your Word be a light to our steps and Your love shape the way we live.\n\nIn Jesus' name, Amen.`,
  },
  {
    id: 'prayer-evening',
    title: 'Rest at the Close of Day',
    category: 'Evening Prayers',
    scriptureRef: 'Psalm 4:8',
    featured: false,
    body: `Lord of peace, gather the anxieties, unfinished tasks, and unspoken burdens of this day into Your merciful hands. Grant quiet sleep to our minds and renew our strength for tomorrow's calling. Amen.`,
  },
  {
    id: 'prayer-healing',
    title: 'Prayer for Inner Restoration',
    category: 'Prayers for Healing',
    scriptureRef: 'Psalm 147:3',
    featured: false,
    body: `Merciful Savior, You bind up the brokenhearted and heal every unseen wound. Restore hope where grief lingers, bring reconciliation where trust has fractured, and surround those who suffer with steady comfort. Amen.`,
  },
  {
    id: 'prayer-family',
    title: 'Blessing Over Household & Family',
    category: 'Prayers for Family',
    scriptureRef: 'Joshua 24:15',
    featured: false,
    body: `Father, keep our homes rooted in patience, forgiveness, and warmth. Guard children, elders, and loved ones near and far, that our tables may reflect Your hospitality. Amen.`,
  },
  {
    id: 'prayer-strength',
    title: 'Courage in Difficult Seasons',
    category: 'Prayers for Strength',
    scriptureRef: 'Isaiah 41:10',
    featured: false,
    body: `Almighty God, when our knees tremble and the road climbs steep, uphold us with Your righteous right hand. Remind us we never walk alone. Amen.`,
  },
  {
    id: 'prayer-forgiveness',
    title: 'A Contrite & Renewed Heart',
    category: 'Prayers for Forgiveness',
    scriptureRef: 'Psalm 51:10',
    featured: false,
    body: `Create in me a clean heart, O God, and renew a steadfast spirit within me. Wash away bitterness and pride, and teach me to extend the same mercy I have freely received. Amen.`,
  },
  {
    id: 'prayer-thanksgiving',
    title: 'Gratitude for Daily Bread',
    category: 'Prayers of Thanksgiving',
    scriptureRef: 'Psalm 100:4',
    featured: false,
    body: `Gracious Father, we thank You for morning light, daily provision, faithful friends, and the gift of Your Word. Keep our eyes alert to every quiet blessing. Amen.`,
  },
  {
    id: 'prayer-peace',
    title: 'Stillness Amid Uncertainty',
    category: 'Prayers for Peace',
    scriptureRef: 'John 14:27',
    featured: false,
    body: `Prince of Peace, speak calm over restless thoughts and fractured communities. Anchor our hearts in the peace that the world cannot give or take away. Amen.`,
  },
];

export const INITIAL_VIDEOS: VideoRecord[] = [
  {
    id: 'vid-pilgrim-light',
    title: 'From Darkness Into Light: Reading Scripture as a Pilgrim',
    description:
      'An introductory reflection on Lighthouse Keyes’ guiding vision inspired by John Bunyan’s The Pilgrim’s Progress and Psalm 119:105.',
    category: 'Christian Reflections',
    videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnailUrl: PHOTOS.heroLighthouse,
    duration: '12:40',
    publishedDate: '2026-02-14',
    featured: true,
    published: true,
  },
  {
    id: 'vid-temple-restoration',
    title: 'Haggai & Zechariah: Why Small Beginnings Matter to God',
    description:
      'A study companion to The Restoration exploring Zerubbabel, Joshua son of Jehozadak, and hope after exile.',
    category: 'Bible Teachings',
    videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnailUrl: PHOTOS.inspirational,
    duration: '18:15',
    publishedDate: '2026-01-20',
    featured: false,
    published: true,
  },
  {
    id: 'vid-psalms-cry',
    title: 'Praying Through Psalm 88 and Honest Lament',
    description:
      'Why Scripture honors sorrow and teaches us to bring unfiltered questions into God’s presence.',
    category: 'Prayer and Worship',
    videoUrl: 'https://www.youtube.com/embed/dQw4w9WgXcQ',
    thumbnailUrl: PHOTOS.faithPsalms,
    duration: '09:52',
    publishedDate: '2025-12-05',
    featured: false,
    published: true,
  },
];

export const INITIAL_COMMUNITIES: CommunityRecord[] = [
  {
    id: 'comm-bible-study',
    name: 'Bible Study Community',
    description: 'Weekly chapter-by-chapter conversations across the Old and New Testaments.',
    topic: 'Scripture Study',
    memberCount: 142,
    announcement: 'This week we are reflecting on Haggai 2 and Zechariah 3 alongside "The Restoration".',
  },
  {
    id: 'comm-qa',
    name: 'Christian Questions and Answers',
    description: 'Respectful dialogue on theology, doubt, suffering, and difficult passages.',
    topic: 'Dialogue & Apologetics',
    memberCount: 98,
    announcement: 'Submit questions anytime on the Questions page for group discussion.',
  },
  {
    id: 'comm-prayer',
    name: 'Prayer and Encouragement',
    description: 'Share prayer needs, thanksgiving notes, and steady encouragement for fellow pilgrims.',
    topic: 'Prayer Care',
    memberCount: 176,
    announcement: 'Midweek prayer circle meets online every Thursday evening.',
  },
  {
    id: 'comm-reflection',
    name: 'Scripture Reflection',
    description: 'Slow, contemplative reading of daily verses and Sunday lectionary texts.',
    topic: 'Devotional',
    memberCount: 84,
    announcement: 'Daily reflections posted every morning under Daily Word.',
  },
  {
    id: 'comm-poetry',
    name: 'Christian Poetry and Writing',
    description: 'Psalms-inspired poetry, essays, and spiritual journaling crafted by readers.',
    topic: 'Creative Writing',
    memberCount: 63,
    announcement: 'Send original poems and reflections to writeto@lighthousekeyes.com.',
  },
];

export const INITIAL_QUESTIONS: QuestionRecord[] = [
  {
    id: 'q-suffering',
    name: 'Daniel K.',
    category: 'Faith & Suffering',
    question: 'Why does Scripture include deeply sorrowful prayers like Psalm 88 without an easy ending?',
    answer:
      'Psalm 88 teaches us that God welcomes raw honesty. Faith is not pretending sorrow does not hurt; it is refusing to stop speaking to God even inside the dark. As explored in our Poetic Psalms archive, both Jonah and Christ Himself entered the depths before resurrection morning.',
    status: 'answered',
    createdAt: '2026-02-01T10:00:00Z',
  },
  {
    id: 'q-parables',
    name: 'Miriam S.',
    category: 'Teachings of Jesus',
    question: 'Why did Jesus so often teach through parables instead of plain definitions?',
    answer:
      'Parables act like mirrors and doorways: they invite humble listeners to lean in, ask questions, and let truth awaken their imagination, while gently resisting superficial curiosity.',
    status: 'answered',
    createdAt: '2026-01-25T14:30:00Z',
  },
  {
    id: 'q-grace',
    name: 'Thomas R.',
    category: 'Healing & Forgiveness',
    question: 'What is the difference between feeling guilt and walking in genuine repentance?',
    answer:
      'Guilt turns inward toward despair, whereas biblical repentance—illustrated in Judah’s willingness to sacrifice himself for Benjamin in Genesis 44—turns outward toward humility, truth, and restored relationship with God and neighbor.',
    status: 'answered',
    createdAt: '2026-01-12T09:15:00Z',
  },
];

export const BIBLE_STUDY_BOOKS: BibleBookStudy[] = [
  {
    id: 'genesis',
    testament: 'Old Testament',
    group: 'Pentateuch (Torah)',
    title: 'Genesis',
    introduction: 'The book of beginnings—tracing Creation, humanity’s fall, the Flood, and God’s covenant promises to Abraham, Isaac, Jacob, and Joseph.',
    context: 'Foundational narrative of the Pentateuch establishing God as sovereign Creator and faithful covenant-maker.',
    chapterHighlights: ['Ch. 1–2: Creation & Sabbath Rest', 'Ch. 3: Fall & Promise (Gen 3:15)', 'Ch. 12: Covenant with Abraham', 'Ch. 37–50: Joseph & Judah’s Redemption'],
    keyVerse: 'Genesis 1:1 — “In the beginning, God created the heavens and the earth.”',
    themes: ['Creation & Order', 'Human Responsibility', 'Covenant Promise', 'Providence & Reconciliation'],
    reflectionQuestions: [
      'How does Genesis 3:15 foreshadow hope from the very start of human brokenness?',
      'What does Judah’s transformation in Genesis 44 teach us about repentance?',
    ],
  },
  {
    id: 'exodus',
    testament: 'Old Testament',
    group: 'Pentateuch (Torah)',
    title: 'Exodus',
    introduction: 'Deliverance from slavery in Egypt, the Passover, covenant law at Mount Sinai, and the dwelling presence of God in the Tabernacle.',
    context: 'Defines Israel’s identity as a redeemed people called out of bondage into worship and obedience.',
    chapterHighlights: ['Ch. 3: Burning Bush & I AM', 'Ch. 12–14: Passover & Red Sea', 'Ch. 19–20: Sinai Covenant', 'Ch. 33–40: Glory Filling the Tabernacle'],
    keyVerse: 'Exodus 15:2 — “The Lord is my strength and my song, and he has become my salvation.”',
    themes: ['Redemption', 'Covenant Law', 'God’s Presence', 'Faith in the Wilderness'],
    reflectionQuestions: [
      'Why does God answer Moses’ insecurity in Exodus 3 with “I will be with you”?',
    ],
  },
  {
    id: 'psalms-study',
    testament: 'Old Testament',
    group: 'Wisdom & Poetry',
    title: 'Psalms',
    introduction: 'Israel’s prayerbook and hymnal—spanning lament, thanksgiving, royal messianic hope, and creation praise.',
    context: 'Five curated books of liturgical poetry sung in temple worship and personal devotion.',
    chapterHighlights: ['Psalm 23: The Shepherd', 'Psalm 51: Mercy & Renewal', 'Psalm 88: Cry from the Depths', 'Psalm 119: Lamp to My Feet', 'Psalm 139: Known by God'],
    keyVerse: 'Psalm 119:105 — “Your word is a lamp to my feet and a light to my path.”',
    themes: ['Honest Lament', 'Steadfast Love', 'Shepherd Care', 'Delight in Torah'],
    reflectionQuestions: [
      'Which Psalm gives voice to the season you are walking through right now?',
    ],
  },
  {
    id: 'prophets-study',
    testament: 'Old Testament',
    group: 'The Prophets (Isaiah · Haggai · Zechariah)',
    title: 'Prophets of Restoration',
    introduction: 'Voices calling Israel to justice, repentance, and messianic hope—including the post-exilic rebuilding prophets Haggai and Zechariah.',
    context: 'Spoken across crisis, exile, and the rebuilding of the Second Temple in Jerusalem.',
    chapterHighlights: ['Isaiah 40 & 53: Comfort & Suffering Servant', 'Haggai 2: Greater Latter Glory', 'Zechariah 3: Joshua’s Clean Garments'],
    keyVerse: 'Haggai 2:9 — “The latter glory of this house shall be greater than the former.”',
    themes: ['Covenant Faithfulness', 'Justice & Mercy', 'Messianic Kingdom', 'Restoration'],
    reflectionQuestions: [
      'How do Haggai and Zechariah encourage believers when faithful work feels small?',
    ],
  },
  {
    id: 'gospels-study',
    testament: 'New Testament',
    group: 'The Four Gospels',
    title: 'Matthew, Mark, Luke & John',
    introduction: 'Four complementary testimonies to the life, teachings, miracles, crucifixion, and bodily resurrection of Jesus Christ.',
    context: '1st-century Judea and Galilee under Roman governance, fulfilling Hebrew Scripture.',
    chapterHighlights: ['Matthew 5–7: Sermon on the Mount', 'Luke 15: Prodigal Grace', 'John 1: The Word Made Flesh', 'John 19–20: Cross & Resurrection'],
    keyVerse: 'John 8:12 — “I am the light of the world. Whoever follows me will not walk in darkness.”',
    themes: ['Kingdom of God', 'Grace & Truth', 'Sacrificial Love', 'Resurrection Life'],
    reflectionQuestions: [
      'What surprises you most about how Jesus meets skeptics, outcasts, and grieving people?',
    ],
  },
  {
    id: 'epistles-study',
    testament: 'New Testament',
    group: 'Acts & Letters',
    title: 'Acts & Apostolic Letters',
    introduction: 'The birth of the early church at Pentecost, Paul’s missionary journeys, and letters shaping Christian community, doctrine, and love.',
    context: 'Mediterranean diaspora cities—Jerusalem, Antioch, Corinth, Ephesus, Philippi, and Rome.',
    chapterHighlights: ['Acts 2: Pentecost', 'Romans 8–9: Mercy & the Remnant', '1 Corinthians 13: The Way of Love', 'Ephesians 2: Peace in Christ'],
    keyVerse: 'Romans 8:38–39 — Nothing can separate us from the love of God in Christ Jesus.',
    themes: ['The Holy Spirit', 'Justification by Grace', 'Reconciled Community', 'Perseverance'],
    reflectionQuestions: [
      'How did the early church sustain deep unity across cultural divides?',
    ],
  },
];

export const INITIAL_MEDIA: MediaRecord[] = [
  {
    id: 'media-hero-lighthouse',
    title: 'Desert Lighthouse & Greek Pillars Overlooking Sea',
    altText: 'Limestone lighthouse in arid desert earth flanked by classical Greek pillars looking toward the blue sea and open sky',
    folder: 'Master Visual Identity',
    url: PHOTOS.heroLighthouse,
    source: 'editorial',
    createdAt: '2026-12-17T08:00:00Z',
  },
  {
    id: 'media-about-pillars',
    title: 'Greek Limestone Colonnade & Sea Horizon',
    altText: 'Classical Greek limestone colonnade standing on dry desert flagstones overlooking the deep blue ocean and clear sky',
    folder: 'Master Visual Identity',
    url: PHOTOS.aboutSunrise,
    source: 'editorial',
    createdAt: '2026-12-17T08:05:00Z',
  },
  {
    id: 'media-inspirational',
    title: 'Desert Coastline at Golden Dawn',
    altText: 'Morning light across dry desert hills descending into calm deep blue sea under open sky',
    folder: 'Categories',
    url: PHOTOS.inspirational,
    source: 'editorial',
    createdAt: '2026-12-17T08:10:00Z',
  },
  {
    id: 'media-wisdom',
    title: 'Open Study Bible Beside Greek Pillar',
    altText: 'Open study Bible resting on carved limestone beside a fluted Greek pillar overlooking the blue sea',
    folder: 'Categories',
    url: PHOTOS.wisdom,
    source: 'editorial',
    createdAt: '2026-12-17T08:15:00Z',
  },
  {
    id: 'media-healing',
    title: 'Ancient Olive Grove & Limestone Steps',
    altText: 'Ancient olive trees in desert earth beside limestone steps and a stone column overlooking the sea',
    folder: 'Categories',
    url: PHOTOS.healing,
    source: 'editorial',
    createdAt: '2026-12-17T08:20:00Z',
  },
  {
    id: 'media-faith-psalms',
    title: 'Open Book of Psalms & Coastal Stone Arch',
    altText: 'Open Bible and linen journal beside a classical limestone column arch overlooking deep blue ocean horizon',
    folder: 'Categories',
    url: PHOTOS.faithPsalms,
    source: 'editorial',
    createdAt: '2026-12-17T08:25:00Z',
  },
  {
    id: 'media-the-restoration',
    title: 'Rebuilding of the Second Temple — The Restoration',
    altText: 'Ancient pale limestone stones of the Second Temple in Jerusalem being rebuilt in golden dawn light over olive groves',
    folder: 'Articles',
    url: PHOTOS.theRestoration,
    source: 'ai-generated',
    createdAt: '2026-12-19T01:44:00Z',
  },
  {
    id: 'media-the-creation-within',
    title: 'First Light Over Still Waters — The Creation Within',
    altText: 'Golden morning light piercing parting clouds over deep blue ocean waters and pale limestone cliffs evoking Genesis creation and rest',
    folder: 'Articles',
    url: PHOTOS.theCreationWithin,
    source: 'ai-generated',
    createdAt: '2026-12-19T01:44:00Z',
  },
  {
    id: 'media-gallery-lighthouse-milky-way',
    title: 'Lighthouse Under the Milky Way',
    altText: 'Crisp white lighthouse tower standing above a quiet ocean horizon beneath a clear starry Milky Way night sky',
    folder: 'Gallery',
    url: PHOTOS.headerLighthouseSky,
    source: 'editorial',
    createdAt: '2026-12-19T03:20:00Z',
  },
  {
    id: 'media-questions',
    title: 'Stone Dialogue Arch & Brass Lantern — Questions',
    altText: 'Two carved limestone benches beneath a stone arch overlooking the deep blue sea with a brass lantern and leather journal',
    folder: 'Categories',
    url: PHOTOS.questions,
    source: 'ai-generated',
    createdAt: '2026-12-19T03:38:00Z',
  },
];

export const SUGGESTED_QUESTIONS = [
  'Why Does God Allow Suffering?',
  'What Does It Mean to Be Born Again?',
  'Why Did Jesus Speak in Parables?',
  "What Is the Meaning of God's Grace?",
  'How Should We Understand Forgiveness?',
  'What Does the Bible Say About Hope?',
  'What Is the Meaning of Eternal Life?',
  'How Can We Strengthen Our Faith?',
];
