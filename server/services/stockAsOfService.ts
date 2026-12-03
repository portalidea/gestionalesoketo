/**
 * Giacenze alla data — rimanenze dei magazzini centrali di una società
 * (E-Keto o SoKeto) a fine giornata di una data, per il bilancio.
 *
 * Metodo: giacenza attuale per lotto MENO i movimenti avvenuti dopo la data.
 * La data del movimento è quella del fatto, quando il gestionale la conosce:
 *  - carico da DDT → data del DDT;
 *  - scarico Shopify/Amazon → data dell'ordine marketplace;
 *  - consegna ordine rivenditore indicata dall'utente come "consegnata entro
 *    la data" → considerata entro la data;
 *  - altrimenti → data di registrazione (Europe/Rome).
 * Le rettifiche manuali storiche non registrano il magazzino: si attribuiscono
 * al magazzino centrale della società (segnalato nel riquadro affidabilità).
 *
 * Valore: pezzi × costo del lotto (IVA esclusa).
 */
import { sql } from "drizzle-orm";
import { getDb } from "../db";

type Database = NonNullable<Awaited<ReturnType<typeof getDb>>>;

export type StockAsOfInput = {
  companyId: string;
  asOfDate: string; // YYYY-MM-DD, fine giornata Europe/Rome
  deliveredByDateOrderIds?: string[];
};

function textArray(values: string[]) {
  if (values.length === 0) return sql`ARRAY[]::text[]`;
  return sql`ARRAY[${sql.join(values.map((v) => sql`${v}`), sql`, `)}]::text[]`;
}

const rows = <T>(result: unknown) => result as unknown as T[];

/** Movimenti registrati dopo la data, con giorno effettivo e variazione per magazzino. */
function movementsAfterCte(input: Required<StockAsOfInput>) {
  return sql`
    wh AS (
      SELECT id, name FROM locations
      WHERE "companyId" = ${input.companyId}::uuid AND type = 'central_warehouse'
    ),
    main_wh AS (
      SELECT id FROM wh ORDER BY name LIMIT 1
    ),
    mv AS (
      SELECT
        sm.id, sm."batchId", sm."productId", sm.type::text AS type, sm.quantity,
        sm."previousQuantity", sm."newQuantity", sm."fromLocationId", sm."toLocationId",
        sm."timestamp", sm."sourceDocumentType", sm."sourceDocument", sm."companyId",
        sm."adjustmentReason"::text AS "adjustmentReason", sm.notes,
        COALESCE(
          CASE WHEN sm."sourceDocumentType" = 'order_transfer'
                AND sm."sourceDocument" = ANY(${textArray(input.deliveredByDateOrderIds)})
               THEN ${input.asOfDate}::date END,
          (SELECT d."ddtDate"
             FROM ddt_import_items di
             JOIN ddt_imports d ON d.id = di."ddtImportId"
            WHERE sm.type = 'RECEIPT_FROM_PRODUCER'
              AND (di."createdBatchId" = sm."batchId" OR di."mergedIntoBatchId" = sm."batchId")
              AND d."ddtDate" IS NOT NULL
              AND d."confirmedAt" BETWEEN sm."timestamp" - interval '15 minutes' AND sm."timestamp" + interval '15 minutes'
            ORDER BY abs(extract(epoch FROM d."confirmedAt" - sm."timestamp"))
            LIMIT 1),
          (SELECT (mo."orderDate" AT TIME ZONE 'Europe/Rome')::date
             FROM marketplace_orders mo WHERE mo.id = sm."marketplaceOrderId"),
          (sm."timestamp" AT TIME ZONE 'Europe/Rome')::date
        ) AS eff_day
      FROM "stockMovements" sm
      WHERE sm."timestamp" >= ((${input.asOfDate}::date + 1)::timestamp AT TIME ZONE 'Europe/Rome')
        AND (
          sm."fromLocationId" IN (SELECT id FROM wh)
          OR sm."toLocationId" IN (SELECT id FROM wh)
          OR (sm.type = 'ADJUSTMENT' AND sm."fromLocationId" IS NULL AND sm."toLocationId" IS NULL
              AND sm."retailerId" IS NULL AND sm."companyId" = ${input.companyId}::uuid)
        )
    ),
    after_mv AS (SELECT * FROM mv WHERE eff_day > ${input.asOfDate}::date),
    after_cat AS (
      SELECT *,
        CASE
          WHEN type IN ('RECEIPT_FROM_PRODUCER') THEN 'carichi'
          WHEN "sourceDocumentType" = 'order_transfer' THEN 'consegne'
          WHEN "sourceDocumentType" ILIKE '%cancellation%' OR "sourceDocumentType" ILIKE '%reversal%' THEN 'storni'
          WHEN type IN ('IN', 'OUT') OR "sourceDocumentType" ILIKE '%intercompany%' OR ("fromLocationId" IS NULL) <> ("toLocationId" IS NULL) AND type = 'TRANSFER' THEN 'travasi'
          WHEN type IN ('SHOPIFY_EXIT', 'AMAZON_EXIT', 'MARKETPLACE_RETURN') THEN 'marketplace'
          WHEN type IN ('ADJUSTMENT', 'EXPIRY_WRITE_OFF') THEN 'rettifiche'
          ELSE 'altro'
        END AS category
      FROM after_mv
    ),
    deltas AS (
      SELECT "batchId" AS batch_id, "toLocationId" AS location_id, quantity AS delta, category
        FROM after_cat WHERE "toLocationId" IN (SELECT id FROM wh)
      UNION ALL
      SELECT "batchId", "fromLocationId", -quantity, category
        FROM after_cat WHERE "fromLocationId" IN (SELECT id FROM wh)
      UNION ALL
      SELECT "batchId", (SELECT id FROM main_wh),
             COALESCE("newQuantity" - "previousQuantity", 0), category
        FROM after_cat
       WHERE type = 'ADJUSTMENT' AND "fromLocationId" IS NULL AND "toLocationId" IS NULL
    ),
    delta_sum AS (
      SELECT batch_id, location_id, SUM(delta)::int AS delta
      FROM deltas WHERE batch_id IS NOT NULL GROUP BY batch_id, location_id
    )`;
}

export async function getStockAsOf(db: Database, rawInput: StockAsOfInput) {
  const input: Required<StockAsOfInput> = { deliveredByDateOrderIds: [], ...rawInput };

  const lines = rows<{
    locationId: string; locationName: string; batchId: string; batchNumber: string; expirationDate: string;
    productId: string; sku: string; productName: string; currentQty: number; deltaAfter: number;
    qtyAsOf: number; costPrice: string; costSource: "lotto" | "anagrafica" | "mancante"; valueAsOf: string;
  }>(await db.execute(sql`
    WITH ${movementsAfterCte(input)},
    cur AS (
      SELECT "batchId" AS batch_id, "locationId" AS location_id, quantity
      FROM "inventoryByBatch" WHERE "locationId" IN (SELECT id FROM wh)
    ),
    keys AS (
      SELECT batch_id, location_id FROM cur
      UNION SELECT batch_id, location_id FROM delta_sum
    )
    SELECT
      k.location_id AS "locationId", w.name AS "locationName",
      k.batch_id AS "batchId", pb."batchNumber", pb."expirationDate"::text AS "expirationDate",
      p.id AS "productId", p.sku, p.name AS "productName",
      COALESCE(c.quantity, 0)::int AS "currentQty",
      COALESCE(d.delta, 0)::int AS "deltaAfter",
      (COALESCE(c.quantity, 0) - COALESCE(d.delta, 0))::int AS "qtyAsOf",
      (CASE WHEN pb."costPrice" > 0 THEN pb."costPrice" ELSE p."costPrice" END)::text AS "costPrice",
      CASE WHEN pb."costPrice" > 0 THEN 'lotto' WHEN p."costPrice" > 0 THEN 'anagrafica' ELSE 'mancante' END AS "costSource",
      ROUND((COALESCE(c.quantity, 0) - COALESCE(d.delta, 0)) * (CASE WHEN pb."costPrice" > 0 THEN pb."costPrice" ELSE p."costPrice" END), 2)::text AS "valueAsOf"
    FROM keys k
    JOIN wh w ON w.id = k.location_id
    JOIN "productBatches" pb ON pb.id = k.batch_id
    JOIN products p ON p.id = pb."productId"
    LEFT JOIN cur c ON c.batch_id = k.batch_id AND c.location_id = k.location_id
    LEFT JOIN delta_sum d ON d.batch_id = k.batch_id AND d.location_id = k.location_id
    WHERE (COALESCE(c.quantity, 0) - COALESCE(d.delta, 0)) <> 0
    ORDER BY p.name, pb."expirationDate", pb."batchNumber", w.name
  `));

  // Consegne a rivenditori registrate dopo la data per ordini creati entro la data
  const lateDeliveries = rows<{
    orderId: string; orderNumber: string; retailerName: string | null; orderCreatedAt: string;
    registeredAt: string; pieces: number; value: string; markedDelivered: boolean;
  }>(await db.execute(sql`
    WITH ${movementsAfterCte(input)}
    SELECT
      o.id AS "orderId", o."orderNumber", r.name AS "retailerName",
      o."createdAt"::text AS "orderCreatedAt",
      MIN(mv."timestamp")::text AS "registeredAt",
      SUM(mv.quantity)::int AS pieces,
      ROUND(SUM(mv.quantity * (CASE WHEN pb."costPrice" > 0 THEN pb."costPrice" ELSE p."costPrice" END)), 2)::text AS value,
      bool_or(mv.eff_day <= ${input.asOfDate}::date) AS "markedDelivered"
    FROM mv
    JOIN orders o ON o.id::text = mv."sourceDocument"
    LEFT JOIN retailers r ON r.id = o."retailerId"
    JOIN "productBatches" pb ON pb.id = mv."batchId"
    JOIN products p ON p.id = pb."productId"
    WHERE mv."sourceDocumentType" = 'order_transfer'
      AND mv."fromLocationId" IN (SELECT id FROM wh)
      AND o."createdAt" < ((${input.asOfDate}::date + 1)::timestamp AT TIME ZONE 'Europe/Rome')
    GROUP BY o.id, o."orderNumber", r.name, o."createdAt"
    ORDER BY o."createdAt"
  `));

  // Rettifiche registrate dopo la data (possono correggere errori precedenti)
  const adjustmentsAfter = rows<{
    id: string; registeredAt: string; productName: string; batchNumber: string; delta: number;
    value: string; reason: string | null; notes: string | null; locationInferred: boolean;
  }>(await db.execute(sql`
    WITH ${movementsAfterCte(input)}
    SELECT
      mv.id, mv."timestamp"::text AS "registeredAt", p.name AS "productName", pb."batchNumber",
      (CASE
         WHEN mv."toLocationId" IN (SELECT id FROM wh) THEN mv.quantity
         WHEN mv."fromLocationId" IN (SELECT id FROM wh) THEN -mv.quantity
         ELSE COALESCE(mv."newQuantity" - mv."previousQuantity", 0)
       END)::int AS delta,
      ROUND((CASE
         WHEN mv."toLocationId" IN (SELECT id FROM wh) THEN mv.quantity
         WHEN mv."fromLocationId" IN (SELECT id FROM wh) THEN -mv.quantity
         ELSE COALESCE(mv."newQuantity" - mv."previousQuantity", 0)
       END) * (CASE WHEN pb."costPrice" > 0 THEN pb."costPrice" ELSE p."costPrice" END), 2)::text AS value,
      mv."adjustmentReason" AS reason, mv.notes,
      (mv."fromLocationId" IS NULL AND mv."toLocationId" IS NULL) AS "locationInferred"
    FROM after_mv mv
    JOIN "productBatches" pb ON pb.id = mv."batchId"
    JOIN products p ON p.id = pb."productId"
    WHERE mv.type IN ('ADJUSTMENT', 'EXPIRY_WRITE_OFF')
    ORDER BY mv."timestamp"
    LIMIT 500
  `));

  // Ordini entro la data evasi "senza movimento di magazzino" (eccezioni B/C)
  const exceptionsNoMovement = rows<{
    orderNumber: string; orderCreatedAt: string; productName: string; pieces: number; exceptionType: string;
  }>(await db.execute(sql`
    SELECT o."orderNumber", o."createdAt"::text AS "orderCreatedAt",
           e."productNameSnapshot" AS "productName",
           COALESCE(e."noStockMovementQuantityPieces", e."quantityPieces")::int AS pieces,
           e."exceptionType"
    FROM order_item_fulfillment_exceptions e
    JOIN orders o ON o.id = e."orderId"
    WHERE e."companyId" = ${input.companyId}::uuid
      AND COALESCE(e."noStockMovementQuantityPieces", 0) > 0
      AND o."createdAt" < ((${input.asOfDate}::date + 1)::timestamp AT TIME ZONE 'Europe/Rome')
    ORDER BY o."createdAt"
  `));

  // Vendite marketplace entro la data mai scaricate dal magazzino
  const marketplaceNotUnloaded = rows<{
    channel: string; storeName: string; orders: number; lines: number; pieces: number; unmappedLines: number;
  }>(await db.execute(sql`
    SELECT s.channel::text AS channel, s.name AS "storeName",
           COUNT(DISTINCT mo.id)::int AS orders,
           COUNT(i.id)::int AS lines,
           COALESCE(SUM(i."piecesQuantity"), 0)::int AS pieces,
           COUNT(i.id) FILTER (WHERE i."productId" IS NULL)::int AS "unmappedLines"
    FROM marketplace_order_items i
    JOIN marketplace_orders mo ON mo.id = i."marketplaceOrderId"
    JOIN sales_stores s ON s.id = mo."storeId"
    WHERE COALESCE(s."companyId", '00000000-0000-0000-0000-000000000001'::uuid) = ${input.companyId}::uuid
      AND mo."orderDate" < ((${input.asOfDate}::date + 1)::timestamp AT TIME ZONE 'Europe/Rome')
      AND NOT EXISTS (SELECT 1 FROM "stockMovements" sm WHERE sm."marketplaceOrderId" = mo.id)
    GROUP BY s.channel, s.name
    ORDER BY s.name
  `));

  // Ponte "oggi → data": cosa è entrato/uscito dai magazzini dopo la data, per categoria
  const bridge = rows<{ category: string; pieces: number; value: string }>(await db.execute(sql`
    WITH ${movementsAfterCte(input)}
    SELECT d.category, SUM(d.delta)::int AS pieces, ROUND(SUM(d.delta * (CASE WHEN pb."costPrice" > 0 THEN pb."costPrice" ELSE p."costPrice" END)), 2)::text AS value
    FROM deltas d
    JOIN "productBatches" pb ON pb.id = d.batch_id
    JOIN products p ON p.id = pb."productId"
    GROUP BY d.category
    ORDER BY d.category
  `));
  const [today] = rows<{ pieces: number; value: string }>(await db.execute(sql`
    WITH ${movementsAfterCte(input)}
    SELECT COALESCE(SUM(ib.quantity), 0)::int AS pieces, ROUND(COALESCE(SUM(ib.quantity * (CASE WHEN pb."costPrice" > 0 THEN pb."costPrice" ELSE p."costPrice" END)), 0), 2)::text AS value
    FROM "inventoryByBatch" ib
    JOIN "productBatches" pb ON pb.id = ib."batchId"
    JOIN products p ON p.id = pb."productId"
    WHERE ib."locationId" IN (SELECT id FROM wh)
  `));

  const toCents = (v: string) => Math.round(Number(v) * 100);
  const totalPieces = lines.reduce((a, l) => a + Number(l.qtyAsOf), 0);
  const totalValue = (lines.reduce((a, l) => a + toCents(l.valueAsOf), 0) / 100).toFixed(2);
  const negativeLines = lines.filter((l) => Number(l.qtyAsOf) < 0).length;
  const zeroCostLines = lines.filter((l) => Number(l.qtyAsOf) > 0 && l.costSource === "mancante").length;
  const productCostLines = lines.filter((l) => Number(l.qtyAsOf) > 0 && l.costSource === "anagrafica").length;

  return {
    asOfDate: input.asOfDate,
    lines: lines.map((l) => ({ ...l, currentQty: Number(l.currentQty), deltaAfter: Number(l.deltaAfter), qtyAsOf: Number(l.qtyAsOf) })),
    totals: { pieces: totalPieces, value: totalValue, negativeLines, zeroCostLines, productCostLines },
    today: { pieces: Number(today?.pieces ?? 0), value: today?.value ?? "0.00" },
    bridge: bridge.map((b) => ({ category: b.category, pieces: Number(b.pieces), value: b.value })),
    reliability: { lateDeliveries, adjustmentsAfter, exceptionsNoMovement, marketplaceNotUnloaded },
  };
}

/** CSV (separatore ";", decimali con virgola) per il commercialista. */
export function stockAsOfToCsv(data: Awaited<ReturnType<typeof getStockAsOf>>, companyName: string) {
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const num = (v: string | number, decimals = 2) => Number(v).toFixed(decimals).replace(".", ",");
  const out = [
    `Rimanenze di magazzino al ${data.asOfDate.split("-").reverse().join("/")} — ${companyName}`,
    "",
    ["Magazzino", "SKU", "Prodotto", "Lotto", "Scadenza", "Pezzi", "Costo unitario (IVA escl.)", "Origine costo", "Valore (IVA escl.)"].join(";"),
    ...data.lines.map((l) =>
      [l.locationName, l.sku, l.productName, l.batchNumber, l.expirationDate, l.qtyAsOf, num(l.costPrice, 4), l.costSource, num(l.valueAsOf)].map(esc).join(";"),
    ),
    ["", "", "TOTALE", "", "", data.totals.pieces, "", "", num(data.totals.value)].map(esc).join(";"),
  ];
  return out.join("\r\n"); // il BOM lo aggiunge downloadCsv lato client
}
