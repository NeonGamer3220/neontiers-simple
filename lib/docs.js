import { fmtPoints } from './tiers';

export const DOC_GROUPS = [
  { key: 'all', title: 'Mindenkinek', hint: 'Minden staff tagnak: teszternek, moderátornak, regulátornak és a vezetőségnek is.' },
  { key: 'tester', title: 'Tesztereknek', hint: 'A teszterek munkájához.' },
  { key: 'moderator', title: 'Moderátoroknak', hint: 'A moderátorok munkájához. A regulátorok és a vezetőség is látja.' },
  { key: 'regulator', title: 'Regulátoroknak', hint: 'Csak regulátoroknak és a vezetőségnek.' },
];

const SEES = {
  all: ['tester', 'moderator', 'regulator', 'manager', 'coowner', 'admin'],
  tester: ['tester', 'moderator', 'regulator', 'manager', 'coowner', 'admin'],
  moderator: ['moderator', 'regulator', 'manager', 'coowner', 'admin'],
  regulator: ['regulator', 'manager', 'coowner', 'admin'],
};
export const canSeeGroup = (role, group) => (SEES[group] || []).includes(role);
export const canSeeDoc = (role, doc) => canSeeGroup(role, doc.group);

export const DOCS = [
  {
    slug: 'viselkedes', group: 'all', title: 'Viselkedés',
    summary: 'Hogyan viselkedj a staff tagjaként: a játékosokkal és egymással.',
    body: `## Alapelvek
- **Tegező, udvarias, magyar hang:** a játékosokkal és a többi stafffal is. Nem hivatalos, de tiszteletlen sem vagy soha.
- **A rang felelősség.** Minden döntésedet (eredmény, kitiltás, figyelmeztetés) tudd megindokolni, és az indok kerüljön be a rendszerbe is (kitiltásnál kötelező, legalább 8 karakter).
- **Minden műveletedet naplózza a panel.** A vezetőség látja, ki mit csinált (Logok), ezért nincs értelme elrejteni vagy utólag szépíteni.

## Ami nem megengedett
- A **saját tiereid szerkesztése** és a **saját magad kitiltása**: a panel nem engedi, ne próbáld megkerülni.
- Pontgyűjtés trükközéssel. Ugyanaz a játékos + játékmód + művelet **{{dedupe}} órán belül csak egyszer** ér pontot, a ticketért pedig csak a valódi, végigvitt ügyintézés jár (lásd: Heti pontok és promote pontok).
- Ismerősnek szívességből eredményt vagy tiert adni, illetve olyan ügyben dönteni, amiben érdekelt vagy. Ilyenkor add át egy másik staffnak.
- A panel adatainak (Discord ID-k, ticketek tartalma, belső ügyek) kiadása a szerveren vagy máshol.

## Ha hibázol
- Szólj a vezetőségnek, minél előbb, annál könnyebb javítani. A hibásan rögzített logot a manager törölheti, és vissza is állíthatja.
- Súlyosabb vagy ismétlődő hibára figyelmeztetés jár (lásd: Figyelmeztetések).`,
  },
  {
    slug: 'admin-panel', group: 'all', title: 'Admin panel',
    summary: 'Belépés, a menü és hogy a rangod mit enged.',
    body: `## Belépés
- Belépés felhasználónévvel és jelszóval, utána **kötelező a passkey** (ujjlenyomat, arcfelismerés vagy biztonsági kulcs). Passkey nélkül a panel nem használható.
- A munkamenet **8 óráig** él, utána újra be kell lépni.
- Ha be van kapcsolva a Discord rang ellenőrzés, a belépéshez a szerveren meg kell lennie a rangodnak (teszter, moderátor, regulátor vagy admin rang). Ha nincs meg, a panel zárva marad, és kiírja az okát. Managernek nincs rang ellenőrzés.
- Karbantartás alatt vagy kikapcsolt belépésnél sárga értesítő jelenik meg, és a teszter / moderátor / regulátor nem tud belépni. Ütemezett karbantartásról előre figyelmeztet a panel.

## A menü
- **Irányítópult:** a heti pontjaid, a Teszter és a Regulátor ranglista, a saját tesztjeid, kiírásaid és ticketjeid.
- **Fiókom:** a saját adataid (név, szerepkör, Discord ID, Minecraft fiók). A jobb felső profil menüből gyorsnézetben is megnyithatod, onnan a **Teljes profil** gombbal jutsz a teljes oldalra.
- **Dokumentumok:** ez az oldal.
- **Ticketek:** a nyitott, átvett és lezárt ticketek. A moderátor csak a segítségkérő ticketeket látja.
- **Keresés és tierek:** játékos keresése, eredmény rögzítése, kitiltás.
- **Defensek:** a játékosok defense-ei.
- **Beállítások:** téma (sötét vagy világos) és nézet (normál vagy kompakt). Csak az adott böngészőben érvényes.
- **Csak manager és admin:** Tesztelők, Jelentkezések, Staff fiókok, Logok. A cooldownokat is ők kezelik, a Játékos kezelése oldalon.
- **Csak manager:** Kezelőfelület (az admin nem látja, és karbantartás alatt az admin sem tud belépni).

## Mit lát a rangod
- **Teszter:** Irányítópult, Fiókom, Dokumentumok, Beállítások.
- **Moderátor:** a teszter oldalai, és a **Ticketek** oldalon a segítségkérő ticketeket (mást nem).
- **Regulátor:** a fentieken túl a többi ticket típus, Keresés és tierek, Defensek.
- **Admin:** minden, a Kezelőfelület kivételével.
- **Manager:** minden, a Kezelőfelületet is.`,
  },
  {
    slug: 'ertesitesek', group: 'all', title: 'Értesítések: ki miről kap üzenetet',
    summary: 'Táblázat: melyik értesítést ki kapja meg a panelben, rangok szerint.',
    body: `## Röviden
- Mindenki **csak a saját rangjának szóló** értesítéseket kapja. A rendszer- és biztonsági riasztásokat a **manager** kapja, senki más.
- Az értesítések a **panel harangjában** jönnek (a fejléc jobb oldalán). Ha megnyitod a harangot, megnézed, majd **bezárod**, az új értesítések **automatikusan olvasottnak számítanak**, nem kell külön rányomnod.
- A harang 30 másodpercenként frissül, amíg a panel nyitva van. A böngésző értesítést a harang menüjében kapcsolhatod be (csak addig szól, amíg a panel egy lapja nyitva van).

## Ki miről kap értesítést
::legend
| Értesítés | Teszter | Moderátor | Regulátor | Admin | Manager |
|---|---|---|---|---|---|
| Ticketek |
| Új **magas teszt** ticket | - | - | + | + | + |
| Új **segítségkérő** (általános) ticket | - | + | + | + | + |
| Új **kitiltás fellebbezés** ticket | - | - | + | + | + |
| Új **tier és fiók** ticket | - | - | + | + | + |
| Új **partnerségi** ticket | - | - | - | + | + |
| Új **TGF** ticket | - | - | - | + | + |
| Új **staff jelentés** ticket | - | - | - | + | + |
| Várólista teszt ticket | - | - | - | - | - |
| Jelentkezések |
| Új **jelentkezés** | - | - | - | + | + |
| Új **Partner Manager jelentkezés** | - | - | - | + | + |
| Rendszer és biztonság |
| **Üzemzavar** (súlyos hiba, a weboldal vagy a bot kiesése) | - | - | - | - | + |
| Staff tag belépése **új eszközről / helyről** | - | - | - | - | + |
| Staff **jelszó** módosítása | - | - | - | - | + |
| **Passkey** vagy 6 jegyű kód (TOTP) hozzáadása / törlése | - | - | - | - | + |
| **Fiók-visszaállítás** (passkey-ek törlése) | - | - | - | - | + |
| **Sok sikertelen belépés** (jelszó-találgatás gyanú) | - | - | - | - | + |
| Egy fiók **több különböző IP-ről** | - | - | - | - | + |
| Staff Minecraft összekötés bontása, saját fiók törlése | - | - | - | - | + |
| Tömeges műveletek |
| Szokatlanul sok **tier módosítás** rövid idő alatt | - | - | - | - | + |
| Szokatlanul sok **kitiltás módosítás** | - | - | - | - | + |
| Szokatlanul sok **törlés** | - | - | - | - | + |

> A **co-owner** ugyanazt kapja, mint az admin. A saját műveleteidről soha nem kapsz értesítést. A várólista teszteket a teszterek túl gyakori volta miatt senki nem kapja a harangban, azokat a Discordon és a Ticketek oldalon látod.

## Eszköz jóváhagyás
- Ha új eszközről lépsz be, a belépést jóvá kell hagyni. Az erről szóló értesítés megérkezik a managernek, és egy admin is jóváhagyhatja.

## Fontos
- Nem kaptál valamit, amit másik rang kapott? Valószínűleg nem a te rangodnak szól. Ha szerinted mégis kellene, szólj egy adminnak.
- Ha gyanús dolgot látsz a fiókodnál (olyan belépés, amit nem te csináltál), azonnal szólj a managernek.`,
  },
  {
    slug: 'profil-osszekotes', group: 'all', title: 'Profil, Discord, Minecraft összekötés',
    summary: 'Hogyan kapcsolódik a staff fiókod a Discordodhoz és a Minecraft fiókodhoz.',
    body: `## Mire jó az összekötés
A panel a staff fiókodat a **Discord ID-d** alapján köti a játékosadatokhoz. Ez alapján számolja a heti pontjaidat (tesztek, kiírások, ticketek), ez alapján ellenőrzi a Discord rangodat, és innen jön a Minecraft fejed és neved a panelben.

## Discord ID
- A Discord ID egy hosszú számsor. Add meg a vezetőségnek, ők írják be a fiókodhoz a **Staff fiókok** oldalon. Nélküle a pontjaid nem számolódnak, és a rang ellenőrzés sem tud lefutni.
- Megszerzése: Discord → Beállítások → Haladó → **Fejlesztői mód** bekapcsolása, majd jobb klikk a profilodra → **Azonosító másolása**.

## Minecraft fiók
- A Discord szerveren az összekötés csatornában nyomd meg a **Connect** gombot, és add meg a Minecraft (Java) neved. A bot a Mojangnál ellenőrzi, hogy létezik-e a fiók.
- Ha a fiók már egy másik Discord fiókhoz van kötve, a bot nem köti össze. Ilyenkor nyiss segítségkérő ticketet.
- Leválasztani ugyanott lehet (**Unlink**), utána újra összekötheted.
- Ellenőrzés: a **Fiókom** oldalon látszik a neved, a szerepköröd, a Discord ID-d és a Minecraft fiókod. Ha a fejed nem jelenik meg, vagy a Minecraft fiók mező üres, az összekötés hiányzik.

> Ha a Minecraft neved megváltozott, a bot az ellenőrzéskor frissíti. Ha mégsem, a vezetőség tud segíteni.`,
  },
  {
    slug: 'heti-pontok', group: 'all', title: 'Heti pontok és promote pontok',
    summary: 'Mi hány pontot ér, mi a heti cél, és mikor jár promote pont.',
    body: `## Heti pontok
- A heti pontok **minden hétfőn 00:00-kor** (magyar idő) nullázódnak.
- A pontokat a tevékenységeid adják. Az irányítópulton látod az aktuális állásodat és a heti célt.
- **Heti cél:** Teszter **{{tester.goal}} pont**, Regulátor **{{regulator.goal}} pont**.

## Mi hány pontot ér
- **Teszter:** teszt **{{tester.test}}**, kiírás **{{tester.kiiras}}**, magas kiírás **{{tester.kiirasHigh}}**, ticket **{{tester.ticket}}** pont.
- **Regulátor:** teszt **{{regulator.test}}**, kiírás **{{regulator.kiiras}}**, magas kiírás **{{regulator.kiirasHigh}}**, ticket **{{regulator.ticket}}** pont.
- Ugyanaz a játékos + játékmód + művelet **{{dedupe}} órán belül csak egyszer** ér pontot.

## Ticket pont
Pontot nem az átvétel vagy a lezárás ér, hanem a **rendesen végigvitt ticket**. Ehhez kell, hogy:
1. te vetted át, és nem adtad le,
2. te zártad le (nem az inaktivitás vagy valaki más),
3. legalább **{{ticket.msgs}} saját üzenetet** írtál bele (a bot üzenetei nem számítanak),
4. az átvétel és a lezárás között legalább **{{ticket.mins}} perc** telt el.

## Promote pontok
- Ha egy héten eléred a heti célt, kapsz **1 promote pontot**. A promote pontok megmaradnak, nem nullázódnak.
- **{{promote}} promote pont** után részt vehetsz egy TGF-en (Discord ticket).
- A pontgyűjtés kezdete: **{{start}}**. Ez előtti időszakra nem jár promote pont.
- A vezetőség kézzel is jóváírhat vagy levonhat promote pontot, indoklással.

## Levonás
- Rendes figyelmeztetés **-{{penalty}} pontot** von le a kiadás hetének pontjából. A szóbeli figyelmeztetés nem számít (lásd: Figyelmeztetések).`,
  },
  {
    slug: 'figyelmeztetesek', group: 'all', title: 'Figyelmeztetések',
    summary: 'Szóbeli és rendes figyelmeztetés: mi a különbség, és mivel jár.',
    body: `## Fajtái
- **Szóbeli figyelmeztetés:** a vezetőség jelzése. **Nem számít** pontlevonásnak és az X/5-be sem.
- **Rendes (X/5) figyelmeztetés:** indokkal és javaslattal adják, és a kiadáskor megadott ideig érvényes. A lejárata után már nem számít bele az X/5-be.
- **Automatikus figyelmeztetés:** ha 30 napig semmit nem csináltál (nem rögzítettél eredményt, nem vettél át és nem zártál le ticketet), a bot rendes figyelmeztetést ad. Az újoncnak a felvételtől számítva 30 nap türelmi ideje van, és nem kap, akinek él az inaktivitás jelzése. Ha nem tudsz aktív lenni, jelezd a Discordon az inaktivitás panelen.

## Következmények
- A rendes figyelmeztetés **-{{penalty}} pontot** von le a kiadás hetének pontjából.
- A figyelmeztetések Discord csatornában is megjelennek (ha be van állítva).
- Az X/5 azt mutatja, az 5-ből hány érvényes figyelmeztetésed van. A további lépésekről a vezetőség dönt.

## Ki adhat
- Figyelmeztetést csak a **manager és az admin** adhat (Staff fiókok és Tesztelők oldal). Magadnak nem adhatsz.
- Ha vitatod, fordulj a vezetőséghez, ne a nyilvános csatornán beszéld ki.`,
  },

  {
    slug: 'varolista', group: 'tester', title: 'Várólista működése',
    summary: 'Hogyan épül fel a várólista, és mi az a cooldown.',
    body: `## Hogyan működik
- **Minden játékmódnak saját várólista csatornája van.** A játékosok a **Belépés** gombbal jelentkeznek, a sorrend a jelentkezésük ideje szerinti.
- A várólistát csak az adott játékmód **Tester rangú** tesztere indíthatja és kezelheti. Ha senki nem indította el, a várólista nem aktív, és senki sem tud belépni.
- A **Várólista indítása** gomb után a belépés 5 másodperccel később nyílik meg, és a várólista rang értesítést kap.
- A **Következő** gomb a sor elején álló játékost hívja be: a bot teszt csatornát nyit neki. Mindig a sor elején álló játékos jön, nem ugorhatsz át senkit. A saját tesztedet nem veheted át, azt egy másik teszter indítja el.
- A **Lezárás** gomb leállítja a várólistát, és kiüríti a sort.

## Ki léphet be
- Csak az, akinek össze van kötve a Minecraft fiókja, nincs kitiltva, és nincs cooldownon az adott játékmódban.
- Akinek az adott játékmódban már **LT3 vagy afeletti** (illetve retired) tierje van, az nem a várólistán, hanem **magas tier kérelemmel** tesztelhető.
- Aki ebből a játékmódból már nyitott teszt csatornában van, nem léphet be újra.

## Cooldown
- Aki tesztelve volt, az adott játékmódban **30 napos cooldownra** kerül, addig nem jelentkezhet újra. A cooldown az eredmény rögzítésekor indul.
- Kivétel az **LT3** eredmény: ott a cooldown törlődik.
- Ha lejár a cooldown, a bot privát üzenetben értesíti a játékost.
- A cooldownokat a vezetőség módosíthatja a Játékos kezelése oldalon: minden játékmód alatt látszik a hátralévő napok száma, ott állítható vagy resetelhető.`,
  },
  {
    slug: 'teszt-lebonyolitasa', group: 'tester', title: 'Teszt lebonyolítása',
    summary: 'A teszt menete, és meddig adhatsz tiert.',
    body: `## A teszt menete
1. A **Következő** gombbal a várólista első játékosának tesztje indul: a bot külön **teszt csatornát** (ticketet) nyit neked és neki.
2. Normál teszten **legfeljebb LT3** adható (LT5, HT5, LT4, HT4 vagy LT3). Ennél magasabb (HT3 és afeletti) eredmény **magas eredmény**, ami fightokkal rögzül, és a regulátorokhoz tartozik.
3. Az eredményt a teszt csatornában, az **Eredmény rögzítése** gombbal rögzíted, a listából kiválasztva a tiert. Csak a teszthez kijelölt teszter rögzíthet, és tesztenként csak egyszer. A panelben teszterként csak az irányítópult, a dokumentumok és a beállítások érhetők el.
4. A rögzítéssel a játékos **30 napos cooldownra** kerül az adott játékmódban. LT3 esetén nincs cooldown, a játékos azonnal nyithat magas tier kérelmet.
5. Végül a **Lezárás** gombbal zárd le a csatornát (a teszter vagy egy regulátor teheti meg). A csatorna 5 másodperc múlva törlődik. Ha 48 órán át senki nem ír bele, a bot eredmény nélkül lezárja (4 órával előtte figyelmeztet).

## Pontok
- Teszt: **{{tester.test}} pont**, kiírás: **{{tester.kiiras}} pont**, magas kiírás: **{{tester.kiirasHigh}} pont**.
- Ugyanaz a játékos + játékmód + művelet **{{dedupe}} órán belül csak egyszer** ér pontot.
- A heti cél **{{tester.goal}} pont**, az irányítópulton követheted.

> Ha bizonytalan vagy az eredményben, kérdezz meg egy regulátort, mielőtt rögzíted. Az eredményt a botban utólag már nem módosíthatod.`,
  },

  {
    slug: 'moderator-feladatok', group: 'moderator', title: 'Moderátor: feladatok és jogok',
    summary: 'Mit csinálhat a moderátor a Discordon és a panelben, és mit nem.',
    body: `## Mi a feladatod
- A **segítségkérő ticketek** kezelése: a játékosok kérdéseire, problémáira válaszolsz, vagy továbbirányítod őket.
- Segítesz fenntartani a rendet és a hangulatot a szerveren, a Viselkedés dokumentum szerint.

## Mit látsz a panelben
- **Irányítópult:** a tesztek, kiírások és ticketek összesítése, és a ranglisták.
- **Fiókom:** a saját adataid és a passkey kezelése.
- **Ticketek:** csak a **segítségkérő ticketek**. A többi típust (várólista teszt, magas tier kérelem, partnerségi ticket) nem látod.
- **Dokumentumok** és **Beállítások.**

## Mit tehetsz a Discordon
- A segítségkérő ticketet az **Átvétel** gombbal veheted át, a **Leadás** gombbal adhatod le, és a **Lezárás** gombbal (vagy a \`/close\` paranccsal) zárhatod le.
- A magas tier kérelmet, a partnerségi ticketet és a várólista tesztet **nem** kezelheted.

## Ami nem a te dolgod
- Tierek rögzítése vagy törlése, kitiltás és a Keresés és tierek oldal: ez regulátor vagy magasabb rang feladata.
- Ha ilyen ügy érkezik hozzád, irányítsd a játékost a megfelelő ticketre, vagy szólj egy regulátornak.

> A heti pontrendszer jelenleg a teszterekre és a regulátorokra vonatkozik, a moderátorra nem.`,
  },
  {
    slug: 'segitseg-ticketek', group: 'moderator', title: 'Segítségkérő ticketek kezelése',
    summary: 'Hogyan veszed át, viszed végig és zárod le a segítségkérő ticketeket.',
    body: `## Hogyan jön létre
- A játékos a **Segítségkérés** gombbal nyit ticketet, és megadja a problémáját. A bot létrehozza a csatornát, és **pingeli a moderátorokat.**
- Átvétel előtt a moderátorok és a regulátorok csak **olvasni** tudják a ticketet, írni csak az tud, aki átvette.

## Lépések
1. Olvasd el, mit kér a játékos, és vedd át az **Átvétel** gombbal.
2. Válaszolj udvariasan, tegezve, magyarul. Kérj be minden szükséges információt (Minecraft név, mi történt, mikor).
3. Ha nem a te hatásköröd (tier, kitiltás, magas tier kérelem), szólj egy regulátornak a ticketben, vagy irányítsd a játékost a megfelelő ticketre.
4. Ha megoldódott, zárd le a ticketet a **Lezárás** gombbal vagy a \`/close\` paranccsal. A csatorna ezután törlődik.

## Fontos szabályok
- A **saját ticketedet nem veheted át.**
- **Leadás:** csak az adhatja le, aki átvette, utána bárki átveheti. Ne add le az átvett ticketet, ha végig tudod vinni.
- Ugyanaz zárja le a ticketet, aki átvette.
- A ticket tartalma belső ügy, ne oszd meg a szerveren (lásd: Viselkedés).
- A ticketek a panelben a **Ticketek** oldalon is látszanak: ki vette át, ki zárta le.`,
  },
  {
    slug: 'atvetel', group: 'regulator', title: 'Átvétel',
    summary: 'Ticketek átvétele, és mikor jár érte pont.',
    body: `## Ticketek fajtái
- **Várólista teszt:** a Következő gombbal a teszter nyitja, ezt nem a regulátorok veszik át.
- **Magas tier kérelem** (HT3 és afeletti teszt): ezeket a regulátorok veszik át.
- **Általános ticket:** ezt a moderátorok és a regulátorok veszik át (a bot a moderátorokat pingeli).
- **Kitiltás fellebbzés** és **Tier és fiók:** csak a regulátorok (és afelettiek) látják és veszik át.
- **TGF** és **Staff jelentés:** csak az adminok (és afelettiek) látják és veszik át.
- **Partnerkedés:** a Partner Manager veszi át (a weboldalon az adminok látják).
- A **Ticketek** oldalon látod a nyitott, átvett és lezárt ticketeket.

## Átvétel
- Az átvétel a Discordon, a ticketben az **Átvétel** gombbal történik. A panel mutatja, ki vette át.
- A regulátor rang átvétel nélkül csak **olvasni** tudja a ticketet, írni csak az tud, aki átvette.
- A **saját ticketedet nem veheted át.**
- **Leadás:** csak az adhatja le a ticketet, aki átvette, utána bárki átveheti újra.
- **Az átvett ticketet ne add le**: ha leadod, nem kapsz érte pontot.
- Ugyanazt a ticketet **te is zárd le** a **Lezárás** gombbal (vagy a \`/close\` paranccsal). A csatorna ezután törlődik. A magas tier kérelem 96 óra inaktivitás után magától lezárul, és az inaktivitás miatt lezárt ticket nem ér pontot.

## Pont
- Ticket: **{{regulator.ticket}} pont**, de csak a rendesen végigvitt ticketért: legalább **{{ticket.msgs}} saját üzenet** és **{{ticket.mins}} perc** az átvétel és a lezárás között.
- Részletek: Heti pontok és promote pontok.`,
  },
  {
    slug: 'porgetes', group: 'regulator', title: 'Pörgetés (/spin)',
    summary: 'A /spin parancs és a kipörgetett játékos.',
    body: `## Mi a pörgetés
A \`/spin\` parancs a Discord botban fut. A megadott **játékmódból és tierből** kisorsol egy véletlen játékost, aki a szerveren van, és az adott tieren áll. Őt hívjuk **kipörgetett játékosnak**. Magas tier kérelemnél ő az ellenfél, akivel a kérelmező fightol.

## Használat
- Pörgetni **csak regulátor** tud.
- Két paramétere van: **jatekmod** és **tier**. Tierként LT5-től HT1-ig választhatsz. A **retired** tierekre (RLT, RHT) nem lehet pörgetni.
- Ha nem találja a bot a tierhez tartozó játékost, szól, hogy nincs elérhető játékos.

## Magas tier kérelemben
- A kérelem megnyitásakor a bot **magától kisorsol** két ellenfelet: egyet a kérelmező **azonos** tierjéből, egyet az **eggyel magasabb** tierből. Ha valamelyik nem található, a bot jelzi, és regulátor pörgethet helyette.
- **Továbblépés:** az azonos tierű ellenfél eredménye után a magasabb tierű ellenfelet a bot csak akkor sorsolja ki, ha a kérelmező **nyert**, és az ellenfél **nem érte el a tiergapet** (FT4: 4-3, FT10: 10-7, FT20: 20-16; **LT3-nál nincs tiergap**, ott a győzelem elég). Ha az ellenfél nyer, vagy eléri a tiergapet, a teszt véget ér, és a bot **sikertelenként kiírja az eredményt**.
- **Bridge:** ha az azonos tierű ellenfél tiergap nélkül legyőzi a kérelmezőt, ő **bridge-et** kap (lásd: Bridge). Aki bridge-et használ, annak a kérelmében az azonos tierű lépés kimarad.
- Ha a kérelemben a \`/spin\`-t használod, a kipörgetett játékos **megkapja a csatornát** (lát és írhat is), a bot pingeli, és bekerül a kérelem ellenfelei közé.
- A kérelemben **csak a kérelem játékmódjára** pörgethetsz. A kérelmezőt és az eddigi ellenfeleket a bot nem sorsolja újra.
- A kérelmen kívül a \`/spin\` csak kisorsol egy játékost, és kiírja az eredményt, mást nem csinál.

## Mi történik utána
- A kérelmező és az ellenfelek megvívják a fightokat.
- Az eredményt (tier, siker, fightok) a ticketben az **Eredmény rögzítése** gombbal rögzíted. Soronként egy fight, így: \`LT3 vesztett 1-4 EllenfélNeve\`. A panelben ugyanezt a **Magas eredmény** űrlappal teheted meg (lásd: Eredmény rögzítés panelben).
- Ha a **kipörgetett játékos nyer**, ő kap egy **defense**-t, a kihívó nem mehet tovább (lásd: Defensek). A defense-t a bot nem rögzíti, azt a vezetőség vezeti a panelben.`,
  },
  {
    slug: 'eredmeny-rogzites', group: 'regulator', title: 'Eredmény rögzítés panelben',
    summary: 'Normál és magas eredmény rögzítése a Keresés és tierek oldalon.',
    body: `## Hol
**Keresés és tierek** → keresd ki a játékost (Minecraft névvel vagy Discord ID-val) → játékmódonként állíthatod a tiert.

## Normál eredmény
- Válaszd ki a játékmódot és a tiert, majd **Mentés**. A rendszer kiírást készít, a bot kiteszi a results csatornába.
- Mentéskor a játékos **30 napos cooldownra** kerül az adott játékmódban (LT3 esetén a cooldown törlődik).
- Pont: kiírás **{{regulator.kiiras}}**.

## Magas eredmény (HT3 és afeletti)
- HT3 vagy magasabb tier csak a **Magas eredmény adatai** űrlappal rögzíthető: legalább **egy fight vagy megjegyzés** kell hozzá.
- A játékosnak **linkelt Minecraft fiók** kell.
- A fightok FT-ja játékmódonként és tierenként a szabályzat táblája szerint változik. Magas eredménynél minden fight, az alsó tieré is, az „LT3 felett” FT-t kapja.
- **Sikertelen teszt esetén** a tesztelt tiernél eggyel alacsonyabb tier mentődik.
- A magas eredmény a magas eredmények csatornába kerül (ha be van állítva), különben a bot teszi ki a results csatornába.
- Pont: magas kiírás **{{regulator.kiirasHigh}}**.

## Tier eltávolítása és korlátok
- A **tier eltávolítása** törli az adott játékmód tierjét, és „Tier eltávolítva” bejegyzés készül.
- A **saját tiereidet nem szerkesztheted**.
- Tierváltáskor a játékos defense-e **nullázódik** (a retired jelölés nem számít váltásnak, lásd: Defensek).`,
  },
  {
    slug: 'bridge', group: 'regulator', title: 'Bridge',
    summary: 'Mikor jár bridge, mit ad, és hol kezeled.',
    body: `## Mi a bridge
A **bridge** az a jutalom, amit az **azonos tierű** ellenfél kap, ha más magas tesztjében kipörgetik, és **tiergap nélkül legyőzi a kihívót**. A kihívó ilyenkor nem léphet tovább.

## Mikor jár
- A védőt a kérelmező **azonos tierjéből** sorsolták (a magasabb tierű ellenfél nem kap bridge-et).
- A védő **nyert**, és a kihívó **nem érte el a tiergapet** (FT4: 4-3, FT10: 10-7, FT20: 20-16 már tiergap). **LT3-nál nincs tiergap**, ott a győzelem elég.
- A védő még ugyanabban a tierben áll. Játékmódonként egy aktív bridge lehet.
- Az eredménynek mindkét fél megerősítésével (vagy staff jóváhagyással) véglegesnek kell lennie. A bridge ekkor automatikusan kiadódik, és a ticketben, valamint a results csatornában is megjelenik.
- A bridge a **Magas eredmény** űrlapról is automatikusan kiadódik: ha a kérelmezővel **azonos tierű** fightot a védő nyerte tiergap nélkül, és a védő még ugyanabban a tierben áll. Ha a védőnek már van aktív bridge-e abban a játékmódban, újat nem kap (egyszerre egy lehet).

## Mit ad
- A játékos a **saját** magas ticketjében **kihagyja az azonos tierű lépést**, egyből a magasabb tierű ellenfél jön.
- **Egyszeri**, a megnyitáskor használódik fel. Ha a tiered közben megváltozik, a bridge nem használható.
- A **cooldownt ki kell várni**, a bridge ezt nem váltja ki.

## A Bridgek oldal
- A **Bridgek** menüpont (Moderáció) mutatja az aktív, felhasznált és visszavont bridge-eket, szűrhetően.
- **Regulátor** kézzel is **hozzáadhat** bridge-et (a játékosnak legalább LT3 kell), vagy **visszavonhat** egy aktívat. Saját magadnak nem adhatsz.
- Minden kiadás, felhasználás és visszavonás bekerül a Logok közé (Bridgek kategória).`,
  },
  {
    slug: 'defensek', group: 'regulator', title: 'Defensek',
    summary: 'Ki kap defense-t, mikor nullázódik, és hol találod.',
    body: `## Mi a defense
Defense-t az a **kipörgetett játékos** kap, aki **megnyeri a fightot**. A kihívó nem mehet tovább.

## Szabályok
- **LT2-től számít** (LT2, HT2, LT1, HT1), és **játékmódonként** külön.
- **Tierváltáskor a defense nullázódik.**
- A **retired** jelölés **nem számít tierváltásnak**, a defense megmarad.

## A Defensek oldal
- A **Defensek** menüpont alatt minden defense látszik, játékmódonként szűrhetően.
- **Kezelni** (hozzáadás, törlés, áthelyezés) csak a **vezetőség**, vagyis a manager (és az admin) tudja. Ha hibát látsz, jelezd nekik.
- Minden kezelés bekerül a Logok közé (Defensek kategória).`,
  },
  {
    slug: 'bannolas', group: 'regulator', title: 'Bannolás',
    summary: 'Kitiltás, módosítás és feloldás lépésről lépésre.',
    body: `## Kitiltás
1. **Keresés és tierek** → keresd ki a játékost (Minecraft névvel vagy Discord ID-val), nyisd meg.
2. Kattints a **Kitiltás** gombra.
3. **Lejárat:** dátum és idő. Ha üresen hagyod, a kitiltás **végleges**. Múltbeli időpont nem adható meg.
4. **Indok:** kötelező, legalább **8 karakter** (legfeljebb 1000).
5. **Képek:** legfeljebb **5** (PNG, JPG, GIF vagy WebP, képenként 20 MB, összesen 60 MB). Behúzhatod, kiválaszthatod vagy beillesztheted őket.
- A bot kiteszi a kitiltást a bannok csatornába, a képekkel együtt, és a játékos megkapja a **Banned** rangot. A kitiltott játékos nem léphet be a várólistára, és nem nyithat tesztet. A rangot a bot a lejárat vagy a feloldás után leveszi.

## Korlátok
- **Saját magadat nem bannolhatod**, és a saját kitiltásodat sem módosíthatod.
- Aki már ki van tiltva, azt nem lehet újra kitiltani, előbb módosítsd a meglévőt.

## Módosítás
- Az **indok, a lejárat és a képek** módosíthatók. Ha a bot már kitette az üzenetet, szerkeszti azt.
- **Újraküldés:** a bot törli a régi üzenetet, és újra kiteszi (pingel is).
- Minden módosítás régi → új értékekkel megjelenik a Logok Kitiltások kategóriájában.

## Feloldás
- Kitiltást feloldani csak a **manager és az admin** tud.`,
  },
  {
    slug: 'strike', group: 'regulator', title: 'Strike rendszer',
    summary: 'LT3-tól, kitenként: mikor jár strike, ping és újrapörgetés, lejárat, védés, demote és DM; ki mit lát / szerkeszthet.',
    body: `## Mi ez
- A **Strike** a tier megtartására szolgál **LT3-tól** (LT3, HT3, LT2, HT2, LT1), **kitenként** (játékmódonként). **HT1**-nél nincs.
- Ha a kipörgetett védő nem válaszol a ticketben, a bot **24 óránként pingeli**. A **3. alkalommal** automatikusan **újrapörgeti**, és **+1 strike** jár.
- **Strike jár** akkor is, ha **alacsonyabb tierből induló kihívó ellen kikap**.
- Minden strike **6 hónap** után lejár. **Sikeres védés** (győzelem alacsonyabb tierből induló kihívó ellen) **levesz 1 aktív strike-ot**.
- **3 aktív strike = demote egy tierrel** (a bot végzi), utána a 3 strike elhasználódik.
- A játékos **minden változásról DM-et kap**. Parancsal a strike-ok nem kérdezhetők le.

## Hogyan számolja a rendszer
- A **válaszidőt a bot figyeli**: a /spin vagy az automatikus sorsolás után a védő bármilyen üzenete a ticketben „válasznak” számít. A ping és az újrapörgetés a ticketben látszik. Ha a védőt a staff cseréli le, vagy a ticket lezárul a 3. alkalom előtt, nincs strike. Az új védőnél a számolás újraindul.
- A **vereséget / védést** a Magas eredmény fightjai adják (a weben és a Discordban is). Az ellenfél nevét pontosan, Minecraft névvel add meg, és a védőnek strike-es tieren kell lennie.
- Egy teszten belül egy védőnek legfeljebb egy strike jár, a vereség a győzelmet felülírja.

## Ki mit lát
- A **Strike** oldal (Moderáció menü) **regulátor rangtól** látható: strike-ok, állapotuk, DM-ek és demote-ok.
- **Szerkeszteni** (beállítások, kézi strike adása, strike visszavonása indokkal) csak **co-ownertől** lehet. Minden módosítás a Panel naplóba kerül.
- Ha egy játékos DM-je zárva van, az Értesítések táblában „DM zárva” látszik, ilyenkor a staff szóljon neki.`,
  },
];

export const docBySlug = (slug) => DOCS.find((d) => d.slug === slug) || null;
export const visibleDocs = (role) => DOCS.filter((d) => canSeeDoc(role, d));
export const groupedDocs = (role) => DOC_GROUPS.filter((g) => canSeeGroup(role, g.key)).map((g) => ({ ...g, docs: DOCS.filter((d) => d.group === g.key) }));

const fmt = (v) => (typeof v === 'number' ? fmtPoints(v) : String(v));
export function docVars(ps) {
  const r = ps?.ranks || {};
  const v = {
    promote: ps?.promoteNeeded, penalty: ps?.warnPenalty, dedupe: ps?.dedupeHours, start: ps?.startsAt,
    'ticket.msgs': ps?.ticket?.minMessages, 'ticket.mins': ps?.ticket?.minMinutes,
  };
  for (const rank of ['tester', 'regulator']) for (const k of ['goal', 'test', 'kiiras', 'kiirasHigh', 'ticket', 'partner']) v[`${rank}.${k}`] = r[rank]?.[k];
  return v;
}
export const fillDoc = (text, vars) => String(text ?? '').replace(/\{\{\s*([\w.]+)\s*\}\}/g, (all, k) => (vars?.[k] === undefined || vars?.[k] === null ? all : fmt(vars[k])));

export function parseInline(s) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push({ t: 'text', v: s.slice(last, m.index) });
    const tok = m[0];
    out.push(tok.startsWith('**') ? { t: 'b', v: tok.slice(2, -2) } : { t: 'code', v: tok.slice(1, -1) });
    last = m.index + tok.length;
  }
  if (last < s.length) out.push({ t: 'text', v: s.slice(last) });
  return out;
}
const splitRow = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
export function parseDoc(text) {
  const blocks = [];
  let cur = null;
  const flush = () => { if (cur) { blocks.push(cur); cur = null; } };
  const into = (t, key, v) => { if (cur?.t !== t) { flush(); cur = { t, [key]: [] }; } cur[key].push(v); };
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n].trimEnd();
    if (!line.trim()) { flush(); continue; }
    let m;
    if (line.trim() === '::legend') { flush(); blocks.push({ t: 'legend' }); }
    else if (line.trim().startsWith('|')) {
      if (cur?.t !== 'table') { flush(); cur = { t: 'table', head: null, rows: [] }; }
      const cells = splitRow(line);
      if (cells.every((c) => /^:?-{3,}:?$/.test(c))) { if (!cur.head && cur.rows.length === 1) cur.head = cur.rows.pop(); continue; }
      cur.rows.push(cells);
    }
    else if ((m = /^(#{2,3})\s+(.*)$/.exec(line))) { flush(); blocks.push({ t: m[1].length === 2 ? 'h2' : 'h3', v: m[2] }); }
    else if ((m = /^[-*]\s+(.*)$/.exec(line))) into('ul', 'items', m[1]);
    else if ((m = /^\d+[.)]\s+(.*)$/.exec(line))) into('ol', 'items', m[1]);
    else if ((m = /^>\s?(.*)$/.exec(line))) into('note', 'lines', m[1]);
    else into('p', 'lines', line.trim());
  }
  flush();
  return blocks;
}
