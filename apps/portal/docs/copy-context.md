# Kontext pro copywriting

Tenhle text je jediná věc, kterou copywriter o aplikaci ví, aniž by se ho někdo ptal. Je **jen ke
čtení** — je to popis toho, co aplikace dělá, a přepsat ho znamená přepsat aplikaci, ne text.
Portál se teprve staví: běží jen u vývojářů a do první verze `portal-v1.0.0` ho nikdo jiný
neuvidí. Popis níž je aplikace, jak bude; dnes umí přihlášení, Nastavení, odkazy, návody a
přehled, na kterém jsou sekce s odkazy a návody. Sdílený návod bez přihlášení a karty ostatních
aplikací přijdou později, a text na přehledu je proto neslibuje.

Vede se v repozitáři jako `docs/copy-context.md` a copywriter ho dostává **celý v otevíracím tahu
každého vlákna**: jeho nástroje `ask_*` neotevírají soubory. Když si všimneš, že něco tady nesedí
s tím, co ti přišlo v otázce, **je to nález**: řekni to, neopravuj to.

## Co je to za aplikaci

Portál je intranet spolku Vedneměsíčník a jeho redakce na `portal.vednemesicnik.cz`. Člověk se
přihlásí účtem na doméně a na jednom místě vidí, co na něj čeká v ostatních aplikacích spolku
(Publikace, Účty, Schůzky, Úkoly, tabulky), a návody a odkazy skupin, ve kterých je. Portál není
místo, kde se pracuje: karta řekne, kolik čeká, a odkáže tam, kde se to vyřizuje.

- **Uživatel domény** má účet `@vednemesicnik.cz` a přihlašuje se přes Google. Přihlásit se smí
  každý účet na doméně; co uvidí, rozhodují jeho skupiny Google.
- **Sekce** patří jedné skupině Google: kdo je ve skupině, vidí sekci na přehledu i s jejími
  návody a odkazy. Dnes jsou dvě: _Spolek_ (skupina `vsichni@`, členové spolku) a _Redakce_
  (skupina `sefredaktorstvo@`, šéfredaktoři). Člověk ve více skupinách vidí více sekcí.
- **Člen spolku** je člověk ve skupině té sekce, kterou správce označil jako sekci, jejíž členové
  upravují návody a odkazy (dnes _Spolek_). Návod nebo odkaz sekce upraví jen ten, kdo je ve
  skupině té sekce **a zároveň** člen spolku; odkazy _Pro všechny_ a sdílené návody upraví
  každý člen spolku.
- **Pro všechny** není sekce ani skupina: odkazy a sdílené návody, které vidí každý přihlášený.
- **Správce** je jmenovaný účet, který spravuje jen Nastavení: sekce, jejich skupiny a správce.
  Být správcem neotevírá žádnou sekci a nedovoluje upravit návod ani odkaz.
- **Sdílený návod** si přečte kdokoli s odkazem, i bez přihlášení (pisatelé redakce účet na
  doméně většinou nemají). Je tedy fakticky veřejný.

Technické účty na doméně (`oznameni@`, `publikace.app@`, …) se přihlásit mohou a uvidí jen to,
co je pro všechny.

**Co aplikace neví a neslibuje:**

- **Skupiny spravuje správce domény v Google Workspace, ne Portál.** Do skupiny se v Portálu nikdo
  nepřidává; kdo v žádné není, dostane adresu `admin@`, kam napsat.
- **Skupiny se ověřují u služby Googlu a odpověď platí deset minut.** Kdo ze skupiny odejde nebo
  jehož sekce dostane jinou skupinu, to pozná do deseti minut, ne hned.
- **Když služba skupin neodpovídá, Portál neví, ve kterých skupinách člověk je.** Neřekne, že
  v žádné není; sekce, které nejde ověřit, se neukážou, a nikoho to neodhlásí.
- **Skupinu musí znát služba ověřování.** Skupina sekce funguje, až ji správce Google Workspace
  povolí pro ověřování členství; dokud to neudělá, sekci nikdo neuvidí a Nastavení skupinu
  nepřijme.
- **Přihlášení není sdílené s ostatními aplikacemi spolku.** Kdo je přihlášený v Publikaci, vybírá
  účet Google v Portálu znovu.
- **Karta počítá, neukazuje.** Počet, čas a odkaz; žádná jména ani obsah z jiných aplikací.

## Termíny: co se nesmí přejmenovat

| Termín                       | Význam                                                                                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **přehled**                  | Úvodní stránka po přihlášení: karty ze zdrojů nahoře, pod nimi sekce skupin a _Pro všechny_.                                                              |
| **sekce**                    | Část přehledu jedné skupiny Google, s názvem (_Spolek_, _Redakce_). Ne „oddíl“, ne „kategorie“.                                                           |
| **skupina**                  | Skupina Google (`vsichni@`, `sefredaktorstvo@`). Ne „tým“, ne „role“.                                                                                     |
| **Pro všechny**              | Co vidí každý přihlášený, přesně takto. Není to sekce a nemá skupinu.                                                                                     |
| **člen spolku**              | Člověk ve skupině sekce, jejíž členové upravují návody a odkazy. Ne „editor“. V Nastavení to říká políčko _Podle této skupiny Portál pozná členy spolku_. |
| **návod**                    | Text spolku nebo redakce (_Korektorův tahák_). Ne „dokument“, ne „článek“.                                                                                |
| **sdílený návod**            | Návod, který si přečte kdokoli s odkazem, bez přihlášení.                                                                                                 |
| **odkaz**                    | Adresa na Disk, nástroj nebo stránku, s popiskem a krátkým popisem.                                                                                       |
| **správce**                  | Kdo spravuje Nastavení. Ne „admin“, ne „administrátor“.                                                                                                   |
| **správce domény**           | Kdo spravuje účty a skupiny v Google Workspace (`admin@`). Jiný člověk a jiná role než správce Portálu.                                                   |
| **účet na doméně**, **účet** | Účet `@vednemesicnik.cz`.                                                                                                                                 |
| **Zpět**                     | Odchod z dialogu bez uložení. Ze stránky s cílem _Zpět na přehled_.                                                                                       |

## Povrchy

- **Obrazovky aplikace**: přihlášení, přehled, návody, odkazy, sdílený návod (bez přihlášení),
  Nastavení (jen správce). Panel vlevo, na telefonu horní lišta s nabídkou.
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
  přihlášení, o odhlášení) je stejná jako v Schůzkách a Účtech;
- seznam správců v Nastavení a jeho chyby (_Použijte adresu na doméně spolku._, _Účet … už je
  přidaný._, poslední správce, odebrání) jsou stejné jako v Schůzkách;
- chyby skupiny, kterou služba ověřování nezná nebo kterou teď nejde ověřit, jsou stejné jako
  v Schůzkách.

## Formáty a typografie

- **Datum záznamu** číslem (_2. 12. 2026_), čas _ve 20:02_, _v 8:00_ (konvence Publikace).
- Pomlčka ve větě je em dash `—` s mezerami. Uvozovky české „…“.
- Jednopísmenná předložka nebo spojka (_v, s, k, z, o, u, a, i_) zůstává na řádku se slovem za
  ní. Zařídí to aplikace, v textu se píše obyčejná mezera. Název sekce nebo návodu, který někdo
  zadal, zůstává, jak ho zadal.

## Co v otázce nikdy nebude

Žádná skutečná data. Jména, sekce a návody jsou vymyšlené a repozitář je veřejný. Adresy stojí
na dvou doménách `.test`, které nikdo nezaregistruje a na které žádný e-mail nedojde:

- **`vednemesicnik.test`** pro spolek: členy, šéfredaktory, skupiny, správce. Ve skutečnosti
  přihlášení pustí jen `@vednemesicnik.cz`.
- **`external.test`** pro všechny zvenku: pisatele bez účtu.

Když v otázce uvidíš něco, co vypadá jako skutečný záznam, **je to nález** — řekni to.

## Jak má vypadat odpověď

- **Dvě nebo tři varianty**, ne jedna. U každé, co získává a co obětuje.
- **Termín se smí napadnout, ale musí se pojmenovat** — a s důvodem.
- Když věta nemůže být pravdivá a krátká zároveň, **řekni to** a nech rozhodnout.
- Když otázka nenese kontext, který by odpověď rozhodl, **zeptej se** místo hádání.
