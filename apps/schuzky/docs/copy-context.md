# Kontext pro copywriting

Tenhle text je jediná věc, kterou copywriter o aplikaci ví, aniž by se ho někdo ptal. Je **jen ke
čtení** — je to popis toho, co aplikace dělá (běží od 15. 12. 2026), a přepsat ho znamená
přepsat aplikaci, ne text.

Vede se v repozitáři jako `docs/copy-context.md` a copywriter ho dostává **celý v otevíracím tahu
každého vlákna**: jeho nástroje `ask_*` neotevírají soubory. Když si všimneš, že něco tady nesedí
s tím, co ti přišlo v otázce, **je to nález**: řekni to, neopravuj to.

## Co je to za aplikaci

Schůzky jsou aplikace spolku Vedneměsíčník na `schuzky.vednemesicnik.cz`, kde se domlouvá termín
schůzky spolku bez vláken e-mailů. Organizátor navrhne několik termínů a pozve lidi, ti u každého
termínu hlasují a organizátor pak jeden termín vybere a potvrdí. Potvrzená schůzka je událost
v Kalendáři Google. Od té chvíle je zdrojem termínu kalendář; název, popis a místo mění organizátor
dál v Schůzkách a aplikace je přepíše i v události.

- **Uživatel domény** má účet `@vednemesicnik.cz` (členové spolku a šéfredaktoři) a přihlašuje
  se přes Google. Vidí jen schůzky, které organizuje nebo na které ho někdo pozval. U termínů vidí
  odhad ze svého kalendáře.
- **Organizátor** je uživatel domény, který schůzku založil. Zakládat smějí jen členové skupin,
  které správci určí v Nastavení (dnes Výbor spolku, Šéfredakce a Redakční rada). Organizátor je
  také pozvaný a hlasuje jako ostatní.
- **Host** je pozvaný bez účtu na doméně. Nepřihlašuje se: hlasuje přes **osobní odkaz**
  z e-mailu, který otevře jen tu jednu schůzku. Aplikace ho jemně pobízí, ať si o účet požádá
  v aplikaci Žádosti, jiné aplikaci spolku; bez účtu ale může dělat všechno, co potřebuje.
- **Správce** je jmenovaný účet, který spravuje Nastavení: kdo smí zakládat, které skupiny jde
  pozvat, účet aplikace, kalendář spolku, úlohy na pozadí. Zakládat schůzky smí jen přes skupinu,
  jako všichni.
  Každou změnu správců, obou seznamů skupin, kalendáře spolku i připojení účtu aplikace Schůzky zapíšou
  se jménem a časem; vidí ji jen správce a smazat ji nejde. Změny schůzek se takhle nezapisují.

Technické účty na doméně (`schuzky.app@`, `schuzky@`, `oznameni@`, `*.app@`) se v nabídce lidí
k pozvání neobjevují.

**Co aplikace neví a neslibuje:**

- **Odhad z kalendáře není hlas.** _volno_ a _obsazeno_ čte aplikace z kalendáře pozvaného
  s účtem; _nevíme_ znamená, že kalendář nesdílí, že kalendář teď neodpověděl nebo že jde o hosta.
  Nikdy se nepočítá jako hlas. V přehledu končí, jakmile člověk hlas odešle; ve svém formuláři
  vidí údaj z vlastního kalendáře dál.
  Host odhad nikdy nevidí: u uživatele domény, který neodeslal hlas, vidí _bez hlasu_.
- **Účast aplikace nesleduje.** Po potvrzení posílá pozvánky Google a pozvaný odpovídá v kalendáři
  (Ano, Ne, Možná). Aplikace neví, kdo přijde.
- **Pozvánky z kalendáře posílá Google, ne aplikace.** Aplikace posílá jen svoje e-maily
  (pozvánka k hlasování, připomínka, odkaz znovu, zrušení, změna termínů, potvrzení hlasu
  z otevřeného odkazu, hostům i zprávy o potvrzené schůzce: potvrzený termín, změna termínu nebo
  místa, termín přestal platit; organizátorovi připomínka výběru termínu a upozornění před automatickým
  zrušením).
- **Google neposílá e-mail každému.** Komu pozvánka přijde e-mailem, tomu přijde ze
  `schuzky@vednemesicnik.cz`, dokud je v Nastavení vybraný kalendář tohoto účtu; u jiného kalendáře
  chodí z jiné adresy. Kdo na e-mail od Googlu odepíše, píše do schránky, kterou nikdo nečte. Kdo
  používá Kalendář Google, tomu se ale událost může přidat rovnou do kalendáře bez e-mailu a o změně
  nebo zrušení dostane e-mail, jen když to má v kalendáři zapnuté. Aplikace to neovlivní ani
  nezjistí, a hostům proto po potvrzení píše i sama. Text tedy neslibuje e-mail; _Google pošle pozvánku do
  kalendáře_ pravda je.
- **O nepotvrzeném e-mailu neví, jestli odešel.** Když odeslání nikdo nepotvrdí, mohl e-mail
  odejít i neodejít: _nepodařilo se potvrdit odeslání_, ne _nepodařilo se odeslat_.
- **Účet nezakládá.** O účet se žádá v aplikaci Žádosti; Schůzky jen ukážou, že žádost čeká, a od kdy.
- **Nový účet neotevře schůzku, na kterou byl člověk pozvaný jako host.** Ta zůstává na osobním
  odkazu; v přehledu uvidí jen schůzky, na které ho někdo pozve adresou účtu.
- **Skupina se rozbalí při pozvání.** Kdo do skupiny přibude později, pozvánku nedostane.
- **Zrušení je konečné a důvod aplikace nezná.** Zrušenou schůzku vidí pozvaní ještě 12 měsíců,
  host přes osobní odkaz 14 dní. Výjimka je schůzka, kterou aplikace zrušila sama, protože do 14 dnů po posledním termínu nikdo žádný nepotvrdil: archiv ten důvod řekne a osobní odkaz už ji neotevře. Otevřený odkaz dál ukazuje, že je schůzka zrušená.
- **Jméno hosta se nemaže vždy se schůzkou.** Schůzka a hlasy se mažou 12 měsíců po konci nebo
  zrušení, jméno hosta až s poslední schůzkou, na které je. Událost proběhlé schůzky zůstane
  v kalendáři spolku jako záznam spolku: těsně před smazáním schůzky z ní aplikace odebere hosty
  a popis, bez zprávy komukoli. Pozvaní s účtem na doméně, název, čas, místo a Meet v ní zůstanou.
  Dokud se hosty odebrat nepodaří, zůstane i schůzka. Zrušená schůzka událost už nemá.
- **Co je odebrané, je pryč.** Odebraný termín zmizí i s hlasy; aplikace si ho nepamatuje.

## Termíny: co se nesmí přejmenovat

| Termín                                       | Význam                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **schůzka**                                  | Co organizátor založí a o čem se hlasuje. Ne „událost“: to je až v Kalendáři Google po potvrzení.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| **termín**                                   | Jeden navržený den a čas. Všechny termíny schůzky mají stejnou délku.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **hlas**                                     | Odpověď jednoho pozvaného u všech termínů najednou; posílá se celý. Jeden na člověka, tedy _váš hlas_, ne _vaše hlasy_. Volba u jednoho termínu se říká slovesem (_hlasovali jste Můžu_), ne „odpověď“.                                                                                                                                                                                                                                                                                                                                                                                                          |
| **Můžu**, **Když to bude nutné**, **Nemůžu** | Tři možnosti hlasu, přesně takto. „Nejvíc hlasů“ počítá jen _Můžu_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| **pozvaný**                                  | Kdokoli pozvaný na schůzku, s účtem i bez.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **organizátor**                              | Kdo schůzku založil. Aplikace nezná rod: ne „organizátorka“.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **host**                                     | Pozvaný bez účtu na doméně.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **osobní odkaz**                             | Odkaz z e-mailu, kterým host otevře jednu schůzku. Ne „přihlašovací odkaz“: host se nepřihlašuje. Nový odkaz ruší předchozí; jen odkaz z připomínky, ze změny termínů, z e-mailu o potvrzené schůzce, ze zrušení a z potvrzení hlasu dosavadní osobní odkaz neruší. Po zrušení schůzky platí ještě 14 dní.                                                                                                                                                                                                                                                                                                       |
| **otevřený odkaz**                           | Jeden odkaz na schůzku pro skupinový chat nebo e-mailovou konferenci, ne pro jednoho člověka. Organizátor ho zapíná, vydává nový (starý přestane platit) a vypíná. Kdo bez přihlášení vyplní formulář, dostane e-mail _Potvrďte hlas_ a hlas se zaznamená, až odkaz z něj otevře; do té doby ho nikdo nevidí. Kdo přes něj přišel, má u jména _přes odkaz_.                                                                                                                                                                                                                                                      |
| **účet na doméně**, **účet**                 | Účet `@vednemesicnik.cz`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **skupina k pozvání**                        | Skupina Google ze seznamu v Nastavení, kterou jde pozvat celou. Na seznam jde přidat jen skupinu, jejíž členy i členy skupin uvnitř vidí celá doména.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| **zavřená skupina**                          | Skupina, která členy celé doméně neukazuje. Samostatně je to slovo dvojznačné, stojí jen tam, kde věta vedle řekla, kdo členy nevidí. Google ji neodliší od skupiny, která neexistuje, ani od adresy člověka.                                                                                                                                                                                                                                                                                                                                                                                                    |
| **volno**, **obsazeno**, **nevíme**          | Odhad z kalendáře u termínu. Nikdy „hlas“.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| **bez hlasu**                                | Pozvaný, který hlas neodeslal. Ne „nehlasoval“: nese rod.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| **konec hlasování**                          | Den, do kterého se hlasuje, celý a včetně; text to říká slovem _včetně_. Den před ním aplikace připomene hlasování těm, kdo nehlasovali.                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| **kalendář spolku**                          | Kalendář, který správce vybral v Nastavení: vlastní kalendář účtu `schuzky@vednemesicnik.cz`, sdílený s účtem aplikace. Google z jeho adresy posílá e-maily o událostech. Jeho název se dá v Googlu změnit, text proto jmenuje účet, ne název. Vybrat jde i jiný sdílený kalendář, jen ne vlastní kalendář člověka. Po změně výběru zůstávají dřív potvrzené schůzky v tom, kde vznikly. Lidé na doméně ho jen vidí, zapisuje do něj aplikace; jeho správce v něm ale událost může posunout nebo smazat a aplikace to převezme. _Můj kalendář_ organizátora v první verzi není a na žádné obrazovce se neobjeví. |
| **správce**                                  | Kdo spravuje Nastavení. Ne „admin“, ne „administrátor“.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| **správce domény**                           | Kdo spravuje účty a skupiny v Google Workspace. Jiný člověk a jiná role než správce aplikace.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **úlohy na pozadí**                          | Co aplikace dělá sama v pevný čas: každou hodinu, v noci nebo ráno (úklid, připomínky). Jména úloh jsou štítky v Nastavení.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Zrušit**, **Zpět**                         | _Zrušit_ znamená jen zrušit schůzku. Odchod bez uložení začíná _Zpět_: ze stránky s cílem (_Zpět na schůzku_, _Zpět na přehled_), z dialogu a z vlastního hlasu na stránce schůzky jen _Zpět_.                                                                                                                                                                                                                                                                                                                                                                                                                   |

## Stavy: přesná jména

Schůzka: _Hlasuje se_ (pro pozvaného, který nehlasoval nebo nemá hlas u nově přidaného termínu,
_Čeká na váš hlas_; organizátor vidí _Hlasuje se_ vždycky), _Vyberte termín_
(organizátorovi po konci hlasování) a _Hlasování skončilo_ (ostatním), _Potvrzeno_, _Proběhlo_,
_Zrušeno_. Nepotvrzená schůzka se sama zruší v noci poté, co uplyne 14 dní od posledního
navrženého termínu. Organizátor dostane den předem upozornění, pozvaní e-mail nedostanou.

Úloha na pozadí: _V pořádku_, _Běží_, _S chybou_, _Neběží_, _Zatím se neohlásila_ (jako
v Publikaci).

## Povrchy

- **Obrazovky aplikace**: přehled schůzek, nová schůzka, stránka schůzky (hlasování), výsledky
  a výběr termínu (jen organizátor), úprava schůzky, Nastavení (jen správce). Často na telefonu,
  z odkazu v e-mailu.
- **E-maily aplikace** odcházejí ze schránky `schuzky@vednemesicnik.cz` jako _Schůzky
  Vedneměsíčník_. Odpověď na ně jde organizátorovi schůzky (Reply-To); dva e-maily organizátorovi
  (výběr termínu, upozornění před zrušením) o odpovědi nemluví. Hostovi nesou osobní
  odkaz, uživateli domény odkaz, kde se přihlásí.
- **Pozvánka, změna a zrušení v Kalendáři Google** jsou Googlu: jejich text aplikace nepíše. Když
  přijdou e-mailem, přijdou také ze `schuzky@vednemesicnik.cz`. Změnu
  potvrzené schůzky (termín, název, popis, místo) tak oznamuje všem Google; e-mail aplikace o _změně termínů_ patří jen k hlasování.
- **Hostům píše o potvrzené schůzce i aplikace**: když se potvrdí termín, změní termín nebo místo, když
  termín přestane platit a když se schůzka zruší. O změně samotného názvu nebo popisu ne. Aplikace neví,
  komu Google e-mail poslal, proto text říká, že Google napsat _může_. Lidem na doméně píše jen Google.

## Hlas

- **Aplikace vyká** a mluví neosobně, bez omluv. Nemá já ani osobnost.
- **E-maily mluví za spolek** a smějí mít _my_ („Rok po schůzce smažeme schůzku i všechny hlasy.“).
  Hlášky aplikace _my_ nemají.
- **Organizátor je v e-mailu pozvaným jmenovaný.** Pozvaní ho často znají; e-mail říká, kdo schůzku
  svolává, hned v první větě. E-mail organizátorovi začíná tím, co se schůzkou udělat.
- **Text nese to, co čtenář potřebuje teď.** Co mu později řekne jiné místo (další e-mail,
  pozvánka z kalendáře, jiná obrazovka), text neohlašuje.
- **Chybová věta začíná tím, co udělat.** Když udělat nejde nic, řekne, co platí.
- **Nikdy nepojmenuje stroj.** Žádný server, token, relace, databáze, skript.
- **Aplikace nezná rod.** O člověku ví jen adresu a jméno. Věta o něm nesmí rod ani pád jména
  odhadovat: _Organizuje Marie Horáková_, ne _organizátorka_; _změnil(a)_ se nepíše, sloveso stojí
  ve tvaru, který rod nepotřebuje, nebo věta stojí jinak.
- **Aplikace ví, že e-mail odešel, ne že došel.**
- Kratší vyhrává, ale nikdy za cenu tvrzení, které není pravda.

## Formáty a typografie

- **Datum se píše podle toho, co z něj čtenář vyčte.** Kdy se sejít (termín schůzky) a dokdy
  může něco udělat (živá lhůta): dnem v týdnu a měsícem slovem, _úterý 1. prosince 2026,
  18:00–19:30_, v řádku zkráceně _út 1. prosince, 18:00–19:30_, _hlasujte do pátku 27. listopadu včetně_. Kdy něco nastalo (záznam): číslem, _hlasování skončilo 22. 11. 2026_, _odesláno 23. 11. 2026_, _čeká od 23. 11. 2026_. V úzkých místech (hlavička sloupce, řádek na telefonu)
  smí stát _út 1. 12._ a _do pá 27. 11. včetně_
- **Kalendář Google**, ne „Google Kalendář“: _v Kalendáři Google_, _z Kalendáře Google_.
- Všechny časy jsou pražské. Pásmo se píše zkratkou, a to jen tam, kde se hlasuje, a v e-mailech
  hostům o potvrzené schůzce, protože čtenář může být v cizině. E-mail ho uvádí u termínu, o kterém se má hlasovat (pozvánka, připomínka, nový
  termín): _út 1. prosince, 18:00–19:30 SEČ_, v létě _SELČ_, stejně jako u termínu potvrzené schůzky. Formulář hlasu ho řekne jednou, řádkem
  nad termíny _Časy v SEČ_; když termíny leží před změnou času i po ní, řádek tam není a zkratka
  stojí u každého času. Ostatní obrazovky píšou časy bez pásma. Věta _Časy jsou pražské._ se
  nepoužívá.
- Před časem se píše „ve“ u hodin 2, 3, 4, 12, 13, 14 a 20–23, jinak „v“: _ve 20:02_, _v 8:00_.
  Konvence Publikace.
- Časové okno se píše rozsahem: _18:00–19:30_.
- Pomlčka ve větě je em dash `—` s mezerami. Uvozovky české „…“.
- Jednopísmenná předložka nebo spojka (_v, s, k, z, o, u, a, i_) zůstává na řádku se slovem za
  ní. Zařídí to aplikace, v textu se píše obyčejná mezera. Název schůzky nebo jméno, které někdo
  zadal, zůstávají, jak je zadal.

## Co v otázce nikdy nebude

Žádná skutečná data. Jména a názvy schůzek jsou vymyšlené a repozitář je veřejný. Adresy stojí
na dvou doménách `.test`, které nikdo nezaregistruje a na které žádný e-mail nedojde:

- **`vednemesicnik.test`** pro spolek: organizátory, pozvané s účtem, skupiny. Ve skutečnosti
  přihlášení pustí jen `@vednemesicnik.cz`.
- **`external.test`** pro všechny zvenku: hosty.

Vlastní účty aplikace (`schuzky.app@vednemesicnik.cz`, `schuzky@vednemesicnik.cz`) jsou
skutečné a smějí se jmenovat, když je text jmenuje.

Když v otázce uvidíš něco, co vypadá jako skutečný záznam, **je to nález** — řekni to.

## Jak má vypadat odpověď

- **Dvě nebo tři varianty**, ne jedna. U každé, co získává a co obětuje.
- **Termín se smí napadnout, ale musí se pojmenovat** — a s důvodem.
- Když věta nemůže být pravdivá a krátká zároveň, **řekni to** a nech rozhodnout.
- Když otázka nenese kontext, který by odpověď rozhodl, **zeptej se** místo hádání.
