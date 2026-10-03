# Watch seed commands

Run these commands from `medusa/apps/backend`.

## Insert new watches from one batch

```bash
DATA_FILE=./src/migration-scripts/data/watches-3.json npm run seed
```

Providing `DATA_FILE` (or `WATCH_DATA_FILE`) defaults to `new` mode. Existing product handles are skipped, reservations are preserved, and only inventory belonging to products created in this run is stocked to one. A missing file stops execution rather than falling back to all batches. Prices must be positive numbers.

## Reset all batches

```bash
npm run seed
```

With no file or mode specified, the original `reset` behavior is retained: all batches are loaded, existing product details and images are updated, demo cleanup runs, reservations are cleared, and inventory is reset to one, including previously sold items.

## Correct details for an existing batch

```bash
SEED_MODE=update DATA_FILE=./src/migration-scripts/data/watches-3.json npm run seed
```

Update mode requires a specific file. It updates details and images for matching existing handles, skips missing products, and preserves product publication status, variant prices, inventory and reservations.

## Explicit mode selection

Use `SEED_MODE=new` to insert only missing handles across all batches. Use `SEED_MODE=reset` to explicitly select reset behavior. For example:

```bash
SEED_MODE=new npm run seed
SEED_MODE=reset DATA_FILE=./src/migration-scripts/data/watches-3.json npm run seed
```

The second command limits product updates to the selected batch but retains the global reservation cleanup and inventory reset of reset mode.

Product matching uses the handle. Keep a watch's handle stable across batches to avoid creating a second product for the same physical watch. Full reset updates product details and images; it does not update prices on existing variants.
