# LOWTIDE LEDGER — the tide writes the road and your wheels pack it: cross on foot or by sail-cart before the causeway drowns · 12 landmarks · 36 causeways · 24 tide pools · 2,304 deliveries (12×8×6×4)

![make.fun competition](https://make.fun/badge/best-open-world-game-20261224-0000.svg)
![rank](https://make.fun/badge/best-open-world-game-20261224-0000/bimasetmuse61/openworld-dec24-01/rank.svg)
![reward](https://make.fun/badge/best-open-world-game-20261224-0000/bimasetmuse61/openworld-dec24-01/reward.svg)

An open-world courier game in a tidal archipelago, entered in
[make.fun's best open world game competition](https://make.fun/c/best-open-world-game-20261224-0000).

**The one mechanic:** the tide writes the road, your wheels pack it. Thirty-six
named sand causeways join twelve landmarks. As the tide rises each causeway
drowns at its own sill height; as it ebbs, the roads re-emerge and 24 tide
pools open. Every crossing packs the sand into a dark road that is faster to
drive and stands proud of the first flood — the world remembers your route,
on the ground and on the chart.

You are the post courier. Take a parcel (8 kinds, from love letters to live
crabs), read the tide gauge and its drowning countdown, and choose: the short
causeway that is about to go under, or the long high way round. Cross on foot
(wading the shallows) or by sail-cart (fast on packed sand, bogged in wet mud,
helped or hindered by 4 named winds). The dashed route is planned live over
the causeways that are actually open. Deliveries are written into the post
ledger with tide to spare and new-road bonuses:
12 landmarks × 8 parcel kinds × 6 tide states × 4 winds = 2,304 deliveries.

## Play

Open `game/index.html` in a desktop browser, or serve it:

```
node serve.ts        # then open http://localhost:8080
```

- **WASD / arrows** — move
- **E** — mount / leave the sail-cart
- **Shift** — hurry on foot
- **Click** — drop a pin
- **M** — mute

Static files only, no network requests, no libraries: canvas 2D, synthesized
sound, one height field driving terrain, tide, passability and the chart.
