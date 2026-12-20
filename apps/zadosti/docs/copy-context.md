# Kontext pro copywriting

Tenhle text je jediná věc, kterou copywriter o aplikaci ví, aniž by se ho někdo ptal. Je **jen ke
čtení** — je to popis toho, co aplikace dělá (podle návrhu; část z toho už aplikace umí), a přepsat
ho znamená přepsat aplikaci, ne text.

Vede se v repozitáři jako `docs/copy-context.md` a copywriter ho dostává **celý v otevíracím tahu
každého vlákna**: jeho nástroje `ask_*` neotevírají soubory. Když si všimneš, že něco tady nesedí
s tím, co ti přišlo v otázce, **je to nález**: řekni to, neopravuj to.

## Co je to za aplikaci

Žádosti jsou aplikace spolku Vedneměsíčník na `zadosti.vednemesicnik.cz`, kde lidé žádají o účet
na doméně `@vednemesicnik.cz`. Dřív se jmenovala Účty; jméno je připravené na další druhy žádostí
(o potvrzení o daru, přihlášky), které aplikace zatím neumí, a text je nikde neslibuje. Účet je pracovní identita spolku: e-mail, Disk, Kalendář a přihlášení
do jeho aplikací. Mají ho **členové spolku** a **šéfredaktoři**, ať jsou členy, nebo ne.

Nový člen dostane účet při přijetí, bez žádosti, mimo tuhle aplikaci. Aplikace je pro zbytek: pro
člena, kterému účet nikdo nezaložil, a pro šéfredaktora, který členem být nemusí.

- **Žadatel** se nepřihlašuje. Na veřejné stránce vyplní jméno, kontaktní e-mail, jestli je člen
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
- **O žádostech každého druhu rozhodují členové jeho skupiny Google**, kterou správce nastaví
  v Nastavení. Zatím je jediný druh, _žádosti o účet_; jeho skupina je nepovinná a správce o nich
  může rozhodovat vždy, se skupinou i bez ní. Členové skupiny se přihlásí stejně jako správce, vidí
  jen žádosti druhů, jejichž skupinu mají, a rozhodují o nich; Nastavení nevidí. Správce sám nemá
  přístup k dalším druhům, až přibudou. Píše se vždy _rozhodovat o žádostech_, ne _rozhodovat
  žádosti_ (vlákno `mjplg0ph`). Členství se ptá služby členství spolku; když neodpoví, aplikace žádosti toho druhu
  neukáže a řekne to.
- **Žadatel se dozví, jak to dopadlo**: e-mailem, když je účet založený, nebo když je žádost
  zamítnutá, s důvodem zamítnutí v původním znění. Kdo žádost vyřídil, se nedozví; odpovídá na adresu
  pro upozornění.

**Aplikace účet nezakládá.** Nevidí do administrace Googlu, neví, jestli je adresa volná, a nezná
evidenci členů. První heslo doručí Google, ne aplikace. Adresu, kterou správce v administraci
Googlu založí, aplikace nezná: nikde se na ni neptá a nikam ji nepošle. Text proto nikdy neslibuje,
že aplikace účet založí nebo že něco ověří v Googlu, a netvrdí, co přesně Google v e-mailu
s přihlašovacími údaji pošle.

Upozornění na novou žádost jde na **adresu pro upozornění**, což je vždy adresa správce z nasazení
(dnes `admin@`). Na tutéž adresu odpovídají žadatelé, když odpoví na e-mail o vyřízení žádosti;
e-mail s kódem žádnou adresu pro odpověď nemá.

## Termíny: co se nesmí přejmenovat

| Termín                           | Význam                                                                                                            |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **žádost**                       | Co žadatel pošle formulářem. Ne „požadavek“, ne „přihláška“.                                                      |
| **účet**                         | Účet na doméně `@vednemesicnik.cz`. Ne „e-mail“, ne „schránka“, i když e-mail je jeho součást.                    |
| **správce**                      | Jediný účet z nasazení: mění Nastavení a vždy může rozhodovat o žádostech o účet. Ne „admin“, ne „administrátor“. |
| **druh žádostí**                 | Žádosti o účet a později další. Každý druh má v panelu svou položku a v Nastavení svou skupinu.                   |
| **skupina**                      | Skupina Google na doméně; její členové vidí žádosti jednoho druhu a rozhodují o nich.                             |
| **člen spolku**                  | Jeden ze dvou druhů žadatele.                                                                                     |
| **šéfredaktor(ka)**              | Druhý druh žadatele: vede redakci, členem být nemusí.                                                             |
| **kontaktní e-mail**             | Adresa žadatele, na kterou mu aplikace píše. Není to adresa účtu, o který žádá.                                   |
| **kód**                          | Krátký kód z e-mailu, kterým žadatel potvrdí kontaktní e-mail.                                                    |
| **adresa pro upozornění**        | Kam jde upozornění na novou žádost a kam odpovídají žadatelé. Je to adresa správce; mění se jen nasazením.        |
| **přihlásit se**, **přihlášení** | Správce a členové skupin, přes Google. Žadatel se nepřihlašuje nikdy.                                             |
| **přístup do správy**            | Kdo se smí přihlásit: správce a členové skupin. Účet na doméně ho sám nedává. Ne „oprávnění“.                     |

**Žadateli se neříká, že žádost vidí nebo vyřizuje _správce_**: o žádostech o účet rozhodují i
členové skupiny. Text pro žadatele mluví o tom, _kdo může rozhodovat o žádostech o účet_, nebo
o vyřízení bez podmětu, a manuál nazývá druhou část _Kdo žádosti vyřizuje_ (vlákno `7z9d880k`).
_Správce_ zůstává tam, kde jde o něj samotného: upozornění a odpovědi na e-mail o vyřízení.

## Stavy: přesná jména

Žádost: _Neověřená_ (kód ještě nezadán), _Čeká_, _Založeno_, _Zamítnuto_. Ve správě jsou jen ty,
které čekají nebo jsou vyřízené; neověřená žádost se po dni smaže.

## Jméno aplikace

Jméno _Žádosti_ se srazí s termínem _žádost_ (vlákno `w1a81ff0`). Proto:

- **Jméno stojí tam, kde čtenář hledá aplikaci**: značka v panelu (_Žádosti_), záložka
  (_Žádosti o účet · Žádosti_), přihlášení (_Přihlášení do Žádostí_), odesílatel e-mailů
  (_Žádosti Vedneměsíčník_), přechod z jiné aplikace.
- **Kde by se jméno četlo jako obecné slovo, píše se _aplikace Žádosti_** a skloňuje se jen
  _aplikace_: _Vraťte se do aplikace Žádosti._
- **Uvnitř textu stačí _aplikace_** se slovesem v jednotném čísle: _Po vyřízení žádosti vám
  aplikace pošle výsledek._
- Seznam žádostí se v panelu a v nadpisu jmenuje _Žádosti o účet_; každý další druh žádostí
  dostane svou položku a svůj nadpis.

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

- **`vednemesicnik.test`** pro spolek: správce, založené účty, adresu pro upozornění. Ve
  skutečnosti přihlášení pustí jen `@vednemesicnik.cz`.
- **`external.test`** pro všechny zvenku: kontaktní e-maily žadatelů.

Když v otázce uvidíš něco, co vypadá jako skutečný záznam, **je to nález** — řekni to.

## Jak má vypadat odpověď

- **Dvě nebo tři varianty**, ne jedna. U každé, co získává a co obětuje.
- **Termín se smí napadnout, ale musí se pojmenovat** — a s důvodem.
- Když věta nemůže být pravdivá a krátká zároveň, **řekni to** a nech rozhodnout.
- Když otázka nenese kontext, který by odpověď rozhodl, **zeptej se** místo hádání.
