/**
 * Test locale: Giacenze alla data (rimanenze per il bilancio).
 * Esclusivamente su database locale effimero.
 */
import postgres from "postgres";
import { seedHotfixM13, TEST_IDS } from "./seed-hotfix-m13";

const databaseUrl = process.env.LOCAL_TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("Impostare LOCAL_TEST_DATABASE_URL: test esclusivamente locale.");
process.env.DATABASE_URL = databaseUrl;

const sql = postgres(databaseUrl, { prepare: false, max: 1 });
const ASOF = "2026-09-30";

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
  await sql`
    ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS "paymentStatus" varchar(20) DEFAULT 'unpaid',
      ADD COLUMN IF NOT EXISTS "deliveredAt" timestamptz,
      ADD COLUMN IF NOT EXISTS "shippedAt" timestamptz
  `;
  // Pulizia di esecuzioni precedenti interrotte
  await sql`DELETE FROM ddt_import_items WHERE "ddtImportId" IN (SELECT id FROM ddt_imports WHERE "ddtNumber" = 'T-1')`;
  await sql`DELETE FROM ddt_imports WHERE "ddtNumber" = 'T-1'`;
  await sql`DELETE FROM "stockMovements" WHERE "marketplaceOrderId" IN (SELECT mo.id FROM marketplace_orders mo JOIN sales_stores s ON s.id = mo."storeId" WHERE s."storeIdentifier" = 'test-asof')`;
  await sql`DELETE FROM marketplace_order_items WHERE "marketplaceOrderId" IN (SELECT mo.id FROM marketplace_orders mo JOIN sales_stores s ON s.id = mo."storeId" WHERE s."storeIdentifier" = 'test-asof')`;
  await sql`DELETE FROM marketplace_orders WHERE "storeId" IN (SELECT id FROM sales_stores WHERE "storeIdentifier" = 'test-asof')`;
  await sql`DELETE FROM sales_stores WHERE "storeIdentifier" = 'test-asof'`;
  await seedHotfixM13();
  const id = TEST_IDS;
  const B = id.batchFourMonths;

  await sql`UPDATE "productBatches" SET "costPrice" = 2.5000 WHERE id = ${B}`;
  await sql`DELETE FROM "inventoryByBatch" WHERE "batchId" = ${B}`;
  await sql`INSERT INTO "inventoryByBatch" ("locationId", "batchId", quantity, "companyId") VALUES (${id.originCentral}, ${B}, 100, ${id.originCompany})`;
  const [{ productId }] = await sql<{ productId: string }[]>`SELECT "productId" FROM "productBatches" WHERE id = ${B}`;

  const mv = (o: Record<string, unknown>) => sql`INSERT INTO "stockMovements" ${sql({
    productId, batchId: B, companyId: id.originCompany, ...o,
  } as any)}`;

  // 1) Carico registrato il 5/10 → dopo la data: va tolto (100 - 10)
  await mv({ type: "RECEIPT_FROM_PRODUCER", quantity: 10, toLocationId: id.originCentral, timestamp: new Date("2026-10-05T09:00:00Z") });
  // 2) Carico registrato il 2/10 ma DDT del 28/09 → entro la data: resta
  const [ddt] = await sql<{ id: string }[]>`
    INSERT INTO ddt_imports ("ddtNumber", "ddtDate", status, "pdfStoragePath", "pdfFileName", "pdfFileSize", "confirmedAt")
    VALUES ('T-1', '2026-09-28', 'confirmed', 'x', 'x.pdf', 1, '2026-10-02T08:00:05Z') RETURNING id`;
  await sql`INSERT INTO ddt_import_items ("ddtImportId", "productNameExtracted", "quantityPieces", "createdBatchId", status)
            VALUES (${ddt.id}, 'Test', 20, ${B}, 'confirmed')`;
  await mv({ type: "RECEIPT_FROM_PRODUCER", quantity: 20, toLocationId: id.originCentral, timestamp: new Date("2026-10-02T08:00:00Z") });
  // 3) Uscita Shopify elaborata l'1/10 per ordine del 30/09 23:00 (Roma) → entro la data: resta
  const [store] = await sql<{ id: string }[]>`
    INSERT INTO sales_stores (channel, name, "storeIdentifier", "companyId") VALUES ('shopify', 'Shopify test', 'test-asof', ${id.originCompany}) RETURNING id`;
  const [mo] = await sql<{ id: string }[]>`
    INSERT INTO marketplace_orders ("storeId", "channelOrderId", "orderDate") VALUES (${store.id}, 'ASOF-1', '2026-09-30T21:00:00Z') RETURNING id`;
  await mv({ type: "SHOPIFY_EXIT", quantity: 4, fromLocationId: id.originCentral, marketplaceOrderId: mo.id, timestamp: new Date("2026-10-01T06:00:00Z") });
  // 3b) Ordine Shopify del 29/09 mai scaricato
  const [mo2] = await sql<{ id: string }[]>`
    INSERT INTO marketplace_orders ("storeId", "channelOrderId", "orderDate") VALUES (${store.id}, 'ASOF-2', '2026-09-29T10:00:00Z') RETURNING id`;
  await sql`INSERT INTO marketplace_order_items ("marketplaceOrderId", "channelSku", "channelQuantity", "piecesQuantity") VALUES (${mo2.id}, 'X', 2, 2)`;
  // 4) Consegna confermata il 10/11 per ordine creato il 20/09 → +3 al 30/09 (salvo spunta)
  const [order] = await sql<{ id: string }[]>`
    INSERT INTO orders ("retailerId", "companyId", status, "createdAt", "subtotalNet", "vatAmount", "totalGross", "createdBy")
    VALUES (${id.normalRetailer}, ${id.originCompany}, 'delivered', '2026-09-20T10:00:00Z', 0, 0, 0, ${id.adminUser}) RETURNING id`;
  await mv({ type: "TRANSFER", quantity: 3, fromLocationId: id.originCentral, toLocationId: id.normalRetailerLocation,
    sourceDocumentType: "order_transfer", sourceDocument: order.id, timestamp: new Date("2026-11-10T10:00:00Z") });
  // 5) Rettifica storica senza magazzino il 15/11 (−2) → +2 al 30/09
  await mv({ type: "ADJUSTMENT", quantity: 2, previousQuantity: 72, newQuantity: 70, adjustmentReason: "recount", timestamp: new Date("2026-11-15T10:00:00Z") });
  // 6) Rettifica lato rivenditore (scadenze) → ignorata
  await mv({ type: "ADJUSTMENT", quantity: 5, previousQuantity: 5, newQuantity: 0, retailerId: id.normalRetailer, adjustmentReason: "damage", timestamp: new Date("2026-11-16T10:00:00Z") });
  // 7) Movimento del 15/09 → già nella giacenza al 30/09
  await mv({ type: "RECEIPT_FROM_PRODUCER", quantity: 50, toLocationId: id.originCentral, timestamp: new Date("2026-09-15T10:00:00Z") });
  // 8) Uscita registrata alle 23:30 del 30/09 ora di Roma → entro la data
  await mv({ type: "OUT", quantity: 1, fromLocationId: id.originCentral, timestamp: new Date("2026-09-30T21:30:00Z") });

  const { getDb } = await import("../server/db");
  const { getStockAsOf, stockAsOfToCsv } = await import("../server/services/stockAsOfService");
  const db = (await getDb())!;

  // Attesa: 100 − 10 (carico 5/10) + 3 (consegna 10/11) + 2 (rettifica 15/11) = 95
  const r1 = await getStockAsOf(db, { companyId: id.originCompany, asOfDate: ASOF });
  const line = r1.lines.find((l) => l.batchId === B && l.locationId === id.originCentral);
  assert(line, "Riga lotto attesa");
  assert(line.qtyAsOf === 95, `Giacenza al 30/09 attesa 95, trovata ${line.qtyAsOf}`);
  assert(line.valueAsOf === "237.50", `Valore atteso 237,50, trovato ${line.valueAsOf}`);
  assert(r1.reliability.lateDeliveries.length === 1 && r1.reliability.lateDeliveries[0].pieces === 3, "Consegna tardiva segnalata");
  assert(!r1.reliability.lateDeliveries[0].markedDelivered, "Consegna non ancora spuntata");
  const adj = r1.reliability.adjustmentsAfter;
  assert(adj.length === 1 && adj[0].delta === -2 && adj[0].locationInferred, `Una rettifica centrale con magazzino dedotto, trovate ${JSON.stringify(adj)}`);
  const shop = r1.reliability.marketplaceNotUnloaded.find((m) => m.storeName === "Shopify test");
  assert(shop && shop.orders === 1 && shop.pieces === 2, "Ordine Shopify non scaricato segnalato");

  // Ponte oggi → data: oggi 100 pz; carichi dopo +10, consegne −3, rettifiche −2 → 95
  const br = Object.fromEntries(r1.bridge.map((b) => [b.category, b.pieces]));
  assert(br.carichi === 10 && br.consegne === -3 && br.rettifiche === -2, `Ponte errato: ${JSON.stringify(r1.bridge)}`);
  assert(r1.today.pieces - r1.bridge.reduce((a, b) => a + b.pieces, 0) === r1.totals.pieces, "Il ponte quadra con il totale");
  // Lotto senza costo → costo da anagrafica prodotto
  await sql`UPDATE "productBatches" SET "costPrice" = 0 WHERE id = ${B}`;
  await sql`UPDATE products SET "costPrice" = 1.2000 WHERE id = ${productId}`;
  const rc = await getStockAsOf(db, { companyId: id.originCompany, asOfDate: ASOF });
  const lc = rc.lines.find((l) => l.batchId === B && l.locationId === id.originCentral)!;
  assert(lc.costSource === "anagrafica" && lc.valueAsOf === "114.00", `Costo da anagrafica atteso 114,00, trovato ${lc.costSource} ${lc.valueAsOf}`);
  await sql`UPDATE "productBatches" SET "costPrice" = 2.5000 WHERE id = ${B}`;

  // Spuntando la consegna come avvenuta entro la data: 92
  const r2 = await getStockAsOf(db, { companyId: id.originCompany, asOfDate: ASOF, deliveredByDateOrderIds: [order.id] });
  const line2 = r2.lines.find((l) => l.batchId === B && l.locationId === id.originCentral)!;
  assert(line2.qtyAsOf === 92, `Con consegna spuntata attesa 92, trovata ${line2.qtyAsOf}`);
  assert(r2.reliability.lateDeliveries[0].markedDelivered, "Consegna risulta spuntata");

  // Al giorno prima del carico del 15/09: 95 − 50 = 45 (il 30/09 23:30 resta dopo il 14/09 → +1)
  const r3 = await getStockAsOf(db, { companyId: id.originCompany, asOfDate: "2026-09-14" });
  const line3 = r3.lines.find((l) => l.batchId === B && l.locationId === id.originCentral)!;
  // 95 al 30/09; dopo il 14/09 ci sono anche: carico 15/09 (+50) e uscita 30/09 (−1) → 95 − 50 + 1 = 46;
  // il DDT del 28/09 (+20) e l'uscita Shopify del 30/09 (−4) sono dopo il 14/09 → 46 − 20 + 4 = 30
  assert(line3.qtyAsOf === 30, `Giacenza al 14/09 attesa 30, trovata ${line3.qtyAsOf}`);

  // SoKeto non vede i movimenti E-Keto
  const rs = await getStockAsOf(db, { companyId: id.soketoCompany, asOfDate: ASOF });
  assert(!rs.lines.some((l) => l.batchId === B), "Isolamento tra società");

  const csv = stockAsOfToCsv(r1, "E-Keto Food Srls");
  assert(csv.startsWith("Rimanenze di magazzino al 30/09/2026") && csv.includes(";95;2,5000;lotto;237,50"), "CSV per il commercialista");

  // Pulizia
  await sql`DELETE FROM "stockMovements" WHERE "batchId" = ${B}`;
  await sql`DELETE FROM marketplace_order_items WHERE "marketplaceOrderId" IN (${mo.id}, ${mo2.id})`;
  await sql`DELETE FROM marketplace_orders WHERE id IN (${mo.id}, ${mo2.id})`;
  await sql`DELETE FROM sales_stores WHERE id = ${store.id}`;
  await sql`DELETE FROM ddt_import_items WHERE "ddtImportId" = ${ddt.id}`;
  await sql`DELETE FROM ddt_imports WHERE id = ${ddt.id}`;
  await sql`DELETE FROM orders WHERE id = ${order.id}`;
  await sql.end();
  console.log("TESTDB_STOCK_AS_OF=PASS");
  process.exit(0);
}

main().catch(async (err) => {
  console.error(err);
  await sql.end();
  process.exit(1);
});
