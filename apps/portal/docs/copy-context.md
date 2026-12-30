# Kontext pro copywriting

Tenhle text je jediná věc, kterou copywriter o aplikaci ví, aniž by se ho někdo ptal. Je **jen ke
čtení** — je to popis toho, co aplikace dělá, a přepsat ho znamená přepsat aplikaci, ne text.
Portál běží od první verze `portal-v1.0.0`: umí přihlášení, Nastavení se sekcemi a jejich
pořadím, odkazy, manuál na `/manual` a přehled se sekcemi a nad nimi kartami ostatních aplikací.
Karty posílají Publikace (rozpracované vydání a položky ke kontrole šéfredaktorům, články
ke korektuře korektorům), Žádosti (čekající žádosti o účet, žádosti o potvrzení o daru, přihlášky do
redakce a přihlášky do spolku, každé těm, kdo o nich v aplikaci Žádosti rozhodují), Schůzky (schůzky,
které čekají na hlas nebo na výběr termínu) a Úkoly (_Moje úkoly_: kolik úkolů člověk řeší,
s nejbližším termínem, a _Volné úkoly_: kolik úkolů na jeho nástěnkách si může kdokoli převzít).
Návody v Portálu nejsou: texty spolku dostanou vlastní aplikaci, Dokumenty, o které se teprve
rozhodne, a do té doby zůstávají tam, kde jsou dnes.

Vede se v repozitáři jako `docs/copy-context.md` a copywriter ho dostává **celý v otevíracím tahu
každého vlákna**: jeho nástroje `ask_*` neotevírají soubory. Když si všimneš, že něco tady nesedí
s tím, co ti přišlo v otázce, **je to nález**: řekni to, neopravuj to.

## Co je to za aplikaci

Portál je intranet spolku Vedneměsíčník a jeho redakce na `portal.vednemesicnik.cz`. Člověk se
přihlásí účtem na doméně a na jednom místě vidí, co na něj čeká v ostatních aplikacích spolku
(Publikace, Žádosti, Schůzky, Úkoly, tabulky), a odkazy skupin, ve kterých je. Portál není
místo, kde se pracuje: karta řekne, kolik čeká, a odkáže tam, kde se to vyřizuje.

- **Uživatel domény** má účet `@vednemesicnik.cz` a přihlašuje se přes Google. Přihlásit se smí
  každý účet na doméně; co uvidí, rozhodují jeho skupiny Google.
- **Sekce** patří jedné skupině Google: kdo je ve skupině, vidí sekci na přehledu i s jejími
  odkazy. Dnes jsou čtyři: _Členstvo spolku_ (skupina `vsichni@`), _Šéfredaktorstvo_
  (`sefredaktorstvo@`, šéfredaktoři), _Vedení spolku_ (`vedeni@`) a _Korektura_ (`korektura@`).
  Člověk ve více skupinách vidí více sekcí.
- **Člen spolku** je člověk ve skupině té sekce, kterou správce označil jako sekci, jejíž členové
  upravují odkazy (dnes _Členstvo spolku_). Odkaz sekce upraví jen ten, kdo je ve skupině té sekce
  **a zároveň** člen spolku; odkazy _Pro všechny_ upraví každý člen spolku.
- **Pro všechny** není sekce ani skupina: odkazy, které vidí každý přihlášený.
- **Správce** je jmenovaný účet, který spravuje jen Nastavení: sekce, jejich skupiny a správce.
  Být správcem neotevírá žádnou sekci a nedovoluje upravit odkaz.
  Každou změnu sekcí, jejich skupin a pořadí, označené sekce i správců Portál zapíše se jménem a časem; vidí ji
  jen správce a smazat ji nejde. Zápis zůstane i po odebrané sekci. Změny odkazů se takhle nezapisují.

Bez přihlášení Portál neukáže nic: přihlášení nechce jen samo přihlášení a manuál na `/manual`.

Technické účty na doméně (`oznameni@`, `publikace.app@`, …) se přihlásit mohou a uvidí jen to,
co je pro všechny.

**Co aplikace neví a neslibuje:**

- **Skupiny spravuje správce domény v Google Workspace, ne Portál.** Do skupiny se v Portálu nikdo
  nepřidává; kdo v žádné není, dostane adresu `admin@`, kam napsat.
- **Skupiny se ověřují u služby Googlu a odpověď platí 10 minut.** Kdo ze skupiny odejde nebo
  jehož sekce dostane jinou skupinu, to pozná do 10 minut, ne hned.
- **Když služba skupin neodpovídá, Portál neví, ve kterých skupinách člověk je.** Neřekne, že
  v žádné není; sekce, které nejde ověřit, se neukážou, a nikoho to neodhlásí.
- **Skupina musí na zadané adrese existovat.** Jinak ji Nastavení nepřijme. Když později na té
  adrese skupina přestane existovat, sekci na přehledu nikdo neuvidí a Nastavení na to upozorní
  u řádku. Portál nepozná, jestli jde o překlep, smazání skupiny, změnu její adresy nebo adresu
  účtu.
- **Přihlášení není sdílené s ostatními aplikacemi spolku, ale Google ho zařídí bez klikání.**
  Každá aplikace má vlastní přihlášení. Kdo ji otevře nepřihlášený, toho pošle nejdřív potichu
  na Google: je-li v prohlížeči přihlášený ke Googlu jediným účtem na doméně, je po přesměrování
  uvnitř, bez obrazovky přihlášení a bez výběru účtu. Jinak (žádný účet, víc účtů, účet mimo
  doménu, účet, který aplikace nepustí) uvidí obrazovku přihlášení jako dřív, bez chybové
  hlášky, a vybírá účet. Kdo přijde po vypršení přihlášení, uvidí nejdřív obrazovku, která to
  řekne; až další návštěva to zkusí potichu. Potichu to nejde týden po odhlášení z té aplikace,
  dokud se člověk nepřihlásí sám, a víc než jednou za deset minut.
- **Karta počítá, neukazuje.** Počet, čas a odkaz; žádná jména ani obsah z jiných aplikací.

## Termíny: co se nesmí přejmenovat

| Termín                       | Význam                                                                                                                                           |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **přehled**                  | Úvodní stránka po přihlášení: karty ze zdrojů nahoře, pod nimi sekce skupin a _Pro všechny_.                                                     |
| **sekce**                    | Část přehledu jedné skupiny Google, s názvem (_Členstvo spolku_, _Šéfredaktorstvo_). Ne „oddíl“, ne „kategorie“.                                 |
| **skupina**                  | Skupina Google (`vsichni@`, `sefredaktorstvo@`, `vedeni@`, `korektura@`). Ne „tým“, ne „role“.                                                   |
| **Pro všechny**              | Co vidí každý přihlášený, přesně takto. Není to sekce a nemá skupinu.                                                                            |
| **člen spolku**              | Člověk ve skupině sekce, jejíž členové upravují odkazy. Ne „editor“. V Nastavení to říká políčko _Podle této skupiny Portál pozná členy spolku_. |
| **odkaz**                    | Adresa na Disk, nástroj nebo stránku, s popiskem a krátkým popisem.                                                                              |
| **správce**                  | Kdo spravuje Nastavení. Ne „admin“, ne „administrátor“.                                                                                          |
| **správce domény**           | Kdo spravuje účty a skupiny v Google Workspace (`admin@`). Jiný člověk a jiná role než správce Portálu.                                          |
| **účet na doméně**, **účet** | Účet `@vednemesicnik.cz`.                                                                                                                        |
| **Zpět**                     | Odchod z dialogu bez uložení. Ze stránky s cílem _Zpět na přehled_.                                                                              |

## Povrchy

- **Obrazovky aplikace**: přihlášení, přehled, odkazy, Nastavení (jen správce). Panel vlevo, na telefonu horní lišta s nabídkou.
- **Manuál** na `/manual`: statická stránka se snímky smyšlených údajů.
- **E-maily** Portál neposílá žádné.
- **Dialogy** mají vlastní adresu a fungují bez skriptu.

## Hlas

- **Aplikace vyká** a mluví neosobně, bez omluv. Nemá já ani osobnost a hlášky nemají _my_.
- **Text nese jen další krok.** Co čtenáři později řekne jiné místo, text neohlašuje.
- **Chybová věta začíná tím, co udělat.** Když udělat nejde nic, řekne, co platí.
- **Nikdy nepojmenuje stroj.** Žádný server, skript, relace, databáze, cache. Služba Googlu, která
  ověřuje skupiny, je _služba skupin_ nebo _ověřování členství_, ne skript.
- **Aplikace nezná rod.** O člověku ví jen adresu a jméno z Googlu. Věta o něm nesmí rod
  odhadovat: _přidal(a)_ se nepíše, sloveso stojí ve tvaru, který rod nepotřebuje, nebo věta
  stojí jinak.
- Kratší vyhrává, ale nikdy za cenu tvrzení, které není pravda.

## Co je už rozhodnuté jinde

Některé věty sdílí Portál s ostatními aplikacemi spolku a copywriter je už prošel; v otázce se
objeví jen jako kontext:

- karta přihlášení (_Přihlásit se přes Google_, věty o účtu mimo doménu, o vypršelém a ukončeném
  přihlášení, o odhlášení) je stejná jako v Schůzkách a v aplikaci Žádosti;
- seznam správců v Nastavení a jeho chyby (_Použijte adresu na doméně spolku._, _Účet … už je
  přidaný._, poslední správce, odebrání) jsou stejné jako v Schůzkách;
- chyby skupiny, která na zadané adrese není nebo kterou teď nejde ověřit, jsou stejné jako
  v Schůzkách.

## Formáty a typografie

- **Datum záznamu** číslem (_2. 12. 2026_), čas _ve 20:02_, _v 8:00_ (konvence Publikace).
- Pomlčka ve větě je em dash `—` s mezerami. Uvozovky české „…“.
- Jednopísmenná předložka nebo spojka (_v, s, k, z, o, u, a, i_) zůstává na řádku se slovem za
  ní. Zařídí to aplikace, v textu se píše obyčejná mezera. Název sekce nebo odkazu, který někdo
  zadal, zůstává, jak ho zadal.

## Co v otázce nikdy nebude

Žádná skutečná data. Jména, sekce a odkazy jsou vymyšlené a repozitář je veřejný. Adresy stojí
na dvou doménách `.test`, které nikdo nezaregistruje a na které žádný e-mail nedojde:

- **`vednemesicnik.test`** pro spolek: členy, šéfredaktory, skupiny, správce. Ve skutečnosti
  přihlášení pustí jen `@vednemesicnik.cz`.
- **`external.test`** pro všechny zvenku a pro adresy odkazů mimo spolek.

Když v otázce uvidíš něco, co vypadá jako skutečný záznam, **je to nález** — řekni to.

## Jak má vypadat odpověď

- **Dvě nebo tři varianty**, ne jedna. U každé, co získává a co obětuje.
- **Termín se smí napadnout, ale musí se pojmenovat** — a s důvodem.
- Když věta nemůže být pravdivá a krátká zároveň, **řekni to** a nech rozhodnout.
- Když otázka nenese kontext, který by odpověď rozhodl, **zeptej se** místo hádání.
