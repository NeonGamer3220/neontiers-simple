# NeonTiers weboldal

Next.js (App Router) weboldal a NeonTiers Minecraft tierlistához: publikus ranglisták és játékos profilok, valamint egy védett admin panel a staffnak. Az adatokat Supabase-ben tárolja, ugyanabban az adatbázisban, mint a Discord bot (külön repó).

## Gyors indítás
1. **SQL:** Supabase → SQL Editor → futtasd le a `sql/full_setup.sql` teljes tartalmát (újrafuttatható, adatot nem töröl). A legvégén írd át az első admin fiók nevét / jelszavát (a jelszó legalább 16 karakter).
2. **Környezeti változók:** másold az `.env.example` fájlt `.env.local` néven, és töltsd ki (lásd lent).
3. **Futtatás:** `npm install`, majd `npm run dev` (fejlesztés) vagy `npm run build` + `npm start` (éles).

## Környezeti változók
Mind szerver oldali, nem kell `NEXT_PUBLIC_` előtag (Vercelen sem).

| Változó | Kell hozzá | Leírás |
|---|---|---|
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | publikus oldal | a publikus ranglista olvasása |
| `SUPABASE_SERVICE_KEY` | admin | service_role kulcs, titok, csak szerveren használd |
| `ADMIN_SESSION_SECRET` | admin | legalább 16 karakteres véletlen szöveg a belépési süti aláírásához |
| `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGIN` | passkey | a domain és a teljes origin (pl. `neontiers.hu`, `https://neontiers.hu`) |
| `SITE_URL` | ajánlott | a weboldal teljes címe (pl. `https://neontiers.hu`), a Discord linkelőnézet (embed) képéhez kell; a kép a `public/og.png` |
| `DISCORD_URL` | opcionális | a Discord meghívó linkje |
| `DISCORD_BOT_TOKEN`, `DISCORD_GUILD_ID` | tesztelők, magas eredmény | a bot tokenje és a szerver ID-ja |
| `HIGH_RESULTS_CHANNEL_ID` | opcionális | felülírás: alapból a bot `/setup`-ja által létrehozott **magas-eredmények** csatornát használja |
| `WARNS_CHANNEL_ID` | opcionális | felülírás: alapból a bot `/setup`-ja által létrehozott **figyelmeztetések** csatornát használja (a `bot_settings` táblából) |
| `AI_API_KEY` / `ANTHROPIC_API_KEY` / `GEMINI_API_KEY`, `AI_BASE_URL`, `AI_REVIEW_MODEL` | opcionális | a jelentkezések AI előértékeléséhez |

## Oldalak
- **Publikus:** főoldal (összesített ranglista), `/jatekmodok/[mode]`, `/jatekosok/[name]`, `/dokumentumok` (Tesztelési Szabályzat, ÁSZF, Adatvédelmi tájékoztató; a régi `/szabalyzat` átirányít).
- **Admin (`/admin`):** belépés jelszóval + kötelező passkey.
  - *Mindenki:* Irányítópult, Fiókom (biztonság / passkey), Ticketek, Keresés és tierek.
  - *Manager és admin:* Tesztelők (tester rangok + figyelmeztetés), Cooldownok, Jelentkezések, Staff fiókok, Logok. Az irányítópulton az Elbírálás ranglistát is ők látják.
  - *Csak manager:* **Gyanús aktivitás** (Staff csoport), lásd lent.

## Panel (bal oldali menü)
- **Beállítások** (mindenki, a teszter is): téma (sötét az alap, vagy világos) és nézet (normál / kompakt). Sütiben tárolódik, csak az adott böngészőn érvényes.
- **Fiókom:** passkey kezelés és a saját adatok (név, szerepkör, Discord ID, Minecraft fiók).
- **Kezelőfelület** (manager és admin):
  - **Belépések szerepkörönként:** a regulátor és a teszter belépése külön ki/be kapcsolható. Manager és admin mindig beléphet.
  - **Karbantartás:** azonnal vagy ütemezve (kezdés időpont + hossz 0,25–168 óra, opcionális megjegyzés). Ütemezésnél mindenki előzetes sárga figyelmeztetést kap a panelban, aktív karbantartás alatt a regulátor és a teszter nem tud belépni (sárga doboz a lejárat idejével). Lejáratkor magától véget ér.
  - **Kijelentkeztetés:** egy fiók, vagy minden regulátor és teszter azonnali kijelentkeztetése (a munkamenet-sütik kiadási ideje alapján).
  - **Pontrendszer beállításai:** heti célok, pontértékek, promote szükséglet, figyelmeztetés levonása, duplikáció-védelem, ticket feltételek, pontgyűjtés kezdete; "Alapértékek" gombbal visszaállítható. Az értékek a `site_settings` táblában (`points` sor) vannak, az alapértékek a `lib/points.js`-ben.
  - **Kézi promote pont:** jóváírás / levonás indokkal (`promote_log`, az `sql/tester_role.sql` hozza létre).
  - **Panel napló:** minden fenti módosítás naplózódik (`panel_log`), a Kezelőfelület alján és a Logok oldal Panel kategóriájában látszik.
  - **Egyszer futtasd le az `sql/site_settings.sql` fájlt** (vagy az `sql/full_setup.sql`-t), az újrafuttatható.

## Gyanús aktivitás (csak manager)
A Staff csoportban, a `/admin/gyanus` oldalon. A Discord botnak már nincs gyanús-aktivitás csatornája: minden találat itt jelenik meg, a belépési riasztások is (`security_alerts`).
- **Gyors teszt:** egy teszt 5 percnél hamarabb zárul le eredménnyel (2 perc alatt: súlyos). Az időt a ticket átvételétől számolja.
- **Gyors tier változtatás:** egy staff tag 8+ tiert ír ki 10 percen belül, vagy ugyanaz a játékos + játékmód 3× változik 24 órán belül.
- **Ban / ban kerülés:** aktív kitiltás alatt álló játékosnak új eredménye vagy lezárt tesztje van, 4+ kitiltás 30 percen belül, 1 órán belül feloldott ban, többször kitiltott játékos.
- **Staff visszaélés:** saját tier módosítása, ugyanazt a játékost 3+ alkalommal teszteli ugyanaz a staff, tömeges kitiltás módosítás vagy törlés.
- **Belépés és fiókok:** jelszó-találgatás, több fiók egy IP-ről, egy fiók több IP-ről, sikertelen belépés.
- A találatokat a rendszer a meglévő táblákból számolja ki, a küszöbök a `lib/suspicious.js` `TH` objektumában állíthatók. A manager „Rendben, átnéztem” vagy „Megjelölöm” jelölést adhat (megjegyzéssel), ez a `suspicious_reviews` táblába kerül, és bekerül a Panel naplóba. **Egyszer futtasd le az `sql/suspicious.sql` fájlt** (a `security_alerts` táblát és a `detail` oszlopot is létrehozza).

## Ticketek
A lezárt ticketek naplójában a bot üzenetei (eredmény, kártyák) Discord-szerű megjelenéssel látszanak: címsorok, félkövér, tier címkék, említések, listák. A régi naplók is szépen jelennek meg; az új naplók a sortöréseket is megőrzik (a bot `core/ticketing.py` változása).

## Ranglisták
Az irányítópulton egy Teszter, egy Regulátor és egy Admin (elbírálás) ranglista van. A Teszter és a Regulátor ranglista az aktuális hét pontjait, a promote pontokat és a heti tevékenységet mutatja, a managerek és adminok az Aktív/Inaktív állapotot is látják.

## Szerepkörök
`regulator` < `manager` < `admin`. A szerepkört minden kérésnél az adatbázisból olvassuk.
- **Moderációs előzmény és ban részletek (csak admin és afeletti rang):** a Bannok oldalon a keresővel (Minecraft név vagy Discord ID) megnyitható a játékos moderációs előzménye (`/admin/bannok/jatekos/<név vagy ID>`): játékos adatai és ismert nevei, korábbi bannok és kérelmek, strike-ok, ban fellebbezések (ticketek), az **Események** idővonal (kérelem, jóváhagyás, módosítás, feloldás, lejárat: ki mikor csinálta) és az **Automatikus ellenőrzés** (másodfiók-gyanú a Discord, összekötés, ticketek és nevek alapján, Discord adatok, idővonal, tierek, ticketek). Priusz nincs. Egy ban oldala: `/admin/bannok/<ban id>` (a ban adatai, bizonyíték, a ban eseményei, az ellenőrzés, Módosítás és Discord üzenet újraküldése gomb; ez ugyanazt az API-t használja, mint a Keresés és tierek oldal, tehát nem manager csak kérelmet küld). A jogosultságot az oldalak szerveroldalon ellenőrzik, alacsonyabb rangnak az adatok el sem jutnak. A logika a `lib/banProfile.js`-ben van.
- **Várólisták:** a nyitott várólisták játékmódonként egy-egy kártyán, belépési sorrendben (az első a „Következő”). Soronként ott a játékos jelenlegi tierje abban a játékmódban (vagy „új”), a várakozási idő (30 perc után narancs, 2 óra után piros) és egy gomb a név másolásához. Felül összesítő (nyitott listák, várakozók, leghosszabb várakozás), játékoskereső az összes listán (név vagy Discord ID) és rendezés (játékmód szerint / legtöbb várakozó elöl). 15 másodpercenként magától frissül.
- **AI előértékelés a bot kérésére:** a Discord bot egy staff jelentkezés beküldése után a `POST /api/bot/ai-review` végpontot hívja (`Authorization: Bearer <token>`), így az AI értékelés és a % rögtön elkészül, és a Discord kártyán is megjelenik. A végpont csak akkor létezik, ha a weben be van állítva a `BOT_API_TOKEN` (legalább 24 karakter, ugyanaz, mint a bot `WEB_API_TOKEN`-je); egy jelentkezésre csak egyszer fut le (ismételt hívás a mentett értékelést adja), és ugyanúgy az `AI_*` / `ANTHROPIC_API_KEY` beállítást használja, mint a panel.
- **Játékos profil és pop-up (nyilvános):** a teljes profil (`/jatekosok/<név>`) a címmel és a ranglista helyezéssel, négy összesítővel (helyezés, pontok, tesztelt módok, legjobb tier), játékmódonként kártyával (tier, pont, **helyezés az adott módban**, top %), radarral, a pontok eloszlásával és a ranglistán szomszédos játékosokkal. A pop-up ugyanezt tömören mutatja (helyezés, pont, cím-haladás, legjobb eredmény, a tierek), Esc-cel és a háttérre kattintva zárható, a fókusz benne marad, mobilon alulról csúszó panel. Mindkettő csak nyilvános adatot használ (Discord adat nincs benne). A számítások a `lib/profile.js`-ben vannak (tesztelve: `tests/profile.test.mjs`), a pop-up az `/api/player/<név>` válaszát használja. A profil CSS-osztályai `ply`, a pop-upé `pq` előtagúak (a `pf` a partner űrlapé).
- A regulátor nem szerkesztheti a saját tierjeit, és nem bannolhatja magát.
- Kitiltást feloldani, játékost törölni, staff fiókot kezelni és a logokat nézni csak manager vagy admin tud.

## Magas eredmény (HT3+)
A kiírás fight sorokkal történik. A fightok FT-ja a szabályzat „Játékmód-követelmények” táblája szerint játékmódonként és tierenként változik (pl. Axe: FT20). Magas eredménynél (HT3+) minden fight, az alsó tieré is, az „LT3 felett” FT-t kapja. A tábla a `lib/highresult.js` `MODE_FT` objektumában van, a szabályzat (`lib/rules.js`) módosításakor ezt is frissítsd.

## Figyelmeztetések és cooldown
- **Staff fiók** figyelmeztetése: Staff fiókok oldal (`admin_warnings`). **Tesztelő** figyelmeztetése: Tesztelők oldal, a sor „Figyelmeztetés” gombja (`tester_warnings`, egyszer futtasd le az `sql/full_setup.sql` vagy `sql/tester_warnings.sql` fájlt). Mindkettő szóbeli vagy X/5 figyelmeztetés, a `WARNS_CHANNEL_ID` csatornába megy.
- **Cooldown:** Cooldownok oldal (manager/admin). Játékos kikeresése után játékmódonként vagy mindenre beállítható napokban (max. 365), illetve resetelhető (a `cooldowns` sor törlődik). A lista az összes aktív cooldownt mutatja.

## Discord rang a belépéshez
Az admin panelbe csak az léphet be, akinek megvan a szerepköréhez tartozó Discord rang: **teszter** fiókhoz a teszter rang, **regulátor** fiókhoz a regulátor rang, **admin** fiókhoz az admin rang. A **manager** fiókot nem ellenőrizzük, neki nem kell Discord rang. Ha nincs meg, ugyanúgy a sárga értesítő jelenik meg, mint karbantartásnál (belépéskor hibaüzenetként, belépett felhasználónál teljes képernyős zárként), és kiírja, hogy a rang hiánya miatt nem tud belépni.
- **Beállítás:** a rang ID-kat a bot `/setup` parancsa menti (`bot_settings`), a weboldal onnan olvassa, külön env nem kell. Felülírható Vercel környezeti változóval: `DISCORD_LOGIN_ROLE_ADMIN`, `DISCORD_LOGIN_ROLE_REGULATOR`, `DISCORD_LOGIN_ROLE_TESTER` = a rang ID-ja (több ID vesszővel, bármelyik elég). Kell hozzá a `DISCORD_BOT_TOKEN` és a `DISCORD_GUILD_ID`, a bot legyen a szerveren. Ahol nincs rang ID megadva, ott nincs ellenőrzés; a Kezelőfelület „Discord rang a belépéshez” kártyája mutatja, hol fut éppen.
- **A fiókhoz Discord ID kell** (Staff fiókok oldal), különben nem ellenőrizhető a rang, és a belépés tiltott.
- **Működés:** a rangot a szerver 60 másodpercig tárolja, így egy elvett rang legfeljebb ennyi késéssel érvényesül; egy most megkapott rang 5 másodperc múlva már számít („Újrapróbálom”). Ha a Discord épp nem elérhető, az elmúlt 30 percben igazoltan rangos felhasználó bent maradhat, mindenki más a „nem sikerült ellenőrizni” üzenetet kapja.
- **Vészkapcsoló:** ha egy elírt ID kizárná az adminokat, állítsd a `DISCORD_LOGIN_CHECK=off` változót, és deployolj újra.

## Logok
Az admin panel Logok oldala a meglévő táblákból (`result_history`, `result_announcements`, `bans`, `tickets`, `admin_warnings`, `applications`, `staff_inactivity`) állítja össze a bejegyzéseket. A **Kitiltások** kategóriában a kitiltás módosítások is látszanak (régi → új indok / lejárat / képek), a **Staff fiókok** kategória a fiókok létrehozását, módosítását (szerepkör, Discord ID, név), jelszócseréjét, passkey műveleteit és törlését mutatja. Ezek az `audit_log` táblába kerülnek, és nem törölhetők.

**Törlés és visszaállítás:** a manager által törölt log előbb a `log_trash` táblába kerül, a **Törölt** fülön látszik, és onnan visszaállítható (a statisztika is visszakapja). A visszaállítás csak manager számára érhető el, mint a törlés. Egyesével a kártya **Visszaállítás** gombjával, vagy **dátumtól dátumig** (a log keletkezése vagy a törlés ideje szerint, kategóriára szűkíthető). Ha a sor azóta megváltozott (pl. egy ticketet közben más vett át), a rendszer nem írja felül, hanem a kukában hagyja. Egyszer futtasd le az `sql/update_logs_restore.sql` fájlt (vagy az `sql/full_setup.sql`-t); addig a törlés le van tiltva, hogy ne vesszen el adat.

## Kitiltások
- **Kitiltás:** a `bans` táblába kerül. Az űrlap a Keresés és tierek oldalon, a megnyitott játékosnál érhető el (Discord ID-val vagy névvel is rá lehet keresni): **lejárat** dátum+idővel (üresen hagyva végleges), **indok** (legalább 8 karakter) és legfeljebb **5 kép** (PNG, JPG, GIF, WebP; 20 MB/kép, összesen 60 MB; behúzással, tallózással vagy beillesztéssel). A képek közvetlenül a Supabase Storage `ban-evidence` tárolójába mennek (aláírt feltöltési címmel, így a hosting kérésméret-korlátja nem számít), a bot pedig kiteszi őket a bannok csatornába. **Egyszer futtasd le az `sql/full_setup.sql` fájlt**: létrehozza a tárolót és az `images` oszlopot. A tároló nyilvános olvasású, de a fájlnevek kitalálhatatlan azonosítók. Az admin panel mutatja a "Kitiltva" állapotot és a csatolt képeket; hogy a bot/szerver is érvényesítse, a `bans` táblát le kell kérdeznie: `select * from bans where active and (expires_at is null or expires_at > now())`.

## Képek és gyorsítótár
- **Játékmód ikonok:** egyetlen sprite (`public/icons/sprite.png`), a `components/GmIcon.jsx` rajzolja ki. Új játékmód ikonjához a sprite-ot kell bővíteni, és a `GmIcon.jsx` `ORDER` listáját igazítani. A Tier 1-3 ikonok beágyazva vannak (`components/tierIcons.js`).
- **Logó:** a `public/logo.png` 256 px széles, tömörített változat (kb. 25 KB). Ha újat teszel be, ne legyen nagyobb pár száz KB-nál.
- **Játékos fejek (`/api/head`):** a sikeresen lekért (nem Steve) fejeket a Supabase Storage `heads` tárolója is megőrzi, így a külső szolgáltatók korlátozása esetén sem jelenik meg Steve fej. A tárolót az `sql/full_setup.sql` hozza létre (egyszer futtasd le); a `SUPABASE_SERVICE_KEY` kell hozzá. A végpont szolgáltatónként külön korlátozza a párhuzamos kéréseket, és ha egy szolgáltató egymás után háromszor hibázik (időtúllépés, 5xx, 429), 60 másodpercre kihagyja, így egy halott szolgáltató nem lassítja az oldalt. A mentett fejet azonnal adja (egy hétnél régebbit a válasz után frissíti), az azonos fejre érkező párhuzamos kérések egy keresést osztanak meg, és a Steve / Alex alapképeket is felismeri.
- **Tier 6:** a LT6/HT6 már nem adható ki (bot, admin) és nem jelenik meg az oldalon. A régi Tier 6 eredmények az adatbázisban megmaradnak, csak el vannak rejtve. A `tier_points` tábla LT6/HT6 sorát nem töröltem.
- **Fejek betöltése:** a `components/Head.jsx` kétszer újrapróbálkozik, ha a `/api/head` épp nem tud valódi fejet adni (503), és csak utána fogadja el a Steve tartalékot.

- **Saját fej-renderelés:** a `/api/head` először a Mojangtól kéri le a skint (sessionserver, a kép a textures.minecraft.net CDN-ről jön), és `sharp`-pal maga vágja ki a fejet (alsó + kalap réteg) vagy a szemből látott testet (klasszikus, slim és régi 64x32-es skinnel is). Ez csak uuid-val működik; ha a Mojang korlátoz vagy nincs saját skin, a külső szolgáltatók (mc-heads, minotar, ...) a tartalék. A kész képet a `heads` tároló őrzi. A `sharp` a `package.json`-ban van, a deploy `npm install`-t futtat.
- **Címek:** `lib/tiers.js` → `TITLES` / `titleOf(pont)`: Combat Grandmaster 400+, Combat Master 250+, Combat Ace 100+, Combat Specialist 50+, Combat Cadet 20+, Combat Novice 10+, Rookie 10 alatt. A ranglistán, a dobogón és a profiloldalon jelenik meg. A határokat a botban a `constants.py` `TITLES` listája tükrözi, a kettőt együtt módosítsd.



## Biztonság, gyorsítótár, üzemeltetés
- **Gyanús aktivitás** (`lib/security.js`, `sql/security.sql`): minden belépési kísérlet (jelszó és passkey) bekerül a `security_login_events` táblába IP-címmel. Riasztás megy a Discord `🕵️gyanús-aktivitás` csatornába (csak a szerver tulajdonosa látja; az admin panelen nincs róla oldal), ha: valaki sikertelenül próbál belépni egy valódi fiókba, 5+ sikertelen próba 10 percen belül (jelszó-találgatás), ugyanarról az IP-ről 2+ fiókba sikerül belépni 24 órán belül (alt fiók / több fiókon tesztelés), vagy egy fiókba 3+ különböző IP-ről lépnek be 24 órán belül. Ugyanaz a riasztás 15 perc – 6 óra között nem ismétlődik. **Egyszer futtasd le a `sql/security.sql` fájlt.** A 30 napnál régebbi események törlődnek.
- **Belépés zárolás**: fiók+IP páronként 5, IP-nként 10 sikertelen próba után 15 percre zár (adatbázisból számolva, minden szerver példányra érvényes).
- **Rangok** (`lib/permissions.js`): az admin teszter / moderátor / regulátor rangot adhat, admint és managert csak a manager. A saját rangodat senki nem módosíthatja.
- **Discord rang szinkron** (`lib/discordSync.js`): a Staff fiókoknál adott / elvett / törölt Regulátor, Moderátor és Admin rang a Discordon is megváltozik (a `/setup` által mentett rangokkal). A teszter játékmódonként külön rang, a Tesztelők oldalon kezelhető; a manager nem Discord rang. Ha a szinkron nem sikerül, a fiók mentése ettől még megtörténik, és a hiba kiírásra kerül.
- **Gyorsítótár** (`lib/cache.js`): a Staff fiókok listája (15 mp) és a Logok (20 mp) rövid ideig tárolva; egyidejű kérések egy lekérdezésre vonódnak össze, módosítás után azonnal törlődik. A nyilvános oldalak eddig is 60 mp-ig gyorsítótárazottak.
- **Health check**: `GET /api/health` (monitorozáshoz, pl. UptimeRobot). Nem ad ki érzékeny adatot.
- **Tesztek**: `npm test` (Node 22+). A GitHub Actions minden pushnál lefuttatja.

- **Nyilvános tournament ág** (`/tournament`, `/tournament/<id>`): a tournament bot adataiból, csak olvasható. **Egyszer futtasd le a `sql/public_tournaments.sql` fájlt** (nyilvános nézeteket hoz létre: csak név, játékmód, állás, Minecraft név; Discord azonosítók nem látszanak). A jelentkezés megnyitása előtti ('created') és a megszakított tournamentek rejtettek. 20-30 másodpercig gyorsítótárazva.

## Rendszer oldal és eszközkezelés

**Eszközök** (`/admin/eszkozok`, minden staffnak): a saját jóváhagyott böngészők listája (utoljára használva, „Ez az eszköz” jelzés), eltávolítás egyenként vagy mind. Eltávolítás után az eszközről a következő belépéskor újra Discord jóváhagyás kell; kérhető a kijelentkeztetés is (a munkamenetek fiókhoz kötöttek, ezért ez az összes bejelentkezett eszközt kilépteti). A manager az összes fiók eszközét látja és törölheti. Minden esemény (új eszközről belépési kérés, Discord jóváhagyás / elutasítás / lejárat, eszköz felvétele, eltávolítása) a **Logok → Eszközök** kategóriában látszik. Az IP-cím a naplóba szándékosan nem kerül.

**Rendszer** (`/admin/rendszer`, csak manager): szolgáltatások állapota (weboldal, adatbázis, Discord bot, Discord kapcsolat), memória / CPU terhelés (a CPU csak tájékoztató, nem riaszt), az aktív riasztások és az üzemzavar-napló (kezdet, helyreállás, időtartam, 30 napos rendelkezésre állás). A súlyos riasztások üzemzavarként kerülnek a naplóba, és maguktól lezáródnak. A bot a nyitást és a helyreállást a manager-only `🚨rendszer-riasztások` csatornába is kiírja.

Beállítás:
1. Futtasd le az `sql/system.sql` fájlt a Supabase SQL Editorban (a botnál ugyanez a `sql/migrations/023_system.sql`). Újrafuttatható.
2. A botnak legyen `SITE_URL` változója, így a bot kívülről is ellenőrzi a weboldalt (`/api/health`).
3. A kiesés és a helyreállás rögzítéséhez érdemes külső figyelőt (UptimeRobot) az `/api/health` címre állítani: ez a hívás percenként egyeztetni is az üzemzavar-naplót, akkor is, ha senki nincs az admin panelen.

| Figyelő | Mikor riaszt |
| --- | --- |
| Szerverhibák | 10 percen belül ≥ 10 (figyelmeztetés), ≥ 30 (súlyos). A kezeletlen kérés-hibákat és a `console.error` hívásokat számolja. |
| Lehetséges támadás | 10 percen belül ≥ 20 sikertelen belépés, ≥ 6 különböző IP, vagy egy IP-ről ≥ 8 (súlyos: ≥ 60, illetve ≥ 16 egy IP-ről). Az IP-k csak a Discord gyanús-aktivitás csatornában látszanak. |
| Bot hibák | 10 percen belül ≥ 5 (figyelmeztetés), ≥ 15 (súlyos). Az átmeneti hálózati hibákat nem számolja. |
| Lejáró tanúsítvány | 14 napon belül figyelmeztetés, 7 napon belül súlyos, lejárt: súlyos. A `SITE_URL` címét kérdezi le óránként (helyi környezetben kihagyja). |
| Szinkron | A Discord rang szinkron, a parancs szinkron és a staff névsor szinkron utolsó futása; sikertelen vagy elmaradó futásnál riaszt. |

Opcionális változók: `SITE_URL` (a tanúsítvány ellenőrzéséhez).

Ismert korlátok: serverless környezetben (Vercel) a CPU / memória adat a Rendszer oldalt éppen kiszolgáló példányé; a szerverhiba-számláló a kezeletlen hibákat és a `console.error` hívásokat látja, a csendben visszaadott 500-as válaszokat nem, ha nem naplózzák.

## Tournament: csatorna kezelés és tier javaslat
- **Csatorna kezelés** (minden elindított tournamentnél): újragenerálás (összes / specifikus meccs) és törlés (összes / lezártak / specifikus meccs). A műveletet a bot hajtja végre a `tt_commands` táblán át, a bot `README.md`-je leírja a részleteket.
- **Tier javaslat** (befejezett tournamentnél, manager/admin): a megnyert meccsek számából javasol tiert (0 → LT5, 1 → HT5, 2 → LT4, 3 → HT4, 4+ → LT3; walkover, DQ és bye nem számít; a meglévő tiert nem csökkenti, HT3+ csak a magas eredmény űrlappal adható ki). **Semmi nem íródik automatikusan**: a manager a panelban soronként átnézi és módosíthatja a javaslatot, bejelöli az „Áttekintettem” négyzetet, és csak a **Rögzítés** gomb írja be a tiereket (ugyanúgy, mint a Keresés és tierek űrlap: eredmény, előzmény, bejelentés, cooldown). Ha egy játékos tiere közben megváltozott, azt a sort kihagyja. A szabály a `lib/tierPredict.js` `TIER_BY_WINS` tömbjében állítható, tesztje a `tests/tierPredict.test.mjs`.
