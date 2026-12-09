# Faith Invaders — Game Design

> *"The night is far spent, the day is at hand: let us therefore cast off the works of darkness,
> and let us put on the armour of light."* — Romans 13:12

A Space-Invaders-like arcade shooter. The player flies **the Dove**, a vessel of light,
against formations of **shadows** (works of darkness). Enemies are not killed but
**redeemed**: hit by light, they dissolve into golden sparks and a small light rises up.
Enemy projectiles are the **fiery darts of the wicked** (Eph 6:16), which the
**Shield of Faith** quenches.

Scripture: English uses the KJV, German uses Luther 1912 (both public domain).

---

## Game modes

Chosen at start-up: `?mode=arcade` on the web, `mode="arcade"` for React Native, or `GameConfig.mode`.

| | **Standard** (default) | **Arcade** |
|---|---|---|
| Boosts from the sky (Wings, Fire, Loaves, Manna regen) | last **until the end of the wave** | 12 s / 6 s, carry over into the next wave |
| Weapon capsules | until the end of the wave | until a life is lost |
| Laser capsule (Ray of Glory) | **10 s** | **10 s** |
| Grace (+1 life) | for that wave only: lives are capped to the permanent maximum at the next wave | persists |
| Golden Calf | drops coins and brings a **blessing** (see below) | drops coins and a gift |

Permanent progress always comes from the Armory (Talents), the Golden Calf (standard) and the Scroll of Wisdom.

**Blessings.** A fallen Golden Calf (standard mode) and a right quiz answer each bring a blessing, by chance one of three (1 in 3 each, `BLESSING_*` in `balance.ts`):
- a **permanent level**: +1 of a random Armory upgrade that isn't maxed. The Calf may also pick a level of the equipped weapon; the quiz never does (too strong).
- a **free special for the next wave**: a random one, armed like a bought one. Swapping it in the Armory refunds nothing.
- **Talents**: 20 + 2 × wave.

With a special already waiting for the next wave, the special blessing brings Talents instead. With nothing left to level (every upgrade maxed, and for the Calf the equipped weapon too), the level's place goes to a **boon**, one of three: **an extra life**, **an extra shield charge** (above the maximum; a life instead in a shieldless wave) or **manna** (faster Light refill). The Calf's boon helps at once; the quiz's comes with the next wave (kept over the lives cap for it, and in the saved run). The title screen shows an "Arcade mode" badge in arcade mode.

**A run lasts until Game Over.** Leaving it (Main menu, the host's `restart`, or closing the app) keeps it in the save (`SaveData.run`, written by `Game.saveRun`), and the title screen's Play button reads **"Continue · Wave N"**: it goes on at that wave. Left between waves (tally, quiz, Armory), the next wave comes, for free. **Leaving a wave in play through the pause menu costs a life** (*Main menu*, *Restart wave*, or the host's *Exit* button; `Game.leaveWave`), so a wave going badly can't be escaped; with the last life it is Game Over. The pause menu says so in red. That wave then starts over, from the score it began with and with the lives left (a life lost stays lost). The quiz questions asked so far and a waiting boon are kept too. The special armed for a wave is used up when it starts, so leaving mid-wave loses it and any All or Nothing stake, as before. A wrong quiz answer's shieldless wave is kept too. Only Game Over ends the run; the next Play starts at wave 1, so the easy waves can't be replayed for money. Cheat mode starts at its own wave and leaves the saved run alone. Boosts, capsules and Grace lives are not kept (arcade mode's included).

## Hardcore

Opens once **everything is maxed** (`everythingMaxed` in `balance.ts`):
- every Armory upgrade at its maximum;
- every weapon owned, at level 9;
- a full purse and a full bank (9,999 Talents each).

The check runs whenever the save is written (`SaveStore.commit`). The moment it opens, the `hardcoreUnlock` fanfare plays and a banner says so: drums, a brass call climbing out of D minor, then a crown of D major with bells. `SaveData.hardcoreUnlocked` keeps it open for good, also after **Reset progress**.

From then on, every new game (Play without a run in progress, Play again) asks **Normal** or **Hardcore**:
- **One life, no shield.** The first hit ends the run.
- `refreshStats` sets `lives: 1, maxShield: 0` whatever the Armory says.
- No shield or Grace pickups fall. One already falling gives points.
- Blessings bring manna where they would bring a life or a shield.
- **A wrong quiz answer ends the run** (a broken shield would mean nothing there). The quiz card warns of it; the run is gone from the save the moment the answer is given, and Game Over follows when the card is closed.
- **More Talents:** at the end of a wave, the Talents it brought (coins, the clear reward, the Golden Calf's) count **×2** (`HARDCORE_TALENTS`). One flat rate: the first hit ends a Hardcore run, so every wave cleared there is perfect anyway. Bank interest, All or Nothing and the quiz's blessing are not multiplied. The tally shows the extra as "Hardcore ×2"; beyond a full purse it turns into score like any Talents.
- Every other upgrade, the weapons and the specials work as usual.
- The HUD shows **HARDCORE** next to the score.
- A Hardcore run is kept like any run (`SavedRun.hardcore`): Play reads **"Continue · Hardcore · Wave N"**.
- Its best score is its own (`SaveData.hardcoreBest`), and so is its online highscore list.
- Standard mode only: arcade mode has its own rules and list.

In cheat mode, Hardcore opens like everything else (for that session only) and can be played for testing.

### Fresh Hardcore

The third button on the new-game card: Hardcore from nothing.
- The run starts like a new save: no upgrades, only Light Bolts at level 0, no Talents, an empty bank, no specials.
- Everything earned on the way is the run's own: Talents, Armory buys between waves, the bank, specials.
- The player's real progress waits meanwhile; at Game Over all of it is back, as when leaving cheat mode.
- Shared with the real save the whole time: settings, achievements, the player ID, Hardcore unlocked and the best scores.
- How (`SaveStore.enterFresh` / `leaveFresh`):
  - The real save is put aside; `data` holds the run's progress.
  - What is stored is the real save with the run's progress in `SaveData.fresh`.
  - So a Fresh run left for the title screen, or the app closed, continues with Play: "Continue · Fresh · Wave N". The title screen and its Armory meanwhile show the real progress.
  - A backup holds the real save (with `fresh`).
- Its best is `SaveData.freshBest`; a Fresh score also counts for `hardcoreBest`.
- The HUD shows a green sprout after **HARDCORE**; Game Over shows a **Fresh Hardcore** badge.
- Online it goes into the Hardcore list (a sprout marks the entry when it is the player's best there) and into the Fresh runs, which the **Fresh runs only** filter on the Hardcore tab shows.
- Not in cheat mode. **Reset progress** discards a Fresh run that was left.

## Online highscore list

Three lists, **Normal**, **Arcade** and **Hardcore** (`BoardMode`). The **Highscores** button on the title screen opens them.

**Entering a score:**
- At Game Over, a name field and **Submit** enter the score, only when it beats the player's own best of its kind (`highScore`, `hardcoreBest` or `freshBest`): a lower score wouldn't change the entry. Otherwise a **Highscores** button opens the list. Nothing is shown in cheat mode, with no score, or when the list is off.
- The player is known to the list by a random public id and a secret key (`SaveData.player`). They are made on the first submission and kept by Reset progress.
- The server keeps the best score per player and list, with the name sent last. It answers with the rank, or with "your best stays at rank N".

**The list screen:**
- It shows the top 50 and highlights the own entry. When the own entry is outside the top 50, it is added below.
- On the Hardcore tab a sprout marks entries from a Fresh run, and **Fresh runs only** lists each player's best Fresh run.
- **Remove my entry** (tap twice) deletes it from all lists.
- **Report a name** opens an email to the publisher.

Server: `server/api/scores.php` (PHP + SQLite); see the README. Client: `src/game/core/leaderboard.ts`.

## Player ID & backup

A link on the title screen, **Player ID & backup**. It is opt-in: nothing is backed up before the player creates an ID.
- **Create player ID** makes a player ID (8 characters) and a recovery code (12), and registers the ID.
  - Both use Crockford base32: 0-9 and A-Z without I, L, O and U.
  - The server keeps the ID unique and stores only a hash of the code.
  - The card shows both, with **Copy**, and a reminder to keep the code secret.
  - An ID made by a first highscore entry is the same identity, with automatic backup off until the player turns it on.
- **Backups** (`CloudSync` in `src/game/core/cloud.ts`):
  - They go out by themselves at Game Over, back on the title screen and when the app goes to the background.
  - Only when something changed (a fingerprint of the save), and at most every 20 s.
  - They hold the save without `player` and `settings`, so the device's sound and vibration settings stay its own.
  - The switch **Back up automatically** turns them off; **Back up now** sends one at once.
- **Restore progress** asks for the ID and code.
  - Typing is forgiving: case, spaces and dashes, O for 0, I or L for 1.
  - The game shows the backup's date, best score, wave and Talents, then replaces this device's progress and player ID after a confirmation (`Game.restoreSave`).
  - An ID without a backup can still be taken over, with its highscore entries.
- **Two devices, one ID.**
  - Each backup names the revision it builds on.
  - If another device backed up since, the server answers `conflict`, and automatic backups wait.
  - The card then offers **Restore the other device's progress** or **Back up this device** (overwrites).
- **Delete player ID and backup** (tap twice) removes the ID, the backup and the highscore entries on the server, and the ID on the device.
- Not in cheat mode.

## Achievements

A button on the title screen, next to Highscores. Code: `src/game/core/achievements.ts`; stored in `SaveData.achievements` (id → when).
- Earned once, kept for good: they survive **Reset progress**, go into the backup, and a restore keeps those of both devices.
- None in cheat mode.
- **When one is earned** it slides in at the top, about a second later: a medal in its tier's colours, "Achievement unlocked", the name and what it was for. A short tune plays (`trophy`: bells climbing G-C-E-G onto a bright C chord), with a haptic.
  - Several queue up, one after another; behind the Hardcore fanfare they wait until it is done.
  - Before the player's first touch the game may not play sound yet, so a toast waits for it.
- **The screen** lists only the earned ones (nothing to spoil): best tier first, with the date, and a count per tier at the top.
- Hosts get an `achievement` message `{ id, tier }` (React Native: `onAchievement`).
- **A save from before achievements** gets what it clearly earned already, without toasts: every boss below its best wave, and what is maxed, full or unlocked.

| Achievement | For | Tier |
| --- | --- | --- |
| Crown of Life | wave 100 cleared in Hardcore | platinum |
| The Narrow Way | Hardcore unlocked | gold |
| Thoroughly Equipped | every weapon and every upgrade at the highest level | gold |
| Barns Filled With Plenty | a full purse and a full bank (9,999 each) | gold |
| The Whole Armor of God | Shield of Faith, Breastplate of Righteousness, Sandals of Peace and Two-Edged Sword maxed | gold |
| Good and Faithful Servant | Faithful Steward maxed | silver |
| *Weapon*, Perfected | that weapon at level 9 (one each) | silver |
| Goliath Has Fallen, Back to the Pit (Apollyon), Chariots in the Sea, The Image Shattered, The Dragon Cast Out, Leviathan Hooked, The Beast Overcome | that boss defeated; again from its second round on (II on waves 40–70, III on 75–105 …) | bronze up to wave 20, silver up to 50, gold after |
| Without Blemish | the first perfect wave | bronze |
| With Interest | the first bank interest after a wave | bronze |
| Bread Upon the Waters | All or Nothing won the first time | bronze |
| Pride Goes Before a Fall | the ship burst from holding a charge too long (ironic) | bronze |
| The Last Shall Be First | Game Over on wave 1 (ironic) | bronze |
| Here Am I | opening the game (the joke) | bronze |

There are none for single waves or for the other upgrades.

## Controls

Two virtual joysticks in a control panel at the bottom of the screen (on landscape screens they sit in the side margins). A setting switches to [one-hand controls](#one-hand-controls): a single stick for the thumb of the hand that holds the phone.

### Screen and zoom

The world is 360 units wide and at least 440 tall (landscape: exactly 440), so the formation has as far to fall on every screen. A laptop draws it at about 1.8 CSS px per unit. Phones (portrait) zoom in toward 1.45 px per unit (`core/layout.ts`: `PHONE_SCALE`, `MIN_VIEW_W`, `MIN_WORLD_H`):

- They show only part of the width (at least 288 units). The view pans with the Dove: at a wall it shows that wall, in the middle the middle (`Game.camX`). Red chevrons at the edges mark enemies beyond them.
- The top HUD lies over the empty sky above the formation. The boss bar sits just below the HUD. Banners and the boss bar stay put while the view pans.
- How far they zoom is limited by the screen's height. Results: iPhone SE about 1.21 px/unit (sees 309 units), iPhone 17 about 1.33 (302 units), Pro Max 1.45. Tablets show the full width with a little room to spare, without panning.

| Stick | Behaviour |
|---|---|
| **Left (move)** | Horizontal analog stick. Target velocity = deflection × max speed. Acceleration also scales with deflection, so a light push eases the Dove forward and a full push accelerates hard. Releasing brakes. *Agility* scales top speed and acceleration. |
| **Right (fire)** | Reacts to pushes (touch-down anywhere in the right zone). **Tap** fires one shot. **Hold** (after ~0.2 s) charges a **power shot**. Releasing fires it. |

**Both sticks at once** fires the bought [special](#specials): let go of both, then tap them together (within 0.1 s). Holding one stick and tapping the other does nothing. The gesture only counts while a special is ready (bought for this wave, a charge left); otherwise the sticks never swallow a touch. A fire tap that comes second belongs to the special (no shot, no charge); a fire touch that came first has already shot and charges as usual if held.

**Tapping the special's icon** in the dash fires it too, in both control modes (a 44 × 40 px target around the icon, only while a special is ready; `Game.specialHit`, set by the HUD each frame).

### One-hand controls

The first Play on a touch screen asks once **How do you want to play?** (*Two thumbs* / *One hand*, each with a line on how it works, and a note that the settings can change it). The answer sets `oneHand` and `controlsAsked`; switching the setting counts as an answer too. Desktop browsers (no touch) are never asked.

The setting *One-hand controls* (`GameSettings.oneHand`, off by default) replaces the two sticks with one stick drawn as a bow (`core/input.ts`: `BowStick`, `setBow`). It feeds the same move value and fire presses / releases as the two sticks, so the Dove plays exactly the same.

- **Where:** the stick appears wherever the thumb comes down in the lower half of the screen, over the playfield too, or in the panel (in landscape the side margins reach higher). Either side works, so either hand. When the thumb lifts it glides back to rest at the left or right stick's place, on the side the thumb last used (right by default). A second finger is ignored.
- **Slide sideways to move:** measured from where the thumb came down, with the move stick's deadzone and curve (full speed at 0.85 × radius). Past full deflection the centre follows the thumb, so turning round is quick.
- **Pull down to shoot:** pulling down 22 px draws the bow, which counts as a fire press (one shot). Holding it charges, as with the fire stick. Coming back up to within 8 px of the centre, or lifting the thumb, lets go (the power shot). A quick flick down and up is a single shot.
- **Only deliberate pulls shoot:** until the bow is drawn, the centre follows the thumb upward and down along mostly sideways slides. The pull needed grows by 0.3 px per px of sideways push, so a thumb sweeping in an arc while steering doesn't shoot. A pull deeper than 56 px drags the centre down along, so letting go is never far.
- **Special:** tap its icon in the dash. The reminder label and the Armory note say so.
- The tutorial labels sit over the one stick ("Pull down to shoot · hold to charge").

Keyboard (desktop testing): ←/→ or A/D to move, Space or K to fire (hold to charge), Shift, E, S or ↓ for the special, P or Esc to pause.

## Ship stats

| Stat | Meaning | Base |
|---|---|---|
| **Light** (energy) | Each shot costs Light. It regenerates over time. More Light allows longer rapid fire. Charging also uses Light. | 100 max, 16/s regen, 7 per shot |
| **Consecutive shots** (burst) | Shot charges that refill one at a time. Start: **1**, so only one quick shot, then a short reload. | 1 charge, 0.84 s reload |
| **Shield** | Each charge absorbs one enemy hit. Refilled at the start of every wave. Shown as a subtle bubble around the Dove with one rim segment per charge; with no charge left a faint dashed red ring warns that the next hit counts. | 1 |
| **Agility** | Top speed and acceleration. | 190 u/s, 560 u/s² |
| **Damage** | Damage per shot. | 1 |
| **Lives** | Hits without shield cost a life. At the start you survive exactly one hit (the shield); the next one ends the game. | 1 |

**Overcharge:** holding a full charge is only safe for **1.5 s**. Then a **1 s warning** starts: the ship shakes harder and harder, the charge glow and the fire-button ring turn red, alarm beeps speed up and the phone vibrates in pulses (a strong buzz at the start, then heavy ticks). Still holding when the warning ends, the ship **explodes and the game is over**, regardless of lives and shields. The timings are `OVERCHARGE_SAFE` and `OVERCHARGE_WARN` in `src/game/core/balance.ts`.

**Charge-shot power** depends on how much rapid fire the ship can do and on the weapon's Armory level:
`power = damage × (2.5 + 1.25 × maxConsecutiveShots) × weaponChargeMul(level) × charge`.
A full charge costs `shotCost × (1.5 + maxConsecutiveShots)` Light. Charging stops growing when Light runs out.

## Rocks of Refuge (bunkers)

*"The LORD is my rock, and my fortress"* (Ps 18:2). Three classic destructible bunkers stand above the Dove's line, centred at x = 90 / 180 / 270 of the 360-wide field. That leaves an open firing lane 66 units wide along each screen edge and 42-unit gaps between the rocks. Each is a grid of 24×16 small cells: a sandstone dome with cut corners, an arched notch underneath and a gold cross carved in. They are rebuilt at the start of every wave.

- **Fiery darts** splat into them and chip a hole that digs slightly downward (radius about 4.5). Fire takes a bigger bite (6), Goliath's spear more (9) and a chariot wheel the most (11).
- **The Dove's own shots are blocked too**, as in the original, and each chips a small piece. Players can carve a firing hole and shoot through it. The laser pulse stops at the first stone it meets. The charged Glory Orb and the sustained beam burn straight through.
- **Invaders** that descend into the rocks, and divers that fly through them, plough the cells away.
- Pickups and coins pass through.

## Weapons (types of shooting)

All weapons share Light, consecutive shots, damage and charge. Weapons are bought and equipped in the Armory, and **weapon capsules** fall during play. A capsule switches the weapon until the next life is lost, so players can try weapons they don't own yet.

| Weapon | Tap | Charged release |
|---|---|---|
| **Light Bolts** (default, missiles) | Fast bolt, 1× damage | **Glory Orb**: a large piercing orb with a damage pool that it spends on every enemy it passes through. It also quenches darts. |
| **Ray of Glory** (laser) | Instant beam up the column that hits the first enemy (0.9× damage, 1.3× Light cost) | **Sustained beam**: follows the ship and deals damage per second to the nearest enemies in its column. How many it pierces, how long and wide it burns, and how freely the Dove moves meanwhile depend on the weapon level (table below). |
| **Dove Seekers** (homing) | Slower homing dove (0.8× damage) | **Flock**: 3 + burst doves, each homing on a different target |
| **Sower's Seeds** (spread) | 3 seeds in a fan (0.5× damage each) | **Scatter**: a wide fan of 7 + 2×burst seeds |

## Armory (permanent upgrades, paid with Talents)

Talents (Matthew 25:14–30) are collected in play and **kept even after Game Over**. The Armory has four tabs: **Upgrades**, **Weapons**, **Specials** and the **Bank**. Each upgrade has a cost of `round(base × 1.6^level)`.

| Upgrade | Verse | Effect per level | Max |
|---|---|---|---|
| Shield of Faith | Eph 6:16 | +1 shield charge | 5 |
| Breastplate of Righteousness | Eph 6:14 | +1 life | 3 |
| Lamp Oil | Matt 25:4 | +30 % Light capacity, +15 % regen | 6 |
| Trumpets of Jericho | Josh 6:20 | +1 consecutive shot, reload ×0.88 | 6 (= 7 shots) |
| Two-Edged Sword | Heb 4:12 | +25 % damage & charge power | 6 |
| Sandals of Peace | Eph 6:15 | +12 % speed, +20 % acceleration | 6 |
| Shepherd's Crook | Ps 23:4 | Larger pickup radius & magnet pull | 5 |
| Faithful Steward | Matt 25:27 | +0.8 % bank interest per wave (1 % → 5 %) | 5 |

Weapons: Sower's Seeds 60, Dove Seekers 90, Ray of Glory 120 Talents.

### Bank

The Armory's fourth tab (Matthew 25:27). Two buttons, usable at any time, each moving all it can: **Deposit** puts the Talents in hand into the bank, up to **9,999 in the bank** (`BANK_CAP`; the rest stays in hand). **Withdraw** takes the bank out **less a 10 % fee** (`BANK_WITHDRAW_FEE`; whole Talents reach the hand, the rest is gone), so moving money around has a price, and only as much as fits in the purse; the bank keeps the rest. Each button shows what it moves.

**The purse (Talents in hand) holds up to 9,999 too** (`TALENT_CAP`), so about 20,000 Talents can be held in all. Whatever is earned beyond a full purse (coins, wave clears, blessings, interest, All or Nothing winnings) turns into **score: 10 points per Talent** (`TALENT_SCORE`, `Game.addTalents`), and the tally shows it as "Purse full: to score". Refunds in the Armory may go above the limit; anything earned then turns into score until the purse is below it again. Only Talents in hand can be spent.
- **Interest paid out on every wave cleared** (boss waves too), into the Talents in hand: the balance itself stays the same. Interest only earns interest once the player deposits it again, so compounding takes a trip to the Armory. 1 % per wave, +0.8 % per Faithful Steward level, up to 5 %: 1,000 Talents at 5 % pay 50 a wave. Payouts are whole Talents; what is below one Talent is owed and added to the next payout (`bankCarry`), so small balances get paid too, just less often.
- The bank is **never lost**, not at Game Over and not with All or Nothing (that special only stakes the Talents in hand).
- The balance keeps fractions (to the cent); the Armory shows it rounded down.
- The wave tally shows the interest as "Bank interest". The numbers are `BANK_INTEREST_BASE` and `BANK_INTEREST_STEP` in `balance.ts`; the payout is `bankPayout`, paid in `Game.waveCleared`.

### Weapon upgrades

Once a weapon is bought, the Armory's weapons tab sells **9 upgrade levels** for it (Light Bolts, the starter, can be upgraded right away).

**Levels 1–4** (classic): cost `round(up × 1.7^level)`. A fresh weapon charges at reduced power, so a just-bought Ray of Glory can't clear the early waves on its own; level 4 is the full strength. Each level adds **+6 % tap damage**.

**Levels 5–9** (late game): 250, 350, 500, 700 and 950 Talents for every weapon. Each adds **+10 % tap damage** and **+8 % charge power** (the Ray: **+15 % beam damage**, × 1.75 at level 9). Levels 5, 7 and 9 also unlock a **perk**; the Armory card shows the next one. The pips of levels 5–9 are set apart and brighter.

| Weapon | Level 5 | Level 7 | Level 9 |
|---|---|---|---|
| Light Bolts | bolts fly through one more enemy | three bolts per shot (five with Loaves) | the Glory Orb ends in a holy explosion: 50 % of its power to every enemy within 60, when its power is spent or once it has passed above every enemy |
| Sower's Seeds | seeds explode on impact: 50 % of the hit to other enemies within 28 (the harvest burst too); and they **split**: two small splinters fly off up-left and up-right at random angles, each with 10 % of the seed's damage (they don't split again or hit the enemy they came from) | five seeds per shot (seven with Loaves); splinters 25 % | bigger explosions: 70 % within 40; splinters 50 % |
| Ray of Glory | stronger beam with every level | wider beam (26 instead of 20) | tap pulses pierce one more enemy |
| Dove Seekers | faster, nimbler doves (the flock too) | two doves per shot (four with Loaves) | three doves per shot (five with Loaves); doves fly through one more enemy, then seek the next |

Every bolt, seed and dove deals full damage. All numbers are in `WEAPONS`, `weaponUpgradeCost`, `tapMul`, `chargeMul`, `RAY`, `PERK_LEVELS`, the `*_BLAST` constants and `SEED_SPLIT` in `src/game/core/balance.ts`; the perks are in `src/game/world/shots.ts`.

| Weapon | Costs, levels 1–4 | Charge power, level 0 → 4 → 9 |
|---|---|---|
| Light Bolts | 20, 34, 58, 98 | 100 % → 135 % → 189 % |
| Sower's Seeds | 40, 68, 116, 197 | 65 % → 100 % → 140 % |
| Dove Seekers | 55, 94, 159, 270 | 65 % → 100 % → 140 % |
| Ray of Glory | 80, 136, 231, 393 | 55 % → 100 % → 175 % |

The charged **Ray of Glory** grows with its level:

| Level | Pierces | Duration (full charge) | Width | Ship speed while burning |
|---|---|---|---|---|
| 0 | 2 enemies | 0.8 s | 12 | 45 % |
| 1 | 3 | 1.0 s | 14 | 55 % |
| 2 | 4 | 1.2 s | 16 | 65 % |
| 3 | 6 | 1.45 s | 18 | 75 % |
| 4 | the whole column | 1.7 s | 20 | 85 % |
| 5–6 | the whole column | 1.7 s | 20 | 85 % |
| 7–9 | the whole column | 1.7 s | 26 | 85 % |

A picked-up weapon capsule fires at its own level or at the equipped weapon's level, whichever is higher, so a late capsule is never a step back. A Golden Calf's blessing can also be a level of the equipped weapon (a quiz's can't).

These upgrades support different play styles: *tanky* (Shield + Breastplate), *speedy* (Sandals + Crook), *max damage* (Sword + Trumpets + Oil).

## Specials

Late-game content, bought in the Armory's third tab. A special is bought **for the next wave**: it is armed when that wave starts and lost when it ends, used or not. Only one kind at a time, but **up to 2 charges** of it (`SPECIAL_MAX_CHARGES`), each at full price: buying the armed one again adds a charge. Buying another kind swaps it and refunds every bought charge in full. A blessing may bring one charge for free (no refund for that charge when swapped). Fire one charge by tapping both sticks at once, or by tapping its icon in the dash (see Controls). A timed special fired while it still runs adds its full time to what is left, so no charge is wasted. All or Nothing is always a single charge. A reminder label sits above the sticks during the intro and the first 4 s of the wave ("×2" with two charges); the dash shows the special's icon with a dashed ring while it waits and a countdown ring while it runs, and a small number for the charges still to fire.

| Special | Cost | Effect |
|---|---|---|
| **Widow's Oil** (1 Kings 17:16) | 50 | Instant: your Light is full again. |
| **Strong Tower** (Prov 18:10) | 120 | 3 s: a golden dome. No damage at all: shields and lives are untouched, darts near the Dove burn up, and an overcharge fizzles harmlessly. |
| **Fire from Heaven** (1 Kings 18:38) | 220 | Every enemy shot and shockwave on screen is gone at once. Then a column of fire falls on every enemy on screen, one by one over 0.75 s (no enemy shot gets through meanwhile). Each strike breaks the enemy's ward and either burns it up (2 in 3) or leaves it at a random 0–10 % of its health. A Brimstone it burns up doesn't burst. Bosses are not hit. |
| **Samson's Strength** (Judg 16:28) | 150 | 6 s: the weapon deals double damage (tap shots, charged shots and the Ray). Mighty shots glow orange. |
| **Two by Two** (Gen 7:9) | 180 | 5 s: a second Dove mirrors yours on the other side of the field (`x → 360 − x`) and fires everything you fire, at full damage, including the Ray. It can't be hit and doesn't collect pickups; its shots don't count for accuracy or the combo. |
| **All or Nothing** (Mark 12:44) | fee (100, +100 per play) + all other Talents in hand | A bet, not fired: it works by itself for the whole wave. Buying it takes a **fee, gone whatever happens**, and stakes every other Talent in hand (not the bank). The fee is 100 and **rises by 100 every time it is played** (100, 200, 300, 400 …; counted when its wave starts in `allInPlays`, never reset), so playing it often costs more. Clear the wave and the stake comes back ×1.5; clear it perfectly (no damage) ×2. Fall in that wave, or leave the run, and the stake is gone. The fee makes small bets a loss: a cleared wave only pays off from a stake of twice the fee (a perfect one from the fee). It can't be played **again at or below the last wave it was played on** (`allInWave`, never reset; free rounds count too): after playing it on wave 25, it's next possible from wave 26, in this run or any later one, so a new run can't farm it on easy waves. The card then reads "Played up to wave 25: again from wave 26". Swapping it for another special before the wave gives stake and fee back. Blessings never bring it, but a right quiz answer rarely offers a free round (see Scroll of Wisdom). The reminder label shows the stake; the dash shows its icon with a full ring; the tally shows the payout, the Game Over screen a lost stake. (`allInFee`, `ALL_IN_WIN`, `ALL_IN_PERFECT`) |

Prices and durations are in `SPECIALS`, the fire's odds and timing in `SKYFIRE_KILL_CHANCE`, `SKYFIRE_LEFT_MAX` and `SKYFIRE_SPREAD` (`src/game/core/balance.ts`). A wave around wave 20 earns about 30 Talents in coins plus its clear bonus (55; 110 for the boss wave), so a special costs a few waves of income.

## Cheat mode (testing)

A secret on the title screen: with the music on, tap the screen's background (anywhere but a button, the logo included) along with the melody of the title music (the high tune, flute and bell, that the hymn is sung to; the soft choir chords below it don't count), **7 taps in a row, one on each note**. Which notes doesn't matter, but they must follow each other: a skipped note, an off-beat tap or a second tap on the same note starts the count over. The short half-beat notes (like the two sung on the "-zing" of "a-ma-zing") may be tapped or left out, so tapping along with the syllables works too. Taps are matched by rhythm, not by the exact moment (`core/cheats.ts`): every tap must sit the same distance from its note, within 0.24 s of each other, and that shared delay may be anything from 0.3 s early to 0.6 s late. So audio latency (Bluetooth headphones) and a touchpad's tap-to-click delay don't matter. Tap times are put on the audio clock by `AudioEngine.heardTime`. From the third tap in a row, each hit shows a soft ring.

While cheat mode is on, **the save is locked** (`SaveStore.lock`): Talents, upgrades, weapons, records and stats may change in memory, but nothing of it is stored; only settings changes are saved. "Leave cheat mode" (or restarting the app) brings back the real progress. The title screen shows a red badge, the HUD a CHEAT tag next to the score, and a run in cheat mode sets no record.

The cheat menu (the badge or the "Cheats" link on the title screen) has separate options, so a test can use just the one it needs:

- **99,999 Talents** (turning it off restores the real balance)
- **Invincible**: no damage, an overcharge fizzles out
- **"Clear wave" in the pause menu**: the wave, or its boss, is won on the spot
- **Start at wave** 1–200 (steps of 1 or 10), with the chapter or boss of that wave shown

## Falling pickups (in-run)

Pickups drift down with a gentle sway and **must be caught before they leave the screen**. They blink shortly before they are lost.

**Careful:** the Dove's own shots destroy falling powerups and weapon capsules. This includes bolts, seeds, doves, the orb, laser pulses and the sustained beam, and it counts as a miss. A fresh drop is safe for its first 0.6 s, so a piercing shot can't destroy the gift it just freed. Pickups being pulled in after a wave are safe too. Talent coins can be destroyed as well.

| Pickup | Effect |
|---|---|
| **Manna** (Ex 16:4) | Refills Light and gives double regen for 6 s |
| **Shield** | +1 shield charge (up to max; otherwise +score) |
| **Eagle Wings** (Isa 40:31) | Agility +45 % (until the wave ends; 12 s in arcade) |
| **Tongues of Fire** (Acts 2:3) | +2 consecutive shots, reload ×0.6, half Light cost (until the wave ends; 12 s in arcade) |
| **Loaves & Fishes** (Matt 14) | Double projectiles (until the wave ends; 12 s in arcade) |
| **Grace** | +1 life (rare) |
| **Weapon capsule** | Switches the weapon until the wave ends (arcade: until a life is lost). The **laser capsule only lasts 10 s** in both modes |
| **Silver / Gold Talent** | +1 / +5 Talents |

Sources:
- **Manna from heaven**: a random pickup falls from the top every 14–22 s.
- **Blessed enemies**: 2–4 enemies per wave glow gold and always drop a pickup.
- **Golden Calf** (Ex 32): the "mystery ship". It first crosses the top 16–24 s into a wave (not in boss waves), then every 20–30 s, and drops a shower of talents plus a pickup. Once one is shot down, no more come that wave (one Calf blessing per wave at most); missed ones keep coming back.
- Any enemy has a small chance to drop a silver talent. Idols drop talents more often.

## Scroll of Wisdom (Bible quiz)

Once per wave, including boss waves, a glowing **Scroll of Wisdom** flutters across the middle of the screen at a random moment. It appears 4–13 s into the combat and flies sideways in a gentle wave, quickly (124–148 units/s, about 3 s across), so catching it takes aim. Shoot it with any weapon to catch it. A scroll icon then shows on the dashboard. If it flies off-screen, there is no quiz that wave.

When the wave is cleared, a **quiz** with 4 shuffled answers appears before the tally. A **timer bar runs down in 7 s** (`QUIZ_TIME`), turns red at the end, and ticks in the last seconds. **No answer in time counts as a wrong answer** ("Time's up"). The countdown only runs while the game is visible. There are 34 questions in English (KJV names) and German (Luther 1912), and **none is asked twice in a run**, right or wrong (kept in the saved run). Once all 34 were asked, a caught Scroll brings no quiz but blesses directly, as a Calf does when everything is maxed (a boon, a special or Talents, for the next wave).

- **Right answer:** a blessing (see Blessings above): a free **permanent +1 level** of a random Armory upgrade (never a weapon level), a free special for the next wave, or Talents, 1 in 3 each.
- **Rarely, an offer instead** (`FREE_ALL_IN_CHANCE`, 10 % of right answers, only with no special waiting, at least `FREE_ALL_IN_MIN` = 100 Talents in hand, and the next wave above All or Nothing's last one): a **free round of All or Nothing** for the next wave, announced by a little tune (`allInOffer`). The card shows the stake and two buttons, *No, thanks* and *Accept*; the player must choose before going on. Accepted, every Talent in hand is staked, with no fee and without raising the fee (the Armory card reads "no fee"; swapping it refunds the stake). Declined, an ordinary blessing comes instead.
- **Wrong answer:** the correct answer and its reference are shown, and **the next wave is played without any shield**. It starts at 0 and shield pickups don't restore it, so the first hit costs a life. A red banner hint announces it, and the tally shows the outcome.
- **Wrong answer in Hardcore:** the run ends (see Hardcore). The quiz card says so before the answer.

The game sends `{ type: 'quizAnswered', correct, question, timedOut }` to the host app. Questions live in `src/game/core/quiz.ts`.

## Enemies

| Enemy | HP | Score | Behaviour |
|---|---|---|---|
| Shade | 1 | 10 | Basic dark wisp |
| Locust | 1 | 20 (40 diving) | Dives out of formation towards the player, then wraps back |
| Serpent | 3 + ward 1 | 30 | Fires aimed darts |
| Idol | 5 + ward 1 | 50 | Armoured and slow. Often drops talents |
| Golden Calf | 4 | 100–300 | Crosses the top. Standard mode: brings a blessing |
| Brimstone | 2 | 40 | A molten orb (Gen 19:24). From wave 4: 1 per wave, +1 every 16 waves (max 4, from wave 52). Never blessed. **When shot it bursts**: a ring of fire sweeps the whole screen at 270 u/s (see below) |

The formation marches side to side and steps down at the edges. It speeds up as it shrinks, like the original. From wave to wave it climbs slowly to its top values: it marches faster (12 + 0.525 × wave units/s, up to 48 at wave 69), fires more often (0.42 + 0.0275 × wave darts/s, up to 2.4 at wave 72) and faster (135 + 1.75 × wave units/s, up to 270 at wave 78; bosses' shots scale with it), and sends divers more often (every 4.6 − 0.07 × wave s, down to 1.4 s at wave 46). All in `waveSpec` (`world/enemies.ts`). If it reaches the Dove's line, the player loses a life and the formation is pushed back.

HP scales by +15 % per 5-wave cycle.

### Brimstone blast

The fire ring expands from the dead Brimstone. Whatever it reaches is checked for a clear line to the blast centre:
- **The Dove** is hit unless a **Rock of Refuge** stands in between. The blast **tears away all shield charges at once** (with no shield left, it costs a life). The Great Image's iron stomp sends the same wave. Then the rock takes a chip and "SHELTERED" appears. Shoot, then duck behind a rock.
- **Falling powerups and coins** burn up, unless a rock shelters them.

The wave only counts as cleared after every blast has passed. The first Brimstone wave of each run shows a red warning hint.

### Dark wards (regenerating enemy shields)

Some enemies carry a **dark ward**: a violet ring around them with one segment per ward point.
- Ward points absorb damage before health. Damage beyond the ward carries over to health, so charged shots break wards outright.
- Every hit resets a 2.2 s timer. Once the timer runs out, the ward regenerates from empty to full in 1.4 s, and the ring visibly refills.
- **Strategy:** keep hitting the same enemy until it falls. Switching targets lets its ward come back.
- **Who has one:**
  - Serpents and Idols always have a 1-point ward.
  - From wave 6, Shades and Locusts get a 1-point ward with a chance of 15 %, rising evenly to 40 % at wave 60.
  - Ward points are multiplied by (1 + 0.5 × cycle), rounded.
- A hint appears in the intro banner of the first warded wave of each run. Fire rate and march speed scale per wave.

## Chapters (stages)

Every 5 waves form a **chapter** that ends with a boss. After each boss the next chapter begins with its own sky, background effects and music. It opens with a banner showing "CHAPTER n · WAVE w", the chapter name and a fitting verse. The chapter name also appears under the wave number in the top bar. The sky blends into the new chapter over about 2.5 s, and the previous chapter's effects fade out. Within a chapter the sky brightens slightly towards the boss wave, and boss waves add a red tint and play the boss music. After chapter V the list starts again: chapter VI looks and sounds like chapter I, but the waves keep getting harder.

| # | Chapter | Waves | Sky | Background effects | Music | Verse |
|---|---|---|---|---|---|---|
| I | Night of Bethlehem | 1–5 | night → dawn | shooting stars, the guiding star | `game`: heroic D minor, 126 BPM | Matt 2:10 |
| II | The Wilderness | 6–10 | desert dusk (amber, rose) | wind-blown sand | `wilderness`: E Phrygian dominant (Hijaz), maqsum hand drums, oud-like plucks, ney-style flute, 108 BPM | Isa 40:3 |
| III | The Red Sea | 11–15 | deep teal and aqua | rising bubbles | `sea`: A minor, rolling harp arpeggios, swelling pads, 132 BPM | Ex 14:21 |
| IV | Mount Sinai | 16–20 | storm violet and slate | rain, lightning flashes with bolts | `sinai`: C minor, ostinato bass, brass stabs, timpani, 138 BPM | Ex 19:16 |
| V | New Jerusalem | 21–25 | royal blue to gold horizon | golden light rays, rising motes, shooting stars | `zion`: bright E major, bells, choir, 128 BPM | Rev 21:2 |

Chapter data lives in `src/game/core/stages.ts`, and the names and verses in `src/game/core/i18n.ts`.

## Bosses (every 5th wave)

Seven bosses end the chapters in this order; after wave 35 the list repeats, stronger each time (`BOSS_ORDER` in `src/game/world/enemies.ts`). Each lives in its own file in `src/game/world/bosses/`.

**Phases.** Every boss fights in phases; the health bar shows notches where a phase ends and the phase as "II / III". Damage never skips a phase: it stops at the notch. Then the boss is **untouchable for a short transition** (1.4 s; 0.9 s for the Beast, 1.6 s for the Great Image) with a roar, a golden aura and the next phase's title. All incoming fire is quenched, a gift drops (every second phase for bosses with many phases) and the phase is worth 500 × (cycle + 1) points. Shared logic: `BossBase` in `bosses/base.ts`.

| Wave | Boss | Can be hurt | Phases |
|---|---|---|---|
| 5 | **Goliath** (1 Sam 17) | body, not his shield | I spear throws, dart fans, summoned shades · II *A spear like a weaver's beam*: faster spear, double fans · III *The shield bearer*: a bearer walks in front of him and blocks shots |
| 10 | **Apollyon** (Rev 9) | body and head; the tail blocks | I locust swarms, scorpion-tail stings · II *The smoke of the pit*: telegraphed dive-bombs straight down; the impact sends a **blast wave** · III *Abaddon*: bigger swarms, five-barb stings, more dives |
| 15 | **Pharaoh's Chariots** (Ex 14) | the archer's box; the horses block | I charges across, arrow volleys, spears · II *The wheels come off*: wheels roll down and bounce off the walls (only the orb and the beam stop them) · III *The waters return*: curtains of water with one gap, announced by a shimmer |
| 20 | **The Great Image** (Dan 2) | only the lowest part left | I feet of iron and clay: lobbed clay shards · II legs of iron: stomps send a shockwave (hide behind a rock) · III belly of brass: fire fans · IV breast of silver: bolts from both fists · V head of gold: columns of light aimed at the Dove (a rock above you shelters you). Each broken part lowers the statue. |
| 25 | **The Dragon** (Rev 12) | head; the body blocks | I fire breath, swoops, fire rain · II *The great red dragon*: faster and wider · III *Cast out*: flies lower, double breath, and *great wrath*: the head glows red, then a **blast wave** |
| 30 | **Leviathan** (Job 41) | a head while it is above the water | Surfaces from whirlpools and dives again; coils of its body drift and block. I fans of fire · II *The deep boils*: the coils spit drops · III *The heads of Leviathan*: two heads |
| 35 | **The Beast** (Rev 13) | only the marked head (golden aura) | Seven phases, one per head; a severed head is gone and the others fire faster. From phase IV, rings of slow fire from the body; with two heads left, the body glows red and roars out a **blast wave** every 6–7 s. |

**Blast waves** (Apollyon's dive, the Great Image's iron stomp, the Dragon's wrath, the Beast's last heads) are the Brimstone ring: they tear away **all** shield charges at once unless a Rock of Refuge stands between the Dove and the blast. Each is announced (aim line, rising statue, red glow). A phase break or the boss's defeat calls off any wave still rolling.

Boss health: base × (1 + 0.5 × cycle). Intro and fallen verses are in `src/game/core/i18n.ts` (KJV / Luther 1912).

## Scoring

- Enemy score × combo multiplier. The combo grows with consecutive hits (x1…x5) and resets on a miss or when the player is hit.
- Wave clear: `wave × 100` + accuracy bonus. A wave with no damage taken gives a **Perfect** bonus (+50 %) and the victory fanfare; other waves clear without it.
- Talents per wave clear: `5 + 2 × wave`, plus a late-wave bonus of +10 for every ten waves past the first ten: +10 for waves 11–20, +20 for 21–30 … +90 for 91–100 (`clearTalents`, `WAVE_BONUS_EVERY`, `WAVE_BONUS_STEP`). Wave 9 gives 23, wave 11 37, wave 21 67, wave 49 143, so playing on pays better than restarting the easy waves. **Boss waves** (every fifth) pay it twice (`BOSS_CLEAR_MUL`): wave 5 30, wave 10 50, wave 20 110, wave 50 290, wave 100 590, on top of the boss's shower of coins. Plus the bank's interest (see Bank).

## Haptics

| Event | Style |
|---|---|
| Shot fired | `selection` (throttled) |
| Charge full | `light` |
| Power shot released | `heavy` |
| Enemy redeemed (big) / boss hit | `light` |
| Pickup / talent | `light` / `selection` |
| Shield absorbs a hit | `medium` |
| Life lost | `error` |
| Wave clear / boss defeated / purchase | `success` |
| Not enough Light / can't afford | `warning` |

## Flashes

The whole screen flashes **once per boss: on the final blow** (not between phases, not when the boss finally fades). Hits, deaths, power shots, blast waves and phase changes use shake, particles, rings and sound instead.

The **Flashes** setting (title and pause screens, next to vibration) is for light-sensitive players. Off, it removes the final-blow flash and the glow of the Sinai lightning, softens the white glow on a boss being hit, and makes the Dove steadily see-through instead of blinking after a hit. It starts off when the system asks to reduce motion (`prefers-reduced-motion`).

---

## Audio engine API (`src/game/audio/`)

All audio is synthesised at runtime with WebAudio. There are no asset files.

```ts
export type SfxName =
  | 'shootBolt' | 'shootLaser' | 'shootSeeker' | 'shootScatter' | 'shootEmpty'
  | 'chargeFull' | 'powerShot' | 'flockRelease' | 'scatterBurst' | 'enemyHit'
  | 'redeem' | 'redeemBig' | 'dart' | 'spear' | 'dive' | 'playerHit' | 'shieldBlock'
  | 'shieldBreak' | 'invade' | 'powerup' | 'coin' | 'coinBig' | 'lifeUp' | 'weaponPickup'
  | 'pickupMiss' | 'calfAppear' | 'calfHit' | 'calfRedeem' | 'bossAppear' | 'bossHit'
  | 'bossRoar' | 'bossDefeat' | 'waveStart' | 'waveClear' | 'gameOver' | 'newHighScore'
  | 'allInOffer' | 'hardcoreUnlock' | 'trophy' | 'uiTap' | 'uiOpen' | 'uiBuy'
  | 'uiDeny' | 'specialJar' | 'seedBlast' | 'holyBlast' | 'specialTower' | 'specialFire'
  | 'specialSamson' | 'specialMirror';

export type MusicTrack =
  | 'title' | 'shop' | 'boss' | 'none'
  | 'game' | 'wilderness' | 'sea' | 'sinai' | 'zion'; // one per chapter

export interface PlayOpts { pitch?: number; pan?: number; volume?: number }

export class AudioEngine {
  unlock(): void;                         // call from a user gesture (creates/resumes AudioContext)
  readonly unlocked: boolean;
  setSfxEnabled(on: boolean): void;
  setMusicEnabled(on: boolean): void;
  play(name: SfxName, opts?: PlayOpts): void;
  chargeStart(): void;                    // rising hum while the fire button is held
  chargeUpdate(level: number): void;      // 0..1
  chargeStop(): void;
  beamStart(): void;                      // sustained laser-beam sound (charged Ray of Glory)
  beamStop(): void;
  playMusic(track: MusicTrack): void;     // crossfades
  setIntensity(level: number): void;      // 0..1, adds layers to the 'game' track
  duck(seconds: number): void;            // briefly lowers music (for stingers / big moments)
  suspend(): void;                        // app backgrounded / paused
  resume(): void;
}
```
