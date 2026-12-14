# Scoring migration and checks

The two December 2026 migrations expect the pre-change FilmRoom schema. The original baseline is empty. Before rollout, back up the existing database and rehearse on a restored copy. Compare its schema with the old Prisma schema first, including foreign key names. Stop on drift. Do not reset the league database or initialize it with db push.

Deploy both migrations in order and the application together during a write pause. Old clients create name-only points and the old roster creation code lacks athlete IDs. Keep the backup until the copy and the migrated database have passed the same checks.

- Compare every session's point count by side, original names, timestamps, recorder IDs and notes before and after. Compare player totals separately because ambiguous credits are intentionally excluded.
- Each existing roster row gets one permanent athlete identity. Link a returning player to the existing athlete when creating a new roster membership. Two equal names alone do not establish a career match.
- Old games keep unknown attendance. Their appearances are estimated from scoring involvement. Saving a week alone must leave this unchanged. New games default to the full roster. A recorded goal or assist also establishes participation.
- Review unmatched credits on a private copy. The following read-only query identifies the points that need review.

```sql
SELECT "sessionId", id, "teamIdentifier", "scorerName", "assisterName"
FROM points
WHERE ("scorerId" IS NULL AND trim("scorerName") <> '')
   OR ("assisterId" IS NULL AND lower(trim("assisterName")) NOT IN ('', 'unassisted'))
ORDER BY "sessionId", "timestamp";
```

Run `npm test`, `npm run typecheck` and `npm run build`. On the copy, submit two goals for one side within ten seconds of video time. The second submission should return a warning, with an explicit option to proceed. Check the opposite side independently. Verify that editing a goal, changing attendance, and refreshing the game preserve the expected counts. Removing a point keeps its revisions. Restore it through Game history and compare the game log, score and stats. Deleting an entire game or league still removes its history.

## Seasons and player links

- The second migration puts each existing league's teams and games in **2025–26**. Confirm this assumption against the backup. If this year's games have already been entered, separate them before rollout. The initial history entry is a snapshot of the saved point, with its original recorder and creation date. Edits from before migration cannot be reconstructed.
- Sign in with the existing organizer account. On Teams, use **Start season** to create **2026–27**. This becomes the current season. Last season's teams, games and statistics remain available in the season selectors. All time combines the same athlete across roster changes.
- When adding a player, review matches against previous rosters. Select the prior membership to keep the athlete ID. Select a new identity only for a different person. The migration never guesses cross-team matches.
- The main site opens the current Hagerstown Ultimate Indoor roster while that league is public. Anyone can select a player and score without an invite. Viewer mode opens its stats directly. Other leagues still require their own player links.
- Use **Copy player link** on Teams for contributors. Treat this link as an invitation to the entire league's film and scoring tools. Anyone with it can choose any listed player in the current season. It does not verify identity. Prior links stop accepting new sign-ins after a season change. Existing contributor sessions are league members until removed or signed out.
- Player sessions use a 90-day rolling cookie. Switch player signs out and opens the saved team picker. On another device, select your name again. Signing in as the organizer's roster entry does not grant administrative access.
- Use the game's **Share** link for read-only film access. Continue as a viewer opens public leagues, season stats and available film. Private games require the game link for viewers.
- Only scoring activity marks someone as tracking. The active viewer list refreshes every five seconds. A disconnected socket drops from the list on refresh. A connected idle browser stops showing tracking after 15 minutes.

## Hosting

Use the custom server with `npm start` after `npm run build` so Socket.IO is available. Set a persistent `NEXTAUTH_SECRET` for sessions and signed room tickets. Use one server process for this in-memory socket setup. The optional `FILMROOM_BIND_HOST` setting can restrict the listener to loopback for local testing.

## Rail playback

Open a game and use Fullscreen to keep the controls alongside the embedded player. On browsers without native page fullscreen, the viewer fills the available tab. Playback settings let you swap the rails and turn off shared playback.

- Space toggles playback. Left and right arrows skip five seconds. F toggles fullscreen. Shortcuts work while the page has focus outside text fields and the YouTube frame.
- Press 1 or 2 for the corresponding team. Pick a scorer and an optional assister, or save without players. N adds a note. The film resumes if it was playing before entry.
- The rail shows the score at the playhead. The header shows the total for the game. A game log link starts eight seconds before the point. Use Game history to restore an earlier version or a removed point.
- Watch position is kept locally per game in this browser. Profile highlight reels start eight seconds before each recorded play and run until three seconds after it. On devices that block autoplay, use the embedded play button.

Before release, try a real embeddable league video in portrait and landscape on iOS Safari and Android Chrome. Check rotation, browser toolbars, fullscreen exit, sound, scoring with a long roster, and a second viewer joining mid-game.
