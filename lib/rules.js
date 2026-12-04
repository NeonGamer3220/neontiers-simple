export const RULES_TITLE = '📜 NeonTiers – Szabályzat és útmutató';

export const RULES_SECTIONS = [
  {
    title: '👤 Ki tesztelhet',
    body: `
**Amit teljesítened kell**
Ezeknek mindenkinek meg kell felelnie, mielőtt tesztelni kezd.
  - **Magyar játékos vagy.** A NeonTiers közösségében csak magyar játékosok tesztelhetnek.
  - **Megvásárolt, eredeti fiókod van.** Xbox Game Pass fiókkal nem lehet tesztelni.
  - **Csak egy fiókkal tesztelsz.** Több fiókon tesztelni tilos.
  - **Nem csalsz.** A csalás tier list bant von maga után, a részleteket a Tier list bannok szakasz tartalmazza.
  - **Megfelelő a hálózati kapcsolatod.** Legfeljebb 70 ping engedélyezett, e fölött nem lehet tesztelni.

**Kik számítanak magyarnak**
  - Azok, akik anyanyelvként beszélik a magyar nyelvet.
  - Magyarországon élnek, és beszélik is a nyelvet.

**Miért van erre szükség**
  - A magas ping akár játszhatatlanná is teheti a tesztet, ezért van felső határ.
  - A közösség kifejezetten a magyar játékosok összemérése érdekében jött létre.
`.trim(),
  },
  {
    title: '🛠️ Modok és kiegészítők',
    body: `
• **Engedélyezett:** Low fire, Consumable Optimizer, shield status mod, valamint minden olyan mod, amely nem ad előnyt / nem automatizálja a játékmenetet.
• **Tiltott:** Mouse Tweaks, Dura pack, Tweakaroo, Walksy Crystal Optimizer, Fire Client, feltört (hacked) kliensek, a pinget befolyásoló modok, Multi Keybinds, életerő-kijelzők (Health indicators)
`.trim(),
  },
  {
    title: '⚖️ Tierlista-kitiltások és büntetések',
    body: `
| Szabálysértés | Büntetés |
|---|---|
| Csalás / tiltott mod | 1–3 hónap |
| Fiókmegosztás | 2 hónap mindkét félnek |
| Alt fiókos tesztelés | 1 hónap (az alt törlődik, az eredeti fiók kitiltva) |
| Boostolás / összejátszás | 1 hónap (+ a játékmód tierjének törlése) |
| Képernyőmegosztás megtagadása | 2 hónap |
| Handcam megtagadása | 1 hónap (+ a játékmód tierjének törlése) |
| Hamis eredmény / videó | 2 hónap |
| A staff megtévesztése | 1 hónap |
| Sandbagging (szándékos visszatartás) | 1 hónap |
| Vesztegetés / meccsmanipuláció | 3 hónap (mindkét félnek) |
`.trim(),
  },
  {
    title: '⚔️ Szabályok teszt közben',
    body: `
• Tilos az időhúzás / elfutás.
• Regenerálás / elbújás / textúracsere legfeljebb 2 percig tarthat, utána a kör az ellenfélé (klip szükséges).
• Time-out / shiftelés: állj meg a mozgással; ha az ellenfél nem áll meg, újrajátszás kérhető (klip szükséges).
• Chat használata közben ha megütnek, nem minden esetben kaphatsz újrajátszást.
• Egy tesztet legfeljebb egyszer állíthatsz meg és egyszer válthatsz szervert, ha ezután kilépsz akkor feladod a meccset, nincs kivétel.
• Lag / DC: ha a szerver kidob, a kör az ellenfélé.
• Freeze: 1 találat megbocsátható, ennél több esetén újrajátszás kérhető.
• Free hit (ingyen találat) a kör elején tilos.
• Ha FFA szervereken egy harmadik játékos beleavatkozik: a kör újraindul.
`.trim(),
  },
  {
    title: '🔄 Újratesztelés és névváltoztatás',
    body: `
• Újratesztelni 30 naponta lehet. Az első teszten legfeljebb LT3 érhető el.
• **Névváltoztatás:** a Minecraft nevedet Discordon tudod átváltoztatni.
`.trim(),
  },
  {
    title: '📊 Játékmód-követelmények',
    body: `
| Játékmód | LT3 felett | LT3 alatt |
|---|---|---|
| Vanilla | FT4 | FT3 |
| DiaSMP | FT4 | FT3 |
| OGVanilla | FT4 | FT2 |
| NethPot | FT4 | FT2 |
| Mace | FT4 | FT2 |
| SpearMace | FT4 | FT2 |
| SMP | FT4 | FT3 |
| Cart | FT4 | FT3 |
| Sword | FT10 | FT6 |
| UHC | FT10 | FT6 |
| Pot | FT10 | FT6 |
| ShieldlessUHC | FT10 | FT6 |
| Axe | FT20 | FT10 |
| Creeper / SpearElytra / Trident / StickFight | FT4 | FT3 |
| Combo / Boxing | FT4 | FT2 |
| FireballFight / Soup / OP / NoDebuff | FT4 | FT2 (ha nyersz teszter ellen kört, FT3) |
| Bridge | FT10 | FT5 |
`.trim(),
  },
  {
    title: '🟣 UnRetire és Retired rendszer',
    body: `
• **UnRetire:** A retired tierről indulsz. 75%-os győzelmi arány kell ugyanazon a tieren; ha ez nem sikerül, egyesével lejjebb lépsz HT3-ig. Ha az is sikertelen, maradhatsz retired, vagy kérhetsz egy normál eval tesztet.
• **Retired követelmények:** Legalább LT2 rang. 2 védés szükséges: le kell győznöd egy olyan játékost, aki a te tiereden vagy annál magasabban jelentkezik (75%-os győzelmi arány). Az elmúlt 2 hónapban nem próbálkozhattál magasabb tierrel.
• **Időbeli követelmények:**
  - LT2 / HT2: 2 védés + 40+ nap
  - LT1: 2 védés + 60+ nap
  - HT1: 3 védés + 90+ nap
`.trim(),
  },
  {
    title: '🏆 Eredmény alapú tierbesorolás',
    body: `
*(Ha a teszted LT3-nál magasabb tier, a testerek eltérhetnek ezektől.)*
### • Vanilla
| Eredmény | Kapható tier |
|---|---|
| 3:0 vagy 3:1 | LT5, HT5, LT4 |
| 3:2 | LT4, HT4, LT3 |

### • DiaSMP / SMP / Cart / Creeper / SpearElytra / Trident / StickFight
| Eredmény | Kapható tier |
|---|---|
| 2:0 | LT5, HT5, LT4 |
| 3:1 | HT5, LT4 |
| 3:2 | HT4, LT3 |

### • OGVanilla / NethPot / Mace / SpearMace
| Eredmény | Kapható tier |
|---|---|
| 2:0 | LT5, HT5, LT4 |
| 2:1 | LT4, HT4, LT3 |

### • Sword / UHC / Pot / ShieldlessUHC
| Eredmény | Kapható tier |
|---|---|
| 6:0 | LT5, HT5 |
| 6:1 vagy 6:2 | HT5, LT4 |
| 6:3 vagy 6:4 | HT4, LT3 |
| 6:5 | LT3 |

### • Combo / Boxing
| Eredmény | Kapható tier |
|---|---|
| 2:0 | LT5, HT5, LT4 |
| 2:1 | LT4, HT4, LT3 |

### • FireballFight / Soup / OP / NoDebuff
| Eredmény | Kapható tier |
|---|---|
| 2:0 | LT5, HT5 |
| 3:1 | LT4, HT4 |
| 3:2 | HT4, LT3 |

### • Bridge
| Eredmény | Kapható tier |
|---|---|
| 5:0 | LT5, HT5 |
| 5:1 vagy 5:2 | HT5, LT4 |
| 5:3 vagy 5:4 | HT4, LT3 |

*(Legacy módoknál eval pass esetén: LT3.)*

### • Axe
| Eredmény | Kapható tier |
|---|---|
| 10:0, 10:1, 10:2 vagy 10:3 | LT5, HT5 |
| 10:4, 10:5 vagy 10:6 | LT4, HT4 |
| 10:7 vagy 10:8 | HT4, LT3 |
| 10:9 vagy 9:10 | LT3 |

*(Ha megnyered az eval passt: LT3)*
`.trim(),
  },
  {
    title: '⭐ Magas tesztek (LT3 és felette)',
    body: `
**Követelmények**
  - A játékosnak már teljesítenie kell a tesztelési feltételeket, vagyis magasabb szintre lépés előtt el kell érnie az LT3-at.
  - Az ellenfelet véletlenszerűen sorsoljuk.
  - A kisorsolt testernek 48 órája van a teszt lebonyolítására. Indokolt esetben további idő adható.
  - A tesztek egy hét inaktivitás után automatikusan lezárulnak.

**Sikeres teszt**
  - A teszt akkor sikeres, ha a játékos legalább 7 kört megnyer az ellenfelével szemben. Példa: 10:7 vagy jobb eredménnyel a játékos megkapja a magasabb rangot, a 10:6 viszont nem elég.

**Jogosultság a magasabb tierre**
  - A játékos csak akkor léphet pályára magasabb tierű ellenfél ellen, ha az azonos szinten tiergapeli az ellenfelét, vagyis az ellenfél nem nyeri meg ellene a körök 75%-át.
| Formátum | Elég a továbblépéshez | Nem elég a továbblépéshez |
|---|---|---|
| FT4 | 4:2 | 4:3 |
| FT10 | 10:6 | 10:7 |
| FT20 | 20:15 | 20:16 |
  - **LT3-nál nincs tiergap**: ott a sima győzelem elég a továbblépéshez.
  - Az azonos tierű ellenfél után a magasabb tierű ellenfél csak akkor jön, ha a játékos nyert, és az ellenfél nem érte el a tiergapet. Ha az ellenfél nyer, vagy eléri a tiergapet (FT4: 4:3, FT10: 10:7, FT20: 20:16), a teszt véget ér, és nem léphetsz tovább.

**Kit-specifikus szabályok**
| Formátum | Érintett kitek | Szabály |
|---|---|---|
| FT4 | Vanilla, SMP, NethPot | A 4:3-as vereség is elég ahhoz a tierhez, amelyért harcoltál. Megkapod a tiert, de tovább nem léphetsz. |
| FT10 | Sword, Pot | A 10:7-es vereség is elég a tierhez. Megkapod a tiert, de tovább nem léphetsz. |
| FT20 | Axe | A 20:16 elég, a 20:15 nem. |

**Demote**
Demote-nak számít, ha a játékos nem nyeri meg a körök legalább 25%-át. A játékos rosszabb tierre eshet, ha nem teljesíti a minimumot, vagy az alábbi számoknál gyengébben teljesít:
| Formátum | Minimum a demote elkerüléséhez |
|---|---|
| FT4 | 4:1 |
| FT10 | 10:4 |
| FT20 | 20:7 |
Példa: egy HT3 vs HT3 meccsen 4:0 az eredmény, majd a továbblépő játékos kikap egy LT2-től. Ilyenkor a korábbi ellenfele egy tierrel lejjebb esik.

LT3-tól a védekező játékos tierjét a **Strike rendszer** is védi (lásd: Strike rendszer szakasz): 3 aktív strike demote-ot jelent.
`.trim(),
  },
  {
    title: '🌉 Bridge',
    body: `
A **bridge** jutalom azoknak, akiket más magas tesztjében az azonos tierből kipörgetnek, és legyőzik a kihívót.

**Mikor jár bridge?**
  - Ha valaki a magas tesztjén (pl. LT3 megy HT3-ra) téged sorsol ki a **vele azonos tierből** (LT3), és te **megveri**, tiergap nélkül (az ellenfeled nem éri el a körök 75%-át, pl. FT4-ben 4:2), akkor **nem léphet tovább**, és te bridge-et kapsz.
  - **LT3-nál nincs tiergap**, ott elég a győzelem.
  - Ha az ellenfeled eléri a tiergapet (FT4: 4:3, FT10: 10:7, FT20: 20:16), az **nem bridge**, és ő sem léphet tovább.
  - Ha te vagy a **magasabb tierű** ellenfél (pl. HT3), és megveri a kihívót, bridge-et nem kapsz, a kihívó pedig csak akkor kapja meg a tiert, ha eléri a körök 75%-át.

**Mit ad?**
  - Amikor a saját magas tesztedet nyitod, **nem kell azonos tierű ellenféllel menned**, egyből a magasabb tierű ellenfél jön.
  - A bridge **egyszeri**, és játékmódonként egy lehet. Csak arra a tierre érvényes, amelyen állsz, ha a tiered megváltozik, a bridge nem használható fel.
  - A **cooldownt a bridge mellett is ki kell várni.**
`.trim(),
  },
  {
    title: '🥇 Tier 1 megszerzése',
    body: `
• Ahhoz, hogy valaki LT1 szintre tesztelhessen, a HT2-k és LT2-k száma összesen 4 kell legyen, és közülük legalább 1 további HT2-nek is lennie kell.
• Csak akkor nyithatsz LT1-re tesztet, ha már HT2 vagy.
• Az LT1 megszerzéséhez minden LT2-t és HT2-t tiergappelni kell. FT4 formátumban tehát a 4:3 nem elég, a Tier 2-k ellen minden kört legalább 4:2 arányban kell megnyerni.
• Ha már van LT1, és valaki meg akarja szerezni a rangot, ugyanúgy minden LT2-t és HT2-t tiergappelnie kell, és az aktuális LT1 ellen is nyernie kell.
• Egy játékmódból csak egy LT1 lehet.
`.trim(),
  },
  {
    title: '⚡ Strike rendszer',
    body: `
A **Strike** a **tier megtartására** szolgál. **LT3-tól** (LT3, HT3, LT2, HT2, LT1) jár, **kitenként** (játékmódonként) külön számolódik. **HT1** tiernél nincs strike.

**Mikor jár strike?**
  - Ha a kipörgetett játékos nem válaszol a ticketben: a bot **24 óránként pingeli**, a **3. alkalommal** (72 óra után) a játékost **automatikusan újrapörgeti**, és **+1 strike** jár.
  - Ha **alacsonyabb tierből induló kihívó ellen** kikap.

**Lejárat és jutalom**
  - Minden strike a **megszerzésétől számított 6 hónap után lejár**.
  - **Sikeres védés** (győzelem alacsonyabb tierből induló kihívó ellen) **levesz 1 aktív strike-ot**.

**Demote**
  - **3 aktív strike = demote egy tierrel.** A demote-ot a bot végzi, utána a 3 strike **elhasználódik**.
  - A játékos **minden változásról DM-et kap** (strike, lejárat, levétel, demote). A strike-ok parancsal nem kérdezhetők le.

**Hogyan számít**
  - Az „alacsonyabb tierből induló kihívó” az a játékos, akinek a teszt előtti tierje alacsonyabb, mint a védőé.
  - Egy teszten belül egy védőnek legfeljebb egy strike jár, és a vereség a győzelmet felülírja.
  - A strike-okat a staff látja (regulátor rangtól), a beállításokat és a kézi módosításokat a co-owner végzi.
`.trim(),
  },
  {
    title: '🖥️ Hivatalos tesztszerverek',
    body: `
Az alábbi szervereken ajánlott tesztelni. Ezek csak ajánlott szerverek, nem kötelezők. Bármely legitim (nem cracked) szerveren tesztelhetsz.

| Játékmód | Szerverek |
|---|---|
| Vanilla | eu.mcpvp.club, mcprac.net, eu.applepvp.com, centralpvp.net, eu.stray.gg |
| NethPot | flowpvp.gg, eu.mcpvp.club, eu.stray.gg, eu.minemen.club, eu.catpvp.xyz |
| Mace | eu.mcpvp.club, flowpvp.gg |
| SMP | flowpvp.gg, eu.mcpvp.club, fadedmc.net, eu.minemen.club, eu.catpvp.xyz |
| Sword | eu.mcpvp.club, flowpvp.gg, fadedmc.net, eu.minemen.club, eu.catpvp.xyz |
| UHC | flowpvp.gg, eu.mcpvp.club, fadedmc.net, eu.minemen.club, eu.catpvp.xyz |
| Pot | flowpvp.gg, eu.mcpvp.club, fadedmc.net, eu.minemen.club, eu.catpvp.xyz |
| Axe | eu.mcpvp.club, flowpvp.gg, fadedmc.net, eu.minemen.club, eu.catpvp.xyz |
`.trim(),
  },
  {
    title: '🏳️ FF rendszer',
    body: `
• Ha **FF**-elsz, vagyis feladod a meccsedet egy magas szintű tesztben, **demote**-ot kapsz, még akkor is, ha az ellenfeled elérte a magasabb tiert.
• Csak akkor FF-elhetsz, ha a körök legalább **75%-át** megnyerted. Az ellenfelednek **nem kell** elérnie a 75%-ot, csak annak, aki FF-el. Ebben az esetben megvéded a pozíciódat, vagyis **megvéded magad az ellenfeleddel szemben**, és ő nem léphet tovább.
`.trim(),
  },
  {
    title: '📺 Képernyőmegosztás',
    body: `
• Bizonyos esetekben a meccs közben vagy után **képernyőmegosztásos ellenőrzés** kötelező lehet.
• Az ellenőrzés elkerülése **kitiltással** járhat.
• Ha egy partnerszerveren csaláson érnek, a NeonTiers-en is **kitiltást** kapsz.
`.trim(),
  },
  {
    title: 'Záró rendelkezés',
    body: `
A szabályok bármikor változhatnak, és a szabályok nem ismerete nem mentesít a szankciók alól. Kérünk mindenkit, hogy a tesztek előtt olvassa át a fenti pontokat.
`.trim(),
  },
];
