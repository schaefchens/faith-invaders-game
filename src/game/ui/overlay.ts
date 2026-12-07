import type { Boon, GameSettings, SaveData, SpecialId, UpgradeId, WeaponId } from '../../../native/protocol';
import { BUILD, VERSION, config, haptic, openUrl, privacyUrl, send } from '../core/bridge';
import {
  ALL_IN_PERFECT,
  bankPayout,
  ALL_IN_WIN,
  allInFee,
  BANK_CAP,
  BANK_WITHDRAW_FEE,
  bankWithdrawal,
  TALENT_CAP,
  TALENT_SCORE,
  QUIZ_TIME,
  SPECIAL_MAX_CHARGES,
  SPECIALS,
  UPGRADES,
  WEAPONS,
  PERK_LEVELS,
  WEAPON_CLASSIC_LEVEL,
  WEAPON_MAX_LEVEL,
  chargeMul,
  computeStats,
  raySpec,
  specialDef,
  upgradeCost,
  weaponUpgradeCost,
  type ShipStats,
  type WeaponDef,
} from '../core/balance';
import { T, fmt, fmtPct } from '../core/i18n';
import { CHEAT_MAX_WAVE, CHEAT_RICH, CHEAT_TAPS } from '../core/cheats';
import { roman, stageFor } from '../core/stages';
import { waveSpec } from '../world/enemies';
import type { Layout } from '../core/layout';
import { iconCanvas } from '../render/sprites';
import type { QuizRound } from '../core/quiz';
import {
  clearInstallRequest,
  detectPlatform,
  hasInstallEvent,
  onAppInstalled,
  onInstallAvailable,
  promptInstall,
} from '../core/pwaInstall';
import type { Game, TallyData } from '../game';

type Screen = 'title' | 'hud' | 'pause' | 'tally' | 'gameover' | 'armory' | 'confirm-reset' | 'quiz' | 'cheats' | 'update';
type ArmoryReturn = 'title' | 'tally' | 'gameover';

const SVG = {
  sound:
    '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path class="wave" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  music:
    '<svg viewBox="0 0 24 24"><path d="M9 17.5V6l10-2v11.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="6.5" cy="17.5" r="2.5" fill="currentColor"/><circle cx="16.5" cy="15.5" r="2.5" fill="currentColor"/></svg>',
  haptics:
    '<svg viewBox="0 0 24 24"><rect x="8" y="3" width="8" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path class="wave" d="M4.5 8v8M19.5 8v8M2 10v4M22 10v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  flashes:
    '<svg viewBox="0 0 24 24"><path d="M13.5 2.5 5.5 13.5h5.5l-1.5 8 8-11h-5.5z" fill="currentColor"/><path class="wave" d="M19 3.5l1.6-1.4M20.5 7.5h2.2M3.5 17.5l-1.6 1.4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><rect x="6.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/><rect x="13.5" y="5" width="4" height="14" rx="1.2" fill="currentColor"/></svg>',
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
  cross: '<svg viewBox="0 0 24 24"><path d="M10.5 2h3v6.5H20v3h-6.5V22h-3V11.5H4v-3h6.5z" fill="currentColor"/></svg>',
};

const esc = (s: string): string =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);


type ArmoryTab = 'upgrades' | 'weapons' | 'specials' | 'bank';

/** What "Deposit" moves: the Talents in hand, as far as the bank has room. */
function bankDepositable(d: SaveData): number {
  return Math.max(0, Math.min(d.talents, Math.floor(BANK_CAP - (d.bank ?? 0))));
}

/** What "Withdraw" puts in hand: the bank less the fee, as far as the purse has room. */
function bankWithdrawable(d: SaveData): number {
  return Math.max(0, Math.min(bankWithdrawal(d.bank ?? 0), TALENT_CAP - d.talents));
}

/** The icon of each boon (a blessing once everything is maxed). */
const BOON_ICON: Record<Boon, string> = { life: 'grace', shield: 'shield', manna: 'manna' };

/** What swapping out the special waiting in `d` gives back: every bought charge in full, a free one nothing. */
function specialRefund(d: SaveData): number {
  if (!d.special) return 0;
  // All or Nothing: stake + fee (a free round from the quiz had no fee)
  if (d.special === 'allin') return (d.specialStake ?? 0) + (d.specialGift ? 0 : allInFee(d.allInPlays ?? 0));
  const bought = Math.max(0, (d.specialCharges ?? 1) - (d.specialGift ? 1 : 0));
  return bought * specialDef(d.special).cost;
}
export class Overlay {
  private root: HTMLElement;
  private screenEl: HTMLElement;
  private pauseBtn: HTMLButtonElement;
  private screen: Screen = 'title';
  private armoryReturn: ArmoryReturn = 'title';
  private armoryTab: ArmoryTab = 'upgrades';
  private iconCache = new Map<string, string>();
  private quizState: { round: QuizRound; answered: boolean } | null = null;
  private quizRaf = 0;
  /** A new version has taken over; reload when it can't interrupt a run. */
  private updateReady = false;
  /** The player was asked about the waiting update once (Play / Continue / Resume / Next wave). */
  private updateAsked = false;
  /** What "Later" on the update prompt goes on with. */
  private updateLater: (() => void) | null = null;
  onApplyUpdate: (() => void) | null = null;
  private installEl: HTMLElement | null = null;
  private installState: 'idle' | 'checking' | 'ready' | 'manual' | 'prompting' | 'done' = 'idle';
  private installCleanup: (() => void) | null = null;
  private lastGameOver: { score: number; wave: number; talents: number; best: number; isNew: boolean; lost?: number } | null = null;
  private recheckT: ReturnType<typeof setTimeout> | undefined;

  constructor(
    root: HTMLElement,
    private readonly g: Game,
  ) {
    this.root = root;
    this.screenEl = document.createElement('div');
    this.screenEl.className = 'screens';
    this.pauseBtn = document.createElement('button');
    this.pauseBtn.className = 'pause-btn';
    this.pauseBtn.setAttribute('aria-label', T.paused);
    this.pauseBtn.innerHTML = SVG.pause;
    this.pauseBtn.dataset.act = 'pause';
    root.appendChild(this.screenEl);
    root.appendChild(this.pauseBtn);
    root.addEventListener('click', this.onClick);
    root.addEventListener('pointerdown', this.onPointerDown);
  }

  layout(L: Layout): void {
    const size = 38;
    this.pauseBtn.style.top = `${L.hud.y + (L.hud.h - size) / 2}px`;
    this.pauseBtn.style.right = `${L.safe.right + 8}px`;
    this.root.style.setProperty('--safe-top', `${L.safe.top}px`);
    this.root.style.setProperty('--safe-bottom', `${L.safe.bottom}px`);
    this.root.style.setProperty('--safe-left', `${L.safe.left}px`);
    this.root.style.setProperty('--safe-right', `${L.safe.right}px`);
  }

  // -------------------------------------------------------------------------
  // helpers
  // -------------------------------------------------------------------------

  private icon(kind: string, px = 40): string {
    const key = `${kind}@${px}`;
    let url = this.iconCache.get(key);
    if (!url) {
      try {
        url = iconCanvas(kind, px).toDataURL('image/png');
      } catch {
        url = '';
      }
      this.iconCache.set(key, url);
    }
    return `<img class="ic" alt="" src="${url}" width="${px}" height="${px}">`;
  }

  private coin(px = 18): string {
    return this.icon('gold', px);
  }

  private set(screen: Screen, html: string, cls = ''): void {
    this.screen = screen;
    this.screenEl.className = `screens ${cls}`;
    this.screenEl.innerHTML = html;
    this.pauseBtn.style.display = screen === 'hud' ? 'flex' : 'none';
    this.root.classList.toggle('modal', screen !== 'hud');
    // restart entry animations
    const el = this.screenEl.firstElementChild as HTMLElement | null;
    if (el) {
      el.classList.remove('enter');
      void el.offsetWidth;
      el.classList.add('enter');
    }
  }

  private toggles(): string {
    const s = this.g.save.data.settings;
    const t = (key: keyof GameSettings, label: string): string =>
      `<button class="toggle ${s[key] ? 'on' : 'off'}" data-act="toggle" data-key="${key}" aria-pressed="${s[key]}">${SVG[key]}<span>${label}</span></button>`;
    return `<div class="toggles">${t('sound', T.sound)}${t('music', T.music)}${t('haptics', T.haptics)}${t('flashes', T.flashes)}</div>`;
  }

  private exitBtn(): string {
    return config.showExitButton ? `<button class="btn ghost" data-act="exit">${T.exit}</button>` : '';
  }

  private canAffordSomething(): boolean {
    const d = this.g.save.data;
    for (const u of UPGRADES) {
      const lvl = d.upgrades[u.id] ?? 0;
      if (lvl < u.max && upgradeCost(u, lvl) <= d.talents) return true;
    }
    for (const w of WEAPONS) {
      if (!d.weapons.owned.includes(w.id)) {
        if (w.cost <= d.talents) return true;
      } else {
        const lvl = this.g.save.weaponLevel(w.id);
        if (lvl < WEAPON_MAX_LEVEL && weaponUpgradeCost(w, lvl) <= d.talents) return true;
      }
    }
    return false;
  }

  private armoryButton(primary = false): string {
    const badge = this.canAffordSomething() ? '<span class="badge" aria-label="!">!</span>' : '';
    return `<button class="btn ${primary ? 'primary' : ''}" data-act="armory">${T.armory}${badge}</button>`;
  }

  // -------------------------------------------------------------------------
  // screens
  // -------------------------------------------------------------------------

  get onTitleScreen(): boolean {
    return this.screen === 'title';
  }

  /** Called when a new version is ready while the player is busy. */
  setUpdateReady(): void {
    this.updateReady = true;
    // refresh the screen that's showing so its update button appears
    if (this.screen === 'pause') this.showPause();
    else if (this.screen === 'gameover' && this.lastGameOver) this.showGameOver(this.lastGameOver);
    else if (this.screen === 'tally' && this.g.tally) this.showTally(this.g.tally);
  }

  /**
   * A new version is waiting and the player presses Play / Continue / Resume / Next wave: say so
   * once, with "Update now" (the run is kept in the save) or "Later" (goes on with `then`).
   * Returns true when the prompt is showing instead.
   */
  private askUpdate(then: () => void): boolean {
    if (!this.updateReady || this.updateAsked || !this.onApplyUpdate) return false;
    this.updateAsked = true;
    this.updateLater = then;
    this.g.audio.play('uiOpen');
    this.set(
      'update',
      `<div class="card update-card">
        <h2>${esc(T.updatePromptTitle)}</h2>
        <p class="body">${esc(T.updatePromptBody)}</p>
        <button class="btn update-btn big" data-act="update-now"><span>${esc(T.updateNow)}</span></button>
        <button class="btn" data-act="update-later"><span>${esc(T.updateLater)}</span></button>
      </div>`,
      'center dim',
    );
    return true;
  }

  private updateButton(): string {
    return this.updateReady ? `<button class="btn update-btn" data-act="update-now">${esc(T.updateReady)}</button>` : '';
  }

  showTitle(): void {
    if (this.updateReady && this.onApplyUpdate) {
      // back on the title screen: nothing to lose — load the new version now
      this.onApplyUpdate();
      return;
    }
    const d = this.g.save.data;
    // a run in progress: Play continues it (not in cheat mode, which starts at its own wave)
    const run = this.g.cheatMode ? null : d.run;
    this.set(
      'title',
      `<div class="title-screen">
        <div class="logo">
          <div class="crest">${SVG.cross}</div>
          <h1><span class="l1">${esc(T.title1)}</span><span class="l2">${esc(T.title2)}</span></h1>
          <p class="tagline">“${esc(T.tagline.t)}”<em>${esc(T.tagline.r)}</em></p>
          ${this.g.arcade ? `<div class="mode-badge">${esc(T.arcadeBadge)}</div>` : ''}
          ${this.g.cheatMode ? `<button class="mode-badge cheat-badge" data-act="cheats">${esc(T.cheat.badge)}</button>` : ''}
        </div>
        <div class="title-spacer"></div>
        <div class="menu">
          <button class="btn primary big" data-act="play">${SVG.play}<span>${run ? esc(T.continueRun(run.wave)) : T.play}</span></button>
          ${this.armoryButton()}
          ${this.toggles()}
          ${this.exitBtn()}
        </div>
        <div class="title-stats">
          <div><label>${T.best}</label><b>${fmt(d.highScore)}</b></div>
          <div><label>${T.waveShort}</label><b>${d.bestWave}</b></div>
          <div><label>${T.talents}</label><b>${this.coin(16)}${fmt(d.talents)}</b></div>
        </div>
        ${
          this.g.cheatMode
            ? `<button class="link-btn cheat-link" data-act="cheats">${esc(T.cheat.open)}</button>`
            : config.showResetButton === false
              ? ''
              : `<button class="link-btn" data-act="reset-ask">${T.resetProgress}</button>`
        }
        <p class="imprint">${T.imprint.split(' · ').map((l) => `<span>${esc(l)}</span>`).join('')}</p>
        <div class="build-stamp">v${esc(VERSION)}${BUILD ? ` · ${esc(BUILD)} UTC` : ''}${
          privacyUrl(T.locale) ? ` · <button class="stamp-link" data-act="privacy">${esc(T.privacy)}</button>` : ''
        }</div>
      </div>`,
      'center',
    );
  }

  showResetConfirm(): void {
    this.set(
      'confirm-reset',
      `<div class="card confirm-card" role="alertdialog" aria-labelledby="rt">
        <h2 id="rt">${T.resetTitle}</h2>
        <p class="body">${esc(T.resetBody)}</p>
        <div class="actions">
          <button class="btn" data-act="reset-cancel">${T.cancel}</button>
          <button class="btn danger" data-act="reset-do">${T.resetConfirm}</button>
        </div>
      </div>`,
      'center dim',
    );
  }

  showQuiz(round: QuizRound): void {
    this.quizState = { round, answered: false };
    const letters = ['A', 'B', 'C', 'D'];
    const answers = round.answers
      .map((a, i) => `<button class="answer" data-act="quiz-answer" data-i="${i}"><span class="letter">${letters[i]}</span><span class="txt">${esc(a)}</span></button>`)
      .join('');
    this.set(
      'quiz',
      `<div class="card quiz-card">
        <div class="quiz-head">${this.icon('scroll', 54)}<div><div class="kicker">${esc(T.quizTitle)}</div><p class="quiz-intro">${esc(T.quizIntro)}</p></div></div>
        <p class="quiz-q">${esc(round.question)}</p>
        <div class="quiz-timer" role="progressbar" aria-label="time"><i></i></div>
        <div class="quiz-answers">${answers}</div>
        <div class="quiz-result" hidden></div>
        <div class="offer-actions" hidden>
          <button class="btn" data-act="offer" data-yes="0"><span>${esc(T.offerDecline)}</span></button>
          <button class="btn primary" data-act="offer" data-yes="1"><span>${esc(T.offerAccept)}</span></button>
        </div>
        <button class="btn primary big" data-act="quiz-continue" hidden><span>${T.continue}</span>${SVG.play}</button>
        <p class="verse quiz-verse">“${esc(T.quizVerse.t)}”<em>${esc(T.quizVerse.r)}</em></p>
      </div>`,
      'center dim',
    );
    this.startQuizTimer();
  }

  /** The bar runs down in QUIZ_TIME seconds; only while the page is visible (rAF), so switching apps is fair. */
  private startQuizTimer(): void {
    cancelAnimationFrame(this.quizRaf);
    const bar = this.screenEl.querySelector('.quiz-timer i') as HTMLElement | null;
    let elapsed = 0;
    let last = performance.now();
    let ticked = 1;
    const step = (now: number): void => {
      const st = this.quizState;
      if (!st || st.answered) return;
      elapsed += Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      const left = Math.max(0, 1 - elapsed / QUIZ_TIME);
      if (bar) {
        bar.style.width = `${left * 100}%`;
        bar.parentElement?.classList.toggle('low', left < 0.35);
      }
      const sec = Math.floor(elapsed);
      if (sec > ticked && elapsed < QUIZ_TIME) {
        ticked = sec;
        this.g.audio.play('uiTap', { pitch: 1.3 + sec * 0.12 });
      }
      if (elapsed >= QUIZ_TIME) {
        this.answerQuiz(-1); // too slow counts as a wrong answer
        return;
      }
      this.quizRaf = requestAnimationFrame(step);
    };
    this.quizRaf = requestAnimationFrame(step);
  }

  private answerQuiz(i: number): void {
    const st = this.quizState;
    if (!st || st.answered) return;
    st.answered = true;
    cancelAnimationFrame(this.quizRaf);
    const res = this.g.answerQuiz(i);
    this.screenEl.querySelectorAll<HTMLButtonElement>('.answer').forEach((b, j) => {
      b.disabled = true;
      b.classList.add(j === st.round.correct ? 'right' : j === i ? 'wrong' : 'dim');
    });
    let html: string;
    if (res.offer !== undefined) {
      // the rare offer: a free All or Nothing round, yes or no (only the right answer stays, to keep the card short)
      html = `<b>${esc(T.quizRight)}</b><span class="reward">${this.icon('allin', 28)}${esc(T.offerTitle)}</span><span>${esc(T.offerBody(fmt(res.offer)))}</span>`;
      this.screenEl.querySelectorAll<HTMLElement>('.answer:not(.right)').forEach((b) => (b.hidden = true));
    } else if (res.correct) {
      html = `<b>${esc(T.quizRight)}</b><span class="reward">${this.quizReward(res)}</span>`;
    } else {
      html = `<b>${esc(i < 0 ? T.quizTimeUp : T.quizWrong)}</b><span>${esc(T.quizAnswerWas(st.round.answers[st.round.correct]))}</span><span class="pen">${esc(T.quizPenalty)}</span>`;
    }
    if (st.round.ref) html += `<em>${esc(st.round.ref)}</em>`;
    const box = this.screenEl.querySelector('.quiz-result') as HTMLElement | null;
    if (box) {
      box.className = `quiz-result ${res.correct ? 'good' : 'bad'}`;
      box.innerHTML = html;
      box.hidden = false;
    }
    // the result takes the place of the timer and the closing verse, so the card stays short
    for (const sel of ['.quiz-timer', '.quiz-verse']) {
      const el = this.screenEl.querySelector(sel) as HTMLElement | null;
      if (el) el.hidden = true;
    }
    this.showQuizButton(res.offer !== undefined ? '.offer-actions' : '[data-act="quiz-continue"]');
  }

  /** Shows one of the quiz card's closing buttons (Continue, or the offer's yes / no). */
  private showQuizButton(sel: string): void {
    for (const s of ['.offer-actions', '[data-act="quiz-continue"]']) {
      const el = this.screenEl.querySelector(s) as HTMLElement | null;
      if (el) el.hidden = s !== sel;
    }
    // still too tall (tiny screens, large text)? the card scrolls: bring the buttons into view
    (this.screenEl.querySelector(sel) as HTMLElement | null)?.scrollIntoView({ block: 'nearest' });
  }

  /** What a quiz's blessing brought, for the result box. */
  private quizReward(res: Partial<{ upgrade: UpgradeId; weapon: WeaponId; special: SpecialId; talents: number; boon: Boon }>): string {
    if (res.boon) return `${this.icon(BOON_ICON[res.boon], 28)}${esc(T.blessSpecial(T.boons[res.boon]))}`;
    return res.upgrade
      ? `${this.icon(res.upgrade, 28)}${esc(T.quizReward(T.upgrades[res.upgrade].name))}`
      : res.weapon
        ? `${this.icon(res.weapon, 28)}${esc(T.quizReward(T.weapons[res.weapon].name))}`
        : res.special
          ? `${this.icon(res.special, 28)}${esc(T.blessSpecial(T.specials[res.special].name))}`
          : esc(T.quizRewardTalents(res.talents ?? 0));
  }

  /** The player's yes or no to the quiz's free All or Nothing offer. */
  private answerOffer(accept: boolean): void {
    const res = this.g.answerOffer(accept);
    const box = this.screenEl.querySelector('.quiz-result') as HTMLElement | null;
    if (box) {
      const reward = res.stake !== undefined ? `${this.icon('allin', 28)}${esc(T.offerTaken(fmt(res.stake)))}` : this.quizReward(res);
      const ref = this.quizState?.round.ref;
      box.innerHTML = `<b>${esc(T.quizRight)}</b><span class="reward">${reward}</span>${ref ? `<em>${esc(ref)}</em>` : ''}`;
    }
    this.showQuizButton('[data-act="quiz-continue"]');
  }

  // -------------------------------------------------------------------------
  // ?install=1 — PWA install card (layered above whatever screen is showing)
  // -------------------------------------------------------------------------

  showInstall(): void {
    if (this.installState !== 'idle') return;
    let autoTried = false;
    let timedOut = false;
    this.installState = hasInstallEvent() ? 'prompting' : 'checking';
    this.renderInstall();
    const onAvailable = (): void => {
      // First chance: try the native dialog straight away. Chrome usually wants a tap first,
      // in which case we fall through to the card with a real button.
      if (!autoTried && !timedOut) {
        autoTried = true;
        this.installState = 'prompting';
        this.renderInstall();
        void promptInstall().then((outcome) => {
          if (this.installState === 'idle') return;
          if (outcome === 'accepted') this.installState = 'done';
          else if (outcome === 'dismissed') return this.closeInstall();
          else this.installState = 'ready';
          this.renderInstall();
        });
        return;
      }
      if (this.installState === 'checking' || this.installState === 'manual') {
        this.installState = 'ready';
        this.renderInstall();
      }
    };
    const stopAvailable = onInstallAvailable(onAvailable);
    const stopInstalled = onAppInstalled(() => {
      this.installState = 'done';
      this.renderInstall();
    });
    const timer = setTimeout(() => {
      timedOut = true;
      if (this.installState === 'checking') {
        this.installState = 'manual';
        this.renderInstall();
      }
    }, 3000);
    this.installCleanup = () => {
      stopAvailable();
      stopInstalled();
      clearTimeout(timer);
    };
  }

  private closeInstall(): void {
    clearInstallRequest();
    this.installState = 'idle';
    this.installCleanup?.();
    this.installCleanup = null;
    this.installEl?.remove();
    this.installEl = null;
  }

  private renderInstall(): void {
    const st = this.installState;
    if (st === 'idle') return;
    if (!this.installEl) {
      this.installEl = document.createElement('div');
      this.installEl.className = 'install-layer';
      this.root.appendChild(this.installEl);
    }
    const el = this.installEl;
    el.hidden = st === 'prompting';
    if (st === 'prompting') return;
    const I = T.install;
    const title = st === 'done' ? I.successTitle : st === 'manual' ? I.manualTitle : I.title;
    let body = '';
    if (st === 'checking') body = `<p class="body spin-line"><span class="spinner" aria-hidden="true"></span>${esc(I.checking)}</p>`;
    if (st === 'ready') body = `<p class="body">${esc(I.ready)}</p>`;
    if (st === 'manual') body = `<p class="body">${esc(I.manual[detectPlatform()])}</p><p class="hint">${esc(I.already)}</p>`;
    if (st === 'done') body = `<p class="body">${esc(I.successText)}</p>`;
    const primary =
      st === 'ready'
        ? `<button class="btn primary big" data-act="install-now"><span>${esc(I.button)}</span></button>`
        : st === 'manual' || st === 'done'
          ? `<button class="btn primary big" data-act="install-close"><span>${esc(st === 'done' ? I.successButton : I.close)}</span></button>`
          : '';
    const secondary = st === 'ready' || st === 'checking' ? `<button class="link-btn" data-act="install-close">${esc(I.later)}</button>` : '';
    el.innerHTML = `<div class="card install-card enter" role="dialog" aria-label="${esc(title)}">
        ${this.icon(st === 'done' ? 'gold' : 'dove', 56)}
        <h2>${esc(title)}</h2>
        ${body}
        ${primary}
        ${secondary}
      </div>`;
  }

  private installNow(): void {
    // no await before promptInstall(): the tap's user activation must still be on the stack
    this.installState = 'prompting';
    const p = promptInstall();
    this.renderInstall();
    void p.then((outcome) => {
      if (outcome === 'accepted') this.installState = 'done';
      else if (outcome === 'dismissed') return this.closeInstall();
      else this.installState = 'manual';
      this.renderInstall();
    });
  }

  /** Cheat mode's options (opened by the secret on the title screen). */
  showCheats(animate: boolean): void {
    const c = this.g.cheats;
    const row = (key: 'rich' | 'invincible' | 'skip', label: string): string =>
      `<button class="cheat-row ${c[key] ? 'on' : ''}" data-act="cheat" data-key="${key}" aria-pressed="${c[key]}"><span>${esc(label)}</span><i class="switch"></i></button>`;
    const w = c.startWave;
    const spec = waveSpec(w);
    const stage = stageFor(w);
    const where = spec.boss
      ? T.cheat.boss(T.bosses[spec.boss].name)
      : `${T.chapter(roman(stage.chapter))} · ${T.stages[stage.theme.id].name}`;
    const step = (d: number, label: string): string =>
      `<button class="step" data-act="cheat-wave" data-d="${d}" ${(d < 0 ? w <= 1 : w >= CHEAT_MAX_WAVE) ? 'disabled' : ''}>${label}</button>`;
    const html = `<div class="card cheat-card">
        <h2>${esc(T.cheat.title)}</h2>
        <p class="body">${esc(T.cheat.note)}</p>
        ${row('rich', T.cheat.rich(fmt(CHEAT_RICH)))}
        ${row('invincible', T.cheat.invincible)}
        ${row('skip', T.cheat.skip)}
        <div class="cheat-wave">
          <span>${esc(T.cheat.startWave)}</span>
          <div class="stepper">${step(-10, '−10')}${step(-1, '−')}<b>${w}</b>${step(1, '+')}${step(10, '+10')}</div>
          <small>${esc(where)}</small>
        </div>
        <button class="btn primary big" data-act="cheat-done"><span>${T.back}</span></button>
        <button class="link-btn" data-act="cheat-leave">${esc(T.cheat.leave)}</button>
      </div>`;
    if (animate) this.set('cheats', html, 'center dim');
    else this.screenEl.innerHTML = html;
  }

  showHud(_visible: boolean): void {
    this.set('hud', '');
  }

  showPause(): void {
    this.set(
      'pause',
      `<div class="card pause-card">
        <h2>${T.paused}</h2>
        ${this.updateButton()}
        ${this.toggles()}
        <button class="btn primary big" data-act="resume">${SVG.play}<span>${T.resume}</span></button>
        ${this.g.cheatMode && this.g.cheats.skip ? `<button class="btn cheat-btn" data-act="cheat-clear">${esc(T.cheat.clearWave)}</button>` : ''}
        <button class="btn" data-act="restart">${T.restart}</button>
        <button class="btn" data-act="title">${T.toTitle}</button>
        ${this.exitBtn()}
        ${this.g.cheatMode ? '' : `<p class="leave-note">${esc(T.leaveCost(this.g.player.lives <= 1))}</p>`}
      </div>`,
      'center dim',
    );
  }

  showTally(t: TallyData): void {
    const g = this.g;
    const rows: string[] = [];
    const row = (label: string, value: string, cls = ''): void => {
      rows.push(`<div class="row ${cls}" style="--i:${rows.length}"><span>${label}</span><b>${value}</b></div>`);
    };
    row(T.redeemed, fmt(t.redeemed));
    row(T.accuracy, `${Math.round(t.accuracy * 100)}% <small>+${fmt(t.accuracyBonus)}</small>`);
    row(T.waveBonus, `+${fmt(t.waveBonus)}`);
    if (t.perfectBonus > 0) row(T.perfectBonus, `+${fmt(t.perfectBonus)}`, 'gold');
    for (const b of t.blessings) row(T.calfLabel, `✓ ${esc(b)}`, 'gold');
    if (t.quiz) row(T.quizLabel, `${t.quiz.correct ? '✓' : '✗'} ${esc(t.quiz.text)}`, t.quiz.correct ? 'gold' : 'bad');
    if (t.allIn) {
      const gain = (t.allIn.perfect ? ALL_IN_PERFECT : ALL_IN_WIN) - 1;
      row(T.specials.allin.name, `✓ ${this.coin(16)}+${fmt(t.allIn.payout)} <small>+${fmtPct(gain)}</small>`, 'gold');
    }
    row(T.talentsEarned, `${this.coin(16)}+${fmt(t.talents)}`, 'gold');
    if (t.interest > 0) row(T.bankInterest, `${this.icon('bank', 16)}${this.coin(16)}+${fmt(t.interest)}`, 'gold');
    if (t.overflow > 0) row(T.overflowLabel, `${this.coin(16)}${fmt(t.overflow)} → +${fmt(t.overflow * TALENT_SCORE)}`, 'gold');
    this.set(
      'tally',
      `<div class="card tally-card">
        <div class="kicker">${T.wave(t.wave)}</div>
        <h2>${T.waveCleared}</h2>
        ${t.perfectBonus > 0 ? `<div class="perfect">${T.perfect}</div>` : ''}
        <div class="rows">${rows.join('')}</div>
        <div class="total"><span>${T.score}</span><b>${fmt(g.score)}</b></div>
        ${this.updateButton()}
        <div class="actions">
          ${this.armoryButton()}
          <button class="btn primary" data-act="next">${T.nextWave(t.wave + 1)} ${SVG.play}</button>
        </div>
      </div>`,
      'center dim',
    );
  }

  showGameOver(o: { score: number; wave: number; talents: number; best: number; isNew: boolean; lost?: number }): void {
    this.lastGameOver = o;
    this.set(
      'gameover',
      `<div class="card over-card">
        <p class="verse">“${esc(T.gameOverVerse.t)}”<em>${esc(T.gameOverVerse.r)}</em></p>
        ${o.isNew ? `<div class="perfect">${T.newHigh}</div>` : ''}
        <div class="big-score">${fmt(o.score)}</div>
        <div class="sub">${T.reachedWave(o.wave)} · ${T.best} ${fmt(o.best)}</div>
        ${o.lost ? `<div class="lost">${this.icon('allin', 18)}<span>${esc(T.allInLost(fmt(o.lost)))}</span></div>` : ''}
        ${this.updateButton()}
        <button class="btn primary big" data-act="play">${SVG.play}<span>${T.playAgain}</span></button>
        ${this.armoryButton()}
        <button class="btn" data-act="title">${T.toTitle}</button>
        ${this.exitBtn()}
      </div>`,
      'center dim',
    );
  }

  showArmory(from: ArmoryReturn): void {
    this.armoryReturn = from;
    this.g.audio.playMusic('shop');
    this.renderArmory(true);
  }

  private statLine(id: UpgradeId, a: ShipStats, b: ShipStats | null): string {
    const f = (s: ShipStats): string => {
      switch (id) {
        case 'shield':
          return `${s.maxShield}`;
        case 'armor':
          return `${s.lives}`;
        case 'oil':
          return `${Math.round(s.maxEnergy)}`;
        case 'trumpets':
          return `${s.maxBurst}`;
        case 'sword':
          return `${s.damage.toFixed(2)}`;
        case 'sandals':
          return `${Math.round(s.maxSpeed)}`;
        case 'crook':
          return `${Math.round(s.pickupRadius + s.magnetRadius)}`;
        case 'steward':
          return fmtPct(s.interest);
      }
    };
    return `<div class="stat">${T.upgrades[id].stat}: <b>${f(a)}</b>${b ? ` → <b class="next">${f(b)}</b>` : ''}</div>`;
  }

  /** What the next weapon level brings: charge power, and for the Ray its reach. */
  private weaponStats(w: WeaponDef, lvl: number): string {
    const max = lvl >= WEAPON_MAX_LEVEL;
    const step = (a: string, b: string): string => `<b>${a}</b>${max || a === b ? '' : ` → <b class="next">${b}</b>`}`;
    const pct = (l: number): string => `${Math.round(chargeMul(w, l) * 100)}%`;
    let html = `<div class="stat">${T.chargeStat}: ${step(pct(lvl), pct(lvl + 1))}</div>`;
    if (w.id === 'laser') {
      const a = raySpec(lvl);
      const b = raySpec(lvl + 1);
      const pierce = (n: number): string => (Number.isFinite(n) ? `${n}` : T.pierceAll);
      const sec = (n: number): string => {
        const v = Number.isInteger(n) ? n.toFixed(1) : String(Math.round(n * 100) / 100);
        return `${T.locale === 'de' ? v.replace('.', ',') : v} s`;
      };
      html += `<div class="stat">${T.pierces}: ${step(pierce(a.pierce), pierce(b.pierce))} · ${step(sec(a.dur), sec(b.dur))}</div>`;
    }
    return html;
  }

  private renderArmory(animate: boolean, flashId?: string): void {
    const d = this.g.save.data;
    const scrollEl = this.screenEl.querySelector('.list') as HTMLElement | null;
    const scroll = scrollEl ? scrollEl.scrollTop : 0;
    let cards = '';
    if (this.armoryTab === 'upgrades') {
      for (const u of UPGRADES) {
        const lvl = d.upgrades[u.id] ?? 0;
        const max = lvl >= u.max;
        const cost = upgradeCost(u, lvl);
        const cur = computeStats(d.upgrades);
        const next = max ? null : computeStats({ ...d.upgrades, [u.id]: lvl + 1 });
        const pips = Array.from({ length: u.max }, (_, i) => `<i class="${i < lvl ? 'on' : ''}"></i>`).join('');
        const tr = T.upgrades[u.id];
        cards += `<div class="item ${flashId === u.id ? 'flash' : ''}">
          ${this.icon(u.id, 44)}
          <div class="info">
            <div class="name">${esc(tr.name)} <span class="ref">${esc(tr.ref)}</span></div>
            <div class="desc">${esc(tr.desc)}</div>
            ${this.statLine(u.id, cur, next)}
            <div class="pips">${pips}</div>
          </div>
          ${
            max
              ? `<div class="maxed">${T.max}</div>`
              : `<button class="buy ${cost > d.talents ? 'poor' : ''}" data-act="buy" data-id="${u.id}">${this.coin(16)}${fmt(cost)}</button>`
          }
        </div>`;
      }
    } else if (this.armoryTab === 'specials') {
      // bought for the next wave only, one kind per wave with up to two charges; a different one
      // can be swapped in (bought charges refunded in full, none for a blessing's free charge)
      cards += `<p class="tab-note">${esc(T.specialsNote)}</p>`;
      const refund = specialRefund(d);
      for (const s of SPECIALS) {
        const tr = T.specials[s.id];
        const armed = d.special === s.id;
        // All or Nothing costs everything in hand: a fee, the rest is its stake
        const allIn = s.id === 'allin';
        const cost = allIn ? allInFee(d.allInPlays ?? 0) : s.cost; // All or Nothing: the fee, 100 more with every play
        // All or Nothing can't be played again at or below the last wave it was played on
        const lockedTo = allIn && !armed && this.g.upcomingWave() <= (d.allInWave ?? 0) ? (d.allInWave ?? 0) + 1 : 0;
        const stake = armed ? (d.specialStake ?? 0) : Math.max(0, d.talents + refund - cost);
        // another charge of the armed special costs its price from the hand; a new one may use the refund
        const charges = armed ? (d.specialCharges ?? 1) : 0;
        const full = armed && (allIn || charges >= SPECIAL_MAX_CHARGES);
        const poor = allIn ? stake < 1 || lockedTo > 0 : cost > d.talents + (armed ? 0 : refund);
        const action = full
          ? `<div class="maxed eq">${T.specialReady}</div>`
          : `<button class="buy ${poor ? 'poor' : ''}" data-act="buys" data-id="${s.id}">${armed ? '+1 ' : ''}${this.coin(16)}${allIn ? T.allInBuy : fmt(cost)}</button>`;
        const time = s.dur > 0 ? T.specialLasts(s.dur) : T.specialInstant;
        cards += `<div class="item ${flashId === s.id ? 'flash' : ''} ${armed ? 'equipped' : ''}">
          ${this.icon(s.id, 44)}
          <div class="info">
            <div class="name">${esc(tr.name)} <span class="ref">${esc(tr.ref)}</span></div>
            <div class="desc">${esc(tr.desc)}</div>
            <div class="stat">${esc(allIn ? (armed && d.specialGift ? T.allInStakeFree(fmt(stake)) : T.allInStake(fmt(stake), fmt(cost))) : armed ? `${time} · ${T.specialCharges(charges, SPECIAL_MAX_CHARGES)}` : time)}</div>
            ${lockedTo ? `<div class="stat locked">${esc(T.allInFrom(lockedTo))}</div>` : ''}
          </div>
          ${action}
        </div>`;
      }
    } else if (this.armoryTab === 'bank') {
      // the bank: deposit and withdraw; it pays interest into the hand on every wave cleared (Game.waveCleared)
      const bank = d.bank ?? 0;
      const rate = computeStats(d.upgrades).interest;
      // two buttons, each moving all it can: the Talents in hand in (up to BANK_CAP in the bank), or
      // the bank out (less the fee, up to a full purse)
      const btn = (dir: 'in' | 'out', label: string, have: number): string =>
        `<button class="buy bank-btn" data-act="bank" data-dir="${dir}" ${have < 1 ? 'disabled' : ''}><span>${esc(label)}</span><small>${this.coin(14)}${fmt(have)}</small></button>`;
      cards += `<div class="item bank-card ${flashId === 'bank' ? 'flash' : ''}">
          ${this.icon('bank', 44)}
          <div class="info">
            <div class="name">${esc(T.bankBalance)}</div>
            <div class="bank-balance">${this.coin(20)}<b>${fmt(bank)}</b></div>
            <div class="stat">${esc(T.bankRate(fmtPct(rate)))}</div>
            <div class="stat">${esc(T.bankNext(fmt(bankPayout(bank, rate, d.bankCarry).paid)))}</div>
            <div class="stat">${esc(T.bankFee(fmtPct(BANK_WITHDRAW_FEE)))}</div>
            <div class="stat">${esc(T.bankCaps(fmt(BANK_CAP)))}</div>
          </div>
        </div>
        <div class="bank-actions">${btn('in', T.bankDeposit, bankDepositable(d))}${btn('out', T.bankWithdraw, bankWithdrawable(d))}</div>
        <p class="tab-note">${esc(T.bankNote)}</p>
        <p class="tab-note verse">“${esc(T.bankVerse.t)}”<em>${esc(T.bankVerse.r)}</em></p>`;
    } else {
      for (const w of WEAPONS) {
        const owned = d.weapons.owned.includes(w.id);
        const eq = d.weapons.equipped === w.id;
        const tr = T.weapons[w.id];
        let info: string;
        let action: string;
        if (owned) {
          // bought: upgrade it level by level, equip it
          const lvl = this.g.save.weaponLevel(w.id);
          const cost = weaponUpgradeCost(w, lvl);
          // levels 5–9 (late-game power) look brighter; the next perk is shown below
          const pips = Array.from(
            { length: WEAPON_MAX_LEVEL },
            (_, i) => `<i class="${i < lvl ? 'on' : ''} ${i >= WEAPON_CLASSIC_LEVEL ? 'late' : ''}"></i>`,
          ).join('');
          const tier = PERK_LEVELS.findIndex((l) => l > lvl);
          const perk = tier >= 0 ? `<div class="stat perk">★ ${esc(T.perkAt(PERK_LEVELS[tier], T.perks[w.id][tier]))}</div>` : '';
          info = `${this.weaponStats(w, lvl)}<div class="pips w9">${pips}</div>${perk}`;
          const up =
            lvl >= WEAPON_MAX_LEVEL
              ? `<div class="maxed">${T.max}</div>`
              : `<button class="buy ${cost > d.talents ? 'poor' : ''}" data-act="upw" data-id="${w.id}">${this.coin(16)}${fmt(cost)}</button>`;
          const eqBtn = eq
            ? `<div class="maxed eq">${T.equipped}</div>`
            : `<button class="buy equip" data-act="equip" data-id="${w.id}">${T.equip}</button>`;
          action = `<div class="acts">${up}${eqBtn}</div>`;
        } else {
          info = `<div class="stat">${esc(T.weaponUnlockHint)}</div>`;
          action = `<button class="buy ${w.cost > d.talents ? 'poor' : ''}" data-act="buyw" data-id="${w.id}">${this.coin(16)}${fmt(w.cost)}</button>`;
        }
        cards += `<div class="item ${flashId === w.id ? 'flash' : ''} ${eq ? 'equipped' : ''}">
          ${this.icon(w.id, 44)}
          <div class="info">
            <div class="name">${esc(tr.name)}</div>
            <div class="desc">${esc(tr.desc)}</div>
            <div class="stat">${esc(tr.charge)}</div>
            ${info}
          </div>
          ${action}
        </div>`;
      }
    }
    const back = this.armoryReturn === 'tally' ? `${T.nextWave(this.g.wave + 1)} ${SVG.play}` : T.back;
    const html = `<div class="armory">
        <header>
          <button class="icon-btn" data-act="armory-back" aria-label="${T.back}">${SVG.back}</button>
          <div class="titles"><h2>${T.armoryTitle}</h2></div>
          <div class="balance">${this.coin(20)}<b>${fmt(d.talents)}</b></div>
        </header>
        <p class="verse">“${esc(T.armoryVerse.t)}”<em>${esc(T.armoryVerse.r)}</em></p>
        <div class="tabs">
          ${(
            [
              ['upgrades', T.tabUpgrades],
              ['weapons', T.tabWeapons],
              ['specials', T.tabSpecials],
              ['bank', T.tabBank],
            ] as const
          )
            .map(([id, label]) => `<button class="${this.armoryTab === id ? 'on' : ''}" data-act="tab" data-id="${id}">${label}</button>`)
            .join('')}
        </div>
        <div class="list scroll">${cards}</div>
        <footer><button class="btn primary big" data-act="armory-done">${back}</button></footer>
      </div>`;
    if (animate) this.set('armory', html, 'full dim');
    else {
      this.screenEl.innerHTML = html;
      const l = this.screenEl.querySelector('.list') as HTMLElement | null;
      if (l) l.scrollTop = scroll;
    }
  }

  // -------------------------------------------------------------------------
  // actions
  // -------------------------------------------------------------------------

  /** Taps on the title screen's background: along with the melody, they open cheat mode. */
  private onPointerDown = (ev: PointerEvent): void => {
    if (this.screen !== 'title' || this.g.cheatMode) return;
    if ((ev.target as HTMLElement).closest('button, a, input, [data-act]')) return;
    const n = this.g.titleTap(ev.timeStamp);
    // a soft ring once the taps are clearly on the beat
    if (n >= 3 && n < CHEAT_TAPS) this.ripple(ev.clientX, ev.clientY);
    clearTimeout(this.recheckT);
    this.recheckT = setTimeout(() => {
      if (this.screen === 'title') this.g.titleRecheck();
    }, 350);
  };

  private ripple(x: number, y: number): void {
    const r = this.root.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'tap-ripple';
    el.style.left = `${x - r.left}px`;
    el.style.top = `${y - r.top}px`;
    this.root.appendChild(el);
    setTimeout(() => el.remove(), 700);
  }

  private onClick = (ev: Event): void => {
    const el = (ev.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!el) return;
    const act = el.dataset.act!;
    const g = this.g;
    if (act !== 'buy' && act !== 'buyw') {
      g.audio.play('uiTap');
      haptic('selection');
    }
    switch (act) {
      case 'play':
        g.audio.unlock();
        if (this.askUpdate(() => g.startRun())) break;
        g.startRun();
        break;
      case 'update-later': {
        const then = this.updateLater;
        this.updateLater = null;
        then?.();
        break;
      }
      case 'pause':
        g.pause();
        break;
      case 'resume':
        if (this.askUpdate(() => g.resume())) break;
        g.resume();
        break;
      case 'restart':
        g.restartWave(); // costs a life mid-wave
        break;
      case 'title':
        g.leaveToTitle(); // costs a life mid-wave
        break;
      case 'update-now':
        this.onApplyUpdate?.();
        break;
      case 'install-now':
        this.installNow();
        break;
      case 'install-close':
        this.closeInstall();
        break;
      case 'quiz-answer':
        this.answerQuiz(Number(el.dataset.i));
        break;
      case 'offer':
        this.answerOffer(el.dataset.yes === '1');
        break;
      case 'quiz-continue':
        this.quizState = null;
        g.afterQuiz();
        break;
      case 'reset-ask':
        g.audio.play('uiOpen');
        this.showResetConfirm();
        break;
      case 'reset-cancel':
        this.showTitle();
        break;
      case 'reset-do':
        g.resetProgress();
        g.audio.play('uiDeny', { pitch: 0.8 });
        haptic('warning');
        break;
      case 'exit':
        g.leaveWave(); // costs a life mid-wave
        g.save.commit();
        send({ type: 'exit' });
        break;
      case 'privacy': {
        const url = privacyUrl(T.locale);
        if (url) openUrl(url);
        break;
      }
      case 'next':
        if (this.askUpdate(() => g.continueAfterTally())) break;
        g.continueAfterTally();
        break;
      case 'armory': {
        const from: ArmoryReturn = this.screen === 'tally' ? 'tally' : this.screen === 'gameover' ? 'gameover' : 'title';
        g.audio.play('uiOpen');
        this.showArmory(from);
        break;
      }
      case 'armory-back':
      case 'armory-done':
        this.leaveArmory(act === 'armory-done');
        break;
      case 'tab':
        this.armoryTab = (['weapons', 'specials', 'bank'] as const).find((t) => t === el.dataset.id) ?? 'upgrades';
        this.renderArmory(false);
        this.screenEl.querySelector('.list')?.scrollTo(0, 0); // a new tab starts at its top
        break;
      case 'buy':
        this.buyUpgrade(el.dataset.id as UpgradeId, el);
        break;
      case 'buyw':
        this.buyWeapon(el.dataset.id as WeaponId, el);
        break;
      case 'upw':
        this.upgradeWeapon(el.dataset.id as WeaponId, el);
        break;
      case 'buys':
        this.buySpecial(el.dataset.id as SpecialId, el);
        break;
      case 'bank':
        this.bankMove(el.dataset.dir === 'out' ? 'out' : 'in', el);
        break;
      case 'equip': {
        const w = el.dataset.id as WeaponId;
        g.save.data.weapons.equipped = w;
        if (g.scene === 'play') {
          g.player.equipped = w;
          g.player.weapon = w;
        }
        g.save.commit();
        this.renderArmory(false, w);
        break;
      }
      case 'cheats':
        g.audio.play('uiOpen');
        this.showCheats(true);
        break;
      case 'cheat': {
        const key = el.dataset.key as 'rich' | 'invincible' | 'skip';
        g.setCheat(key, !g.cheats[key]);
        this.showCheats(false);
        break;
      }
      case 'cheat-wave':
        g.cheats.startWave = Math.max(1, Math.min(CHEAT_MAX_WAVE, g.cheats.startWave + Number(el.dataset.d)));
        this.showCheats(false);
        break;
      case 'cheat-done':
        this.showTitle();
        break;
      case 'cheat-leave':
        g.leaveCheats();
        break;
      case 'cheat-clear':
        g.resume();
        g.cheatClearWave();
        break;
      case 'toggle': {
        const key = el.dataset.key as keyof GameSettings;
        const on = !g.save.data.settings[key];
        g.applySettings({ [key]: on });
        el.classList.toggle('on', on);
        el.classList.toggle('off', !on);
        el.setAttribute('aria-pressed', String(on));
        if (key === 'haptics' && on) haptic('medium');
        break;
      }
    }
  };

  private leaveArmory(done: boolean): void {
    const g = this.g;
    g.refreshStats();
    switch (this.armoryReturn) {
      case 'tally':
        g.audio.playMusic(g.stageMusic);
        if (done) g.continueAfterTally();
        else if (g.tally) this.showTally(g.tally);
        break;
      case 'gameover':
        g.audio.playMusic('title');
        if (this.lastGameOver) this.showGameOver({ ...this.lastGameOver, talents: this.lastGameOver.talents });
        else this.showTitle();
        break;
      default:
        g.audio.playMusic('title');
        this.showTitle();
    }
  }

  private deny(el: HTMLElement): void {
    this.g.audio.play('uiDeny');
    haptic('warning');
    el.classList.remove('shake');
    void el.offsetWidth;
    el.classList.add('shake');
  }

  private buyUpgrade(id: UpgradeId, el: HTMLElement): void {
    const g = this.g;
    const d = g.save.data;
    const def = UPGRADES.find((u) => u.id === id);
    if (!def) return;
    const lvl = d.upgrades[id] ?? 0;
    if (lvl >= def.max) return;
    const cost = upgradeCost(def, lvl);
    if (cost > d.talents) return this.deny(el);
    d.talents -= cost;
    d.upgrades[id] = lvl + 1;
    g.save.commit();
    g.refreshStats();
    // apply instantly mid-run where it makes sense
    if (g.scene === 'play') {
      const p = g.player;
      if (id === 'shield') p.shield = Math.min(p.shield + 1, p.stats.maxShield);
      if (id === 'armor') p.lives += 1;
      if (id === 'oil') p.energy = p.stats.maxEnergy;
      if (id === 'trumpets') p.burst = p.maxBurst;
    }
    g.audio.play('uiBuy');
    haptic('success');
    this.renderArmory(false, id);
  }

  private upgradeWeapon(id: WeaponId, el: HTMLElement): void {
    const g = this.g;
    const d = g.save.data;
    const def = WEAPONS.find((w) => w.id === id);
    if (!def || !d.weapons.owned.includes(id)) return;
    const lvl = g.save.weaponLevel(id);
    if (lvl >= WEAPON_MAX_LEVEL) return;
    const cost = weaponUpgradeCost(def, lvl);
    if (cost > d.talents) return this.deny(el);
    d.talents -= cost;
    g.save.setWeaponLevel(id, lvl + 1);
    g.save.commit();
    g.audio.play('uiBuy');
    haptic('success');
    this.renderArmory(false, id);
  }

  /**
   * A special for the next wave. Buying the armed one again adds a charge (up to two); buying
   * another one swaps it (bought charges are refunded in full). All or Nothing takes every Talent
   * in hand: its fee, and the rest as its stake.
   */
  private buySpecial(id: SpecialId, el: HTMLElement): void {
    const g = this.g;
    const d = g.save.data;
    const def = SPECIALS.find((s) => s.id === id);
    if (!def) return;
    if (d.special === id) {
      const charges = d.specialCharges ?? 1;
      if (id === 'allin' || charges >= SPECIAL_MAX_CHARGES) return;
      if (def.cost > d.talents) return this.deny(el);
      d.talents -= def.cost;
      d.specialCharges = charges + 1;
      g.save.commit();
      g.audio.play('uiBuy');
      haptic('success');
      this.renderArmory(false, id);
      return;
    }
    const purse = d.talents + specialRefund(d);
    if (id === 'allin') {
      const fee = allInFee(d.allInPlays ?? 0);
      if (purse - fee < 1 || g.upcomingWave() <= (d.allInWave ?? 0)) return this.deny(el);
      d.talents = 0;
      d.specialStake = purse - fee; // the fee is gone, whatever happens
    } else {
      if (def.cost > purse) return this.deny(el);
      d.talents = purse - def.cost;
      d.specialStake = 0;
    }
    d.special = id;
    d.specialCharges = 1;
    d.specialGift = false;
    g.save.commit();
    g.audio.play('uiBuy');
    haptic('success');
    this.renderArmory(false, id);
  }

  /**
   * The bank: the Talents in hand go in (`in`, until the bank holds BANK_CAP), or the bank comes out
   * (`out`, until the purse holds TALENT_CAP): what leaves the bank reaches the hand less
   * BANK_WITHDRAW_FEE, in whole Talents.
   */
  private bankMove(dir: 'in' | 'out', el: HTMLElement): void {
    const g = this.g;
    const d = g.save.data;
    const bank = d.bank ?? 0;
    const amount = dir === 'in' ? bankDepositable(d) : bankWithdrawable(d);
    if (amount < 1) return this.deny(el);
    if (dir === 'in') {
      d.talents -= amount;
      d.bank = Math.round((bank + amount) * 100) / 100;
    } else {
      d.talents += amount;
      // all of it out, or as much as the purse holds: the bank keeps the rest (the fee is on what left)
      d.bank = amount >= bankWithdrawal(bank) ? 0 : Math.max(0, Math.round((bank - amount / (1 - BANK_WITHDRAW_FEE)) * 100) / 100);
    }
    g.save.commit();
    g.audio.play('coin', { pitch: dir === 'in' ? 1.1 : 0.9 });
    haptic('light');
    this.renderArmory(false, 'bank');
  }

  private buyWeapon(id: WeaponId, el: HTMLElement): void {
    const g = this.g;
    const d = g.save.data;
    const def = WEAPONS.find((w) => w.id === id);
    if (!def || d.weapons.owned.includes(id)) return;
    if (def.cost > d.talents) return this.deny(el);
    d.talents -= def.cost;
    d.weapons.owned.push(id);
    d.weapons.equipped = id;
    if (g.scene === 'play') {
      g.player.equipped = id;
      g.player.weapon = id;
    }
    g.save.commit();
    g.audio.play('uiBuy');
    haptic('success');
    this.renderArmory(false, id);
  }
}
