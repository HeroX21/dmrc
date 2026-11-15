import fs from 'node:fs';
import path from 'node:path';
import { getApps, initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json' with { type: 'json' };
import { buildMetroNetworkDatabase } from '../src/data/metroDatabase.ts';
import { validateMetroNetworkDatabase } from '../src/shared/networkValidator.ts';

function sanitizeDocId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '_');
}

async function runImportCli() {
  const args = process.argv.slice(2);
  const validateOnly = args.includes('--validate-only');
  const dryRun = args.includes('--dry-run');
  const pushFirestore = args.includes('--firestore');
  const exportArg = args.find((a) => a.startsWith('--export-json='));
  const exportPath = exportArg ? exportArg.slice('--export-json='.length) : null;

  const db = buildMetroNetworkDatabase();
  const validation = validateMetroNetworkDatabase(db);

  console.log('=== Delhi NCR Metro Network Import & Validation ===');
  console.log(`Version: ${db.metadata.version} (Verified: ${db.metadata.lastVerifiedDate})`);
  console.log(`Operators: ${validation.stats.operatorsCount}`);
  console.log(`Lines: ${validation.stats.linesCount}`);
  console.log(`Stations: ${validation.stats.stationsCount}`);
  console.log(`Line Memberships: ${validation.stats.membershipsCount}`);
  console.log(`Track Connections: ${validation.stats.connectionsCount}`);
  console.log(`Interchange Links: ${validation.stats.interchangeLinksCount} (${validation.stats.unpaidTransfersCount} unpaid-area)`);
  console.log(`Aliases & Landmarks: ${validation.stats.aliasesCount}`);
  console.log(`Reachable from Rajiv Chowk: ${validation.stats.reachableFromHubCount}/${validation.stats.stationsCount}`);

  if (validation.warnings.length > 0) {
    console.warn('\nWarnings:');
    validation.warnings.forEach((w) => console.warn(`  - ${w}`));
  }

  if (!validation.valid) {
    console.error('\nValidation Errors:');
    validation.errors.forEach((e) => console.error(`  - ${e}`));
    process.exit(1);
  }

  console.log('\nValidation Status: PASSED (0 errors)');

  if (validateOnly) {
    return;
  }

  if (exportPath) {
    const resolved = path.resolve(process.cwd(), exportPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    fs.writeFileSync(resolved, JSON.stringify(db, null, 2), 'utf8');
    console.log(`Exported normalized network JSON -> ${resolved}`);
  }

  if (dryRun) {
    console.log('Dry run complete. No remote Firestore writes performed.');
    return;
  }

  if (pushFirestore) {
    if (getApps().length === 0) {
      initializeApp({ projectId: firebaseConfig.projectId });
    }
    const firestore = getFirestore(firebaseConfig.firestoreDatabaseId);
    const writeCollectionBatch = async <T extends { id: string }>(
      collectionName: string,
      records: T[]
    ) => {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < records.length; i += CHUNK_SIZE) {
        const batch = firestore.batch();
        const slice = records.slice(i, i + CHUNK_SIZE);
        for (const rec of slice) {
          const docId = sanitizeDocId(rec.id);
          const ref = firestore.collection(collectionName).doc(docId);
          batch.set(
            ref,
            {
              ...rec,
              id: docId,
              updatedAt: FieldValue.serverTimestamp(),
            },
            { merge: true }
          );
        }
        await batch.commit();
      }
      console.log(`Synced ${records.length} records -> ${collectionName}`);
    };

    await writeCollectionBatch('metroOperators', db.operators);
    await writeCollectionBatch('metroLines', db.lines);
    await writeCollectionBatch('metroStations', db.stations);
    await writeCollectionBatch('stationLineMemberships', db.stationLineMemberships);
    await writeCollectionBatch('stationConnections', db.stationConnections);
    await writeCollectionBatch('interchangeConnections', db.interchangeConnections);
    await writeCollectionBatch('travelTimeData', db.travelTimeData);
    await writeCollectionBatch('stationAliases', db.stationAliases);
    await writeCollectionBatch('networkUpdates', db.networkUpdates);
    console.log('Firestore normalized network sync complete.');
  } else {
    console.log('Hint: pass --export-json=data/metro-network.json or --firestore to persist externally.');
  }
}

runImportCli().catch((err) => {
  console.error('Import script failed:', err);
  process.exit(1);
});
