import type { BoardMode, Locale, SpecialId, UpgradeId, WeaponId } from '../../../native/protocol';
import type { FixedAchievement, Tier } from './achievements';
import type { StageId } from './stages';
import type { BossKind, PickupKind, Verse } from './types';

interface NamedDesc {
  name: string;
  desc: string;
}

export interface Strings {
  locale: Locale;
  thousands: string;
  title1: string;
  title2: string;
  tagline: Verse;
  play: string;
  /** Title screen's Play button with a run in progress. */
  continueRun: (wave: number) => string;
  /** Play, with a Hardcore run in progress. */
  continueHardcore: (wave: number) => string;
  /** Fresh Hardcore: a Hardcore run from nothing, with its own progress until Game Over. */
  fresh: {
    /** The mode's name on its button and badges. */
    name: string;
    rules: string;
    best: (score: string) => string;
    continueRun: (wave: number) => string;
    /** Highscores: show only Fresh runs (Hardcore list). */
    filter: string;
    /** Highscores: next to an entry from a Fresh run. */
    mark: string;
    ranked: (rank: string, total: string) => string;
    kept: (best: string, rank: string, total: string) => string;
  };
  /** Hardcore: open once everything is maxed; one life, no shield. */
  hardcore: {
    hud: string;
    /** The choice when a new game starts (once Hardcore is open). */
    newGame: string;
    normal: string;
    name: string;
    rules: string;
    best: (score: string) => string;
    unlockedTitle: string;
    unlockedBody: string;
  };
  /** Achievements: the screen (earned ones only) and the note when one is earned. */
  ach: {
    title: string;
    /** Above the name when one is earned. */
    unlocked: string;
    none: string;
    tiers: Record<Tier, string>;
    list: Record<FixedAchievement, NamedDesc>;
    /** A weapon at its highest level. */
    weapon: (weapon: string) => string;
    weaponDesc: string;
    /** A boss defeated (a Roman numeral follows from its second round on). */
    boss: Record<BossKind, string>;
    bossDesc: (wave: number) => string;
  };
  /** Player ID & backup: the online identity and the progress backup. */
  online: {
    link: string;
    title: string;
    intro: string;
    create: string;
    creating: string;
    haveCode: string;
    restore: string;
    id: string;
    code: string;
    codeNote: string;
    copy: string;
    copied: string;
    copyText: (id: string, code: string) => string;
    auto: string;
    lastBackup: (when: string) => string;
    never: string;
    backupNow: string;
    backingUp: string;
    backedUp: string;
    backupFailed: string;
    conflict: string;
    takeOther: string;
    overwrite: string;
    forget: string;
    forgetConfirm: string;
    forgotten: string;
    restoreIntro: string;
    restoreBtn: string;
    checking: string;
    badFormat: string;
    wrong: string;
    confirmTitle: string;
    from: (when: string) => string;
    replaces: string;
    noBackup: string;
    useId: string;
    restored: string;
  };
  /** The online highscore list. */
  lb: {
    title: string;
    tabs: Record<BoardMode, string>;
    /** Game Over: the name entry. */
    enter: string;
    namePlaceholder: string;
    submit: string;
    sending: string;
    publicNote: string;
    nameRule: string;
    nameBlocked: string;
    slow: string;
    offline: string;
    ranked: (rank: string, total: string) => string;
    kept: (best: string, rank: string, total: string) => string;
    cheat: string;
    loading: string;
    loadError: string;
    retry: string;
    empty: string;
    entries: (n: number) => string;
    remove: string;
    removeConfirm: string;
    removed: string;
    report: string;
    reportSubject: string;
  };
  armory: string;
  sound: string;
  music: string;
  haptics: string;
  flashes: string;
  /** Setting: one-hand controls (one stick: slide to move, pull down to shoot). */
  oneHand: string;
  resume: string;
  restart: string;
  toTitle: string;
  /** Pause menu: leaving or restarting a wave in play costs a life; `last`: it is the last one. */
  leaveCost: (last: boolean) => string;
  exit: string;
  back: string;
  nextWave: (n: number) => string;
  playAgain: string;
  best: string;
  score: string;
  wave: (n: number) => string;
  waveShort: string;
  talents: string;
  paused: string;
  gameOver: string;
  gameOverVerse: Verse;
  newHigh: string;
  reachedWave: (n: number) => string;
  waveCleared: string;
  perfect: string;
  redeemed: string;
  accuracy: string;
  waveBonus: string;
  perfectBonus: string;
  talentsEarned: string;
  /** Tally: Talents beyond a full purse became score. */
  overflowLabel: string;
  armoryTitle: string;
  armoryVerse: Verse;
  tabUpgrades: string;
  tabWeapons: string;
  max: string;
  equip: string;
  equipped: string;
  upgrades: Record<UpgradeId, NamedDesc & { ref: string; stat: string }>;
  chargeLabel: string;
  owned: string;
  weapons: Record<WeaponId, NamedDesc & { charge: string }>;
  /** Weapon perks unlocked at levels 5, 7 and 9. */
  perks: Record<WeaponId, [string, string, string]>;
  perkAt: (level: number, perk: string) => string;
  /** Armory, weapons tab. */
  chargeStat: string;
  pierces: string;
  pierceAll: string;
  weaponUnlockHint: string;
  /** Armory, specials tab (one special per wave, fired by tapping both sticks). */
  tabSpecials: string;
  specials: Record<SpecialId, NamedDesc & { ref: string }>;
  specialsNote: string;
  /** Armory, after specialsNote: how to fire a special (two sticks / one hand). */
  specialsFire: string;
  specialsFireOneHand: string;
  specialReady: string;
  specialLasts: (seconds: number) => string;
  specialInstant: string;
  /** Armory: charges of the armed special, e.g. "Charges 2/3". */
  specialCharges: (n: number, max: number) => string;
  /** In-game reminder while a bought special waits to be used (two sticks / one hand). */
  specialHint: string;
  specialHintOneHand: string;
  /** All or Nothing: buy button, the stake (Armory), the in-game reminder, the outcome. */
  allInBuy: string;
  allInStake: (talents: string, fee: string) => string;
  allInHint: (talents: string) => string;
  allInLost: (talents: string) => string;
  /** Armory, bank tab. */
  tabBank: string;
  bankVerse: Verse;
  bankNote: string;
  bankBalance: string;
  bankRate: (percent: string) => string;
  bankNext: (talents: string) => string;
  /** The withdrawal fee, e.g. "Withdrawing costs 10%". */
  bankFee: (percent: string) => string;
  bankDeposit: string;
  bankWithdraw: string;
  /** Bank card: the limits of bank and purse. */
  bankCaps: (max: string) => string;
  /** Wave tally: the bank's interest for this wave. */
  bankInterest: string;
  pickups: Record<PickupKind, string>;
  noLight: string;
  darknessAdvances: string;
  shieldBroken: string;
  combo: (n: number) => string;
  moveHint: string;
  fireHint: string;
  /** Tutorial, one-hand controls: under moveHint. */
  fireHintOneHand: string;
  light: string;
  /** Boss name, intro/fallen verses and the titles of phases II, III, … */
  bosses: Record<BossKind, { name: string; intro: Verse; fallen: Verse; phases: string[] }>;
  bossPhase: (n: string) => string;
  verses: Verse[];
  affordable: string;
  resetProgress: string;
  pickupLost: string;
  wardHint: string;
  chapter: (roman: string) => string;
  scrollName: string;
  scrollCaught: string;
  quizTitle: string;
  quizIntro: string;
  quizVerse: Verse;
  quizRight: string;
  quizWrong: string;
  quizTimeUp: string;
  quizAnswerWas: (answer: string) => string;
  quizReward: (upgrade: string) => string;
  quizRewardShort: (upgrade: string) => string;
  quizRewardTalents: (n: number) => string;
  /** The quiz's rare offer: a free All or Nothing round, to accept or decline. */
  offerTitle: string;
  offerBody: (talents: string) => string;
  offerAccept: string;
  offerDecline: string;
  offerTaken: (talents: string) => string;
  /** Tally line for an accepted offer. */
  offerTakenShort: string;
  /** Armory card of a free All or Nothing round: its stake, no fee. */
  allInStakeFree: (talents: string) => string;
  /** All or Nothing can't be played at or below its last wave: from which wave it can again. */
  allInFrom: (wave: number) => string;
  /** Blessings once everything is maxed. */
  boons: Record<'life' | 'shield' | 'manna', string>;
  /** A blessing that brought a free special for the next wave: long (quiz card) and short. */
  blessSpecial: (special: string) => string;
  blessSpecialShort: (special: string) => string;
  quizPenalty: string;
  quizPenaltyShort: string;
  /** Hardcore: the warning on the quiz card, and the result of a wrong answer (the run ends). */
  quizHardcore: string;
  quizPenaltyHardcore: string;
  /** Tally: Hardcore's multiplier on the wave's Talents (×2). */
  hardcoreTalents: (mult: number) => string;
  quizLabel: string;
  noShieldWave: string;
  shieldLocked: string;
  continue: string;
  calfBlessing: string;
  calfLabel: string;
  capsuleFaded: (weapon: string) => string;
  releaseCharge: string;
  overcharged: string;
  brimstoneHint: string;
  sheltered: string;
  arcadeBadge: string;
  /** Cheat mode (a secret on the title screen, for testing). */
  cheat: {
    badge: string;
    hud: string;
    title: string;
    note: string;
    open: string;
    rich: (talents: string) => string;
    invincible: string;
    skip: string;
    startWave: string;
    boss: (name: string) => string;
    clearWave: string;
    leave: string;
  };
  updateReady: string;
  /** Asked once when Play / Continue / Resume / Next wave is pressed while an update waits. */
  updatePromptTitle: string;
  updatePromptBody: string;
  updateNow: string;
  updateLater: string;
  imprint: string;
  privacy: string;
  install: {
    title: string;
    checking: string;
    ready: string;
    button: string;
    later: string;
    close: string;
    manualTitle: string;
    manual: Record<'ios' | 'firefox' | 'safari' | 'other', string>;
    already: string;
    successTitle: string;
    successText: string;
    successButton: string;
  };
  /** Asked once at the first Play on a touch screen. */
  controls: {
    title: string;
    two: string;
    twoText: string;
    one: string;
    oneText: string;
    later: string;
  };
  /** "Get the app" card on the website (phones) and the APK update offer in the app. */
  apps: {
    title: string;
    android: string;
    ios: string;
    play: string;
    appStore: string;
    apk: string;
    apkNote: (version: string, mb: number) => string;
    browser: string;
    never: string;
    updateTitle: string;
    updateText: (version: string, mb: number) => string;
    updateButton: string;
    later: string;
  };
  stages: Record<StageId, { name: string; verse: Verse }>;
  resetTitle: string;
  resetBody: string;
  resetConfirm: string;
  cancel: string;
}

const en: Strings = {
  locale: 'en',
  thousands: ',',
  title1: 'FAITH',
  title2: 'INVADERS',
  tagline: { t: 'Put on the armour of light', r: 'Romans 13:12' },
  play: 'Play',
  continueRun: (w) => `Continue · Wave ${w}`,
  continueHardcore: (w) => `Continue · Hardcore · Wave ${w}`,
  fresh: {
    name: 'Fresh Hardcore',
    rules:
      'Fresh Hardcore starts from nothing: no upgrades, only Light Bolts, no Talents. What you earn on the way is yours for this run. Afterwards all your progress is back.',
    best: (n) => `Fresh best: ${n}`,
    continueRun: (w) => `Continue · Fresh · Wave ${w}`,
    filter: 'Fresh runs only',
    mark: 'Fresh run',
    ranked: (r, t) => `Fresh: rank ${r} of ${t}!`,
    kept: (b, r, t) => `Your Fresh best, ${b}, stays at rank ${r} of ${t}.`,
  },
  hardcore: {
    hud: 'HARDCORE',
    newGame: 'New game',
    normal: 'Normal',
    name: 'Hardcore',
    rules:
      'One life, no shield: the first hit ends the run, and so does a wrong quiz answer. In return, a wave’s Talents count double (not bank interest or All or Nothing). Hardcore has its own highscore list.',
    best: (n) => `Hardcore best: ${n}`,
    unlockedTitle: 'Hardcore unlocked!',
    unlockedBody: 'Everything is maxed. Start a new game in Hardcore: one life, no shield.',
  },
  ach: {
    title: 'Achievements',
    unlocked: 'Achievement unlocked',
    none: 'No achievements yet.',
    tiers: { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', platinum: 'Platinum' },
    list: {
      hardcore100: { name: 'Crown of Life', desc: 'Cleared wave 100 in Hardcore.' },
      hardcore: { name: 'The Narrow Way', desc: 'Unlocked Hardcore.' },
      maxed: { name: 'Thoroughly Equipped', desc: 'Every weapon and every upgrade at the highest level.' },
      rich: { name: 'Barns Filled With Plenty', desc: 'A full purse and a full bank: 9,999 Talents each.' },
      armor: {
        name: 'The Whole Armor of God',
        desc: 'Shield of Faith, Breastplate of Righteousness, Sandals of Peace and Two-Edged Sword at the highest level.',
      },
      steward: { name: 'Good and Faithful Servant', desc: 'Faithful Steward at the highest level.' },
      perfect: { name: 'Without Blemish', desc: 'Cleared a wave without being hit.' },
      interest: { name: 'With Interest', desc: 'The bank paid interest after a wave for the first time.' },
      allin: { name: 'Bread Upon the Waters', desc: 'Won All or Nothing for the first time.' },
      overcharge: { name: 'Pride Goes Before a Fall', desc: 'Held the charge too long and burst.' },
      wave1: { name: 'The Last Shall Be First', desc: 'Game Over on wave 1.' },
      start: { name: 'Here Am I', desc: 'You opened the game. That’s it. That’s the achievement.' },
    },
    weapon: (w) => `${w}, Perfected`,
    weaponDesc: 'Upgraded to the highest level.',
    boss: {
      goliath: 'Goliath Has Fallen',
      apollyon: 'Back to the Pit',
      chariot: 'Chariots in the Sea',
      image: 'The Image Shattered',
      dragon: 'The Dragon Cast Out',
      leviathan: 'Leviathan Hooked',
      beast: 'The Beast Overcome',
    },
    bossDesc: (w) => `Defeated on wave ${w}.`,
  },
  online: {
    link: 'Player ID & backup',
    title: 'Player ID & backup',
    intro:
      'Get a player ID and a recovery code. Your progress is then backed up on our server, and the code brings it back on another device or after reinstalling.',
    create: 'Create player ID',
    creating: 'Creating…',
    haveCode: 'Already have a code?',
    restore: 'Restore progress',
    id: 'Player ID',
    code: 'Recovery code',
    codeNote: 'Keep the code secret and write it down: with it, anyone can take over your progress.',
    copy: 'Copy',
    copied: 'Copied.',
    copyText: (id, code) => `Faith Invaders · Player ID ${id} · Recovery code ${code}`,
    auto: 'Back up automatically',
    lastBackup: (when) => `Last backup: ${when}`,
    never: 'Not backed up yet',
    backupNow: 'Back up now',
    backingUp: 'Backing up…',
    backedUp: 'Backed up.',
    backupFailed: 'Couldn’t reach the server. Try again later.',
    conflict: 'Another device has backed up this player ID since. Keep that progress, or back up this device over it?',
    takeOther: 'Restore the other device’s progress',
    overwrite: 'Back up this device',
    forget: 'Delete player ID and backup',
    forgetConfirm: 'Tap again to delete everything',
    forgotten: 'Player ID, backup and highscore entries deleted.',
    restoreIntro: 'Enter the player ID and recovery code of your backup.',
    restoreBtn: 'Restore',
    checking: 'Checking…',
    badFormat: 'The ID has 8 characters, the code 12.',
    wrong: 'Player ID or code is wrong.',
    confirmTitle: 'Restore this progress?',
    from: (when) => `Backup of ${when}`,
    replaces: 'It replaces the progress and player ID on this device.',
    noBackup: 'This player ID has no backed-up progress yet. Use it on this device anyway? Its highscore entries come with it.',
    useId: 'Use this ID',
    restored: 'Progress restored.',
  },
  lb: {
    title: 'Highscores',
    tabs: { standard: 'Normal', arcade: 'Arcade', hardcore: 'Hardcore' },
    enter: 'Highscore list',
    namePlaceholder: 'Your name',
    submit: 'Submit',
    sending: 'Sending…',
    publicNote: 'Your name and score will be shown publicly.',
    nameRule: 'Use 2–16 letters or digits.',
    nameBlocked: 'Please choose another name.',
    slow: 'Too many tries. Please wait a few minutes.',
    offline: 'Couldn’t reach the highscore list. Try again later.',
    ranked: (r, t) => `Rank ${r} of ${t}!`,
    kept: (b, r, t) => `Your best, ${b}, stays at rank ${r} of ${t}.`,
    cheat: 'Cheat mode: no entry in the highscore list.',
    loading: 'Loading…',
    loadError: 'Couldn’t load the highscore list.',
    retry: 'Try again',
    empty: 'No entries yet. Be the first!',
    entries: (n) => (n === 1 ? '1 entry' : `${fmt(n)} entries`),
    remove: 'Remove my entry',
    removeConfirm: 'Tap again to remove it',
    removed: 'Your entry was removed.',
    report: 'Report a name',
    reportSubject: 'Faith Invaders: offensive name in the highscore list',
  },
  armory: 'Armory',
  sound: 'Sound',
  music: 'Music',
  haptics: 'Vibration',
  flashes: 'Flashes',
  oneHand: 'One-hand controls',
  resume: 'Resume',
  restart: 'Restart wave',
  toTitle: 'Main menu',
  leaveCost: (last) => (last ? 'Your last life: leaving or restarting the wave now ends the run.' : 'Leaving or restarting the wave costs a life.'),
  exit: 'Exit',
  back: 'Back',
  nextWave: (n) => `Wave ${n}`,
  playAgain: 'Play again',
  best: 'Best',
  score: 'Score',
  wave: (n) => `WAVE ${n}`,
  waveShort: 'Wave',
  talents: 'Talents',
  paused: 'Paused',
  gameOver: 'Cast down, but not destroyed',
  gameOverVerse: { t: 'Cast down, but not destroyed.', r: '2 Corinthians 4:9' },
  newHigh: 'New high score!',
  reachedWave: (n) => `Reached wave ${n}`,
  waveCleared: 'WAVE CLEARED',
  perfect: 'PERFECT',
  redeemed: 'Redeemed',
  accuracy: 'Accuracy',
  waveBonus: 'Wave bonus',
  perfectBonus: 'Perfect bonus',
  talentsEarned: 'Talents earned',
  overflowLabel: 'Purse full: to score',
  armoryTitle: 'The Armory',
  armoryVerse: {
    t: 'Thou hast been faithful over a few things, I will make thee ruler over many things.',
    r: 'Matthew 25:21',
  },
  tabUpgrades: 'Upgrades',
  chargeLabel: 'Hold to charge',
  owned: 'Owned',
  tabWeapons: 'Weapons',
  max: 'MAX',
  equip: 'Equip',
  equipped: 'Equipped',
  upgrades: {
    shield: { name: 'Shield of Faith', desc: '+1 shield charge', ref: 'Eph 6:16', stat: 'Shields' },
    armor: { name: 'Breastplate of Righteousness', desc: '+1 life', ref: 'Eph 6:14', stat: 'Lives' },
    oil: { name: 'Lamp Oil', desc: 'More Light, faster regeneration', ref: 'Matt 25:4', stat: 'Light' },
    trumpets: { name: 'Trumpets of Jericho', desc: '+1 consecutive shot, faster reload', ref: 'Josh 6:20', stat: 'Shots in a row' },
    sword: { name: 'Two-Edged Sword', desc: '+25% damage and charge power', ref: 'Heb 4:12', stat: 'Damage' },
    sandals: { name: 'Sandals of Peace', desc: 'Faster and more agile', ref: 'Eph 6:15', stat: 'Speed' },
    crook: { name: "Shepherd's Crook", desc: 'Draws pickups toward you', ref: 'Ps 23:4', stat: 'Reach' },
    steward: { name: 'Faithful Steward', desc: '+0.8% bank interest per wave', ref: 'Matt 25:27', stat: 'Interest' },
  },
  weapons: {
    bolt: { name: 'Light Bolts', desc: 'Swift bolts of light.', charge: 'Charge: piercing Glory Orb' },
    laser: { name: 'Ray of Glory', desc: 'An instant beam of light.', charge: 'Charge: holy beam that pierces the ranks' },
    seekers: { name: 'Dove Seekers', desc: 'Doves that seek out the darkness.', charge: 'Charge: a whole flock' },
    scatter: { name: "Sower's Seeds", desc: 'Scatters seeds in a fan.', charge: 'Charge: a wide harvest burst' },
  },
  perks: {
    bolt: ['Bolts fly through one more enemy', 'Three bolts per shot', 'The Glory Orb ends in a holy explosion'],
    laser: ['Stronger beam with every level', 'Wider beam', 'Pulses pierce one more enemy'],
    seekers: ['Faster doves', 'Two doves per shot', 'Three doves that fly through one more enemy'],
    scatter: ['Seeds explode and split (splinters 10%)', 'Five seeds per shot, splinters 25%', 'Bigger explosions, splinters 50%'],
  },
  perkAt: (l, perk) => `Level ${l}: ${perk}`,
  chargeStat: 'Charge power',
  pierces: 'Pierces',
  pierceAll: 'all',
  weaponUnlockHint: 'Buy it to unlock 4 upgrades',
  tabSpecials: 'Specials',
  specials: {
    jar: { name: "Widow's Oil", desc: 'The jar never runs dry: your Light is full again', ref: '1 Kings 17:16' },
    tower: { name: 'Strong Tower', desc: 'Nothing can hurt you, and your shields stay whole', ref: 'Prov 18:10' },
    skyfire: { name: 'Fire from Heaven', desc: 'Burns up all enemy fire and rains fire on every enemy (not bosses)', ref: '1 Kings 18:38' },
    samson: { name: "Samson's Strength", desc: 'Your weapon does double damage', ref: 'Judg 16:28' },
    mirror: { name: 'Two by Two', desc: 'A mirrored Dove flies on the other side and does all you do', ref: 'Gen 7:9' },
    allin: {
      name: 'All or Nothing',
      desc: 'Stakes all your Talents on the next wave, for a fee that is gone either way and rises by 100 every time you play: clear the wave for +50%, perfectly for +100%. Fall, and they are gone. Works by itself.',
      ref: 'Mark 12:44',
    },
  },
  specialsNote: 'One special per wave, bought for the next wave only: up to 2 charges of the same one. Unused charges are gone when the wave ends.',
  specialsFire: 'To fire one: let go of both sticks, then tap both at once, or tap its icon in the panel.',
  specialsFireOneHand: 'To fire one: tap its icon in the panel.',
  specialReady: 'READY',
  specialLasts: (s) => `Lasts ${s} s`,
  specialInstant: 'Instant',
  specialCharges: (n, max) => `Charges ${n}/${max}`,
  specialHint: 'Tap both sticks at once',
  specialHintOneHand: 'Tap its icon in the panel',
  allInBuy: 'All',
  allInStake: (n, fee) => `Stake: ${n} Talents · fee ${fee}`,
  allInHint: (n) => `${n} Talents at stake`,
  allInLost: (n) => `All or Nothing: ${n} Talents lost`,
  tabBank: 'Bank',
  bankVerse: {
    t: 'Thou oughtest therefore to have put my money to the exchangers, and then at my coming I should have received mine own with usury.',
    r: 'Matthew 25:27',
  },
  bankNote: 'After every wave you clear, the bank pays you interest in Talents to spend. Deposit them too, and they earn interest as well. Taking them out costs a fee. The bank holds up to 9,999 Talents and your purse up to 9,999; what you earn beyond a full purse turns into score. The bank is never lost, not even when you fall. The Faithful Steward (Upgrades) raises the rate.',
  bankBalance: 'In the bank',
  bankRate: (p) => `Interest: ${p} per wave cleared`,
  bankNext: (n) => `Next wave cleared: +${n}`,
  bankFee: (p) => `Withdrawing costs ${p}`,
  bankDeposit: 'Deposit',
  bankWithdraw: 'Withdraw',
  bankCaps: (m) => `Holds up to ${m} · purse up to ${m}`,
  bankInterest: 'Bank interest',
  pickups: {
    manna: 'MANNA',
    shield: 'SHIELD +1',
    wings: 'EAGLE WINGS',
    fire: 'TONGUES OF FIRE',
    loaves: 'LOAVES & FISHES',
    grace: '+1 LIFE',
    w_bolt: 'LIGHT BOLTS',
    w_laser: 'RAY OF GLORY',
    w_seekers: 'DOVE SEEKERS',
    w_scatter: "SOWER'S SEEDS",
    silver: '+1',
    gold: '+5',
  },
  noLight: 'NO LIGHT',
  darknessAdvances: 'THE DARKNESS ADVANCES',
  shieldBroken: 'SHIELD DOWN',
  combo: (n) => `COMBO ×${n}`,
  moveHint: 'Slide to move',
  fireHint: 'Tap to shoot · hold to charge',
  fireHintOneHand: 'Pull down to shoot · hold to charge',
  light: 'LIGHT',
  bosses: {
    goliath: {
      name: 'GOLIATH',
      intro: { t: 'I come to thee in the name of the LORD of hosts.', r: '1 Samuel 17:45' },
      fallen: { t: "For the battle is the LORD's.", r: '1 Samuel 17:47' },
      phases: ["A SPEAR LIKE A WEAVER'S BEAM", 'THE SHIELD BEARER'],
    },
    apollyon: {
      name: 'APOLLYON',
      intro: { t: 'And there came out of the smoke locusts upon the earth: and unto them was given power, as the scorpions of the earth have power.', r: 'Revelation 9:3' },
      fallen: { t: 'Behold, I give unto you power to tread on serpents and scorpions, and over all the power of the enemy.', r: 'Luke 10:19' },
      phases: ['THE SMOKE OF THE PIT', 'ABADDON'],
    },
    chariot: {
      name: "PHARAOH'S CHARIOTS",
      intro: { t: 'The LORD shall fight for you, and ye shall hold your peace.', r: 'Exodus 14:14' },
      fallen: { t: 'I will sing unto the LORD, for he hath triumphed gloriously: the horse and his rider hath he thrown into the sea.', r: 'Exodus 15:1' },
      phases: ['THE WHEELS COME OFF', 'THE WATERS RETURN'],
    },
    image: {
      name: 'THE GREAT IMAGE',
      intro: { t: 'Thou, O king, sawest, and behold a great image.', r: 'Daniel 2:31' },
      fallen: { t: 'And the stone that smote the image became a great mountain, and filled the whole earth.', r: 'Daniel 2:35' },
      phases: ['LEGS OF IRON', 'BELLY OF BRASS', 'BREAST OF SILVER', 'HEAD OF GOLD'],
    },
    dragon: {
      name: 'THE DRAGON',
      intro: {
        t: 'And they overcame him by the blood of the Lamb, and by the word of their testimony.',
        r: 'Revelation 12:11',
      },
      fallen: { t: 'O death, where is thy sting? O grave, where is thy victory?', r: '1 Corinthians 15:55' },
      phases: ['THE GREAT RED DRAGON', 'CAST OUT'],
    },
    leviathan: {
      name: 'LEVIATHAN',
      intro: { t: 'Canst thou draw out leviathan with an hook?', r: 'Job 41:1' },
      fallen: { t: 'The LORD on high is mightier than the noise of many waters, yea, than the mighty waves of the sea.', r: 'Psalm 93:4' },
      phases: ['THE DEEP BOILS', 'THE HEADS OF LEVIATHAN'],
    },
    beast: {
      name: 'THE BEAST',
      intro: { t: 'I stood upon the sand of the sea, and saw a beast rise up out of the sea, having seven heads and ten horns.', r: 'Revelation 13:1' },
      fallen: { t: 'These shall make war with the Lamb, and the Lamb shall overcome them: for he is Lord of lords, and King of kings.', r: 'Revelation 17:14' },
      phases: ['SIX HEADS', 'FIVE HEADS', 'FOUR HEADS', 'THREE HEADS', 'TWO HEADS', 'THE LAST HEAD'],
    },
  },
  bossPhase: (n) => `PHASE ${n}`,
  verses: [
    { t: 'The light shineth in darkness; and the darkness comprehended it not.', r: 'John 1:5' },
    { t: 'Put on the whole armour of God, that ye may be able to stand against the wiles of the devil.', r: 'Ephesians 6:11' },
    { t: 'Thy word is a lamp unto my feet, and a light unto my path.', r: 'Psalm 119:105' },
    { t: 'Be not overcome of evil, but overcome evil with good.', r: 'Romans 12:21' },
    { t: 'They shall mount up with wings as eagles; they shall run, and not be weary.', r: 'Isaiah 40:31' },
    { t: 'If God be for us, who can be against us?', r: 'Romans 8:31' },
    { t: 'The LORD is my light and my salvation; whom shall I fear?', r: 'Psalm 27:1' },
    { t: 'Ye are the light of the world. A city that is set on an hill cannot be hid.', r: 'Matthew 5:14' },
    { t: 'I can do all things through Christ which strengtheneth me.', r: 'Philippians 4:13' },
    { t: 'Resist the devil, and he will flee from you.', r: 'James 4:7' },
    { t: 'Greater is he that is in you, than he that is in the world.', r: '1 John 4:4' },
    { t: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.', r: '2 Timothy 1:7' },
    { t: 'Yea, though I walk through the valley of the shadow of death, I will fear no evil: for thou art with me.', r: 'Psalm 23:4' },
    { t: 'Be strong in the Lord, and in the power of his might.', r: 'Ephesians 6:10' },
    { t: 'Be strong and of a good courage; be not afraid: for the LORD thy God is with thee whithersoever thou goest.', r: 'Joshua 1:9' },
  ],
  affordable: 'Upgrade available',
  resetProgress: 'Reset progress',
  pickupLost: 'LOST',
  wardHint: 'Dark wards regenerate: keep hitting the same foe!',
  chapter: (r) => `CHAPTER ${r}`,
  scrollName: 'SCROLL OF WISDOM',
  scrollCaught: 'SCROLL CAUGHT! QUIZ AFTER THE WAVE',
  quizTitle: 'Scroll of Wisdom',
  quizIntro: 'Answer rightly and receive a blessing.',
  quizVerse: { t: 'The fear of the LORD is the beginning of wisdom.', r: 'Proverbs 9:10' },
  quizRight: 'Well done, good and faithful servant!',
  quizWrong: 'Not quite …',
  quizTimeUp: 'Time’s up …',
  quizAnswerWas: (a) => `The answer was: ${a}`,
  quizReward: (u) => `Blessing: ${u} +1 (permanent)`,
  quizRewardShort: (u) => `${u} +1`,
  quizRewardTalents: (n) => `Blessing: +${n} Talents`,
  offerTitle: 'A rare offer: All or Nothing, free',
  offerBody: (n) => `Stake all ${n} Talents in hand on the next wave, with no fee: clear it for +50%, perfectly for +100%. Fall, and they are gone. Say no, and you get a blessing instead.`,
  offerAccept: 'Accept',
  offerDecline: 'No, thanks',
  offerTaken: (n) => `All or Nothing: ${n} Talents at stake on the next wave`,
  offerTakenShort: 'All or Nothing, free (next wave)',
  allInStakeFree: (n) => `Stake: ${n} Talents · no fee`,
  allInFrom: (w) => `Played up to wave ${w - 1}: again from wave ${w}`,
  boons: { life: 'An extra life', shield: 'An extra shield charge', manna: 'Manna: Light refills faster' },
  blessSpecial: (s) => `Blessing: ${s} for the next wave`,
  blessSpecialShort: (s) => `${s} (next wave)`,
  quizPenalty: 'Your shield is broken for the next wave. The first hit counts!',
  quizPenaltyShort: 'No shield next wave',
  quizHardcore: 'Hardcore: a wrong answer ends the run!',
  quizPenaltyHardcore: 'In Hardcore a wrong answer ends the run.',
  hardcoreTalents: (m) => `Hardcore ×${m}`,
  quizLabel: 'Scroll of Wisdom',
  noShieldWave: 'NO SHIELD THIS WAVE: the first hit counts!',
  shieldLocked: 'NO SHIELD THIS WAVE',
  continue: 'Continue',
  calfBlessing: 'BLESSING:',
  calfLabel: 'Golden Calf',
  capsuleFaded: (w) => `${w.toUpperCase()} FADED`,
  releaseCharge: 'RELEASE!',
  overcharged: 'OVERCHARGED!',
  brimstoneHint: 'BRIMSTONE breaks all shields: hide behind a rock!',
  sheltered: 'SHELTERED',
  arcadeBadge: 'Arcade mode',
  cheat: {
    badge: 'Cheat mode · nothing is saved',
    hud: 'CHEAT',
    title: 'Cheat mode',
    note: 'Nothing is saved while cheat mode is on: no Talents, upgrades or records. Leave it and your real progress is back.',
    open: 'Cheats',
    rich: (n) => `${n} Talents`,
    invincible: 'Invincible',
    skip: '“Clear wave” in the pause menu',
    startWave: 'Start at wave',
    boss: (name) => `Boss: ${name}`,
    clearWave: 'Clear wave',
    leave: 'Leave cheat mode',
  },
  updateReady: '✨ New version available: tap to update',
  updatePromptTitle: 'A new version is ready',
  updatePromptBody: 'Update now? It only takes a moment, and your progress and your run are kept. Mid-wave, that wave starts over.',
  updateNow: 'Update now',
  updateLater: 'Later',
  imprint: 'Made by the grace of God and AI · by a servant of the Lord',
  privacy: 'Privacy',
  install: {
    title: 'Install the game',
    checking: 'One moment, getting the installer ready …',
    ready: 'Install “Faith Invaders” right on your device: start it from your home screen, full screen, even without internet.',
    button: 'Install now',
    later: 'Later',
    close: 'Close',
    manualTitle: 'How to install the game',
    manual: {
      ios: 'Tap the share icon in your browser bar (bottom on iPhone, top on iPad) and choose “Add to Home Screen”. That’s it: the game will sit right next to your other apps.',
      firefox: 'Open your browser’s menu and choose “Install” or “Add to Home screen”. After that the game starts like a real app.',
      safari: 'In the menu bar choose “File” and then “Add to Dock” (Safari 17 and newer). The game then runs in its own window.',
      other: 'Open your browser’s menu and choose “Install app” or “Add to Home screen”.',
    },
    already: 'By the way: if you have already installed the game, you will find it on your home screen, so you can simply close this window.',
    successTitle: 'Welcome home!',
    successText: 'The game is on your home screen now. Enjoy playing, and God bless!',
    successButton: 'Let’s go',
  },
  controls: {
    title: 'How do you want to play?',
    two: 'Two thumbs',
    twoText: 'Hold your phone with both hands: the left thumb moves, the right thumb shoots.',
    one: 'One hand',
    oneText: 'Hold your phone in one hand and let one thumb do it all: slide to move, pull down to shoot.',
    later: 'You can change this any time in the settings (“One-hand controls”).',
  },
  apps: {
    title: 'Get the app',
    android: 'Faith Invaders is also an app for Android. Install it and play full screen, right from your home screen.',
    ios: 'Faith Invaders is also an app for iPhone and iPad. Install it and play full screen, right from your home screen.',
    play: 'Google Play',
    appStore: 'App Store',
    apk: 'Download APK',
    apkNote: (v, mb) => `Version ${v} · ${mb} MB. Open the downloaded file to install it. Android asks once whether your browser may install apps.`,
    browser: 'Play in the browser',
    never: 'Don’t show this again',
    updateTitle: 'Update available',
    updateText: (v, mb) => `Version ${v} of the app is ready (${mb} MB). Download it and open the file to install it. Your progress stays.`,
    updateButton: 'Download update',
    later: 'Later',
  },
  stages: {
    bethlehem: { name: 'Night of Bethlehem', verse: { t: 'When they saw the star, they rejoiced with exceeding great joy.', r: 'Matthew 2:10' } },
    wilderness: { name: 'The Wilderness', verse: { t: 'The voice of him that crieth in the wilderness, Prepare ye the way of the LORD.', r: 'Isaiah 40:3' } },
    sea: { name: 'The Red Sea', verse: { t: 'The LORD caused the sea to go back by a strong east wind … and the waters were divided.', r: 'Exodus 14:21' } },
    sinai: { name: 'Mount Sinai', verse: { t: 'There were thunders and lightnings, and a thick cloud upon the mount, and the voice of the trumpet exceeding loud.', r: 'Exodus 19:16' } },
    zion: { name: 'New Jerusalem', verse: { t: 'I John saw the holy city, new Jerusalem, coming down from God out of heaven.', r: 'Revelation 21:2' } },
  },
  resetTitle: 'Start over?',
  resetBody: 'All talents, upgrades, weapons and your best score will be reset. Your achievements stay. The next game starts at wave\u00a01. This cannot be undone.',
  resetConfirm: 'Reset',
  cancel: 'Cancel',
};

const de: Strings = {
  locale: 'de',
  thousands: '.',
  title1: 'FAITH',
  title2: 'INVADERS',
  tagline: { t: 'Lasset uns anlegen die Waffen des Lichts', r: 'Römer 13,12' },
  play: 'Spielen',
  continueRun: (w) => `Weiter · Welle ${w}`,
  continueHardcore: (w) => `Weiter · Hardcore · Welle ${w}`,
  fresh: {
    name: 'Hardcore-Neuanfang',
    rules:
      'Der Neuanfang beginnt bei null: keine Verbesserungen, nur Lichtpfeile, keine Talente. Was du unterwegs verdienst, gehört dir für diesen Lauf. Danach ist dein ganzer Fortschritt wieder da.',
    best: (n) => `Neuanfang-Rekord: ${n}`,
    continueRun: (w) => `Weiter · Neuanfang · Welle ${w}`,
    filter: 'Nur Neuanfänge',
    mark: 'Neuanfang',
    ranked: (r, t) => `Neuanfang: Platz ${r} von ${t}!`,
    kept: (b, r, t) => `Dein Neuanfang-Rekord von ${b} bleibt auf Platz ${r} von ${t}.`,
  },
  hardcore: {
    hud: 'HARDCORE',
    newGame: 'Neues Spiel',
    normal: 'Normal',
    name: 'Hardcore',
    rules:
      'Ein Leben, kein Schild: Der erste Treffer beendet den Lauf, eine falsche Quiz-Antwort auch. Dafür zählen die Talente einer Welle doppelt (nicht Bankzinsen und Alles oder nichts). Hardcore hat eine eigene Bestenliste.',
    best: (n) => `Hardcore-Rekord: ${n}`,
    unlockedTitle: 'Hardcore freigeschaltet!',
    unlockedBody: 'Alles ist ausgebaut. Starte ein neues Spiel in Hardcore: ein Leben, kein Schild.',
  },
  ach: {
    title: 'Erfolge',
    unlocked: 'Erfolg freigeschaltet',
    none: 'Noch keine Erfolge.',
    tiers: { bronze: 'Bronze', silver: 'Silber', gold: 'Gold', platinum: 'Platin' },
    list: {
      hardcore100: { name: 'Die Krone des Lebens', desc: 'Welle 100 in Hardcore geschafft.' },
      hardcore: { name: 'Der schmale Weg', desc: 'Hardcore freigeschaltet.' },
      maxed: { name: 'Zu allem gerüstet', desc: 'Jede Waffe und jede Verbesserung auf der höchsten Stufe.' },
      rich: { name: 'Volle Scheunen', desc: 'Voller Beutel und volle Bank: je 9.999 Talente.' },
      armor: {
        name: 'Die ganze Waffenrüstung Gottes',
        desc: 'Schild des Glaubens, Panzer der Gerechtigkeit, Schuhe des Friedens und Zweischneidiges Schwert auf der höchsten Stufe.',
      },
      steward: { name: 'Du guter und treuer Knecht', desc: 'Treuer Haushalter auf der höchsten Stufe.' },
      perfect: { name: 'Ohne Fehl', desc: 'Eine Welle geschafft, ohne getroffen zu werden.' },
      interest: { name: 'Mit Zinsen', desc: 'Die Bank hat zum ersten Mal nach einer Welle Zinsen gezahlt.' },
      allin: { name: 'Brot über das Wasser', desc: 'Zum ersten Mal Alles oder nichts gewonnen.' },
      overcharge: { name: 'Hochmut kommt vor dem Fall', desc: 'Die Ladung zu lange gehalten und geplatzt.' },
      wave1: { name: 'Die Letzten werden die Ersten sein', desc: 'Game Over in Welle 1.' },
      start: { name: 'Hier bin ich', desc: 'Du hast das Spiel geöffnet. Das war’s. Das ist der Erfolg.' },
    },
    weapon: (w) => `${w}, vollendet`,
    weaponDesc: 'Auf die höchste Stufe verbessert.',
    boss: {
      goliath: 'Goliath ist gefallen',
      apollyon: 'Zurück in den Abgrund',
      chariot: 'Wagen im Meer',
      image: 'Das Bild zermalmt',
      dragon: 'Der Drache gestürzt',
      leviathan: 'Leviathan am Haken',
      beast: 'Das Tier überwunden',
    },
    bossDesc: (w) => `Besiegt in Welle ${w}.`,
  },
  online: {
    link: 'Spieler-ID & Sicherung',
    title: 'Spieler-ID & Sicherung',
    intro:
      'Hol dir eine Spieler-ID und einen Wiederherstellungscode. Dein Fortschritt wird dann auf unserem Server gesichert, und mit dem Code holst du ihn auf ein anderes Gerät oder nach einer Neuinstallation zurück.',
    create: 'Spieler-ID erstellen',
    creating: 'Wird erstellt …',
    haveCode: 'Schon einen Code?',
    restore: 'Fortschritt wiederherstellen',
    id: 'Spieler-ID',
    code: 'Wiederherstellungscode',
    codeNote: 'Halte den Code geheim und schreib ihn dir auf: Wer ihn hat, kann deinen Fortschritt übernehmen.',
    copy: 'Kopieren',
    copied: 'Kopiert.',
    copyText: (id, code) => `Faith Invaders · Spieler-ID ${id} · Wiederherstellungscode ${code}`,
    auto: 'Automatisch sichern',
    lastBackup: (when) => `Letzte Sicherung: ${when}`,
    never: 'Noch nicht gesichert',
    backupNow: 'Jetzt sichern',
    backingUp: 'Wird gesichert …',
    backedUp: 'Gesichert.',
    backupFailed: 'Der Server ist gerade nicht erreichbar. Versuch es später noch einmal.',
    conflict: 'Ein anderes Gerät hat diese Spieler-ID inzwischen gesichert. Diesen Fortschritt übernehmen oder dieses Gerät darüber sichern?',
    takeOther: 'Fortschritt des anderen Geräts holen',
    overwrite: 'Dieses Gerät sichern',
    forget: 'Spieler-ID und Sicherung löschen',
    forgetConfirm: 'Zum Löschen von allem nochmal tippen',
    forgotten: 'Spieler-ID, Sicherung und Bestenlisten-Einträge gelöscht.',
    restoreIntro: 'Gib die Spieler-ID und den Wiederherstellungscode deiner Sicherung ein.',
    restoreBtn: 'Wiederherstellen',
    checking: 'Wird geprüft …',
    badFormat: 'Die ID hat 8 Zeichen, der Code 12.',
    wrong: 'Spieler-ID oder Code stimmt nicht.',
    confirmTitle: 'Diesen Fortschritt wiederherstellen?',
    from: (when) => `Sicherung vom ${when}`,
    replaces: 'Er ersetzt den Fortschritt und die Spieler-ID auf diesem Gerät.',
    noBackup: 'Zu dieser Spieler-ID gibt es noch keine Sicherung. Trotzdem auf diesem Gerät verwenden? Ihre Bestenlisten-Einträge kommen mit.',
    useId: 'Diese ID verwenden',
    restored: 'Fortschritt wiederhergestellt.',
  },
  lb: {
    title: 'Bestenliste',
    tabs: { standard: 'Normal', arcade: 'Arcade', hardcore: 'Hardcore' },
    enter: 'Bestenliste',
    namePlaceholder: 'Dein Name',
    submit: 'Eintragen',
    sending: 'Senden …',
    publicNote: 'Name und Punkte werden öffentlich angezeigt.',
    nameRule: 'Bitte 2–16 Buchstaben oder Ziffern.',
    nameBlocked: 'Bitte wähle einen anderen Namen.',
    slow: 'Zu viele Versuche. Bitte warte ein paar Minuten.',
    offline: 'Die Bestenliste ist gerade nicht erreichbar. Versuch es später noch einmal.',
    ranked: (r, t) => `Platz ${r} von ${t}!`,
    kept: (b, r, t) => `Dein Rekord von ${b} bleibt auf Platz ${r} von ${t}.`,
    cheat: 'Cheat-Modus: kein Eintrag in die Bestenliste.',
    loading: 'Wird geladen …',
    loadError: 'Die Bestenliste konnte nicht geladen werden.',
    retry: 'Nochmal versuchen',
    empty: 'Noch keine Einträge. Trag dich als Erstes ein!',
    entries: (n) => (n === 1 ? '1 Eintrag' : `${fmt(n)} Einträge`),
    remove: 'Meinen Eintrag löschen',
    removeConfirm: 'Zum Löschen nochmal tippen',
    removed: 'Dein Eintrag wurde gelöscht.',
    report: 'Namen melden',
    reportSubject: 'Faith Invaders: anstößiger Name in der Bestenliste',
  },
  armory: 'Rüstkammer',
  sound: 'Sound',
  music: 'Musik',
  haptics: 'Vibration',
  flashes: 'Blitze',
  oneHand: 'Einhändig spielen',
  resume: 'Weiter',
  restart: 'Welle neu starten',
  toTitle: 'Hauptmenü',
  leaveCost: (last) => (last ? 'Dein letztes Leben: Verlassen oder Neustart der Welle beendet jetzt den Lauf.' : 'Verlassen oder Neustart der Welle kostet ein Leben.'),
  exit: 'Beenden',
  back: 'Zurück',
  nextWave: (n) => `Welle ${n}`,
  playAgain: 'Nochmal spielen',
  best: 'Rekord',
  score: 'Punkte',
  wave: (n) => `WELLE ${n}`,
  waveShort: 'Welle',
  talents: 'Talente',
  paused: 'Pause',
  gameOver: 'Unterdrückt, aber nicht umgekommen',
  gameOverVerse: { t: 'Wir werden unterdrückt, aber wir kommen nicht um.', r: '2. Korinther 4,9' },
  newHigh: 'Neuer Rekord!',
  reachedWave: (n) => `Welle ${n} erreicht`,
  waveCleared: 'WELLE GESCHAFFT',
  perfect: 'PERFEKT',
  redeemed: 'Erlöst',
  accuracy: 'Treffsicherheit',
  waveBonus: 'Wellenbonus',
  perfectBonus: 'Perfekt-Bonus',
  talentsEarned: 'Talente verdient',
  overflowLabel: 'Beutel voll: zu Punkten',
  armoryTitle: 'Die Rüstkammer',
  armoryVerse: { t: 'Du bist über wenigem getreu gewesen, ich will dich über viel setzen.', r: 'Matthäus 25,21' },
  tabUpgrades: 'Upgrades',
  chargeLabel: 'Halten zum Laden',
  owned: 'Im Besitz',
  tabWeapons: 'Waffen',
  max: 'MAX',
  equip: 'Ausrüsten',
  equipped: 'Ausgerüstet',
  upgrades: {
    shield: { name: 'Schild des Glaubens', desc: '+1 Schildladung', ref: 'Eph 6,16', stat: 'Schilde' },
    armor: { name: 'Panzer der Gerechtigkeit', desc: '+1 Leben', ref: 'Eph 6,14', stat: 'Leben' },
    oil: { name: 'Lampenöl', desc: 'Mehr Licht, schnellere Regeneration', ref: 'Mt 25,4', stat: 'Licht' },
    trumpets: { name: 'Posaunen von Jericho', desc: '+1 Schuss in Folge, schneller nachladen', ref: 'Jos 6,20', stat: 'Schüsse in Folge' },
    sword: { name: 'Zweischneidiges Schwert', desc: '+25 % Schaden und Ladekraft', ref: 'Hebr 4,12', stat: 'Schaden' },
    sandals: { name: 'Schuhe des Friedens', desc: 'Schneller und wendiger', ref: 'Eph 6,15', stat: 'Tempo' },
    crook: { name: 'Hirtenstab', desc: 'Zieht Gaben zu dir heran', ref: 'Ps 23,4', stat: 'Reichweite' },
    steward: { name: 'Treuer Haushalter', desc: '+0,8 % Bankzinsen pro Welle', ref: 'Mt 25,27', stat: 'Zinsen' },
  },
  weapons: {
    bolt: { name: 'Lichtpfeile', desc: 'Schnelle Geschosse aus Licht.', charge: 'Laden: durchschlagende Glanzkugel' },
    laser: { name: 'Strahl der Herrlichkeit', desc: 'Ein sofortiger Lichtstrahl.', charge: 'Laden: heiliger Strahl, der die Reihen durchdringt' },
    seekers: { name: 'Taubenschwarm', desc: 'Tauben, die die Finsternis aufspüren.', charge: 'Laden: ein ganzer Schwarm' },
    scatter: { name: 'Saat des Sämanns', desc: 'Streut Samen im Fächer.', charge: 'Laden: weiter Erntestoß' },
  },
  perks: {
    bolt: ['Pfeile durchschlagen einen Feind mehr', 'Drei Pfeile pro Schuss', 'Die Glanzkugel endet in einer heiligen Explosion'],
    laser: ['Stärkerer Strahl mit jeder Stufe', 'Breiterer Strahl', 'Impulse durchschlagen einen Feind mehr'],
    seekers: ['Schnellere Tauben', 'Zwei Tauben pro Schuss', 'Drei Tauben, die einen Feind mehr durchschlagen'],
    scatter: ['Samen explodieren und splittern (Splitter 10 %)', 'Fünf Samen pro Schuss, Splitter 25 %', 'Größere Explosionen, Splitter 50 %'],
  },
  perkAt: (l, perk) => `Stufe ${l}: ${perk}`,
  chargeStat: 'Ladekraft',
  pierces: 'Durchdringt',
  pierceAll: 'alle',
  weaponUnlockHint: 'Kaufen schaltet 4 Verbesserungen frei',
  tabSpecials: 'Specials',
  specials: {
    jar: { name: 'Öl der Witwe', desc: 'Der Krug wird nicht leer: dein Licht ist wieder voll', ref: '1 Kön 17,16' },
    tower: { name: 'Fester Turm', desc: 'Nichts kann dir schaden, und deine Schilde bleiben ganz', ref: 'Spr 18,10' },
    skyfire: { name: 'Feuer vom Himmel', desc: 'Verzehrt alle feindlichen Geschosse und lässt Feuer auf jeden Feind regnen (keine Bosse)', ref: '1 Kön 18,38' },
    samson: { name: 'Simsons Kraft', desc: 'Deine Waffe macht doppelten Schaden', ref: 'Ri 16,28' },
    mirror: { name: 'Zwei und zwei', desc: 'Eine gespiegelte Taube fliegt auf der anderen Seite und tut alles, was du tust', ref: '1 Mose 7,9' },
    allin: {
      name: 'Alles oder nichts',
      desc: 'Setzt alle deine Talente auf die nächste Welle, gegen eine Gebühr, die so oder so weg ist und mit jedem Einsatz um 100 steigt: schaffst du die Welle, gibt es +50 %, perfekt sogar +100 %. Fällst du, sind sie weg. Wirkt von selbst.',
      ref: 'Mk 12,44',
    },
  },
  specialsNote: 'Ein Special pro Welle, gekauft nur für die nächste Welle: bis zu 2 Ladungen desselben. Unbenutzte Ladungen verfallen am Ende der Welle.',
  specialsFire: 'So löst du eine aus: beide Sticks loslassen, dann beide gleichzeitig antippen, oder sein Symbol im Panel antippen.',
  specialsFireOneHand: 'So löst du eine aus: sein Symbol im Panel antippen.',
  specialReady: 'BEREIT',
  specialLasts: (s) => `Dauer ${s} s`,
  specialInstant: 'Sofort',
  specialCharges: (n, max) => `Ladungen ${n}/${max}`,
  specialHint: 'Beide Sticks gleichzeitig antippen',
  specialHintOneHand: 'Sein Symbol im Panel antippen',
  allInBuy: 'Alles',
  allInStake: (n, fee) => `Einsatz: ${n} Talente · Gebühr ${fee}`,
  allInHint: (n) => `${n} Talente im Einsatz`,
  allInLost: (n) => `Alles oder nichts: ${n} Talente verloren`,
  tabBank: 'Bank',
  bankVerse: {
    t: 'So solltest du mein Geld zu den Wechslern getan haben, und wenn ich gekommen wäre, hätte ich das Meine zu mir genommen mit Wucher.',
    r: 'Matthäus 25,27',
  },
  bankNote: 'Nach jeder Welle, die du schaffst, zahlt dir die Bank Zinsen aus, als Talente zum Ausgeben. Zahlst du sie mit ein, bringen auch sie Zinsen. Abheben kostet eine Gebühr. Die Bank fasst bis zu 9.999 Talente und dein Beutel bis zu 9.999; was du darüber hinaus verdienst, wird zu Punkten. Die Bank geht nie verloren, auch nicht, wenn du fällst. Der Treue Haushalter (Upgrades) erhöht den Zinssatz.',
  bankBalance: 'In der Bank',
  bankRate: (p) => `Zinsen: ${p} pro geschaffter Welle`,
  bankNext: (n) => `Nächste geschaffte Welle: +${n}`,
  bankFee: (p) => `Abheben kostet ${p}`,
  bankDeposit: 'Einzahlen',
  bankWithdraw: 'Abheben',
  bankCaps: (m) => `Fasst bis ${m} · Beutel bis ${m}`,
  bankInterest: 'Bankzinsen',
  pickups: {
    manna: 'MANNA',
    shield: 'SCHILD +1',
    wings: 'ADLERFLÜGEL',
    fire: 'FEUERZUNGEN',
    loaves: 'BROT & FISCHE',
    grace: '+1 LEBEN',
    w_bolt: 'LICHTPFEILE',
    w_laser: 'STRAHL DER HERRLICHKEIT',
    w_seekers: 'TAUBENSCHWARM',
    w_scatter: 'SAAT DES SÄMANNS',
    silver: '+1',
    gold: '+5',
  },
  noLight: 'KEIN LICHT',
  darknessAdvances: 'DIE FINSTERNIS RÜCKT VOR',
  shieldBroken: 'SCHILD WEG',
  combo: (n) => `KOMBO ×${n}`,
  moveHint: 'Zum Bewegen schieben',
  fireHint: 'Tippen: schießen · Halten: laden',
  fireHintOneHand: 'Runterziehen: schießen · Halten: laden',
  light: 'LICHT',
  bosses: {
    goliath: {
      name: 'GOLIATH',
      intro: { t: 'Ich aber komme zu dir im Namen des HERRN Zebaoth.', r: '1. Samuel 17,45' },
      fallen: { t: 'Denn der Streit ist des HERRN.', r: '1. Samuel 17,47' },
      phases: ['SEIN SPIESS WIE EIN WEBERBAUM', 'DER SCHILDTRÄGER'],
    },
    apollyon: {
      name: 'APOLLYON',
      intro: { t: 'Und aus dem Rauch kamen Heuschrecken auf die Erde; und ihnen ward Macht gegeben, wie die Skorpione auf Erden Macht haben.', r: 'Offenbarung 9,3' },
      fallen: { t: 'Sehet, ich habe euch Macht gegeben, zu treten auf Schlangen und Skorpione, und über alle Gewalt des Feindes.', r: 'Lukas 10,19' },
      phases: ['DER RAUCH DES ABGRUNDS', 'ABADDON'],
    },
    chariot: {
      name: 'PHARAOS WAGEN',
      intro: { t: 'Der HERR wird für euch streiten, und ihr werdet stille sein.', r: '2. Mose 14,14' },
      fallen: { t: 'Ich will dem HERRN singen, denn er hat eine herrliche Tat getan; Roß und Wagen hat er ins Meer gestürzt.', r: '2. Mose 15,1' },
      phases: ['DIE RÄDER FALLEN AB', 'DAS WASSER KEHRT WIEDER'],
    },
    image: {
      name: 'DAS GROSSE BILD',
      intro: { t: 'Du, König, sahst, und siehe, ein großes und hohes Bild stand vor dir.', r: 'Daniel 2,31' },
      fallen: { t: 'Der Stein aber, der das Bild schlug, ward ein großer Berg, daß er die ganze Welt füllte.', r: 'Daniel 2,35' },
      phases: ['SCHENKEL AUS EISEN', 'BAUCH AUS ERZ', 'BRUST AUS SILBER', 'HAUPT AUS GOLD'],
    },
    dragon: {
      name: 'DER DRACHE',
      intro: {
        t: 'Und sie haben ihn überwunden durch des Lammes Blut und durch das Wort ihres Zeugnisses.',
        r: 'Offenbarung 12,11',
      },
      fallen: { t: 'Tod, wo ist dein Stachel? Hölle, wo ist dein Sieg?', r: '1. Korinther 15,55' },
      phases: ['DER GROSSE ROTE DRACHE', 'AUSGEWORFEN'],
    },
    leviathan: {
      name: 'LEVIATHAN',
      intro: { t: 'Kannst du den Leviathan ziehen mit dem Haken?', r: 'Hiob 40,25' },
      fallen: { t: 'Die Wasserwogen im Meer sind groß und brausen greulich; der HERR aber ist noch größer in der Höhe.', r: 'Psalm 93,4' },
      phases: ['DIE TIEFE SIEDET', 'DIE KÖPFE DES LEVIATHAN'],
    },
    beast: {
      name: 'DAS TIER',
      intro: { t: 'Und ich trat an den Sand des Meeres und sah ein Tier aus dem Meer steigen, das hatte sieben Häupter und zehn Hörner.', r: 'Offenbarung 13,1' },
      fallen: { t: 'Diese werden streiten mit dem Lamm, und das Lamm wird sie überwinden; denn es ist der HERR aller Herren und der König aller Könige.', r: 'Offenbarung 17,14' },
      phases: ['SECHS HÄUPTER', 'FÜNF HÄUPTER', 'VIER HÄUPTER', 'DREI HÄUPTER', 'ZWEI HÄUPTER', 'DAS LETZTE HAUPT'],
    },
  },
  bossPhase: (n) => `PHASE ${n}`,
  verses: [
    { t: 'Das Licht scheint in der Finsternis, und die Finsternis hat’s nicht begriffen.', r: 'Johannes 1,5' },
    { t: 'Ziehet an den Harnisch Gottes, daß ihr bestehen könnt gegen die listigen Anschläge des Teufels.', r: 'Epheser 6,11' },
    { t: 'Dein Wort ist meines Fußes Leuchte und ein Licht auf meinem Wege.', r: 'Psalm 119,105' },
    { t: 'Laß dich nicht das Böse überwinden, sondern überwinde das Böse mit Gutem.', r: 'Römer 12,21' },
    { t: 'Die auf den HERRN harren, kriegen neue Kraft, daß sie auffahren mit Flügeln wie Adler.', r: 'Jesaja 40,31' },
    { t: 'Ist Gott für uns, wer mag wider uns sein?', r: 'Römer 8,31' },
    { t: 'Der HERR ist mein Licht und mein Heil; vor wem sollte ich mich fürchten?', r: 'Psalm 27,1' },
    { t: 'Ihr seid das Licht der Welt. Es kann die Stadt, die auf einem Berge liegt, nicht verborgen sein.', r: 'Matthäus 5,14' },
    { t: 'Ich vermag alles durch den, der mich mächtig macht, Christus.', r: 'Philipper 4,13' },
    { t: 'Widerstehet dem Teufel, so flieht er von euch.', r: 'Jakobus 4,7' },
    { t: 'Der in euch ist, ist größer, als der in der Welt ist.', r: '1. Johannes 4,4' },
    { t: 'Denn Gott hat uns nicht gegeben den Geist der Furcht, sondern der Kraft und der Liebe und der Zucht.', r: '2. Timotheus 1,7' },
    { t: 'Und ob ich schon wanderte im finstern Tal, fürchte ich kein Unglück; denn du bist bei mir.', r: 'Psalm 23,4' },
    { t: 'Seid stark in dem HERRN und in der Macht seiner Stärke.', r: 'Epheser 6,10' },
    { t: 'Laß dir nicht grauen und entsetze dich nicht; denn der HERR, dein Gott, ist mit dir in allem, was du tun wirst.', r: 'Josua 1,9' },
  ],
  affordable: 'Verbesserung verfügbar',
  resetProgress: 'Fortschritt zurücksetzen',
  pickupLost: 'VERLOREN',
  wardHint: 'Dunkle Schilde regenerieren: bleib am selben Gegner dran!',
  chapter: (r) => `KAPITEL ${r}`,
  scrollName: 'SCHRIFTROLLE DER WEISHEIT',
  scrollCaught: 'SCHRIFTROLLE! QUIZ NACH DER WELLE',
  quizTitle: 'Schriftrolle der Weisheit',
  quizIntro: 'Antworte richtig und empfange einen Segen.',
  quizVerse: { t: 'Der Weisheit Anfang ist des HERRN Furcht.', r: 'Sprüche 9,10' },
  quizRight: 'Ei, du frommer und getreuer Knecht!',
  quizWrong: 'Leider nicht …',
  quizTimeUp: 'Die Zeit ist um …',
  quizAnswerWas: (a) => `Richtig wäre: ${a}`,
  quizReward: (u) => `Segen: ${u} +1 (dauerhaft)`,
  quizRewardShort: (u) => `${u} +1`,
  quizRewardTalents: (n) => `Segen: +${n} Talente`,
  offerTitle: 'Ein seltenes Angebot: Alles oder nichts, gratis',
  offerBody: (n) => `Setze alle ${n} Talente aus deiner Hand auf die nächste Welle, ohne Gebühr: schaffst du sie, gibt es +50\u00a0%, perfekt sogar +100\u00a0%. Fällst du, sind sie weg. Lehnst du ab, bekommst du stattdessen einen Segen.`,
  offerAccept: 'Annehmen',
  offerDecline: 'Nein, danke',
  offerTaken: (n) => `Alles oder nichts: ${n} Talente stehen in der nächsten Welle auf dem Spiel`,
  offerTakenShort: 'Alles oder nichts, gratis (nächste Welle)',
  allInStakeFree: (n) => `Einsatz: ${n} Talente · ohne Gebühr`,
  allInFrom: (w) => `Gespielt bis Welle ${w - 1}: wieder ab Welle ${w}`,
  boons: { life: 'Ein Extraleben', shield: 'Eine Extraladung Schild', manna: 'Manna: Licht füllt sich schneller' },
  blessSpecial: (s) => `Segen: ${s} für die nächste Welle`,
  blessSpecialShort: (s) => `${s} (nächste Welle)`,
  quizPenalty: 'Dein Schild ist in der nächsten Welle zerbrochen. Der erste Treffer zählt!',
  quizPenaltyShort: 'Kein Schild in der nächsten Welle',
  quizHardcore: 'Hardcore: Eine falsche Antwort beendet den Lauf!',
  quizPenaltyHardcore: 'In Hardcore beendet eine falsche Antwort den Lauf.',
  hardcoreTalents: (m) => `Hardcore ×${String(m).replace('.', ',')}`,
  quizLabel: 'Schriftrolle',
  noShieldWave: 'KEIN SCHILD IN DIESER WELLE: der erste Treffer zählt!',
  shieldLocked: 'KEIN SCHILD',
  continue: 'Weiter',
  calfBlessing: 'SEGEN:',
  calfLabel: 'Goldenes Kalb',
  capsuleFaded: (w) => `${w.toUpperCase()} ERLOSCHEN`,
  releaseCharge: 'LOSLASSEN!',
  overcharged: 'ÜBERLADEN!',
  brimstoneHint: 'SCHWEFEL bricht alle Schilde: hinter einen Felsen!',
  sheltered: 'GESCHÜTZT',
  arcadeBadge: 'Arcade-Modus',
  cheat: {
    badge: 'Cheat-Modus · nichts wird gespeichert',
    hud: 'CHEAT',
    title: 'Cheat-Modus',
    note: 'Im Cheat-Modus wird nichts gespeichert: keine Talente, Upgrades oder Rekorde. Verlässt du ihn, ist dein echter Fortschritt wieder da.',
    open: 'Cheats',
    rich: (n) => `${n} Talente`,
    invincible: 'Unverwundbar',
    skip: '„Welle beenden“ im Pausemenü',
    startWave: 'Start bei Welle',
    boss: (name) => `Boss: ${name}`,
    clearWave: 'Welle beenden',
    leave: 'Cheat-Modus verlassen',
  },
  updateReady: '✨ Neue Version verfügbar: zum Aktualisieren tippen',
  updatePromptTitle: 'Eine neue Version ist da',
  updatePromptBody: 'Jetzt aktualisieren? Das dauert nur einen Moment, dein Fortschritt und dein Lauf bleiben erhalten. Mitten in einer Welle beginnt diese neu.',
  updateNow: 'Jetzt aktualisieren',
  updateLater: 'Später',
  imprint: 'Gemacht durch Gottes Gnade und KI · von einem Diener des Herrn',
  privacy: 'Datenschutz',
  install: {
    title: 'Spiel installieren',
    checking: 'Moment, wir bereiten die Installation vor …',
    ready: 'Installiere „Faith Invaders“ direkt auf deinem Gerät: Danach startest du das Spiel vom Startbildschirm aus, im Vollbild und sogar ganz ohne Internet.',
    button: 'Jetzt installieren',
    later: 'Später',
    close: 'Schließen',
    manualTitle: 'So installierst du das Spiel',
    manual: {
      ios: 'Tippe in der Browser-Leiste auf das Teilen-Symbol (unten auf dem iPhone, oben auf dem iPad) und wähle „Zum Home-Bildschirm“. Fertig: Das Spiel liegt dann neben deinen anderen Apps.',
      firefox: 'Öffne das Menü deines Browsers und wähle „Installieren“ bzw. „Zum Startbildschirm hinzufügen“. Danach startet das Spiel wie eine echte App.',
      safari: 'Klicke in der Menüleiste auf „Ablage“ und wähle „Zum Dock hinzufügen“ (ab Safari 17). Dann läuft das Spiel in einem eigenen Fenster.',
      other: 'Öffne das Menü deines Browsers und wähle „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.',
    },
    already: 'Übrigens: Wenn du das Spiel schon installiert hast, findest du es bereits auf deinem Startbildschirm. Dann kannst du dieses Fenster einfach schließen.',
    successTitle: 'Willkommen daheim!',
    successText: 'Das Spiel liegt jetzt auf deinem Startbildschirm. Viel Freude beim Spielen und Gottes Segen!',
    successButton: 'Los geht’s',
  },
  controls: {
    title: 'Wie möchtest du spielen?',
    two: 'Mit zwei Daumen',
    twoText: 'Halte dein Handy mit beiden Händen: Der linke Daumen bewegt, der rechte schießt.',
    one: 'Mit einer Hand',
    oneText: 'Halte dein Handy in einer Hand, ein Daumen macht alles: zur Seite schieben zum Bewegen, nach unten ziehen zum Schießen.',
    later: 'Das kannst du jederzeit in den Einstellungen ändern („Einhändig spielen“).',
  },
  apps: {
    title: 'Hol dir die App',
    android: 'Faith Invaders gibt es auch als App für Android. Installiere sie und spiel im Vollbild, direkt vom Startbildschirm.',
    ios: 'Faith Invaders gibt es auch als App für iPhone und iPad. Installiere sie und spiel im Vollbild, direkt vom Home-Bildschirm.',
    play: 'Google Play',
    appStore: 'App Store',
    apk: 'APK herunterladen',
    apkNote: (v, mb) => `Version ${v} · ${mb} MB. Öffne die heruntergeladene Datei, um sie zu installieren. Android fragt einmal, ob dein Browser Apps installieren darf.`,
    browser: 'Im Browser spielen',
    never: 'Nicht mehr anzeigen',
    updateTitle: 'Update verfügbar',
    updateText: (v, mb) => `Version ${v} der App ist da (${mb} MB). Lade sie herunter und öffne die Datei, um sie zu installieren. Dein Fortschritt bleibt erhalten.`,
    updateButton: 'Update laden',
    later: 'Später',
  },
  stages: {
    bethlehem: { name: 'Nacht von Bethlehem', verse: { t: 'Da sie den Stern sahen, wurden sie hoch erfreut.', r: 'Matthäus 2,10' } },
    wilderness: { name: 'Die Wüste', verse: { t: 'Es ist eine Stimme eines Predigers in der Wüste: Bereitet dem HERRN den Weg.', r: 'Jesaja 40,3' } },
    sea: { name: 'Das Rote Meer', verse: { t: 'Der HERR ließ es zurückgehen durch einen starken Ostwind … und die Wasser teilten sich voneinander.', r: '2. Mose 14,21' } },
    sinai: { name: 'Der Berg Sinai', verse: { t: 'Da erhob sich ein Donnern und Blitzen und eine dicke Wolke auf dem Berge und ein Ton einer sehr starken Posaune.', r: '2. Mose 19,16' } },
    zion: { name: 'Das neue Jerusalem', verse: { t: 'Und ich, Johannes, sah die heilige Stadt, das neue Jerusalem, von Gott aus dem Himmel herabfahren.', r: 'Offenbarung 21,2' } },
  },
  resetTitle: 'Neu beginnen?',
  resetBody: 'Alle Talente, Verbesserungen, Waffen und dein Rekord werden zurückgesetzt. Deine Erfolge bleiben. Das nächste Spiel beginnt bei Welle\u00a01. Das kann nicht rückgängig gemacht werden.',
  resetConfirm: 'Zurücksetzen',
  cancel: 'Abbrechen',
};

const TABLE: Record<Locale, Strings> = { en, de };

export let T: Strings = en;

export function setLocale(locale: Locale | undefined): void {
  if (locale && TABLE[locale]) {
    T = TABLE[locale];
  } else {
    const nav = (typeof navigator !== 'undefined' && navigator.language) || 'en';
    T = nav.toLowerCase().startsWith('de') ? de : en;
  }
  try {
    document.documentElement.lang = T.locale;
  } catch {
    /* ignore */
  }
}

export function fmt(n: number): string {
  return Math.floor(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, T.thousands);
}

/** A rate as a percentage: 0.015 → "1.5%" / "1,5 %". */
export function fmtPct(rate: number): string {
  const v = Math.round(rate * 1000) / 10;
  const s = Number.isInteger(v) ? `${v}` : v.toFixed(1);
  return T.locale === 'de' ? `${s.replace('.', ',')} %` : `${s}%`;
}
