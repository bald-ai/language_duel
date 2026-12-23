# Converting stored data to language versions

Learning languages changed how themes, duels, challenges, goals, solo sessions
and challenge invites are stored (see `lib/themes/languageVersions.ts` and
`lib/duel/decks.ts`). Convex refuses to deploy the new schema while rows in the
earlier, Spanish-only shape exist. Either reset the deployment, as
[`convex-reset-verification.md`](convex-reset-verification.md) did, or convert the
data with the steps below. They were rehearsed on a throwaway local Convex
backend holding a small set of old-shape rows, and never run against a live
deployment. Rehearse them on a copy of the real data first.

`scripts/convert-export-to-language-versions.ts` reads an unzipped export and
writes the converted tables to a new folder. It never contacts a deployment. All
existing content becomes the Spanish version, with ids, recordings, goals and
duels in progress kept. `tests/scripts/convertExportToLanguageVersions.test.ts`
checks the result against the real schema.

## Steps

Commands act on the development deployment. Add `--prod` to each `convex export`
and `convex import`, and use `npx convex deploy`, for production. Keep people out
of the app while you do this: rows written after the export are lost.

1. Export everything, recordings included. This is also the backup.

   ```sh
   npx convex export --include-file-storage --path before-languages.zip
   unzip before-languages.zip -d before-languages
   ```

2. Convert. The command prints the number of rows per table.

   ```sh
   npx tsx scripts/convert-export-to-language-versions.ts before-languages converted
   ```

3. In `convex/schema.ts`, pass `{ schemaValidation: false }` as the second
   argument of `defineSchema`, and deploy (`npx convex dev --once`). The app does
   not work until step 5 is done.

4. Replace each converted table. The other tables and the recordings stay as they
   are.

   ```sh
   for table in themes weeklyGoalThemeSnapshots challenges duels \
     soloPracticeSessions weeklyGoals notifications; do
     npx convex import --table "$table" --replace --yes "converted/$table.jsonl"
   done
   ```

5. Undo the edit from step 3 and deploy again. Convex now checks every stored row
   against the schema and names the first one that does not fit.

To go back, deploy the earlier code with `schemaValidation: false`, import
`before-languages.zip` with `--replace`, then deploy the earlier code unchanged.
