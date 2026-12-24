# 0186. A contribution proposes its sender when it came after the roster's last word about them

- Date: 2026-12-22
- Later: 0194
- Issues: #1680, #1588

## Context

The proposals (0184) compared an address with the roster and never asked which came later, the
contribution or what the roster says of the person. Somebody outside the newsroom who sent work again
was proposed by nothing, since the yearly question of #1591 asks only those in the newsroom. Somebody
erased on their request was held off for a year, later work included, and was still proposed by an older
article from an address the record did not have.

## Outcome

- **The rule is a comparison of times**, one function for the list and the count
  (`app/domain/suggestion-rule.ts`). Somebody in the newsroom has the address: nobody is proposed. Only
  people outside it have it: a contribution from after the day they left proposes a return, and any of
  the last twelve months where no day is known. Nobody has it: a new person, as before.
- **The last known leaving day decides for a shared address.** Until then somebody in the newsroom had
  it, so nothing sent before says that anybody came back.
- **A return is an editor-in-chief's step**, _Vrátit do redakce_ on the card, the same change of state as
  in the list. The person comes back with their roles.
- **An erasure's mark covers only what was sent before it.** It is put on the record's own addresses and
  on others that a recent contribution carries under the same name, unless somebody else on the roster
  has the name or the address.
- **An erasure's mark and an editor's dismissal are two rows of one table**, told apart by `reason`. As
  one row a later dismissal would overwrite the mark, and its _Vrátit_ would propose the erased person
  again.

## What follows

- A contribution counts from the day its article was created. An author added later to an article from
  before they left proposes no return.
- An own address of the erased person that somebody else outside the newsroom has too is marked as well.
  Their return is proposed by their next contribution.
- No screen says that a proposed person was once erased. A race with an erasure is answered as a proposal
  that is gone.
- By hand an editor dismisses only an older contribution of an erased person that came from another
  address, under another name or under one somebody else on the roster has, and an older article whose
  author's address was corrected after the erasure.

## Turned down

- **A dismissal that covers only what came before it.** An outside author who writes regularly would be
  back in the queue with every article.
- **Returning people by themselves.** It puts a name on the web, which an editor-in-chief decides.
- **Leaving returns to #1591**, as 0184 did. That runs once a year; a return is seen the day something
  arrives.
- **Asking in the erasure's dialog which other addresses to mark.** With the mark limited to the past, a
  mistake costs one contribution.
