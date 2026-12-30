# Food tracker

Personal calorie and food tracker. Runs entirely in the browser. So far: foods, recipes, the daily log, goals and backup.

## Run it

Needs [Node.js](https://nodejs.org) (current LTS).

```
npm install
npm run dev     # open the address it prints
npm test        # check the database logic
```

## Publish it

Every push to `main` runs the tests, then publishes to GitHub Pages. If a test fails, the
published app stays as it was. One-time setup: repo Settings > Pages > Source: GitHub Actions.

The phone downloads an update in the background and shows it the next time the app is
fully closed and reopened. Your saved data is not affected.

## Files

| File | What it does |
|---|---|
| `src/data/foods.json` | Starter foods |
| `src/data/recipes.json` | Starter recipes |
| `src/db/types.ts` | The shape of a food and a recipe |
| `src/db/db.ts` | Opens the database and declares its tables |
| `src/db/seed.ts` | Copies the JSON files into the database on launch |
| `src/db/foods.ts` | Search, add, edit, archive foods |
| `src/db/recipes.ts` | The same for recipes, plus their nutrition |
| `src/db/nutrition.ts` | Macro arithmetic |
| `src/day.ts` | Decides which day something counts toward (days start at 4am) |
| `src/db/log.ts` | What you ate, and each day's totals |
| `src/db/goals.ts` | Daily goals, dated so old days keep theirs |
| `src/db/backup.ts` | Save everything to a file, or restore it |
| `src/db/usda.ts` | Searches the USDA copy in `public/usda.json` |
| `src/text.ts` | Reads typed ingredient lines and compares names |
| `src/recipe-draft.ts` | The rules behind the recipe form |
| `src/recipe-form.ts`, `src/food-dialogs.ts` | The recipe form and its pop-ups |
| `src/today-screen.ts`, `src/log-dialogs.ts` | The daily log |
| `src/library-screen.ts`, `src/settings-screen.ts` | The other two screens |
| `src/main.ts`, `index.html` | Starts the app and switches screens |
| `vite.config.ts` | Offline support, app name and icon |
| `.github/workflows/publish.yml` | Tests and publishes on every push |
| `scripts/usda.py` | Finds USDA foods and adds them to `foods.json` |

## Ingredient lines the recipe form understands

One per line, amounts for the whole batch:

```
800 g ground beef, 90% lean, raw
Onion, raw: 200g
1.5 lb chicken thigh
2 large eggs
1 1/2 cups milk, 2%
```

Units: g, kg, oz, lb. Cups, spoons and counts work when the food has a matching portion.

## Add starter foods

```
python scripts/usda.py search sweet potato raw
python scripts/usda.py add 11507 sweet-potato-raw "Sweet potato, raw" vegetables --portion "1 medium=130"
```

After editing either JSON file by hand, run `npm test`. It catches bad numbers and wrong ids.

Never change an `id` once it is in use. Recipes point to it.

## Rules

- Nutrition is per 100 g. Carbs include fiber. Sodium is in mg.
- Recipe ingredients are grams for the whole batch, not per serving.
- Raw and cooked are separate foods.
- A missing fiber, sugar or sodium value means unknown, not zero.

## Data source

US Department of Agriculture, Agricultural Research Service. USDA National Nutrient Database
for Standard Reference, Release 28 (2015).
