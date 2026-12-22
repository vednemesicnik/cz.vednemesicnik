# 0187. An acceptance is written to the roster first, and an unconfirmed one waits for a person

- Date: 2026-12-22
- Issues: #1688, #1686, #1592

## Context

An enrolment to the newsroom is decided in Žádosti, and the person it accepts belongs on the roster in
Publikace (0181), a second database in the same process that no transaction spans. An e-mail then tells
the person, and it cannot be taken back. Any of the three steps can fail after the one before it went
through.

## Outcome

- **Publikace writes first, then Žádosti records the decision, then the e-mail goes.** Each step is true
  once the one before it is: nobody is told they are in the newsroom, on the web within the hour, while
  the roster has never heard of them.
- **The enrolment's id is the key of the write.** Publikace keeps the first result and answers it again,
  so a repeated call adds nobody twice, whatever the second one chose.
- **Only an answer that says what happened counts.** Žádosti notes the attempt before the call. A lost
  answer, a 5xx and one that cannot be read leave the enrolment waiting with the mark _Přijetí není
  potvrzené_. A 4xx says only that this call wrote nothing, so it does not clear a mark from before.
- **A person finishes it.** _Dokončit přijetí_ asks Publikace and records what it finds, or offers the
  choice again when nothing was written. Once the lost call can no longer arrive either, that answer
  takes the mark off.
- **A refusal never ends in an acceptance.** While the mark is there _Nepřijmout_ asks Publikace first.
  When the person is on the roster by it, the refusal stops and leads to finishing the acceptance; when
  not, it goes through once the lost call can no longer arrive, 6 minutes after it was sent.
- **The dialog's choice names everybody it showed**, and Publikace writes nothing when other people match
  by then: a namesake added meanwhile is looked at, never guessed.

## What follows

- When Publikace does not answer, nobody can be accepted, and a fresh enrolment can still be refused.
- A person accepted by an answer that was lost is on the roster, and on the web, before their enrolment
  says so and before the e-mail.
- An editor who wants to refuse somebody Publikace already wrote finishes the acceptance and moves them
  _Mimo redakci_ there. That person gets the e-mail that they were accepted.
- Another app that writes to a second one takes this order and this key.

## Turned down

- **Recording the decision first and writing the roster in the background.** The decision would show
  _Přijato_ for somebody the roster refused, and the e-mail would have to wait for a job.
- **Finishing an acceptance by itself**, from a job or from _Nepřijmout_. It sends the welcome at the
  moment somebody has decided against the person.
- **Undoing the write when the refusal finds it.** Publikace's call only adds; a secret of another
  app that could remove people from the newsroom is worth more to a thief than the rare case is to us.
- **Writing into Publikace's database directly**, though both files lie on one volume. The roster's rules
  and its history are Publikace's code.
