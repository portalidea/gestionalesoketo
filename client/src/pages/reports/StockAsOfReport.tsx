/**
 * Rimanenze alla data — giacenze dei magazzini della società attiva a fine
 * giornata di una data passata, valorizzate al costo del lotto (per il bilancio).
 */
import { useMemo, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { trpc } from "@/lib/trpc";
import { downloadCsv, formatEur, formatNum } from "@/components/reports";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertTriangle, CalendarClock, Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

const BRIDGE_LABEL: Record<string, string> = {
  carichi: "Carichi da fornitori (DDT)",
  consegne: "Consegne a rivenditori",
  storni: "Storni di ordini annullati",
  travasi: "Travasi tra E-Keto e SoKeto",
  marketplace: "Vendite Shopify/Amazon",
  rettifiche: "Rettifiche e smaltimenti",
  altro: "Altri movimenti",
};

const dateIt = (iso: string) => {
  const d = iso.length === 10 ? new Date(`${iso}T12:00:00`) : new Date(iso);
  return d.toLocaleDateString("it-IT");
};

function yesterday() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(d);
}

export default function StockAsOfReport() {
  const [asOfDate, setAsOfDate] = useState("2026-09-30");
  const [delivered, setDelivered] = useState<string[]>([]);
  const [view, setView] = useState<"product" | "batch">("product");
  const max = yesterday();

  const input = { asOfDate, deliveredByDateOrderIds: delivered };
  const query = trpc.reports.stockAsOf.get.useQuery(input, { enabled: /^\d{4}-\d{2}-\d{2}$/.test(asOfDate) && asOfDate <= max });
  const exportCsv = trpc.reports.stockAsOf.exportCsv.useMutation({
    onSuccess: (r) => downloadCsv(r.csvContent, r.filename),
    onError: (e) => toast.error(e.message),
  });

  const data = query.data;
  const byProduct = useMemo(() => {
    const map = new Map<string, { sku: string; name: string; pieces: number; value: number; batches: number }>();
    for (const l of data?.lines ?? []) {
      const cur = map.get(l.productId) ?? { sku: l.sku, name: l.productName, pieces: 0, value: 0, batches: 0 };
      cur.pieces += l.qtyAsOf;
      cur.value += Number(l.valueAsOf);
      cur.batches += 1;
      map.set(l.productId, cur);
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, "it"));
  }, [data]);

  const rel = data?.reliability;
  const lateNotMarked = rel?.lateDeliveries.filter((d) => !d.markedDelivered) ?? [];
  const toggle = (orderId: string) =>
    setDelivered((cur) => (cur.includes(orderId) ? cur.filter((x) => x !== orderId) : [...cur, orderId]));
  const issues =
    (rel?.lateDeliveries.length ?? 0) + (rel?.adjustmentsAfter.length ?? 0) +
    (rel?.exceptionsNoMovement.length ?? 0) + (rel?.marketplaceNotUnloaded.length ?? 0) +
    (data?.totals.negativeLines ?? 0) + (data?.totals.zeroCostLines ?? 0);

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight"><CalendarClock className="h-6 w-6 text-green-700" />Rimanenze alla data</h1>
            <p className="text-muted-foreground">
              Giacenze dei magazzini {data?.companyName ? `di ${data.companyName}` : "della società attiva"} a fine giornata, valorizzate al costo del lotto (IVA esclusa).
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <div>
              <p className="mb-1 text-xs text-muted-foreground">Data</p>
              <Input type="date" value={asOfDate} max={max} onChange={(e) => { setAsOfDate(e.target.value); setDelivered([]); }} className="w-44" />
            </div>
            <Button onClick={() => exportCsv.mutate(input)} disabled={!data || exportCsv.isPending}>
              {exportCsv.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
              Esporta per il commercialista
            </Button>
          </div>
        </div>

        {query.isLoading && <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin" /></div>}
        {query.error && <p className="text-destructive">{query.error.message}</p>}

        {data && (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Card><CardHeader className="pb-2"><CardDescription>Valore rimanenze al {dateIt(data.asOfDate)}</CardDescription><CardTitle className="text-3xl">{formatEur(Number(data.totals.value))}</CardTitle></CardHeader></Card>
              <Card><CardHeader className="pb-2"><CardDescription>Pezzi</CardDescription><CardTitle className="text-3xl">{formatNum(data.totals.pieces)}</CardTitle></CardHeader></Card>
              <Card className={issues > 0 ? "border-amber-400" : undefined}>
                <CardHeader className="pb-2">
                  <CardDescription>Affidabilità</CardDescription>
                  <CardTitle className={`text-xl ${issues > 0 ? "text-amber-700" : "text-[#2D5A27]"}`}>
                    {issues > 0 ? `${issues} punti da verificare` : "Nessuna anomalia rilevata"}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-muted-foreground">Vedi sotto prima di consegnare il dato.</CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-lg">Da oggi al {dateIt(data.asOfDate)}</CardTitle>
                <CardDescription>Come si passa dalla giacenza di oggi a quella alla data: si tolgono le entrate e si rimettono le uscite avvenute dopo.</CardDescription>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Voce</TableHead><TableHead className="text-right">Pezzi</TableHead><TableHead className="text-right">Valore</TableHead></TableRow></TableHeader>
                  <TableBody>
                    <TableRow className="font-medium"><TableCell>Giacenza oggi</TableCell><TableCell className="text-right">{formatNum(data.today.pieces)}</TableCell><TableCell className="text-right">{formatEur(Number(data.today.value))}</TableCell></TableRow>
                    {data.bridge.map((b) => (
                      <TableRow key={b.category}>
                        <TableCell>{BRIDGE_LABEL[b.category] ?? b.category} dopo la data</TableCell>
                        <TableCell className="text-right">{b.pieces > 0 ? "−" : "+"}{formatNum(Math.abs(b.pieces))}</TableCell>
                        <TableCell className="text-right">{Number(b.value) > 0 ? "−" : "+"}{formatEur(Math.abs(Number(b.value)))}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="font-semibold"><TableCell>Giacenza al {dateIt(data.asOfDate)}</TableCell><TableCell className="text-right">{formatNum(data.totals.pieces)}</TableCell><TableCell className="text-right">{formatEur(Number(data.totals.value))}</TableCell></TableRow>
                  </TableBody>
                </Table>
                {data.totals.productCostLines > 0 && (
                  <p className="mt-2 text-xs text-muted-foreground">{data.totals.productCostLines} lotti non hanno un costo proprio: sono valorizzati con il costo dell'anagrafica prodotto.</p>
                )}
              </CardContent>
            </Card>

            {rel && rel.lateDeliveries.length > 0 && (
              <Card className="border-amber-300">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg"><AlertTriangle className="h-5 w-5 text-amber-600" />Consegne registrate dopo la data</CardTitle>
                  <CardDescription>
                    Ordini creati entro il {dateIt(data.asOfDate)} ma con la consegna confermata dopo: oggi risultano ancora in magazzino a quella data.
                    Spunta quelli che erano già usciti fisicamente entro la data; il calcolo e l'export si aggiornano.
                    {lateNotMarked.length > 0 && ` Non spuntati: ${lateNotMarked.length}.`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-24">Uscito entro la data</TableHead>
                        <TableHead>Ordine</TableHead>
                        <TableHead>Rivenditore</TableHead>
                        <TableHead>Creato</TableHead>
                        <TableHead>Consegna registrata</TableHead>
                        <TableHead className="text-right">Pezzi</TableHead>
                        <TableHead className="text-right">Valore a costo</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rel.lateDeliveries.map((d) => (
                        <TableRow key={d.orderId}>
                          <TableCell><input type="checkbox" className="h-4 w-4 accent-[#2D5A27]" checked={delivered.includes(d.orderId)} onChange={() => toggle(d.orderId)} aria-label={`Ordine ${d.orderNumber} uscito entro la data`} /></TableCell>
                          <TableCell className="font-medium">{d.orderNumber}</TableCell>
                          <TableCell>{d.retailerName ?? "—"}</TableCell>
                          <TableCell>{dateIt(d.orderCreatedAt)}</TableCell>
                          <TableCell>{dateIt(d.registeredAt)}</TableCell>
                          <TableCell className="text-right">{formatNum(d.pieces)}</TableCell>
                          <TableCell className="text-right">{formatEur(Number(d.value))}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}

            {rel && (rel.marketplaceNotUnloaded.length > 0 || rel.exceptionsNoMovement.length > 0 || rel.adjustmentsAfter.length > 0 || data.totals.negativeLines > 0 || data.totals.zeroCostLines > 0) && (
              <Card className="border-amber-300">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-lg"><AlertTriangle className="h-5 w-5 text-amber-600" />Altri punti da verificare</CardTitle>
                  <CardDescription>Il gestionale non può correggerli da solo: vanno valutati con il commercialista o sistemati con una rettifica.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4 text-sm">
                  {rel.marketplaceNotUnloaded.map((m) => (
                    <p key={m.storeName}>
                      <strong>{m.storeName}</strong>: {formatNum(m.orders)} ordini entro la data mai scaricati dal magazzino ({m.pieces > 0 ? `${formatNum(m.pieces)} pezzi` : "pezzi non calcolabili"}{m.unmappedLines > 0 ? `, ${m.unmappedLines} righe con SKU non abbinato` : ""}). Le rimanenze risultano più alte del reale.
                    </p>
                  ))}
                  {rel.exceptionsNoMovement.length > 0 && (
                    <div>
                      <p><strong>Consegne senza movimento di magazzino</strong> (eccezioni) su ordini entro la data: {formatNum(rel.exceptionsNoMovement.reduce((a, e) => a + e.pieces, 0))} pezzi.</p>
                      <p className="text-muted-foreground">{rel.exceptionsNoMovement.slice(0, 8).map((e) => `${e.orderNumber} · ${e.productName} (${e.pieces})`).join("; ")}{rel.exceptionsNoMovement.length > 8 ? "…" : ""}</p>
                    </div>
                  )}
                  {rel.adjustmentsAfter.length > 0 && (
                    <div>
                      <p>
                        <strong>Rettifiche e smaltimenti registrati dopo la data</strong>: {rel.adjustmentsAfter.length}, saldo {formatNum(rel.adjustmentsAfter.reduce((a, r) => a + r.delta, 0))} pezzi ({formatEur(rel.adjustmentsAfter.reduce((a, r) => a + Number(r.value), 0))}).
                        Se correggevano errori già presenti alla data (es. riconteggio), le rimanenze alla data andrebbero rettificate dello stesso importo.
                        {rel.adjustmentsAfter.some((r) => r.locationInferred) && " Alcune rettifiche vecchie non indicano il magazzino: sono attribuite al magazzino centrale."}
                      </p>
                      <div className="mt-2 max-h-64 overflow-auto rounded border">
                        <Table>
                          <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Prodotto</TableHead><TableHead>Lotto</TableHead><TableHead className="text-right">Pezzi</TableHead><TableHead>Motivo</TableHead></TableRow></TableHeader>
                          <TableBody>
                            {rel.adjustmentsAfter.map((r) => (
                              <TableRow key={r.id}>
                                <TableCell>{dateIt(r.registeredAt)}</TableCell>
                                <TableCell>{r.productName}</TableCell>
                                <TableCell>{r.batchNumber}</TableCell>
                                <TableCell className={`text-right ${r.delta < 0 ? "text-red-600" : ""}`}>{r.delta > 0 ? "+" : ""}{r.delta}</TableCell>
                                <TableCell className="max-w-[260px] truncate">{r.notes ?? r.reason ?? "—"}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                  )}
                  {data.totals.negativeLines > 0 && <p><strong>{data.totals.negativeLines} {data.totals.negativeLines === 1 ? "lotto" : "lotti"} con giacenza negativa</strong> alla data: segno di movimenti non registrati. Vanno corretti prima di usare il dato.</p>}
                  {data.totals.zeroCostLines > 0 && <p><strong>{data.totals.zeroCostLines} {data.totals.zeroCostLines === 1 ? "lotto" : "lotti"} senza costo</strong>: valorizzati a zero. Inserisci il costo del lotto nel magazzino.</p>}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <CardTitle className="text-lg">Dettaglio</CardTitle>
                <div className="flex gap-1">
                  <Button size="sm" variant={view === "product" ? "default" : "outline"} onClick={() => setView("product")}>Per prodotto</Button>
                  <Button size="sm" variant={view === "batch" ? "default" : "outline"} onClick={() => setView("batch")}>Per lotto</Button>
                </div>
              </CardHeader>
              <CardContent className="overflow-x-auto">
                {data.lines.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Nessuna giacenza a questa data.</p>
                ) : view === "product" ? (
                  <Table>
                    <TableHeader><TableRow><TableHead>SKU</TableHead><TableHead>Prodotto</TableHead><TableHead className="text-right">Lotti</TableHead><TableHead className="text-right">Pezzi</TableHead><TableHead className="text-right">Valore</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {byProduct.map((p) => (
                        <TableRow key={p.sku}>
                          <TableCell className="whitespace-nowrap text-muted-foreground">{p.sku}</TableCell>
                          <TableCell className="font-medium">{p.name}</TableCell>
                          <TableCell className="text-right">{p.batches}</TableCell>
                          <TableCell className={`text-right ${p.pieces < 0 ? "text-red-600" : ""}`}>{formatNum(p.pieces)}</TableCell>
                          <TableCell className="text-right">{formatEur(p.value)}</TableCell>
                        </TableRow>
                      ))}
                      <TableRow className="font-semibold"><TableCell /><TableCell>Totale</TableCell><TableCell /><TableCell className="text-right">{formatNum(data.totals.pieces)}</TableCell><TableCell className="text-right">{formatEur(Number(data.totals.value))}</TableCell></TableRow>
                    </TableBody>
                  </Table>
                ) : (
                  <Table>
                    <TableHeader><TableRow><TableHead>Prodotto</TableHead><TableHead>Lotto</TableHead><TableHead>Scadenza</TableHead><TableHead>Magazzino</TableHead><TableHead className="text-right">Pezzi alla data</TableHead><TableHead className="text-right">Oggi</TableHead><TableHead className="text-right">Costo</TableHead><TableHead className="text-right">Valore</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {data.lines.map((l) => (
                        <TableRow key={`${l.locationId}-${l.batchId}`}>
                          <TableCell className="font-medium">{l.productName}</TableCell>
                          <TableCell>{l.batchNumber}</TableCell>
                          <TableCell>{dateIt(l.expirationDate)}</TableCell>
                          <TableCell>{l.locationName}</TableCell>
                          <TableCell className={`text-right ${l.qtyAsOf < 0 ? "text-red-600" : ""}`}>{formatNum(l.qtyAsOf)}</TableCell>
                          <TableCell className="text-right text-muted-foreground">{formatNum(l.currentQty)}</TableCell>
                          <TableCell className="text-right">{l.costSource === "mancante" ? <Badge variant="outline">senza costo</Badge> : <>{formatEur(Number(l.costPrice))}{l.costSource === "anagrafica" && <span className="ml-1 text-xs text-muted-foreground" title="Costo da anagrafica prodotto">*</span>}</>}</TableCell>
                          <TableCell className="text-right">{formatEur(Number(l.valueAsOf))}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
