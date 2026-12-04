import { RULES_SECTIONS } from './rules';

// A Dokumentumok oldal tartalma.
export const LEGAL = {
  operator: 'NeonTiers',
  updated: '2026. november 19.',
};

const ASZF = [
  {
    title: '📌 Általános rendelkezések',
    body: `
- Ez az Általános Szerződési Feltételek (ÁSZF) a NeonTiers weboldalra, Discord szerverére és a hozzájuk tartozó szolgáltatásokra (tierlista, tesztelés, tournamentek, ticketek, jelentkezések) vonatkozik.
- **Szolgáltató:** ${LEGAL.operator}. A szolgáltatónak nincs e-mail címe, a kapcsolattartás a Discord szerveren, ticketen keresztül történik.
- A szolgáltatás ingyenes, nem kereskedelmi célú közösségi szolgáltatás. A használatával elfogadod az ÁSZF-et, a Tesztelési Szabályzatot és az Adatvédelmi tájékoztatót.
- A NeonTiers nem áll kapcsolatban a Mojang Studios-szal, a Microsoft-tal vagy a Discord Inc.-kel. A Minecraft a Mojang Studios védjegye.
`.trim(),
  },
  {
    title: '👤 A szolgáltatás igénybevétele',
    body: `
- A weboldal publikus részei (ranglisták, játékosprofilok, dokumentumok) regisztráció nélkül megtekinthetők.
- A tesztelés, a tournamenteken való részvétel és a ticketek használatához Discord fiók és a weboldalon keresztül összekötött Minecraft fiók szükséges.
- **16 év alatt** a személyes adatok kezeléséhez a törvényes képviselő hozzájárulása is kell.
- Csak a saját, eredeti fiókoddal vehetsz részt. A fiók átadása, megosztása vagy több fiók használata tilos, a részleteket a Tesztelési Szabályzat tartalmazza.
- Köteles vagy valós adatokat megadni (Minecraft név, jelentkezési űrlapok), és a Minecraft név változásáról a Discordon keresztül gondoskodni.
`.trim(),
  },
  {
    title: '🏆 Tierek, eredmények, tournamentek',
    body: `
- A tierbesorolás a NeonTiers saját, tájékoztató jellegű rendszere. Nem hivatalos Minecraft rangsor, és nem keletkeztet jogot semmilyen jutalomra vagy rangra.
- A tesztek és a tournamentek eredményét a staff rögzíti. A staff döntése vita esetén is a Szabályzat szerint születik; hibás rögzítés esetén kérheted a javítást a ticket rendszeren keresztül.
- A tier cooldownokat, a magas eredményekhez szükséges feltételeket és a tournament szabályokat a Tesztelési Szabályzat és a tournament kiírás határozza meg.
- A szolgáltató fenntartja a jogot a tierek, a pontok és a tournament eredmények módosítására, ha csalás, szabálysértés vagy hiba derül ki.
`.trim(),
  },
  {
    title: '🚫 Tiltott magatartás és szankciók',
    body: `
- Tilos a csalás (tiltott modok, eredménymanipuláció, fiókmegosztás), a zaklatás, a sértegetés, a spam, valamint a weboldal vagy a Discord bot működésének zavarása vagy megkerülése.
- A szabálysértés figyelmeztetést, cooldownt, tier eltávolítást, tournamentből való kizárást vagy kitiltást (tier list ban) vonhat maga után. A kitiltás indokát a staff rögzíti.
- Kitiltás ellen a Discordon nyitott ticketben fellebbezhetsz. A fellebbezést a vezetőség bírálja el.
`.trim(),
  },
  {
    title: '⚖️ Felelősség',
    body: `
- A szolgáltatást „ahogy van" nyújtjuk. Nem vállalunk garanciát a folyamatos, hibamentes elérhetőségre, és fenntartásokkal élünk a karbantartások miatti kimaradásokra.
- Nem felelünk a harmadik felek (Discord, Minecraft, tárhely- és adatbázis-szolgáltatók) kieséséből, változásaiból eredő károkért.
- A felhasználók által a Discordon vagy a ticketekben közzétett tartalomért a közzétevő felel.
- A felelősség a jogszabályok által megengedett legteljesebb mértékben korlátozott, kivéve szándékos vagy súlyos károkozás esetén, illetve ahol jogszabály kizárja a korlátozást.
`.trim(),
  },
  {
    title: '©️ Szellemi tulajdon',
    body: `
- A weboldal arculata, logója, a tierlista felépítése és a saját szövegei a NeonTiers tulajdonát képezik; előzetes engedély nélkül nem másolhatók, nem terjeszthetők.
- A játékosok Minecraft nevét, fejét és skinjét a tierlista működéséhez jelenítjük meg; ezekre a Mojang / Microsoft jogai vonatkoznak.
`.trim(),
  },
  {
    title: '🔁 Módosítás, jogvita',
    body: `
- Az ÁSZF-et egyoldalúan módosíthatjuk. A módosítás az oldalon való közzététellel lép hatályba; a lap tetején a legutóbbi frissítés dátuma látható. A módosítás utáni további használat az új feltételek elfogadását jelenti.
- A jogviszonyra a magyar jog az irányadó. Vita esetén először egyeztetéssel próbáljuk rendezni a kérdést (Discord ticketben); ennek sikertelensége esetén a magyar bíróságok illetékesek.
- Ha az ÁSZF valamely rendelkezése érvénytelen, a többi rendelkezés érvényben marad.
`.trim(),
  },
];

const PRIVACY = [
  {
    title: '📌 Ki kezeli az adataidat?',
    body: `
- **Adatkezelő:** ${LEGAL.operator}. Kapcsolat: Discord ticket (e-mail cím nincs).
- Ez a tájékoztató arról szól, hogy a NeonTiers weboldala, Discord szervere és botja milyen személyes adatokat kezel, milyen célból és milyen jogalappal, kinek adhatjuk át, meddig őrizzük meg, és milyen jogaid vannak.
- A tájékoztató a GDPR-on (az Európai Unió általános adatvédelmi rendelete) és a magyar Infotv.-n alapul.
- Az adatkezelés kizárólag a tierlista, a tesztelés, a tournamentek és a közösség működtetéséhez szükséges. Az adataidat nem értékesítjük, és profilalkotásra, marketingre sem használjuk.
`.trim(),
  },
  {
    title: '👤 Kikre vonatkozik',
    body: `
- **Látogatók:** a publikus weboldal böngészéséhez nem kell fiók, és a látogatókról nem gyűjtünk személyes adatot (lásd a Sütik szakaszt).
- **Játékosok és tesztelt személyek:** akik a Discord szerveren és a Minecraft szervereken részt vesznek a tesztelésben, tournamenten vagy ticketben.
- **Jelentkezők:** akik staff vagy partner jelentkezést adnak le.
- **Staff tagok:** a teszterek, regulátorok, moderátorok, adminok és managerek, akik az admin panelt használják.
- **Gyermekek:** a szolgáltatás használata gyermekek számára korlátozott.
`.trim(),
  },
  {
    title: '🗂️ Milyen adatokat kezelünk',
    body: `
| Adat | Mire használjuk | Honnan kapjuk |
|---|---|---|
| Discord azonosító, Minecraft név és UUID | a Discord és a Minecraft fiók összekötése, a tierlista és a profil megjelenítése | tőled (összekötéskor) vagy a Discord és a Mojang nyilvános adataiból |
| Tierek, tesztek és tournament eredmények, előzmények, cooldownok | a tierlista, a ranglisták és a profilok működése, a tesztek rendje | a tesztelés során a staff rögzíti |
| Tournament jelentkezés (Discord ID, Minecraft név) | a tournament lebonyolítása, sorsolás, meccs csatornák | tőled |
| Ticketek és ticket naplók (üzenetek, csatolmányok) | segítségkérés, vitás ügyek, fellebbezések, visszakereshetőség | tőled és a staff tagoktól |
| Kitiltások (indok, bizonyítékként csatolt képek) | a szabályzat érvényesítése, fellebbezés elbírálása | a staff rögzíti, a bizonyítékot a jelentő vagy a staff csatolja |
| Staff jelentkezések (Discord név, Minecraft név, életkor, válaszok), partner jelentkezések | a jelentkezések elbírálása | tőled |
| Staff fiókok (felhasználónév, jelszó-lenyomat, passkey, kétlépcsős azonosítás), figyelmeztetések | az admin panel működése, a staff munka követése és fegyelmi ügyek | a staff tagtól és a vezetőktől |
| Bejelentkezési és műveleti napló (IP cím, böngésző adatai, végrehajtott műveletek) | az admin panel védelme, a visszaélések kivizsgálása | a rendszer automatikusan rögzíti |
- A jelszavakat nem tároljuk olvasható formában, csak jelszó-lenyomatot (hash) mentünk.
- Különleges kategóriájú adatot (pl. egészségi állapot, vallás) nem kérünk. Ha mégis megadsz ilyet egy ticketben vagy jelentkezésben, az a te önkéntes döntésed, és kérésre töröljük.
`.trim(),
  },
  {
    title: '⚖️ Jogalap és cél',
    body: `
- **Jogos érdek** (GDPR 6. cikk (1) f): a tierlista üzemeltetése, a csalás és a visszaélések megelőzése, a szabályzat érvényesítése, a panel biztonsága. Ezeknél elvégeztük az érdekmérlegelést, és az adatkezelés a lehető legszűkebb körre korlátozódik.
- **Szerződés teljesítése** (6. cikk (1) b): a tournamenten való részvétel, a ticketek kezelése, a staff tagság.
- **Hozzájárulás** (6. cikk (1) a): a jelentkezési űrlapok kitöltése és az önkéntesen megadott adatok. A hozzájárulást bármikor visszavonhatod; ez nem érinti a visszavonás előtti adatkezelés jogszerűségét.
- **Jogi kötelezettség** (6. cikk (1) c): ha hatóság jogszabály alapján adatot kér, és a teljesítés kötelező.
- A weboldal nem használ marketing- vagy analitikai sütit, hirdetést vagy nyomkövetőt.
`.trim(),
  },
  {
    title: '🍪 Sütik',
    body: `
- A publikus oldal nem tesz ki sütit.
- A staff admin panel **munkamenet sütit** használ a belépéshez, valamint a panel téma- és nézetbeállítását tároló sütit. Ezek a működéshez szükségesek, ezért hozzájárulás nélkül is használhatók.
- A munkamenet süti a kijelentkezéskor vagy a lejáratakor törlődik.
`.trim(),
  },
  {
    title: '🔗 Adatfeldolgozók és külső szolgáltatások',
    body: `
- **Discord:** a bot és a szerver üzemeltetése, a ticketek és a bejelentések.
- **Supabase:** az adatbázis és a fájltárolás (pl. bizonyítékként csatolt képek, mentett játékosfejek).
- **Tárhelyszolgáltató (Vercel):** a weboldal kiszolgálása; a szolgáltató technikai naplókat (pl. IP cím) vezethet.
- **Minecraft fej- és skin szolgáltatók:** a játékosfej megjelenítéséhez a játékos UUID-ja kerül lekérésre.
- **AI előértékelés:** a staff jelentkezések szövege egy AI szolgáltatónak is átadható előértékelésre; a döntést minden esetben a staff hozza meg, automatizált döntéshozatal nincs.
- Az adatokat harmadik félnek más célból nem adjuk át és nem értékesítjük. Hatóságnak csak jogszabályi kötelezettség esetén adunk ki adatot.
`.trim(),
  },
  {
    title: '🌍 Adattovábbítás az EU-n kívülre',
    body: `
- A fenti szolgáltatók egy része (pl. Discord, Vercel, AI szolgáltató) az Európai Unión kívül, például az Egyesült Államokban is kezelhet adatot.
- Ilyenkor a továbbítás a szolgáltató által alkalmazott megfelelő garanciákra épül (pl. az Európai Bizottság általános szerződési feltételei vagy megfelelőségi határozata).
- Kérésre tájékoztatunk arról, hogy egy adott szolgáltatónál milyen védelmi mechanizmus van érvényben.
`.trim(),
  },
  {
    title: '⏳ Meddig őrizzük',
    body: `
Az adatokat csak addig őrizzük, amíg a célhoz szükséges. A lenti határidők után az adatot töröljük vagy visszafordíthatatlanul anonimizáljuk.

| Adat | Megőrzési idő | Mi történik utána |
|---|---|---|
| Discord ID, Minecraft név, UUID, profil | a tierlista fennállásáig, vagy a törlési kérésedig | törlés vagy anonimizálás a kérés beérkezésétől számított 30 napon belül |
| Tierek, tesztek és tournament eredmények, előzmények | a tierlista fennállásáig, vagy a törlési kérésedig | törlés vagy anonimizálás 30 napon belül |
| Cooldownok | a lejáratukig, de legfeljebb 365 napig | a lejárat után azonnal törlődnek a rendszerből |
| Tournament jelentkezés | a tournament lezárása után 6 hónapig | törlés |
| Ticketek és ticket naplók | az ügy lezárása után 12 hónapig | törlés |
| Kitiltás indoka és a bizonyítékként csatolt képek | a kitiltás időtartama, lejárt kitiltásnál a lejárat után 12 hónapig; végleges kitiltásnál a kitiltás fennállásáig | törlés, vagy a végleges kitiltás feloldásakor 12 hónap után törlés |
| Elfogadott staff vagy partner jelentkezés | a tagság vagy együttműködés idejére, megszűnése után 6 hónapig | törlés |
| Elutasított vagy visszavont jelentkezés | a döntéstől számított 90 napig | törlés |
| Staff fiók (felhasználónév, jelszó-lenyomat, passkey, 2. lépés) | a staff tagság idejére | a fiók törlése a tagság megszűnésekor, legfeljebb 30 napon belül |
| Staff figyelmeztetések és fegyelmi bejegyzések | a figyelmeztetés lejártáig, a bejegyzés pedig a tagság megszűnése után 12 hónapig | törlés |
| Bejelentkezési napló (IP cím, böngésző adatai) | 90 napig | törlés |
| Admin panel műveleti napló | 12 hónapig | törlés |
| Technikai szervernaplók (tárhelyszolgáltató) | a szolgáltató szabályai szerint, jellemzően legfeljebb 30 napig | a szolgáltató törli |
| Biztonsági mentések | legfeljebb 30 napig | automatikusan felülíródnak |
- Ha jogvita, hatósági eljárás vagy a visszaélés kivizsgálása folyamatban van, az érintett adatot a fenti határidőn túl is megőrizhetjük, az ügy lezárásáig.
- A törlési kérés nem érinti a másolatokat a mentési ciklus lejártáig; ezek a fenti határidőkön belül maguktól eltűnnek.
`.trim(),
  },
  {
    title: '🧑‍⚖️ A jogaid',
    body: `
- **Hozzáférés:** kérheted, hogy tájékoztassunk a rólad kezelt adatokról, és másolatot adjunk belőlük.
- **Helyesbítés:** kérheted a pontatlan adatok javítását.
- **Törlés:** kérheted az adataid törlését, ha nincs kötelező megőrzési ok vagy jogos érdek az őrzésükre.
- **Korlátozás és tiltakozás:** kérheted az adatkezelés korlátozását, illetve tiltakozhatsz a jogos érdeken alapuló kezelés ellen.
- **Adathordozhatóság:** kérheted az általad megadott adatok géppel olvasható átadását.
- **Hozzájárulás visszavonása:** a hozzájáruláson alapuló adatkezelésnél bármikor, indoklás nélkül.
- Kérelmedet Discord ticketben add le; a személyazonosságodat ellenőrizhetjük (pl. a Discord fiókod alapján), és legfeljebb 30 napon belül válaszolunk. Összetett kérés esetén ez a határidő indokolt esetben meghosszabbítható, erről tájékoztatunk.
- A kérelem teljesítése ingyenes.
- **Panasz:** a Nemzeti Adatvédelmi és Információszabadság Hatóságnál (NAIH, naih.hu) tehetsz panaszt, vagy bírósághoz fordulhatsz.
`.trim(),
  },
  {
    title: '🔒 Biztonság és módosítás',
    body: `
- Az adatokat védett adatbázisban tároljuk, az admin panel jelszóval és kötelező passkey-jel védett, a hozzáférés szerepkörökhöz kötött és naplózott.
- Az adatokhoz a staff tagok csak a feladatukhoz szükséges mértékben férnek hozzá, és titoktartásra kötelezettek.
- Adatvédelmi incidens (pl. jogosulatlan hozzáférés) esetén a jogszabály szerint értesítjük az érintetteket és a hatóságot.
- Az adatvédelmi tájékoztatót módosíthatjuk; a legutóbbi frissítés dátuma a lap tetején látható. A lényeges változásról a Discord szerveren is tájékoztatunk.
`.trim(),
  },
];

export const PUBLIC_DOCS = [
  {
    slug: 'tesztelesi-szabalyzat', icon: '📜', title: 'Tesztelési Szabályzat',
    summary: 'Ki tesztelhet, tiltott modok, büntetések, tesztszabályok, tierbesorolás és magas tesztek.',
    description: 'A NeonTiers tesztelési szabályzata: tiltott modok, büntetések, tesztszabályok, tierbesorolás és magas tesztek.',
    sections: RULES_SECTIONS,
  },
  {
    slug: 'aszf', icon: '📑', title: 'ÁSZF',
    summary: 'Általános Szerződési Feltételek: a szolgáltatás használata, felelősség, szankciók.',
    description: 'A NeonTiers Általános Szerződési Feltételei.',
    sections: ASZF, dated: true,
  },
  {
    slug: 'adatvedelem', icon: '🔐', title: 'Adatvédelmi tájékoztató',
    summary: 'Milyen adatokat kezelünk, miért, meddig, és milyen jogaid vannak.',
    description: 'A NeonTiers adatvédelmi tájékoztatója: kezelt adatok, jogalap, megőrzés, jogaid.',
    sections: PRIVACY, dated: true,
  },
];
export const publicDocBySlug = (slug) => PUBLIC_DOCS.find((d) => d.slug === slug) || null;
