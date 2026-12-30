# Kontext pro copywriting

Tenhle text je jediná věc, kterou copywriter o aplikaci ví, aniž by se ho někdo ptal. Je **jen ke
čtení** — je to popis toho, co aplikace dělá, a přepsat ho znamená přepsat aplikaci, ne text.
Úkoly běží od první verze `ukoly-v1.0.0` a popis říká, co umí. Slova v kresbách
prošla copywriterem 26. a 27. 12. 2026, nebo je říká jiná aplikace spolku (§ Co je už rozhodnuté jinde).

Vede se v repozitáři jako `docs/copy-context.md` a copywriter ho dostává **celý v otevíracím tahu
každého vlákna**: jeho nástroje `ask_*` neotevírají soubory. Když si všimneš, že něco tady nesedí
s tím, co ti přišlo v otázce, **je to nález**: řekni to, neopravuj to.

## Co je to za aplikaci

Úkoly jsou nástěnka úkolů spolku Vedneměsíčník a jeho redakce na `ukoly.vednemesicnik.cz`. Člověk
na ní vidí, co je potřeba udělat, kdo si to vzal a jak je to daleko: sehnat tiskárnu, prodloužit
doménu, napsat zprávu pro grant. Úkol si každý **bere sám**, nikdo ho nikomu nepřiděluje, a pracují
na něm dobrovolníci. Mluví se o něm jinde, na Slacku nebo na schůzi; aplikace drží jen jeho stav.

- **Uživatel domény** má účet `@vednemesicnik.cz` a přihlašuje se přes Google. Přihlásit se smí
  každý účet na doméně; které nástěnky uvidí, rozhodují jeho skupiny Google.
- **Nástěnka** patří jedné skupině Google. Počítá se se dvěma: _Spolek_ (skupina `vsichni@`, členové
  spolku) a _Redakce_ (`redakce@`, šéfredaktoři a vedení spolku). Kdo je ve více skupinách, vidí víc
  nástěnek.
- **Člen nástěnky** je člověk v její skupině. Přidává a upravuje úkoly, určuje jejich pořadí, bere
  si je a pouští, ruší je, obnovuje a znovu otevírá. Koordinátor není: tohle všechno smí každý člen.
- **Řešitel** je člen, který si úkol vzal. Řešitelů může být víc, každý za sebe. Jen řešitel úkol
  začne, přestane na něm pracovat a dokončí ho.
- **Správce** je jmenovaný účet, který spravuje Nastavení: nástěnky, jejich skupiny a správce. Čte
  každou nástěnku a jako jediný smí úkol smazat. Na nástěnce, v jejíž skupině je, dělá i všechno,
  co člen; na ostatních jen čte a maže. Zavřenou nástěnku jen čte i on.
  Každou změnu nástěnek, jejich skupin a správců aplikace zapíše s jeho jménem a časem; vidí ji jen
  správce a smazat ji nejde. Zápis zůstane i po smazané nástěnce.

Bez přihlášení aplikace neukáže nic: přihlášení nechce jen samo přihlášení a manuál na `/manual`.

### Co se s úkolem děje

Úkol má **název** (nejvýš 120 znaků), nepovinný **popis**, až 5 **odkazů**, nepovinný **termín**
(den) a **číslo** v rámci nástěnky (_Spolek #12_), které se nikdy nepoužije znovu.

| Co člověk udělá                | Kdo smí                     | Co se stane                                                                                                                                                                                                                                             |
| ------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| přidá úkol                     | člen                        | úkol je v zásobníku, nebo rovnou v _K řešení_, když si to autor vybere                                                                                                                                                                                  |
| pošle ho do _K řešení_         | člen                        | jde na konec sloupce; řešitele nemá                                                                                                                                                                                                                     |
| vezme si ho                    | člen, za sebe               | je řešitelem; ze zásobníku jde úkol tím do _K řešení_. K úkolu, který už někdo řeší, se přidá                                                                                                                                                           |
| pustí ho                       | řešitel, za sebe            | přestane být řešitelem; pustí-li rozpracovaný úkol poslední řešitel, jde úkol zpět do _K řešení_                                                                                                                                                        |
| začne                          | řešitel                     | úkol jde do _Rozpracováno_ pro všechny jeho řešitele                                                                                                                                                                                                    |
| přestane                       | řešitel                     | úkol jde zpět do _K řešení_; řešitelé zůstávají                                                                                                                                                                                                         |
| dokončí                        | řešitel                     | úkol jde do _Hotovo_; dialog nabídne nepovinný **výsledek**, co z úkolu vzešlo                                                                                                                                                                          |
| znovu otevře hotový            | člen                        | úkol jde do _K řešení_, nezačatý, se svými řešiteli                                                                                                                                                                                                     |
| vrátí ho do zásobníku          | člen                        | jen z _K řešení_; všichni řešitelé tím o úkol přijdou, proto se aplikace ptá, když nějaké má                                                                                                                                                            |
| zruší                          | člen                        | úkol zmizí z nástěnky do archivu a všichni řešitelé o něj přijdou; dialog nabídne nepovinný důvod                                                                                                                                                       |
| obnoví zrušený                 | člen                        | úkol jde na začátek zásobníku, bez řešitelů                                                                                                                                                                                                             |
| odebere řešitele, kteří odešli | člen                        | jednoho nebo víc naráz, jen ty, kdo už **nejsou ve skupině**; aplikace to ověří ve chvíli odeslání. Je-li mezi vybranými kdokoli, kdo ve skupině je, neodebere nikoho. Odejde-li tím poslední řešitel rozpracovaného úkolu, jde úkol zpět do _K řešení_ |
| smaže                          | správce, s povinným důvodem | úkol zmizí i s historií a nejde vrátit; v archivu zůstane řádek s číslem, kdo ho smazal, kdy a proč                                                                                                                                                     |
| posune ho v pořadí             | člen                        | jen v zásobníku a v _K řešení_; nahoře je nejdůležitější úkol. V historii to není                                                                                                                                                                       |

Každá změna úkolu zůstává v jeho **historii**: co se stalo, kdo to udělal a kdy. U úpravy drží
historie i předchozí název, popis a termín, u dokončení výsledek a u zrušení důvod, i když se úkol
později znovu otevře nebo obnoví. Hotový a zrušený úkol si nikdo vzít ani pustit nemůže.

**Co aplikace neví a neslibuje:**

- **Neposílá e-maily ani upozornění.** Kdo si úkol vzal nebo o něj přišel, to uvidí, až aplikaci
  otevře. Nikdy neslibuj, že se někdo něco dozví.
- **Nezná členy skupiny.** Umí se zeptat jen na jeden účet a jednu skupinu. Neví, kolik členů
  nástěnka má, a nemůže je vypsat; jména, která ukazuje, jsou lidé, kteří na nástěnce něco udělali.
- **Skupiny spravuje správce domény v Google Workspace, ne Úkoly.** Kdo nástěnku nevidí, dostane
  adresu `admin@`, kam napsat.
- **Změna ve skupině se projeví do 10 minut**, ne hned.
- **Když služba skupin neodpovídá, aplikace neví, na kterých nástěnkách člověk je.** Ukáže ty,
  které ověřila, a řekne, že některé mohou chybět; nikdy netvrdí, že žádnou nemá, a nikoho
  neodhlásí.
- **Neví, jestli je úkol opravdu hotový.** Ví jen, že to řešitel řekl.
- **Termín se jen ukazuje.** Nic se nestane, když uplyne, a nikomu nic nepřijde.
- **Nic se nepřepíše potichu.** Když úkol mezitím změnil někdo jiný, změna se neprovede a stránka
  ukáže úkol, jak je teď, i to, co člověk napsal.
- **Úkoly se nedrží navždy.** Hotový a zrušený úkol se smaže po třech letech, zavřená nástěnka
  i s úkoly tři roky po zavření.
- **Portál ukazuje jen počty**: kolik úkolů člověk řeší s nejbližším termínem a kolik volných čeká
  na jeho nástěnkách. Názvy úkolů z aplikace neodcházejí.

## Termíny: co se nesmí přejmenovat

| Termín                       | Význam                                                                                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **úkol**                     | Jedna věc, kterou je potřeba udělat. Ne „karta“ (to je jen její podoba na nástěnce), ne „ticket“, ne „položka“.                                      |
| **nástěnka**                 | Úkoly jedné skupiny. Ne „tabule“, ne „board“, ne „projekt“.                                                                                          |
| **řešitel**                  | Kdo si úkol vzal. Ne „přiřazený“, ne „vlastník“: nikdo nikoho nepřiřazuje. Aplikace nezná rod: ne „řešitelka“.                                       |
| **člen**                     | Kdo je ve skupině nástěnky.                                                                                                                          |
| **skupina**                  | Skupina Google (`vsichni@`, `redakce@`). Ne „tým“, ne „role“.                                                                                        |
| **volný úkol**               | Úkol v _K řešení_, který nikdo neřeší; na kartě _Volný_. O úkolu v zásobníku se to neříká: ten řešitele nemá nikdy. Na zavřené nástěnce značka není. |
| **termín**                   | Den, do kdy má být úkol hotový. Prošlý je až následující den.                                                                                        |
| **výsledek**                 | Co z úkolu vzešlo; píše se při dokončení, nepovinně.                                                                                                 |
| **historie**                 | Seznam změn jednoho úkolu.                                                                                                                           |
| **archiv**                   | Druhá záložka nástěnky: zrušené úkoly hned, hotové po 30 dnech, a řádky smazaných.                                                                   |
| **přehled**                  | Úvodní stránka: co má člověk rozpracované a jeho nástěnky.                                                                                           |
| **Moje úkoly**               | Stránka s nehotovými úkoly, které člověk řeší, ze všech jeho nástěnek.                                                                               |
| **klíč do adresy**           | Krátké slovo v adrese nástěnky (`/boards/spolek`). Po přidání se nemění a po zavření nástěnky zůstává obsazený.                                      |
| **zavřít nástěnku**          | Konečné: úkoly jdou dál číst, nic na nich nejde změnit, znovu otevřít nejde. Ne „smazat“, ne „archivovat“.                                           |
| **správce**                  | Kdo spravuje Nastavení. Ne „admin“, ne „administrátor“.                                                                                              |
| **správce domény**           | Kdo spravuje účty a skupiny v Google Workspace (`admin@`). Jiná role než správce Úkolů.                                                              |
| **účet na doméně**, **účet** | Účet `@vednemesicnik.cz`.                                                                                                                            |
| **Zrušit**, **Zpět**         | _Zrušit_ znamená jen zrušit úkol. Odchod z dialogu bez uložení je vždy _Zpět_.                                                                       |
| **Zrušit**, **smazat**       | Zrušený úkol jde obnovit a dělá to každý člen; smazaný je pryč a dělá to jen správce. Nesmí se zaměnit.                                              |

## Stavy: přesná jména

_Zásobník_ (zapsané, zatím to není potřeba nebo to není připravené), _K řešení_ (je to potřeba teď),
_Rozpracováno_ (řešitel na tom pracuje), _Hotovo_ a _Zrušeno_. První čtyři jsou zároveň názvy sloupců
nástěnky; ve větě stojí _v zásobníku_, _ve sloupci K řešení_, _do sloupce K řešení_, nikdy _do K řešení_:
dvě předložky za sebou se zadrhnou. Jen na telefonu v řazení stačí tlačítku _K řešení_.

_Hotovo_ je sloupec, stav i tlačítko, které úkol dokončí. Proto se režim řazení končí tlačítkem
_Ukončit řazení_, ne _Hotovo_ jako v ostatních aplikacích. Navíc má tlačítko _Na začátek_, protože
zásobník bývá dlouhý.

## Povrchy

- **Obrazovky aplikace**: přihlášení, přehled, nástěnka, úkol, nový úkol a úprava, Moje úkoly,
  archiv, Nastavení (jen správce). Panel vlevo, na telefonu horní lišta s nabídkou.
- **Karta úkolu** na nástěnce je úzká: ve sloupci je na text asi 216 px. Má nejvýš jedno tlačítko.
- **Tažení karty** jde jen myší, na nástěnce, a dělá to samé co tlačítka: ve sloupci mění pořadí, mezi
  sloupci stav. Nad sloupcem, který kartu nevezme, stojí u karty jedna věta, co ten sloupec bere. Je
  široká jako karta, vejdou se do ní dva řádky.
- **Dialogy** mají vlastní adresu a fungují bez skriptu. Nadpis dialogu nese název úkolu, protože
  přijde i z karty. Lidi, kterých se krok týká, vypíše za dvojtečkou (_Teď řeší: Vy, Eliška Procházková_).
- **Toast** je jedna věta po změně, zmizí s dalším načtením. Začíná číslem úkolu a říká, co teď platí
  (_Úkol #11 je zrušený._), protože na nástěnce úkol z očí může zmizet.
  Nad _Moje úkoly_ má číslo i nástěnku (_Úkol Spolek #11 je rozpracovaný._): čísla se na nástěnkách opakují.
- **Historie** je seznam řádků: čas, co se stalo a za tečkou jméno toho, kdo to udělal (_Začato · Jana
  Nováková_). Kdo tím o úkol přišel, stojí na druhém řádku (_Dosavadní řešitel: Tomáš Dvořák_), aby se
  ti dva nezaměnili.
- **Karty v Portálu** kreslí Portál: velké číslo a pod ním krátké pojmenování, které se s číslem
  neshoduje (_Žádosti o účet_, _Schůzky k vyřízení_).
- **Manuál** na `/manual`: statická stránka se snímky smyšlených údajů.
- **E-maily** aplikace neposílá žádné.

## Hlas

- **Aplikace vyká** a mluví neosobně, bez omluv. Nemá já ani osobnost a hlášky nemají _my_.
- **Text nese jen další krok.** Co čtenáři později řekne jiné místo, text neohlašuje.
- **Chybová věta začíná tím, co udělat.** Když udělat nejde nic, řekne, co platí.
- **Nikdy nepojmenuje stroj.** Žádný server, skript, relace, databáze. Služba Googlu, která
  ověřuje skupiny, je _ověřování členství_ nebo _služba skupin_, ne skript.
- **Aplikace nezná rod.** O člověku ví jen adresu a jméno z Googlu. Věta o něm nesmí rod ani pád
  jména odhadovat: _změnil(a)_ se nepíše, sloveso stojí ve tvaru, který rod nepotřebuje, nebo věta
  stojí jinak; jméno stojí v prvním pádě, třeba za dvojtečkou nebo tečkou. Ani _začali jste_
  neprojde: k jednomu člověku se vyká _začal jste_ nebo _začala jste_.
- **„Vy“** o tom, kdo se dívá, stojí samo s velkým písmenem; za jménem _(vy)_ malým, jako v ostatních
  aplikacích.
- **O úkolu se mluví bez výčitky.** Pracují na něm dobrovolníci: _po termínu_ je údaj, ne
  napomenutí, a pustit úkol je v pořádku.
- Kratší vyhrává, ale nikdy za cenu tvrzení, které není pravda.

## Co je už rozhodnuté jinde

Tyhle věty říkají ostatní aplikace spolku v provozu a Úkoly je přebírají doslova. Stojí tu celé,
aby šlo poznat, když kresba nebo otázka říká totéž jinak: **pak je to nález** a platí znění odsud.
Úkoly v nich mění jen podstatné jméno (_nástěnka_ místo _sekce_).

- **Přihlášení** (Portál, Schůzky): _S účtem @vednemesicnik.test._ · a všude, i v Publikaci a Žádostech: _Vyberte účet Google,
  který spolek založil na doméně @vednemesicnik.test._ · _Přihlášení vypršelo. Přihlaste se znovu
  a pokračujte tam, kde jste skončili._ · _Zkuste přihlášení přes Google znovu._ · _Jste odhlášeni_ /
  _Odhlášeno ve 14:38. Na sdíleném počítači se ještě odhlaste z účtu Google._
- **Neověřené členství** (Portál): _Na přehledu mohou chybět sekce_ / _Zkuste to za chvíli znovu.
  Členství se nepodařilo ověřit u všech skupin._ a tlačítko _Zkusit znovu_.
- **Člověk bez skupiny** (Portál): _Nejste v žádné skupině, která tu má sekci. O přidání do skupiny
  požádejte správce domény na adrese admin@vednemesicnik.test._
- **Správci v Nastavení** (Portál, Schůzky): pod polem _Jen adresa @vednemesicnik.test. Přidaný účet
  bude správcem._ · po přidání _tomas.dvorak@vednemesicnik.test je správcem._ · chyby _Použijte adresu
  na doméně spolku._, _Zadejte platnou e-mailovou adresu._, _Účet tomas.dvorak@vednemesicnik.test už
  je přidaný._ · řádek (Portál) _První správce_ nebo _Oprávnění uděleno 1. 12. 2026 · od účtu Marie
  Horáková_, (Schůzky) jen _Oprávnění uděleno 1. 12. 2026_ · jeho tlačítko _Odebrat_, pro čtečku
  _Odebrat správce: Tomáš Dvořák_ · dialog _Odebrat správce?_ začíná větou _Účet hned přijde o možnost měnit Nastavení._ · kdo mezitím
  o roli přišel: _Už nemáte oprávnění správce. Změna se neuložila._
- **Skupina v Nastavení** (všechny aplikace): _Zkontrolujte adresu. Na adrese
  vybor@vednemesicnik.test není žádná skupina._ · _Zkuste skupinu přidat za chvíli znovu. Členství teď nelze
  ověřit._ · když skupina na své adrese přestane existovat, stojí pod ní totéž a za tím, co to znamená, třeba
  (Portál) _Sekci teď na přehledu nikdo nevidí._ · lhůta změny: _Změna se projeví do
  10 minut._
- **Přidání a úprava v Nastavení** (Portál): _Zadejte název sekce._ · _Zkraťte název na nejvýš
  40 znaků._ · _Zvolte jiný název. Sekce Redakce už existuje._ · _Zadejte jinou skupinu. Tato skupina
  už má sekci Spolek._ · _Přidána sekce Redakce._ · _Sekce Redakce je uložená._ · _Sekce Redakce je
  odebraná._
- **Odkazy** (Portál): _Zadejte adresu, která začíná na https:// a obsahuje doménu._ · _Použijte kratší
  adresu, nejvýš 2 000 znaků._ (zkrácením by se adresa rozbila) · _Zkraťte popisek na nejvýš
  80 znaků._
- **Řazení** (Portál, Publikace): _Seřadit_, _Výš_, _Níž_, _Přesunuto: … Pozice 2, celkem 8._ a _Změna
  se neuložila. Na stránce vidíte aktuální stav._
- **Povinná pole** (všechny aplikace): _Pole označená * jsou povinná._
- **Chybové stránky** a odkaz _Na přehled_ (všechny aplikace).

## Formáty a typografie

- **Termín a lhůta** dnem v týdnu a měsícem slovem, kde je místo (_do čtvrtka 10. prosince_), na
  kartě a na telefonu krátce (_do 15. 12._, _do čt 10. 12._). Letošní rok se nepíše, jiný ano.
- **V detailu úkolu** má rok každé datum, které je hotová věc nebo lhůta (_Hotovo 28. listopadu 2026_,
  _Přidáno … 3. listopadu 2026_, _do 31. prosince 2026_), protože úkol jde číst až tři roky po dokončení.
  Trvající stav letošní rok nemá (_od 20. listopadu_, dnešní _dnes od 14:02_).
- **V historii** má termín rok jen tehdy, když je jiný než rok záznamu (_Upraveno: termín 15. 12. → 31. 12._,
  _termín nově 31. 12._, _termín 15. 12. odebrán_): řádek začíná časem záznamu i s rokem.
- **Datum záznamu** číslem (_1. 12. 2026, 9:40_), čas _ve 14:02_, _v 8:00_ (konvence Publikace).
- **Číslo úkolu** s křížkem bez mezery: _#12_, s nástěnkou _Spolek #12_, v řádku údajů
  _Spolek · #12_.
- Pomlčka ve větě je em dash `—` s mezerami. Uvozovky české „…“.
- Jednopísmenná předložka nebo spojka (_v, s, k, z, o, u, a, i_) zůstává na řádku se slovem za
  ní. Zařídí to aplikace, v textu se píše obyčejná mezera. Název úkolu nebo nástěnky, který někdo
  zadal, zůstává, jak ho zadal.

## Co v otázce nikdy nebude

Žádná skutečná data. Jména, úkoly a nástěnky jsou vymyšlené a repozitář je veřejný. Adresy stojí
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
