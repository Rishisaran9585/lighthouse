import { DailyVerseRecord } from '../data/lighthouseData';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDayOfYearFromKey(dateKey: string): number {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now.getTime() - start.getTime()) / 86400000);
  }
  const [y, m, d] = parts;
  const target = Date.UTC(y, m - 1, d);
  const start = Date.UTC(y, 0, 0);
  return Math.floor((target - start) / 86400000);
}

// Curated public-domain (KJV / WEB) daily Scripture library for instant, zero-dependency daily rotation
export const CURATED_DAILY_VERSES: Omit<DailyVerseRecord, 'id' | 'scheduledDate' | 'isToday'>[] = [
  {
    reference: 'Psalm 23:1',
    text: 'The Lord is my shepherd; I shall not want.',
    reflection: 'Rest today in the quiet certainty that the Good Shepherd watches over every step, providing what your soul truly needs.',
    chapterSummary: 'Psalm 23 traces the believer’s confidence from green pastures and still waters through the valley of shadow to the Father’s table.',
  },
  {
    reference: 'Proverbs 3:5–6',
    text: 'Trust in the Lord with all your heart, and do not lean on your own understanding. In all your ways acknowledge him, and he will make straight your paths.',
    reflection: 'Wisdom begins when we surrender our anxiety over the whole map and trust God with the very next step.',
    chapterSummary: 'Proverbs 3 invites readers to anchor everyday choices in wholehearted trust, humility, and gratitude.',
  },
  {
    reference: 'Isaiah 40:31',
    text: 'But they who wait for the Lord shall renew their strength; they shall mount up with wings like eagles; they shall run and not be weary; they shall walk and not faint.',
    reflection: 'Waiting on God is not wasted time; it is where worn hearts exchange human exhaustion for enduring grace.',
    chapterSummary: 'Isaiah 40 speaks comfort to weary people, lifting their eyes to the everlasting Creator who never grows tired.',
  },
  {
    reference: 'Psalm 119:105',
    text: 'Your word is a lamp to my feet and a light to my path.',
    reflection: 'You rarely need a floodlight for the next ten years—only enough steady light for the step right in front of you.',
    chapterSummary: 'Psalm 119 celebrates the steady guidance, beauty, and wisdom found in God’s Word across every season.',
  },
  {
    reference: 'Lamentations 3:22–23',
    text: 'It is of the Lord’s mercies that we are not consumed, because his compassions fail not. They are new every morning: great is thy faithfulness.',
    reflection: 'Yesterday’s regrets do not carry over into God’s mercy ledger; every sunrise arrives with fresh compassion.',
    chapterSummary: 'At the center of Lamentations, grief yields to quiet hope as the writer remembers God’s unfailing covenant love.',
  },
  {
    reference: 'Matthew 11:28',
    text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.',
    reflection: 'Jesus does not ask you to clean up your exhaustion before coming near; He invites you to bring the burden itself.',
    chapterSummary: 'In Matthew 11, Christ contrasts crushing religious pressure with His gentle, humble yoke of true rest.',
  },
  {
    reference: 'Joshua 1:9',
    text: 'Be strong and of a good courage; be not afraid, neither be thou dismayed: for the Lord thy God is with thee whithersoever thou goest.',
    reflection: 'Biblical courage is not the absence of fear; it is walking forward knowing you are never walking alone.',
    chapterSummary: 'Joshua 1 marks a moment of daunting transition, grounding Israel’s new leader in God’s abiding presence.',
  },
  {
    reference: 'Psalm 46:10',
    text: 'Be still, and know that I am God.',
    reflection: 'In a noisy and hurried world, stillness is an act of faith—letting go of frantic striving so God can speak.',
    chapterSummary: 'Psalm 46 declares God as a steadfast refuge even when nations shake and mountains tremble.',
  },
  {
    reference: 'Romans 8:28',
    text: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.',
    reflection: 'Not every moment is good on its own, yet nothing is beyond God’s power to weave into lasting restoration.',
    chapterSummary: 'Romans 8 moves from freedom in Christ to the unshakable assurance that nothing can separate believers from God’s love.',
  },
  {
    reference: 'Psalm 27:1',
    text: 'The Lord is my light and my salvation; whom shall I fear? the Lord is the strength of my life; of whom shall I be afraid?',
    reflection: 'When shadows lengthen, anchor your heart in who God is rather than the size of the uncertainty ahead.',
    chapterSummary: 'Psalm 27 blends bold confidence with earnest prayer, longing to dwell in the peace of God’s presence.',
  },
  {
    reference: 'John 14:27',
    text: 'Peace I leave with you, my peace I give unto you: not as the world giveth, give I unto you. Let not your heart be troubled, neither let it be afraid.',
    reflection: 'The peace of Christ does not depend on calm weather; it holds steady deep beneath the surface of the storm.',
    chapterSummary: 'In the upper room, Jesus prepares His disciples for His departure by promising His peace and the Holy Spirit.',
  },
  {
    reference: 'Philippians 4:6–7',
    text: 'Be careful for nothing; but in every thing by prayer and supplication with thanksgiving let your requests be made known unto God. And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.',
    reflection: 'Trading silent worry for honest prayer opens the door to a peace that stands guard over your mind.',
    chapterSummary: 'Philippians 4 calls believers to rejoice, pray gratefully, and meditate on what is true, honorable, and lovely.',
  },
  {
    reference: 'Psalm 34:8',
    text: 'O taste and see that the Lord is good: blessed is the man that trusteth in him.',
    reflection: 'Faith is more than an idea to admire from afar; it becomes real as you lean on God’s goodness in daily life.',
    chapterSummary: 'Psalm 34 is a song of deliverance testifying that the Lord hears the humble and draws close to the brokenhearted.',
  },
  {
    reference: '2 Corinthians 12:9',
    text: 'My grace is sufficient for thee: for my strength is made perfect in weakness.',
    reflection: 'Where your own strength reaches its edge, God’s grace does not merely patch the gap—it shines the brightest.',
    chapterSummary: 'Paul learns in 2 Corinthians 12 that enduring grace matters far more than the removal of every hardship.',
  },
  {
    reference: 'Psalm 121:1–2',
    text: 'I will lift up mine eyes unto the hills, from whence cometh my help. My help cometh from the Lord, which made heaven and earth.',
    reflection: 'Look up before you look around; the Maker of heaven and earth neither slumbers nor forgets His people.',
    chapterSummary: 'Psalm 121 is a pilgrim’s travel song assuring travelers of God’s watchful protection day and night.',
  },
  {
    reference: 'Isaiah 41:10',
    text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee.',
    reflection: 'Every season that feels overwhelming is met with a fourfold promise: presence, belonging, strength, and help.',
    chapterSummary: 'Isaiah 41 reassures God’s people that His steady hand sustains them amid shifting earthly powers.',
  },
  {
    reference: 'Jeremiah 29:11',
    text: 'For I know the thoughts that I think toward you, saith the Lord, thoughts of peace, and not of evil, to give you an expected end.',
    reflection: 'Even in long seasons of waiting, God’s purposes remain purposeful, faithful, and bent toward hope.',
    chapterSummary: 'Spoken to exiles in Babylon, Jeremiah 29 encourages faithfulness right where they are while trusting God’s future.',
  },
  {
    reference: 'Psalm 16:11',
    text: 'Thou wilt shew me the path of life: in thy presence is fulness of joy; at thy right hand there are pleasures for evermore.',
    reflection: 'Lasting joy is not found in perfect circumstances, but in nearness to the God who gives life.',
    chapterSummary: 'Psalm 16 is a prayer of deep contentment, rejoicing in the Lord as an enduring refuge and inheritance.',
  },
  {
    reference: 'Matthew 5:14',
    text: 'Ye are the light of the world. A city that is set on an hill cannot be hid.',
    reflection: 'Kindness, honesty, and quiet grace carry surprising light into rooms that feel heavy and dim.',
    chapterSummary: 'In the Sermon on the Mount, Jesus teaches His followers to reflect God’s kingdom through humble, visible goodness.',
  },
  {
    reference: 'Psalm 91:1–2',
    text: 'He that dwelleth in the secret place of the most High shall abide under the shadow of the Almighty. I will say of the Lord, He is my refuge and my fortress: my God; in him will I trust.',
    reflection: 'Make God your home—not just a crisis shelter—and let His presence steady your spirit today.',
    chapterSummary: 'Psalm 91 celebrates the covering safety and deep peace found in trusting the Almighty.',
  },
  {
    reference: 'Micah 6:8',
    text: 'He hath shewed thee, O man, what is good; and what doth the Lord require of thee, but to do justly, and to love mercy, and to walk humbly with thy God?',
    reflection: 'When life feels complicated, return to the simple compass God laid down: justice, mercy, and humble companionship.',
    chapterSummary: 'Micah 6 reminds Israel that God prizes faithful character and humble mercy over hollow rituals.',
  },
  {
    reference: 'John 1:5',
    text: 'And the light shineth in darkness; and the darkness comprehended it not.',
    reflection: 'Darkness can feel loud, but it can never put out even a single faithful beam of light.',
    chapterSummary: 'John’s prologue introduces Jesus as the eternal Word whose life brings unquenchable light to humanity.',
  },
  {
    reference: 'Psalm 55:22',
    text: 'Cast thy burden upon the Lord, and he shall sustain thee: he shall never suffer the righteous to be moved.',
    reflection: 'Hand over what was never meant to rest on human shoulders alone; God carries both the burden and you.',
    chapterSummary: 'Psalm 55 turns honest distress into trust, inviting the weary soul to unload its weight on God.',
  },
  {
    reference: 'Colossians 3:12',
    text: 'Put on therefore, as the elect of God, holy and beloved, bowels of mercies, kindness, humbleness of mind, meekness, longsuffering.',
    reflection: 'Before choosing what to say today, clothe your heart in patience and kindness—they never go out of style.',
    chapterSummary: 'Colossians 3 portrays the renewed life in Christ marked by compassion, forgiveness, and peace.',
  },
  {
    reference: 'Psalm 37:4',
    text: 'Delight thyself also in the Lord; and he shall give thee the desires of thine heart.',
    reflection: 'As we find our joy in God first, He reshapes our deepest desires toward what is whole and lasting.',
    chapterSummary: 'Psalm 37 encourages patient faithfulness rather than envy, trusting God’s steady vindication of the righteous.',
  },
  {
    reference: 'Romans 15:13',
    text: 'Now the God of hope fill you with all joy and peace in believing, that ye may abound in hope, through the power of the Holy Ghost.',
    reflection: 'Hope is not wishful thinking; it is a gift poured into believing hearts by the God who keeps every promise.',
    chapterSummary: 'Romans 15 closes the letter’s core teaching with a benediction of unity, joy, peace, and overflowing hope.',
  },
  {
    reference: 'Psalm 139:14',
    text: 'I will praise thee; for I am fearfully and wonderfully made: marvellous are thy works; and that my soul knoweth right well.',
    reflection: 'You are not an afterthought or an accident; you are crafted with intention and known completely by God.',
    chapterSummary: 'Psalm 139 marvels at God’s intimate knowledge of every person—from creation onward—and His constant presence.',
  },
  {
    reference: 'Galatians 6:9',
    text: 'And let us not be weary in well doing: for in due season we shall reap, if we faint not.',
    reflection: 'Quiet faithfulness rarely looks dramatic while seeds are underground, yet the harvest always arrives in season.',
    chapterSummary: 'Galatians 6 urges gentle restoration, shared burdens, and steady perseverance in doing good.',
  },
  {
    reference: 'Psalm 103:12',
    text: 'As far as the east is from the west, so far hath he removed our transgressions from us.',
    reflection: 'Forgiveness in Christ is not a partial erase—it is a total distance that mercy creates so you can walk forward free.',
    chapterSummary: 'Psalm 103 summons the soul to remember all the Lord’s benefits, especially His compassionate forgiveness.',
  },
  {
    reference: 'John 16:33',
    text: 'In the world ye shall have tribulation: but be of good cheer; I have overcome the world.',
    reflection: 'Christ never hid the reality of trouble, yet He anchored our courage in a victory already won.',
    chapterSummary: 'Closing His farewell discourse, Jesus offers lasting reassurance to His disciples before facing the cross.',
  },
  {
    reference: 'Psalm 147:3',
    text: 'He healeth the broken in heart, and bindeth up their wounds.',
    reflection: 'The same God who calls the stars by name bends down tenderly to mend quiet, unseen aches.',
    chapterSummary: 'Psalm 147 praises the Lord for both cosmic majesty and gentle care toward the humble and hurting.',
  },
];

export function getRotatedVerseForDate(dateKey: string): DailyVerseRecord {
  const dayOfYear = getDayOfYearFromKey(dateKey);
  const idx = ((dayOfYear - 1) % CURATED_DAILY_VERSES.length + CURATED_DAILY_VERSES.length) % CURATED_DAILY_VERSES.length;
  const pick = CURATED_DAILY_VERSES[idx];
  return {
    id: `daily-auto-${dateKey}`,
    reference: pick.reference,
    text: pick.text,
    reflection: pick.reflection,
    chapterSummary: pick.chapterSummary,
    scheduledDate: dateKey,
    isToday: true,
  };
}

export type TodayVerseSource = 'scheduled' | 'gemini' | 'rotation';

export function resolveTodayVerse(
  dailyVerses: DailyVerseRecord[],
  autoDailyVerse: DailyVerseRecord | null,
  dateKey: string = getLocalDateKey()
): { verse: DailyVerseRecord; source: TodayVerseSource } {
  // 1. Admin verse explicitly scheduled for today's calendar date
  const exactDateMatches = dailyVerses.filter((v) => v.scheduledDate === dateKey);
  if (exactDateMatches.length > 0) {
    const picked = exactDateMatches.find((v) => v.isToday) || exactDateMatches[0];
    return { verse: picked, source: 'scheduled' };
  }

  // 2. Server-generated daily verse for today (AI-generated once per day and cached)
  if (autoDailyVerse && autoDailyVerse.scheduledDate === dateKey && autoDailyVerse.text.trim()) {
    return { verse: autoDailyVerse, source: 'gemini' };
  }

  // 3. Built-in curated daily rotation (changes automatically every day at midnight)
  return { verse: getRotatedVerseForDate(dateKey), source: 'rotation' };
}
