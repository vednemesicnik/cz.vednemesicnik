# Kontext pro copywriting

Tenhle text je jediná věc, kterou copywriter o aplikaci ví, aniž by se ho někdo ptal. Je **jen ke
čtení** — je to popis toho, co aplikace dělá (podle návrhu; část z toho už aplikace umí), a přepsat
ho znamená přepsat aplikaci, ne text.

Vede se v repozitáři jako `docs/copy-context.md` a copywriter ho dostává **celý v otevíracím tahu
každého vlákna**: jeho nástroje `ask_*` neotevírají soubory. Když si všimneš, že něco tady nesedí
s tím, co ti přišlo v otázce, **je to nález**: řekni to, neopravuj to.

## Co je to za aplikaci

Žádosti jsou aplikace spolku Vedneměsíčník na `zadosti.vednemesicnik.cz`, kde lidé spolek o něco
žádají. Dřív se jmenovala Účty. Umí čtyři **druhy žádostí**, každý s vlastním veřejným formulářem,
vlastní frontou a vlastními pravidly:

- **o účet** na doméně `@vednemesicnik.cz` (`/form/account`),
- **o potvrzení o daru** (`/form/donation`), viz [Potvrzení o daru](#potvrzení-o-daru),
- **o přijetí do redakce** (`/form/enrolment`), viz [Přihláška do redakce](#přihláška-do-redakce),
- **o členství ve spolku** (`/form/membership`), viz [Přihláška do spolku](#přihláška-do-spolku).

Rozcestník formulářů aplikace nemá: na každý vede odkaz odjinud. Kdo o druhu rozhoduje, zkopíruje
odkaz na jeho formulář v hlavičce seznamu a pošle ho sám, čím chce; aplikace ho nikomu neposílá
a neví, kdo ho dostal. Adresa je pro všechny stejná a nemění se. Přihlášku do spolku text jiného
druhu nikde neslibuje.

Účet je pracovní identita spolku: e-mail, Disk, Kalendář a přihlášení do jeho aplikací. Mají ho
**členové spolku** a **šéfredaktoři**, ať jsou členy, nebo ne. Nový člen dostane účet při přijetí,
bez žádosti, mimo tuhle aplikaci. O účet tu žádá zbytek: člen, kterému účet nikdo nezaložil,
a šéfredaktor, který členem být nemusí.

- **Žadatel o účet** se nepřihlašuje. Na veřejné stránce vyplní jméno, kontaktní e-mail, jestli je člen
  spolku, nebo šéfredaktor, a případně zprávu; adresu potvrdí kódem, který mu přijde e-mailem.
  Často přichází ze Schůzek, další aplikace spolku, která ho sem pošle odkazem. Ze Schůzek chodí
  hosté schůzek bez účtu na doméně: ke schůzce se dostanou jen přes osobní odkaz z e-mailu od
  Schůzek, úvod Schůzek je pro ně jen přihlášení. Schůzky otevírají Žádosti v nové záložce a Žádosti
  na Schůzky nikde neodkazují; stránka po odeslání jen řekne, kudy ke schůzce zpátky.
- **Správce** je jeden: účet, který určí nasazení aplikace (dnes `admin@`). Přihlašuje se přes
  Google; účet na doméně má každý člen, doména sama nestačí. Nastavení správce jen ukazuje, nikdo
  ho v aplikaci nepřidá ani neodebere. Správce vždy může rozhodovat o žádostech o účet a jen on mění
  Nastavení. Ověří, kdo žádá, založí účet **ručně v administraci Googlu** a žádost označí jako
  založenou, nebo ji zamítne. Rozhodnutí nejde vzít zpět ani změnit.
  Každou změnu skupiny i připojení účtu aplikace zapíše do Změn Nastavení s jeho jménem a časem; vidí je
  jen správce a smazat nejdou. Odpojení se nezapisuje, protože ho neudělal žádný člověk.
- **O žádostech každého druhu rozhodují členové jeho skupiny Google**, kterou správce nastaví
  v Nastavení. U _žádostí o účet_ je skupina nepovinná a správce o nich může rozhodovat vždy, se
  skupinou i bez ní. U _žádostí o potvrzení o daru_ je povinná: bez ní je formulář zavřený
  a **správce k nim přístup nemá**, pokud sám není členem té skupiny. Členové skupiny se přihlásí
  stejně jako správce, vidí jen žádosti druhů, jejichž skupinu mají, a rozhodují o nich; Nastavení
  nevidí. Píše se vždy _rozhodovat o žádostech_, ne _rozhodovat žádosti_ (vlákno `mjplg0ph`).
  Aplikace se na členství ptá služby členství spolku; když neodpoví, žádosti toho druhu neukáže
  a řekne to.
- **Žadatel o účet se dozví, jak to dopadlo**: e-mailem, když je účet založený, nebo když je žádost
  zamítnutá, s důvodem zamítnutí v původním znění. Kdo žádost vyřídil, se nedozví; odpovídá
  na adresu správce.

**Aplikace účet nezakládá.** Nevidí do administrace Googlu, neví, jestli je adresa volná, a nezná
evidenci členů. První heslo doručí Google, ne aplikace. Adresu, kterou správce v administraci
Googlu založí, aplikace nezná: nikde se na ni neptá a nikam ji nepošle. Text proto nikdy neslibuje,
že aplikace účet založí nebo že něco ověří v Googlu, a netvrdí, co přesně Google v e-mailu
s přihlašovacími údaji pošle.

Upozornění na novou žádost o účet jde na adresu správce z nasazení (dnes `admin@`). Na tutéž adresu
odpovídají žadatelé o účet, když odpoví na e-mail o vyřízení žádosti; e-mail s kódem žádnou adresu
pro odpověď nemá, ať jde o kterýkoli druh.

## Potvrzení o daru

Kdo dal spolku dar, může požádat o potvrzení, které přiloží k daňovému přiznání. Nejvíc žádostí
chodí od ledna do března.

- **Dárce** se nepřihlašuje. Vyplní rok daru (nabízejí se tři poslední uplynulé roky), typ dárce,
  údaje do potvrzení, kontaktní e-mail a **účty, ze kterých dar přišel** (jeden až deset, české
  číslo nebo IBAN). Kontaktní e-mail potvrdí kódem, stejně jako žadatel o účet. Přichází z webu
  spolku nebo z odkazu, který mu někdo poslal.
- **Typ dárce** je _fyzická osoba_ (jméno, příjmení, datum narození), _podnikající fyzická osoba_
  (jméno, příjmení, IČO) a _právnická osoba_ (název, IČO). Jsou to pojmy z úředních formulářů.
- **Potvrzení posílá člověk, ne aplikace.** Člen skupiny najde platbu v bance, vyplní potvrzení
  a pošle ho **ze schránky `dary@`**. Aplikace do banky nevidí, platbu nehledá, potvrzení
  nevystavuje a neví, jestli odešlo: ví jen, že to někdo označil.
- **Žádost má jediný stav, _Čeká_, a končí smazáním.** _Označit jako odeslané_ ji hned smaže
  a nikomu nic nepošle. _Ukončit bez potvrzení_ pošle dárci e-mail s důvodem v původním znění
  a teprve po odeslání žádost smaže; když e-mail neodejde, žádost čeká dál. Smazat znamená se všemi
  údaji i historií: v aplikaci nezůstane seznam vyřízených žádostí ani jejich počet a nejde to vzít
  zpět. Slova _Založeno_ a _Zamítnuto_ sem nepatří.
- **Dárce dostane buď potvrzení z `dary@`, nebo e-mail s důvodem.** Nic mezi tím. Když se do dvou
  týdnů nic nestane, má napsat na `dary@`; tam píše i opravy, v aplikaci je nikdo neudělá.
- **Jedna čekající žádost z jednoho kontaktního e-mailu za jeden rok a jednoho dárce.** Za jiný rok,
  pro jiného dárce nebo z jiné adresy vznikne další.
- **Upozornění na novou žádost jde na adresu skupiny** a z údajů říká jen rok; údaje dárce jsou jen
  v aplikaci. Na upozornění se neodpovídá.
- **Jak dlouho údaje zůstávají**: do vyřízení žádosti, neověřená žádost 24 hodin, v zálohách potom
  nejdéle 5 dní. Dotazy ke zpracování osobních údajů chodí na `udaje@`, jak to má spolek všude.
- **Formulář je zavřený, dokud správce nenastaví skupinu.** Pak se otevře všem a skupinu už jde jen
  vyměnit, ne odebrat.

## Přihláška do redakce

Kdo chce s časopisem spolupracovat, pošle přihlášku. Často je to student střední školy, přichází
z webu časopisu (výzva _Přidejte se k redakci_ pod článkem a na stránce Redakce) nebo z QR kódu na
letáku a vyplňuje na telefonu. Redakce není spolek: členem spolku se přijetím nestává a účet na
doméně tím nedostane.

- **Zájemce** se nepřihlašuje. Vyplní jméno, příjmení, kontaktní e-mail, telefon a případně, čemu by
  se chtěl věnovat. E-mail potvrdí kódem, jako u ostatních druhů. Telefon je povinný: šéfredakce se
  se zájemcem spojuje sama, jak jí to vyhovuje.
- **Rozhoduje šéfredakce**, členové skupiny, kterou správce nastaví v Nastavení. Skupina je povinná
  jako u darů a správce, který v ní není, přihlášky nevidí. Šéfredakce se se zájemcem spojí a potom ho
  přijme, nebo nepřijme. Rozhodnutí nejde vzít zpět.
- **Přijetí zapíše zájemce do soupisky redakce v Publikaci**, jiné aplikaci spolku. Soupiska vede lidi
  v redakci i mimo ni, s rolemi, adresami a daty. Každá adresa v ní patří jen jednomu člověku, jméno
  může mít víc lidí stejné. Žádosti se jí při přijetí zeptají, kdo má stejné jméno nebo adresu jako
  zájemce, a šéfredakce řekne, jestli přijímá nového člověka, někoho, kdo se vrací, nebo někoho, kdo
  v redakci už je. Kdo má v soupisce adresu z přihlášky, je jediný, koho s ní jde přijmout. Z toho se nikdy nic nevymaže: člověku se jen přidají role a adresa,
  které nemá, a jméno v soupisce zůstane.
- **Jméno se zveřejní** na stránce redakce na webu do hodiny, pod každou rolí, kterou člověk má.
- **Publikace nemusí odpovědět.** Neodpoví-li na dotaz, přijmout nejde, nepřijmout ano. Neodpoví-li na
  zápis, aplikace neví, jestli se zapsal; přihláška pak má značku _Přijetí není potvrzené_ a čeká,
  dokud ho někdo nedokončí. Druhý záznam tím nevznikne.
- **Zájemce dostane e-mail v obou případech**, při nepřijetí s důvodem v původním znění. Odpověď na něj
  jde na `redakce@`, veřejnou adresu redakce, ne skupině: ta jen rozhoduje a dostává upozornění.
- **Jak dlouho údaje zůstávají**: neověřená přihláška 24 hodin, čekající do rozhodnutí, rozhodnutá
  6 měsíců, v zálohách potom nejdéle 5 dní. Záznam v soupisce zůstává i po odchodu z redakce, dokud
  o smazání člověk nepožádá; telefon v něm není.
- **Stavy** jsou _Neověřená_, _Čeká_, _Přijato_, _Nepřijato_.

## Přihláška do spolku

Kdo se chce stát členem spolku, vyplní přihlášku, vytiskne prohlášení, podepíše ho rukou a nahraje.
Je to něco jiného než přihláška do redakce: členství ve spolku má práva a povinnosti podle stanov.

- **Žadatel** se nepřihlašuje. Vyplní jméno, příjmení, datum narození, adresu trvalého bydliště,
  kontaktní e-mail a případně telefon. E-mail potvrdí kódem. Tím ještě nic neodeslal: spolek nevidí
  nic, dokud nepřijde podepsané prohlášení.
- **Prohlášení** je jeden list A4 s vyplněnými údaji. Žadatel ho vytiskne, nebo uloží jako PDF
  a vytiskne jinde. Kdo ještě nemá 18 let, na listu najde i řádky pro zákonného zástupce, který
  podepisuje s ním. Text prohlášení schválil spolek a nemění se.
- **Nahrává se sken nebo fotka**, PDF, JPEG nebo PNG do 8 MB. Nahráním se přihláška odešle. Aplikace
  pozná jen typ a velikost souboru, ne jestli je list podepsaný nebo čitelný.
- **Rozepsaná přihláška** je jen v prohlížeči, ve kterém vznikla, a jinde ji otevřít nejde. Bez kódu
  se smaže po 24 hodinách, s ověřeným e-mailem 30 dní od ověření, v přesný čas, který stránka ukazuje.
  Žadatel ji může smazat sám.
- **O přijetí rozhoduje spolek.** Odesláním přihlášky se nikdo členem nestává. Kdy spolek
  rozhodne, aplikace neví a neslibuje; o možném nepřijetí text nemluví.
- **Kód přihlášky** (`VDM-7K3Q-2P`) žadatel uvádí, když se spolku ptá na `clenstvi@`. Není to kód
  z e-mailu, kterým potvrdil adresu.
- **E-maily** dostane dva, kód a po odeslání potvrzení, že přihláška přišla; přijatý člen třetí,
  o přijetí. Potvrzení nemusí odejít a přihláška platí i bez něj, proto stránka po odeslání e-mail
  neslibuje. Skupině, která o přihláškách rozhoduje, jde upozornění jen s odkazem, bez jména a údajů.
- **Jak dlouho údaje zůstávají**: když spolek do 12 měsíců od odeslání přijetí nezaznamená, přihláška
  se i s prohlášením smaže. Přihláška přijatého člena se uchovává bez omezení, i po skončení členství,
  ale v evidenci členů, tabulce _Členové spolku_ na Disku spolku, kam lidé píšou i ručně;
  v Žádostech se po zápisu přijetí smaže. Po dobu členství uvidí každý s účtem na doméně v seznamu členů
  jen jméno a příjmení; ostatní údaje ne.
  V zálohách zůstává smazané nejdéle 5 dní. Dotazy ke zpracování osobních údajů chodí na `udaje@`.
- **Přihlášku a sken vidí jen členové skupiny**, kterou správce nastaví v Nastavení; správce sám ne.
  Porovnají údaje s prohlášením a ověří podpis, u žadatele mladšího 18 let i podpis zákonného
  zástupce. Věk se počítá ke dni odeslání. Údaje v přihlášce v aplikaci nejde změnit. Sken se otevírá v nové záložce v původní podobě.
- **Zapsat přijetí** může kdokoli z té skupiny po valném shromáždění. Zadá jen datum jeho rozhodnutí.
  Aplikace uloží prohlášení na sdílený disk spolku, zapíše řádek do tabulky členů, pošle žadateli
  e-mail a přihlášku u sebe smaže, v tomhle pořadí. V aplikaci to nejde vzít zpět; opravit údaje
  člena jde jen ručně v tabulce.
- **Když Google zápis nepřijme**, nic se nezměnilo a přihláška čeká dál. Když neodpoví, aplikace neví,
  jestli se poslední krok povedl (_Přijetí není potvrzené_); když přijme prohlášení a řádek ne, ví to
  (_Přijetí není dokončené_). Obojí může dokončit kdokoli ze skupiny, platí první zadané datum a nic
  se nezapíše dvakrát. Do té doby přihlášku nejde uzavřít a sama se nesmaže.
- **Když neodejde jen e-mail o přijetí**, člověk už členem v tabulce je. E-mail jde poslat znovu, nebo
  přihlášku dokončit bez něj, a tím ji smazat.
- **Uzavřít bez přijetí** může přihlášku kdokoli z té skupiny, třeba když přišla omylem nebo dvakrát.
  Přihláška se hned smaže i s prohlášením a nejde to vzít zpět. Aplikace se neptá na důvod a žadateli
  nic nepošle.
- **Stavy** jsou _Neověřená_, _Čeká_ a _Přijato_; _Přijato_ je vidět jen do chvíle, než odejde e-mail
  o přijetí.
- **Účet aplikace `zadosti.app@`** je účet, pod kterým aplikace uloží prohlášení přijatého na sdílený
  disk spolku a zapíše ho do tabulky členů. E-maily z něj nechodí. Připojí ho správce v Nastavení
  přihlášením přes Google, jednou, a může to udělat dřív, než mají přihlášky svou skupinu. Stavy:
  _Nepřipojeno_ (nikdy nebyl), _Připojeno_, _Odpojeno_ (Google ho přestal přijímat; proč, aplikace
  neví). Odpojit ho jde jen v Googlu. Bez něj nejde jen zapsat přijetí: přihlášky chodí a uzavřít
  je jde. Ostatních druhů žádostí se netýká.
- **Schránka `zadosti@`** je druhý účet aplikace: odcházejí z ní všechny e-maily Žádostí. Aplikace se
  k ní nepřihlašuje a nečte ji, a tak v Nastavení nemá stav ani tlačítko. Odpovědi na většinu e-mailů
  chodí jinam, podle druhu žádosti; e-mail s kódem a upozornění
  na žádost jiného druhu než o účet adresu pro odpověď nemají, a tak by odpověď přišla sem.

## Termíny: co se nesmí přejmenovat

| Termín                           | Význam                                                                                                                                                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **žádost**                       | Co žadatel pošle formulářem. Ne „požadavek“. „Přihláška“ je jen žádost o přijetí do redakce a o členství ve spolku.                                                                                                        |
| **účet**                         | Účet na doméně `@vednemesicnik.cz`. Ne „e-mail“, ne „schránka“, i když e-mail je jeho součást.                                                                                                                             |
| **správce**                      | Jediný účet z nasazení: mění Nastavení a vždy může rozhodovat o žádostech o účet. Ne „admin“, ne „administrátor“.                                                                                                          |
| **druh žádostí**                 | Žádosti o účet, o potvrzení o daru, o přijetí do redakce a o členství ve spolku. Každý druh má v panelu svou položku a v Nastavení svou skupinu.                                                                           |
| **skupina**                      | Skupina Google na doméně; její členové vidí žádosti jednoho druhu a rozhodují o nich.                                                                                                                                      |
| **přihláška do redakce**         | Žádost o přijetí do redakce. V seznamu, v e-mailech a v dialozích _přihláška_, ne _žádost_.                                                                                                                                |
| **zájemce**                      | Kdo poslal přihlášku do redakce. Ne „uchazeč“, ne „žadatel“.                                                                                                                                                               |
| **přihláška do spolku**          | Žádost o členství ve spolku. V seznamu a v e-mailech _přihláška_. Kdo ji posílá, je _žadatel_, ne „zájemce“.                                                                                                               |
| **prohlášení**                   | List A4 s údaji žadatele, který podepisuje a nahrává. Ne „formulář“, ne „sken“, dokud jde o papír.                                                                                                                         |
| **kód přihlášky**                | Označení odeslané přihlášky, `VDM-7K3Q-2P`. Nikdy jen _kód_: ten je z e-mailu.                                                                                                                                             |
| **šéfredakce**                   | Kdo přihlášky do redakce rozhoduje.                                                                                                                                                                                        |
| **přijmout**, **nepřijmout**     | Rozhodnutí o přihlášce do redakce. Ne „schválit“, ne „zamítnout“: jde o člověka.                                                                                                                                           |
| **soupiska redakce**             | Seznam lidí v redakci i mimo ni, vede ho Publikace. Ne „databáze“, ne „evidence“.                                                                                                                                          |
| **role**                         | Co člověk v redakci dělá, vždy v obou rodech: _Redaktorka/redaktor_.                                                                                                                                                       |
| **člen spolku**                  | Jeden ze dvou druhů žadatele.                                                                                                                                                                                              |
| **šéfredaktor(ka)**              | Druhý druh žadatele: vede redakci, členem být nemusí.                                                                                                                                                                      |
| **kontaktní e-mail**             | Adresa žadatele, na kterou mu aplikace píše. Není to adresa účtu, o který žádá.                                                                                                                                            |
| **kód**                          | Krátký kód z e-mailu, kterým žadatel potvrdí kontaktní e-mail.                                                                                                                                                             |
| **dar**, **dárce**               | Peníze poslané spolku na účet a ten, kdo je poslal. Ne „příspěvek“, ne „sponzor“.                                                                                                                                          |
| **potvrzení o daru**             | Listina pro daňové účely, kterou spolek dárci pošle z `dary@`. Ne „potvrzení o přijetí daru“, ne „doklad“.                                                                                                                 |
| **číslo účtu**, **účty**         | U darů bankovní účet dárce. Kde by se spletl s účtem na doméně, píše se _číslo účtu_.                                                                                                                                      |
| **přihlásit se**, **přihlášení** | Správce a členové skupin, přes Google. Žadatel se nepřihlašuje nikdy.                                                                                                                                                      |
| **přístup do správy**            | Kdo se smí přihlásit: správce a členové skupin. Účet na doméně ho sám nedává. Ne „oprávnění“.                                                                                                                              |
| **Zrušit**, **Zpět**             | Z formuláře v dialogu nebo z potvrzovacího dialogu se bez uložení vracíte tlačítkem _Zpět_. _Zrušit_ by mohlo znamenat zrušení žádosti. Při úpravě údajů na stránce přihlášky do spolku má odkaz název _Zpět bez uložení_. |

**Žadateli se neříká, že žádost vidí nebo vyřizuje _správce_**: o žádostech o účet rozhodují i
členové skupiny. Text pro žadatele mluví o tom, _kdo může rozhodovat o žádostech o účet_, nebo
o vyřízení bez podmětu, a manuál nazývá druhou část _Kdo žádosti vyřizuje_ (vlákno `7z9d880k`).
_Správce_ zůstává tam, kde jde o něj samotného: upozornění a odpovědi na e-mail o vyřízení.

## Stavy: přesná jména

Žádost o účet: _Neověřená_ (kód ještě nezadán), _Čeká_, _Založeno_, _Zamítnuto_. Žádost o potvrzení
o daru: _Neověřená_ a _Čeká_, vyřízením se maže. Přihláška do redakce: _Neověřená_, _Čeká_, _Přijato_,
_Nepřijato_. Přihláška do spolku: _Neověřená_, dokud nepřijde podepsané prohlášení, _Čeká_ a _Přijato_,
než odejde e-mail o přijetí; vyřízením se maže. Ve správě neověřené žádosti nejsou; po dni se smažou, přihláška do spolku s ověřeným e-mailem po 30 dnech.

## Jméno aplikace

Jméno _Žádosti_ se srazí s termínem _žádost_ (vlákno `w1a81ff0`). Proto:

- **Jméno stojí tam, kde čtenář hledá aplikaci**: značka v panelu (_Žádosti_), záložka
  (_Žádosti o účet · Žádosti_), přihlášení (_Přihlášení do Žádostí_), odesílatel e-mailů
  (_Žádosti Vedneměsíčník_), přechod z jiné aplikace.
- **Kde by se jméno četlo jako obecné slovo, píše se _aplikace Žádosti_** a skloňuje se jen
  _aplikace_: _Vraťte se do aplikace Žádosti._
- **Uvnitř textu stačí _aplikace_** se slovesem v jednotném čísle: _Po vyřízení žádosti vám
  aplikace pošle výsledek._
- Seznam žádostí se v panelu a v nadpisu jmenuje podle druhu: _Žádosti o účet_, _Potvrzení
  o daru_, _Přihlášky do redakce_ a _Přihlášky do spolku_.

## Hlas

- **Aplikace vyká** a mluví neosobně, bez omluv. Nemá já ani osobnost.
- **E-maily mluví za spolek** a smějí mít _my_. Hlášky aplikace _my_ nemají.
- **Text nese to, co čtenář potřebuje teď.** Co mu později řekne jiné místo (další e-mail, další
  obrazovka), text neohlašuje.
- **Chybová věta začíná tím, co udělat.** Když udělat nejde nic, řekne, co platí.
- **Nikdy nepojmenuje stroj.** Žádný server, token, databáze, relace, OAuth, ani proměnná nasazení
  (`ADMIN_EMAIL`).
- **Aplikace nezná rod.** O správci ví jen adresu a po přihlášení jméno z Googlu. Věta o něm
  nesmí rod ani pád jména odhadovat: _přidáno 1. 12. 2026_, ne _přidala_.
- **Aplikace ví, že e-mail odešel, ne že došel.**
- Kratší vyhrává, ale nikdy za cenu tvrzení, které není pravda.

## Formáty a typografie

- Datum `1. 12. 2026`, čas `9:12`, i v seznamech a poznámkách; měsíc slovem se nepíše.
- Před časem se píše „ve“ u hodin 2, 3, 4, 12, 13, 14 a 20–23, jinak „v“: _Odhlášeno ve 14:38_,
  _v 9:12_. Konvence Publikace, kterou Žádosti přebírají (`20u`).
- Pomlčka ve větě je em dash `—` s mezerami. Uvozovky české „…“.
- Jednopísmenná předložka nebo spojka (_v, s, k, z, o, u, a, i_) zůstává na řádku se slovem za
  ní. Zařídí to aplikace, v textu se píše obyčejná mezera. Jméno nebo adresa, které někdo zadal,
  zůstávají, jak je zadal.

## Co v otázce nikdy nebude

Žádná skutečná data. Jména jsou vymyšlená a repozitář je veřejný. Adresy stojí na dvou doménách
`.test`, které nikdo nezaregistruje a na které žádný e-mail nedojde:

- **`vednemesicnik.test`** pro spolek: správce, založené účty, skupiny. Ve
  skutečnosti přihlášení pustí jen `@vednemesicnik.cz`.
- **`external.test`** pro všechny zvenku: kontaktní e-maily žadatelů.

Když v otázce uvidíš něco, co vypadá jako skutečný záznam, **je to nález** — řekni to.

## Jak má vypadat odpověď

- **Dvě nebo tři varianty**, ne jedna. U každé, co získává a co obětuje.
- **Termín se smí napadnout, ale musí se pojmenovat** — a s důvodem.
- Když věta nemůže být pravdivá a krátká zároveň, **řekni to** a nech rozhodnout.
- Když otázka nenese kontext, který by odpověď rozhodl, **zeptej se** místo hádání.
