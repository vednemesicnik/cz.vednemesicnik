# Kontext pro copywriting

Tenhle text je jediná věc, kterou copywriter o aplikaci ví, aniž by se ho někdo ptal. Je **jen ke
čtení** — je to popis toho, co aplikace dělá (podle návrhu; část z toho už aplikace umí), a přepsat
ho znamená přepsat aplikaci, ne text.

Vede se v repozitáři jako `docs/copy-context.md` a copywriter ho dostává **celý v otevíracím tahu
každého vlákna**: jeho nástroje `ask_*` neotevírají soubory. Když si všimneš, že něco tady nesedí
s tím, co ti přišlo v otázce, **je to nález**: řekni to, neopravuj to.

## Co je to za aplikaci

Publikace je aplikace redakce studentského časopisu Vedneměsíčník na `publikace.vednemesicnik.cz`.
Provází jedno vydání od založení po podklady pro tisk:

- **Šéfredakce** (pár lidí, přihlášení přes Google) zakládá vydání, posílá redakci odkazy,
  zakládá skupiny obrazových děl, vidí, kde je který článek a dílo, a rozhoduje o odpovědích,
  kterým systém nerozuměl.
- **Redakce** se nepřihlašuje. Dostane od šéfredakce odkaz a jím založí článek. Otevírá ho
  většinou na telefonu ve vestavěném prohlížeči messengeru. Kudy odkaz přišel, aplikace neví: společná
  skupina redakce být nemusí, takže ji žádný text nejmenuje.
- **Poskytovatel děl** (autor článku, ilustrátor, fotograf) je ten, kdo vyplňuje formulář na nahrání
  obrazových děl: uvede v něm **své** jméno a e-mail, díla nahraje a odpovědí na e-mail dá souhlas
  s licencí. Stránka ho proto oslovuje. Autorem děl být nemusí: autora píše ke každému dílu zvlášť,
  a když dílo vytvořil sám, uvede tam sebe. Jméno poskytovatele stojí v záznamu o licenci a po
  odeslání už opravit nejde, takže ho stránka po odeslání i žádost o souhlas ukazují. Když je
  špatně, poskytovatel to napíše do odpovědi místo „Souhlasím“ a šéfredakce dávku zahodí.
- **Korektoři** jsou pevná skupina lidí s vlastní skupinou Google. Přihlašují se přes Google
  stejně jako šéfredakce a vidí jen stránku **Korektura** přes všechna otevřená vydání: vezmou si
  korekturu článku, mohou ji zrušit a hotovou korekturu zakončí označením finální verze. Ostatní
  obrazovky aplikace je odmítnou. Od aplikace
  dostávají kvůli korektuře jediný e-mail, **ranní přehled**: jednou denně,
  obvykle krátce po 7:00, a jen v den, kdy přibylo nové předání nebo šéfredakce zrušila předání, o kterém už
  korektoři z přehledu věděli. Přehled pak nese i články, které stále čekají na korekturu.
  Adresu korektorů nastavuje a mění jen správce v Nastavení › Korektura. Ta adresa určuje i to,
  kdo se jako korektor přihlásí. Dokud chybí, předání se zapíše, jen přehled neodejde a žádný
  korektor se nepřihlásí.
- **Změny Nastavení** se zapisují samy, se jménem a časem: přidaný a odebraný účet nebo skupina v Přístupu,
  kdo se stal správcem a kdo jím přestal být, adresa korektorů a připojení účtu Publikace. Vidí je jen
  správce a smazat je nejde. Účet může připojit kdokoli ze šéfredakce, u toho řádku tedy může stát
  i někdo, kdo správcem není.

Psaní a korektura probíhají v dokumentu Google, mimo aplikaci. Kdo text dopíše (autor nebo
redaktor), **dá vědět šéfredakci** a ta článek v detailu vydání **předá ke korektuře**: článek je
pak _Dopsáno_. Omyl šéfredakce napraví _Zrušit předání_. Po kliknutí nic neodchází, korektoři se
o předání dozvědí z ranního přehledu, a proto obojí jde hned vrátit. Korektor si článek vezme na
stránce Korektura (_Vzít si korekturu_) a omyl napraví _Zrušit korekturu_; i to jde hned vrátit.
Hotovou korekturu korektor zakončí na téže stránce krokem _Označit finální verzi…_, jediným s
dialogem: aplikace uloží dokument jako PDF, každému autorovi zapíše redakční doložku _Čeká na odeslání_
a článek je _K souhlasu_. Dokud je v dokumentu nevyřešený návrh úpravy, i jen formátování, aplikace nic
neuloží a dialog řekne, ať o přijetí nebo odmítnutí požádá redaktora nebo autora: PDF by návrhy ukázalo, text pro grafika ne.
Že tam nějaký je, ví; kolik jich je a čí jsou, neví. Návrhy píše nejčastěji sám korektor a **rozhoduje o nich
redaktor nebo autor**. Kdo verzi označuje, sám rozhodne jen o tom, co mu přísluší: žádný text korektora nesmí
poslat, aby přijal vlastní návrhy bez nich. Slovo _vyřešit_ v dialogu nestojí, protože tak Dokumenty říkají kroku u komentářů. Komentáře označení nebrání.
Šéfredakce smí krok udělat za korektora. Kliknutí samo nic neposílá:
e-mail s PDF a doložkou pošle autorům úloha na pozadí, která začíná každou hodinu ve 20. a 50. minutě.
Dokud s odesíláním nezačne, jde krok zrušit (_Zrušit finální verzi_). Pak už to nejde.
Dokument nese jen text: v dokumentech vydání z aplikace není žádné menu, odkaz ani doplněk, takže
text, který autor čte, žádnou položku v dokumentu nejmenuje.

Souhlas s finální verzí textu i s užitím děl se dává **odpovědí přesně „Souhlasím“** na e-mail.
Jiná odpověď jde ke kontrole šéfredakci. Autor článku tím souhlasí s **redakční doložkou**
v e-mailu, tedy nejen s textem finální verze: i s jejím zveřejněním, s licencí pro časopis,
s jazykovými úpravami a zkrácením a s tvarem jména v podpisu.

**Komentáře a návrhy úprav** v dokumentu píše kdokoli, kdo ho má otevřený, nejčastěji při
korektuře, až je text dopsaný. Autorům o nich chodí souhrnný e-mail, a jen když v některém jejich
článku přibylo něco nového: co přibude mezi dvěma běhy úlohy, spojí do jednoho. Kolikrát denně
úloha běží, texty pro autora neříkají. E-mail říká, _že_ v článku přibyly komentáře,
odpovědi nebo návrhy úprav, ne _co_ v nich je: u každého článku má odkaz do dokumentu. Komentáře
a odpovědi autorů článku do něj nejdou; návrhy úprav autora nemají, takže jdou všechny. Tomu
všemu e-mail říká **připomínky**.

**Soupisku redakce** vede šéfredakce na stránce **Redakce**: jméno, role, e-mailové adresy, od kdy
je člověk v redakci a jestli v ní je, nebo už ne. Kdo skončí, zůstane v soupisce jako člověk _mimo
redakci_ a při návratu se jen vrátí. **Každá adresa patří v soupisce jen jednomu člověku**, v redakci i mimo
ni. Jeden člověk jich může mít víc, nebo žádnou. Soupiska nikomu nedává přístup do aplikace a její změna nikomu nic nepošle.
Na žádost o výmaz z ní správce člověka odebere.

**Dotaz, jestli člověk s Vedneměsíčníkem pokračuje,** chodí dvakrát ročně, v březnu a v září, jen tomu, kdo
v poslední době neposlal článek ani díla, není nový a na minulý dotaz neodpověděl. Kdo jen koriguje, sází
nebo vede časopis, ho tak dostane jednou za rok, i když pracuje pořád: dotaz proto nesmí znít jako výtka.
Na odpověď má v aplikaci stránku. Otevře ji odkaz
z e-mailu, bez přihlášení, a každý odkaz nese jednu odpověď: _Chci pokračovat_, _Odcházím_, nebo v oznámení o vyřazení
_Chci se vrátit_. Tlačítko odchodu se jmenuje _Potvrdit odchod_. Stránka zdraví, říká, proč se ptáme, a děkuje za
odpověď; stejný tón mají mít i e-maily.
Samotné otevření odkazu nic nezapíše, platí až tlačítko na stránce. Kdo odejde, je mimo redakci, ale
zůstane v soupisce i s adresami. Kdo neodpoví, tomu Publikace pošle připomínku po 28 a po 56 dnech a po 77
dnech **poslední upozornění**, že ho přestane počítat do týmu. Bez odpovědi ho 84. den vyřadí a pošle mu oznámení
s odkazem, kterým se do 30 dní vrátí sám. Nikoho nevyřadí, dokud poslední upozornění neodešlo aspoň 7 dní předem.
Po delším výpadku pošle jen ten e-mail z řady, který je zrovna na řadě, takže některý předchozí mohl chybět. Rozesílá
je úloha na pozadí každý den v 9:00. **Tázanému neříkáme, že je
nebo není „v redakci“:** korektorka, grafik nebo ilustrátorka se tak vidět nemusí. _V redakci_ a _mimo
redakci_ jsou stavy, které vidí šéfredakce; tázanému říkáme, že je, nebo není součástí **týmu
Vedneměsíčníku**, kam patří i lidé bez role.

Šéfredakce má k dotazu stránku **Kdo pokračuje** (`/newsroom/activity`), kam vede „⋯“ na stránce Redakce. Má pět filtrů:
_Čeká se na odpověď_, _Nejde se zeptat_ (chybí adresa, nebo se odeslání nepotvrdilo), _Pokračuje_, _Mimo redakci_ a _Bez
dotazu_ (koho Publikace vynechala a proč). Kdo odpoví e-mailem nebo osobně, o tom Publikace neví: někdo ze šéfredakce to
zapíše tlačítkem **Zapsat, že pokračuje**, jinak Publikace člověka vyřadí. Když někomu odešlo poslední upozornění, stojí
nad soupiskou upozornění, kolik lidí a kdy bude mimo redakci. Tyhle texty čte jen šéfredakce, takže o redakci mluvit smějí.
Proč se odeslání nepotvrdilo, aplikace neví: adresa může být špatná, nebo měla výpadek pošta.

Podle soupisky ukazuje **stránka redakce na webu** (`/editorial-board`) jména lidí v redakci, pod
každou jejich rolí a nic víc: žádnou adresu ani datum. Kdo roli nemá, na webu není. Změna se tam
projeví do hodiny.

**Role** vede správce na stránce **Role redakce** (`/newsroom/roles`): přidá je, přejmenuje, seřadí, změní
jim označení na webu (nadpis, pod kterým lidé s rolí na webu stojí) a odebere roli, kterou nikdo nemá.
Pořadí rolí v Publikaci je i jejich pořadí na webu. Přejmenovaná role lidem zůstane.

**Návrhy** do soupisky vznikají samy z adres autorů článků a poskytovatelů obrazových děl za
posledních 12 měsíců. Stránka Redakce je ukáže pod filtrem _Návrhy_, jednou za každou adresu.
Příspěvek navrhne toho, kdo ho poslal, když přišel po posledním slovu soupisky o něm:

- adresu v soupisce nikdo nemá: navrhne se **nový člověk**;
- adresu má někdo, kdo je v redakci: nenavrhne se nikdo;
- adresu má někdo mimo redakci a příspěvek přišel po dni odchodu (když ho soupiska nezná, tak
  kdykoli za těch 12 měsíců): navrhne se **návrat**. Co člověk poslal před odchodem, ho nenavrhne.

U návrhu nového člověka má šéfredakce kroky _Přidat nového člověka…_, _Přidat e-mail někomu ze
soupisky…_ a _Vyřadit návrh_. U návratu jen _Vrátit do redakce_, které vrátí majitele adresy i s rolemi,
které měl, a _Vyřadit návrh_: adresu nikdo jiný dostat nemůže, dokud ji majitel má. Nikdo se
nedostane na web, dokud ho šéfredakce nepřidá nebo nevrátí, a ani pak, když nemá roli. Vyřazení
platí 12 měsíců pro stejný druh příspěvku: kdo byl vyřazený s článkem, toho další článek znovu
nenavrhne, obrazová díla ano. Návrh nikomu nic neposílá a dotyčný o něm neví.

## Termíny: co se nesmí přejmenovat

| Termín                          | Význam                                                                                                                                                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **vydání**                      | Připravované číslo časopisu, `VDM_2026_5`. Ne „číslo“: to je na webu hotový výtisk.                                                                                                                                                     |
| **článek**                      | Text s autory a dokumentem Google.                                                                                                                                                                                                      |
| **skupina obrazových děl**      | Obrázky k více textům, které nepatří k jednomu článku. Obálku ani zadní stranu časopis neilustruje.                                                                                                                                     |
| **obrazové dílo**, **dílo**     | Jeden nahraný obrázek. V nadpisech „obrazová díla“, v běžné větě „dílo“.                                                                                                                                                                |
| **poskytovatel**                | Kdo vyplňuje formulář, nahrává díla a dává souhlas. **Autor díla** je jen jméno do podpisu.                                                                                                                                             |
| **souhlas**                     | Odpověď „Souhlasím“ na e-mail. Nikdy „schválení“ pro to, co dělá autor.                                                                                                                                                                 |
| **redakční doložka**            | Text v e-mailu s finální verzí, se kterým autor souhlasí. Viz níže.                                                                                                                                                                     |
| **podklady pro tisk**           | Složka pro grafika se schválenými texty a díly. Viz níže.                                                                                                                                                                               |
| **odkaz**                       | Adresa, která umí jednu věc: založit článek, nahrát díla, nebo odpovědět na dotaz, jestli člověk s Vedneměsíčníkem pokračuje.                                                                                                           |
| **šéfredakce**                  | Lidé s přístupem do aplikace. Ne „administrátor“, ne „admin“.                                                                                                                                                                           |
| **správce**                     | Šéfredaktor, který smí měnit přístup. Má _oprávnění správce_, ne „roli správce“. Ne „admin“.                                                                                                                                            |
| **správce domény**              | Kdo spravuje účty a skupiny v Google Workspace. Jiný člověk a jiná role než správce aplikace.                                                                                                                                           |
| **přístup**                     | Kdo se smí přihlásit: jmenované účty a skupiny Google. Ne „oprávnění“.                                                                                                                                                                  |
| **připojit**, **připojení**     | Trvalé spojení aplikace s účtem `publikace.app@`. Ne „přihlásit“: to dělá šéfredakce.                                                                                                                                                   |
| **soupiska**                    | Seznam lidí redakce na stránce Redakce, i těch mimo ni. Ne „seznam členů“, ne „databáze“.                                                                                                                                               |
| **v redakci**, **mimo redakci** | Dva stavy člověka v soupisce. Ne „aktivní“, ne „bývalý“.                                                                                                                                                                                |
| **role**                        | Co člověk v redakci dělá, v obou rodech: _Redaktorka/redaktor_. Seznam rolí vede správce.                                                                                                                                               |
| **označení na webu**            | Nadpis oddílu na stránce redakce na webu, pod kterým stojí lidé s danou rolí: _Redakce_. Víc rolí smí mít stejné.                                                                                                                       |
| **návrh**                       | Adresa, ze které něco přišlo a kterou v soupisce nemá nikdo, kdo je v redakci: nový člověk, nebo návrat. Dotyčný o nic nežádal.                                                                                                         |
| **odebrat ze soupisky**         | Trvalý výmaz záznamu, jen na žádost. Odchod z redakce se jím neřeší. Adresa od nedávného příspěvku se drží ještě 12 měsíců, aby Publikace člověka nenavrhla kvůli tomu, co poslal před výmazem. Co pošle potom, ho navrhne jako nového. |
| **Zrušit**, **Zpět**            | Z formuláře nebo potvrzovacího dialogu se bez uložení vracíte tlačítkem _Zpět_. Totéž platí pro rozepsanou odpověď před odesláním. _Zrušit_ lze předání, korekturu, finální verzi, nahrávání nebo hledání.                              |

**Podklady pro tisk** plní úloha na pozadí _Podklady pro tisk_, každou hodinu v půl. Text o podkladech
slibuje jen to, co úloha dělá: při každém běhu aktuální názvy, poznámky pro grafika a díla se souhlasem. Do složky kopíruje
schválené texty, tedy poslední verzi, se kterou souhlasili všichni autoři, a díla se souhlasem.
Text upravený po schválení zůstává ve složce v poslední schválené verzi, **pokud tam už byl**: když se dokument
změní dřív, než ho úloha poprvé zkopíruje, ve složce není žádný a dostane se tam až nová verze se souhlasem všech.
Když úloha takhle nestihne zkopírovat až novější schválenou verzi, zůstává ve složce **starší**, kterou už zkopírovala
dřív: autoři s ní kdysi souhlasili, ale poslední schválená to není. O kolik verzí je starší, aplikace neříká.
Text dokumentu, který Google aplikaci celý nepopíše (viz výjimku níže), se do složky dostane až při druhé aktualizaci po
schválení, protože aplikace mezitím čeká, jestli se neukáže pozdní úprava; ostatní texty hned při první. Návrh úpravy schválení neruší, ani otevřený, ani
odmítnutý: _Upraveno po schválení_ je článek, až když se změní text nebo formátování, tedy i přijetím návrhu. Výjimka: v dokumentu,
kde je něco, co Google aplikaci celé nepopíše (obrázek, kresba, rovnice, zaškrtávací seznam), se počítá i pouhý návrh. Zpátky do
_Schváleno_ se sám nevrátí. Aplikace ví jen to, co
si úloha naposledy zapsala: detail vydání ukazuje počty z posledního zápisu a začátek poslední úplné aktualizace,
ne živý obsah složky. Aktualizace, která neprošla celá, mohla počty změnit, čas ne. Běhu úlohy se tam říká _aktualizace_, protože slovo _běh_ patří jen na stránku _Úlohy na pozadí_. Uzavřené vydání úloha přeskakuje.

**Skupina Google v Přístupu** neznamená, že se přihlásí každý její člen. Přihlásí se jen člen,
který má účet na doméně redakce; skupina může mít i členy s jinou adresou a ti se nepřihlásí nikdy.
Věta o skupině proto netvrdí, že _členové mají přístup_. Skupina má název z Google Workspace, který
aplikace přebírá, jak je, a nezná ho vždy; bez něj ji jmenuje adresou.

**Co aplikace smí dělat s Diskem účtu `publikace.app@`** se neříká přístupem ani oprávněním, ale
činností: _povolit aplikaci pracovat se soubory na Disku_. _Povolení_ pak odkazuje jen na tuto
činnost. _Přístup_ zůstává jen pro to, kdo se smí přihlásit.

**Redakční doložka** má dva významy a oba se jmenují stejně:

- **Text v e-mailu**, který dostane každý autor článku s PDF finální verze. Autor jím potvrzuje,
  že se s verzí seznámil a souhlasí s jejím zveřejněním, že je autorem a nikdo jiný nemá k dílu
  práva, která by užití bránila, že spolku dává bezúplatnou nevýhradní licenci (tisk, web,
  archiv, sociální sítě), že souhlasí s jazykovými úpravami a zkrácením a s uvedením jména
  v daném tvaru. Je to licence a její znění zůstává slovo od slova; kolem ní se
  smí měnit jen převod do vykání.
- **Záznam souhlasu jednoho autora.** Každý autor má k článku svou doložku se stavem (_Čeká
  na odeslání_, _Čeká na odpověď_…; v Evidenci se první jmenuje _K odeslání_). V Evidenci je list _Redakční doložky_ s řádkem za každého
  autora a rozbalený řádek článku v detailu vydání ukazuje doložky autorů po jednom.

## Stavy: přesná jména

Štítky, jak je aplikace ukazuje (zdroj pravdy je stránka `01 Stavy a souhlasy` v návrhu):

- Článek: _Píše se_, _Dopsáno_, _Korektura_, _K souhlasu_, _Ke kontrole_, _Schváleno_, _Upraveno
  po schválení_, _Chyba_. _Dopsáno_ znamená, že je článek předaný ke korektuře a žádný korektor
  zatím neoznačil, že na něm pracuje. _Korektura_ znamená, že korektura probíhá. _K souhlasu_
  znamená, že finální verze jde autorům a čeká se na „Souhlasím“ od každého z nich.
- Obrazové dílo: _Zpracovává se_, _U poskytovatele_, _Ke kontrole_, _Schváleno_, _Chyba_.
- Vydání: _Nedokončené_, _Aktivní_, _Uzavřené_.

V Evidenci (tabulka na Disku) mají stavy jiná jména (_Rozpracováno_, _Čeká na odpověď_,
_Souhlas udělen_…). Šéfredakce je zná z tabulky; aplikace je v textu nepoužívá, kromě míst, kde
výslovně mluví o tabulce. Výjimka: _Dopsáno_ se v Evidenci jmenuje stejně.

## Hlas

- **Aplikace vyká** a mluví neosobně, bez omluv. Nemá já ani osobnost.
- **E-maily a stránky z odkazu mluví za redakci** a smějí mít _my_ („Na ‹e-mail› jsme vám
  poslali žádost o souhlas.“). Hlášky aplikace _my_ nemají.
- **E-maily vykají, ale přátelsky.** Čtou je členové redakce, se kterými se známe, a zároveň
  mluví za časopis: tón je slušný, reprezentativní a trochu formální, ne úřední. Začínají „Dobrý
  den“ jako e-maily v návrhu: uvítání autorů, žádost o souhlas s díly, e-maily korektorům,
  finální verze s redakční doložkou.
- **Text nese to, co čtenář potřebuje teď.** Platí pro e-mail, obrazovku, stránku z odkazu,
  toast i nápovědu u pole. Teď potřebuje dvojí: co ovlivní rozhodnutí, které právě dělá, a co ho
  dovede k místu, kde dostane další informace. O tom, co ho čeká dál, rozhoduje jedna otázka:
  **řekne mu to později jiné místo, až to bude potřebovat?**
  - **Ano** (další e-mail, jiná obrazovka, krok, na který teprve dojde): text to neohlašuje.
    Pozdější místo to řekne samo, až je na řadě. Uvítání autora proto nepopisuje finální verzi
    ani odpověď „Souhlasím“; o tu požádá až e-mail s finální verzí. Toast po kliknutí neslibuje
    e-mail, který odejde až zítra.
  - **Ne**: text to řekne celé hned, protože jinde to čtenář neuslyší. Hláška u _Spustit teď_
    proto říká, že opakovaný přehled může přijít podruhé, a nápověda u adresy korektorů, že
    další přehled jde na novou adresu, i když se spustí ručně.
- **Aplikace ví, že e-mail odešel, ne že došel.** Věta smí říct _odešel_, nikdy _korektoři
  dostali_ ani _vědí_. A když se e-mail vrátí jako nedoručitelný, neprokazuje to špatnou adresu:
  skupina Google může odmítat zprávy z `publikace@`, i když adresa platí.
- **Chybová věta začíná tím, co udělat**: _Zkraťte název na nejvýš 200 znaků._, _Vyberte obrázek
  do 15 MB — ples.tif má 22 MB._ Výjimka: když udělat nejde nic, věta řekne, co platí.
- **Nikdy nepojmenuje stroj.** Žádná tabulka, řádek, server, token, metadata. Výjimka:
  **Registr** a **Evidence** jsou dokumenty, které šéfredakce zná jménem a v nichž dohledává
  licence, takže se smějí jmenovat, i jako tabulky, když se o nich mluví jako o dokumentu. Totéž
  platí o **tabulce redakce**, dokud existuje, když jde o výmaz údajů. Popis
  vnitřního provozu (fronta, zápis, přepis) tuhle výjimku nemá. Skutečný ovládací prvek se
  jmenuje přesně, jak se jmenuje, i se zakázaným slovem.
- **Aplikace nezná rod.** O člověku ví jen adresu a po přihlášení jméno z Googlu. Věta o něm nesmí
  rod ani pád jména odhadovat: _Účet přidán 10. 11. 2026_, ne
  _přihlásila se_, ne _Odebrat Jakuba?_
- **Čas dalšího běhu každé úlohy aplikace zná přesně, protože je všechny spouští sama**: žádosti
  a odpovědi u článků každých 30 minut, vždy ve 20. a 50. minutě, odpovědi k obrazovým dílům vždy
  v 10. a 40. minutě, podklady pro tisk každou hodinu v půl, připomínky ke článkům každé tři hodiny
  od 0:00, ranní přehled v 7:00 a dotaz, kdo pokračuje, v 9:00. Když v tu chvíli aplikace neběží,
  spustí je po startu, přehled nejpozději do 12:00 a dotaz do 21:00, jinak až další ráno. U úlohy,
  která se neozývá, aplikace žádný další běh neslibuje: ví, že úloha neproběhla, ne proč.
- **Slovo _běh_ patří jen na stránky úloh.** Jinde věta říká, co úloha dělá: _další aktualizace
  v 9:30_, _další čtení v 9:40_.
- Kratší vyhrává, ale nikdy za cenu tvrzení, které není pravda.

## Formáty a typografie

- Datum v aplikaci `14. 11. 2026`, čas `9:12`. V e-mailech totéž. V aktuálním roce smí rok
  odpadnout: _zjištěno 14. 11. v 8:12_, _naposledy 10. 11._
- Před časem se píše „ve“ u hodin 2, 3, 4, 12, 13, 14 a 20–23, jinak „v“: _ve 2:15_, _ve 13:30_,
  _ve 21:47_, _v 9:12_, _v 18:04_. Platí v aplikaci i v e-mailech. Je to konvence Publikace, ne
  obecné pravidlo češtiny.
- Počet souhlasících autorů se píše _souhlas N z/ze M autora/autorů_. „Ze“ se píše při M = 2, 3,
  4, 6 a 7, jinak „z“, protože rozhoduje výslovnost čísla ve 2. pádě („ze dvou“, „z pěti“). Při
  M = 1 je tvar „autora“, při M = 2 až 10 „autorů“: _souhlas 0 z 1 autora_, _souhlas 1 ze 2
  autorů_, _souhlas 2 z 5 autorů_. N tvar ani předložku nemění a „souhlas“ zůstává v jednotném
  čísle. Platí pro tuto řádku a pro 1 až 10 autorů, ne jako obecné pravidlo skloňování.
- „Z“ před časem nebo datem (_čtení z 9:12_) se mění na „ze“ podle výslovnosti: před hodinami
  2, 3, 4, 6, 7, 12, 13, 14, 16, 17 a 20–23, a stojí-li tam datum, rozhoduje jen den, „ze“ před
  dny 2, 3, 4, 6, 7, 12, 13, 14, 16, 17 a 20–31: _čtení ze 7:05_, _čtení ze 22. 11. v 9:12_,
  _čtení z 18. 11. ve 12:00_. Konvence Publikace jako „v/ve“.
- Časové okno se píše rozsahem: _9:00–10:00_.
- Pomlčka ve větě je em dash `—` s mezerami.
- Uvozovky české „…“.
- V e-mailech zůstává jednopísmenná předložka nebo spojka (_v, s, k, z, o, u, a, i_) na řádku se
  slovem za ní. Zařídí to aplikace a skripty, v textu se píše obyčejná mezera. Jméno nebo název,
  které někdo zadal, zůstávají, jak je zadal.

## Co v otázce nikdy nebude

Žádná skutečná data. Jména jsou vymyšlená, odkazy a ID na Disku smyšlené. Repozitář je veřejný.
Adresy stojí na dvou doménách `.test`, které nikdo nezaregistruje a na které žádný e-mail nedojde:

- **`vednemesicnik.test`** pro redakci: šéfredaktory, účty a skupiny v Přístupu. Ve skutečnosti
  přihlášení pustí jen adresu `@vednemesicnik.cz`; ukázka na ni míří, ale nikoho skutečného
  nejmenuje.
- **`external.test`** pro všechny zvenku: autory, poskytovatele a adresu, kterou přihlášení
  odmítne.

Vlastní účty aplikace (`publikace.app@vednemesicnik.cz`, `publikace@vednemesicnik.cz`) jsou
skutečné a smějí se jmenovat, když je text na obrazovce jmenuje.

Když v otázce uvidíš něco, co vypadá jako skutečný záznam, **je to nález** — řekni to.

## Jak má vypadat odpověď

- **Dvě nebo tři varianty**, ne jedna. U každé, co získává a co obětuje.
- **Termín se smí napadnout, ale musí se pojmenovat** — a s důvodem.
- Když věta nemůže být pravdivá a krátká zároveň, **řekni to** a nech rozhodnout.
- Když otázka nenese kontext, který by odpověď rozhodl, **zeptej se** místo hádání.
