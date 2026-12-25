# Bot (src/bot.js)

**Easy** je stari bot. **Normal** i **Hard** prvo traže siguran nokaut, a zatim svaki smislen potez (i zamjenu) isprobaju pravim engineom na kopiji borbe.

| | Normal | Hard |
|---|---|---|
| Protivnikovi odgovori | najvjerovatniji | do 4, uz oprez na najgori |
| Uzoraka po potezu | 2, uz malo nasumičnosti | 5 |
| Zamjena | samo kad je matchup jako loš | kad se isplati |
| Tim | nasumičan | pokrivenost tipova, malo zajedničkih slabosti |

Bot vidi samo aktivnog lika, likove koji su već izašli i poteze koji su već odigrani. Za neviđene poteze pretpostavlja običan STAB napad. Ne čita tvoj izbor ni nasumična bacanja meča.

## Efekti poteza (fx)
Učinak svakog računa engine. Dodatni filteri (`useless()`):

| fx | Kada bot NE koristi potez |
|---|---|
| status (psn, brn, par, frz, slp, cnf, bld, seal, fear, chl, bln) | protivnik već ima status, imun je ili ima Mirror Counter |
| +stat, wall | stat je već +2 ili na maksimumu, prepisao bi drugi boost, nema napad te vrste, Twisted Fate (wall je dozvoljen ispod 60% HP) |
| -stat, accu- | već spušten, Calm Flow, Twisted Fate, Mirror Counter |
| heal, mana, sale | HP iznad 65% |
| shield | korišten prošli potez |
| sand | već postavljen ili protivniku ostao jedan lik |
| lightfield, darkfield, tailwind | isto polje već aktivno |
| trickroom | samo kad je bot sporiji po trenutnom redoslijedu |
| trap, void, perish | efekat već aktivan ili Mirror Counter |
| eva+1, smoke | evasion već visok |
| sacbld | bot ima više od 30% HP, ili Bleed ne može proći |
| talk, snore | lik ne spava |
| prN, fakeout, firstN, hit, recoil, drain, byhp, monster, serious, bored, burial, coffin, exhaust, fix | nema filtera, odlučuje simulacija (exhaust se vrednuje slabije) |

## Abilityji
- **Šteta i odbrana** (STAB, crit, množioci, Anti-Magic, Infinity, Guts, Hero Hide, Iron Body itd.), **ulazni efekti**, **forme i Titani**, **liječenje i povrat štete**, **prioritet** (Master Spy, Gamer Reflex), **bijeg i zamjena** (Tactical Retreat, Fresh Start): bot ih dobija iz enginea u simulaciji.
- **Imunosti i odbijanje** (Holy Vessel, Unbroken Soul, Snow Reindeer, Mirror Counter, Calm Flow, Twisted Fate): dodatno filtriraju statuse i boostove.
- **Deadeye, Mistaken Legend, Poker Face, King Engine**: ulaze u procjenu pogotka i šanse da lik uopšte napadne.
- **Slučajni** (Chaos Heart, King Engine, Fish-Man Instinct): prosjek kroz uzorke; instinkt se čita tek kad se otkrije.
