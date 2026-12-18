import Decimal from "decimal.js";
import type {
  EstimasiDataset,
  EstimasiPerBaris,
  EstimasiPerPesanan,
  EstimasiPerProduk,
  KlasifikasiTemuan,
  PrioritasEksekutif,
  RekonsiliasiDataset,
  RekonsiliasiTemuan,
  RingkasanEksekutifDataset,
  SelfCheckItem,
  SelfCheckResult,
  StrategiHargaDataset,
  StrategiHargaItem,
  WorkspaceData,
} from "./types";

const TOLERANSI_RUPIAH = 100;

function toRupiahNumber(value: Decimal): number {
  return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

function toPercentNumber(value: Decimal): number {
  return value.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toNumber();
}

function roundUpToThousand(value: Decimal): number {
  return value.div(1000).ceil().mul(1000).toNumber();
}

function roundHalfPercent(value: Decimal): number {
  return value.mul(2).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).div(2).toNumber();
}

export function runHitungEstimasiLaba(
  ws: WorkspaceData,
): { ok: true; dataset: EstimasiDataset } | { ok: false; error: string } {
  if (ws.salesRows.length === 0) {
    return {
      ok: false,
      error: "Belum ada data penjualan. Muat data demo atau unggah data penjualan terlebih dahulu.",
    };
  }

  const activeRows = ws.salesRows.filter((row) => !row.excluded);
  const missingHpp: string[] = [];
  for (const row of activeRows) {
    if (row.qty <= 0 || row.hargaSatuan < 0) {
      return {
        ok: false,
        error: `Baris ${row.orderId} (${row.produk}) memiliki qty <= 0 atau harga negatif.`,
      };
    }
    const prod = ws.products.get(row.produk);
    if (!prod || prod.hpp === null || prod.hpp < 0) {
      if (!missingHpp.includes(row.produk)) {
        missingHpp.push(row.produk);
      }
    }
  }

  if (missingHpp.length > 0) {
    return {
      ok: false,
      error: `HPP belum lengkap untuk produk: ${missingHpp.join(", ")}.`,
    };
  }

  const rateDec = new Decimal(ws.feeRule.persenPotongan).div(100);
  const fixedFeeDec = new Decimal(ws.feeRule.biayaTetap);

  const perBaris: EstimasiPerBaris[] = [];
  const productMap = new Map<
    string,
    { qty: number; omzet: Decimal; hpp: Decimal; potongan: Decimal; laba: Decimal }
  >();
  const orderMap = new Map<
    string,
    {
      produkSet: Set<string>;
      omzet: Decimal;
      hpp: Decimal;
      potongan: Decimal;
      estimasiNet: Decimal;
      laba: Decimal;
      statusPesanan: EstimasiPerPesanan["statusPesanan"];
    }
  >();

  let totalOmzet = new Decimal(0);
  let totalHpp = new Decimal(0);
  let totalPotongan = new Decimal(0);
  let totalEstimasiNet = new Decimal(0);
  let totalLaba = new Decimal(0);

  for (const row of activeRows) {
    const prod = ws.products.get(row.produk)!;
    const hppSatuan = new Decimal(prod.hpp ?? 0);
    const qtyDec = new Decimal(row.qty);
    const hargaDec = new Decimal(row.hargaSatuan);

    const omzet = qtyDec.mul(hargaDec);
    const hppTotal = qtyDec.mul(hppSatuan);
    const alreadyHasOrder = orderMap.has(row.orderId);
    const fixedShare = alreadyHasOrder ? new Decimal(0) : fixedFeeDec;
    const potongan = omzet.mul(rateDec).plus(fixedShare);
    const estimasiNet = omzet.minus(potongan);
    const laba = estimasiNet.minus(hppTotal);

    totalOmzet = totalOmzet.plus(omzet);
    totalHpp = totalHpp.plus(hppTotal);
    totalPotongan = totalPotongan.plus(potongan);
    totalEstimasiNet = totalEstimasiNet.plus(estimasiNet);
    totalLaba = totalLaba.plus(laba);

    perBaris.push({
      rowId: row.id,
      orderId: row.orderId,
      produk: row.produk,
      qty: row.qty,
      hargaSatuan: row.hargaSatuan,
      hppSatuan: toRupiahNumber(hppSatuan),
      omzet: toRupiahNumber(omzet),
      hppTotal: toRupiahNumber(hppTotal),
      potonganEstimasi: toRupiahNumber(potongan),
      estimasiNet: toRupiahNumber(estimasiNet),
      labaEstimasi: toRupiahNumber(laba),
    });

    const pAgg = productMap.get(row.produk) ?? {
      qty: 0,
      omzet: new Decimal(0),
      hpp: new Decimal(0),
      potongan: new Decimal(0),
      laba: new Decimal(0),
    };
    pAgg.qty += row.qty;
    pAgg.omzet = pAgg.omzet.plus(omzet);
    pAgg.hpp = pAgg.hpp.plus(hppTotal);
    pAgg.potongan = pAgg.potongan.plus(potongan);
    pAgg.laba = pAgg.laba.plus(laba);
    productMap.set(row.produk, pAgg);

    const oAgg = orderMap.get(row.orderId) ?? {
      produkSet: new Set<string>(),
      omzet: new Decimal(0),
      hpp: new Decimal(0),
      potongan: new Decimal(0),
      estimasiNet: new Decimal(0),
      laba: new Decimal(0),
      statusPesanan: row.status,
    };
    oAgg.produkSet.add(row.produk);
    oAgg.omzet = oAgg.omzet.plus(omzet);
    oAgg.hpp = oAgg.hpp.plus(hppTotal);
    oAgg.potongan = oAgg.potongan.plus(potongan);
    oAgg.estimasiNet = oAgg.estimasiNet.plus(estimasiNet);
    oAgg.laba = oAgg.laba.plus(laba);
    orderMap.set(row.orderId, oAgg);
  }

  const perProduk: EstimasiPerProduk[] = Array.from(productMap.entries()).map(
    ([produk, agg]) => {
      const margin = agg.omzet.gt(0)
        ? toPercentNumber(agg.laba.div(agg.omzet).mul(100))
        : 0;
      const labaNum = toRupiahNumber(agg.laba);
      const statusMargin: EstimasiPerProduk["statusMargin"] =
        labaNum < 0 ? "rugi" : margin < 10 ? "tipis" : "sehat";

      return {
        produk,
        qtyTerjual: agg.qty,
        omzet: toRupiahNumber(agg.omzet),
        hppTotal: toRupiahNumber(agg.hpp),
        potonganEstimasi: toRupiahNumber(agg.potongan),
        labaEstimasi: labaNum,
        marginPersen: margin,
        statusMargin,
      };
    },
  );

  const perPesanan: EstimasiPerPesanan[] = Array.from(orderMap.entries()).map(
    ([orderId, agg]) => ({
      orderId,
      produkRingkas: Array.from(agg.produkSet).join(", "),
      omzet: toRupiahNumber(agg.omzet),
      hppTotal: toRupiahNumber(agg.hpp),
      potonganEstimasi: toRupiahNumber(agg.potongan),
      estimasiNet: toRupiahNumber(agg.estimasiNet),
      labaEstimasi: toRupiahNumber(agg.laba),
      statusPesanan: agg.statusPesanan,
    }),
  );

  const produkRugi = perProduk.filter(
    (item) => item.statusMargin === "rugi" || item.statusMargin === "tipis",
  );

  const nextVersi = (ws.datasets.estimasi?.versi ?? 0) + 1;
  const dataset: EstimasiDataset = {
    versi: nextVersi,
    createdAt: new Date().toISOString(),
    params: {
      persenPotongan: ws.feeRule.persenPotongan,
      biayaTetap: ws.feeRule.biayaTetap,
    },
    jumlahBarisSumber: ws.salesRows.length,
    barisDiAnalisis: activeRows.length,
    barisDuplikat: ws.salesRows.length - activeRows.length,
    total: {
      omzet: toRupiahNumber(totalOmzet),
      hppTotal: toRupiahNumber(totalHpp),
      potonganEstimasi: toRupiahNumber(totalPotongan),
      estimasiNet: toRupiahNumber(totalEstimasiNet),
      labaEstimasi: toRupiahNumber(totalLaba),
      marginPersen: totalOmzet.gt(0)
        ? toPercentNumber(totalLaba.div(totalOmzet).mul(100))
        : 0,
    },
    perBaris,
    perProduk,
    perPesanan,
    produkRugi,
  };

  ws.datasets.estimasi = dataset;
  return { ok: true, dataset };
}

export function runCocokkanIncome(
  ws: WorkspaceData,
): { ok: true; dataset: RekonsiliasiDataset } | { ok: false; error: string } {
  const estimasi = ws.datasets.estimasi;
  if (!estimasi) {
    return {
      ok: false,
      error: "Belum ada dataset estimasi laba. Jalankan hitung_estimasi_laba dulu.",
    };
  }
  if (ws.incomeRows.length === 0) {
    return {
      ok: false,
      error: "Belum ada data pencairan dana (income).",
    };
  }

  const incomeByOrder = new Map<
    string,
    { jumlahBersih: Decimal; potonganTotal: Decimal | null; isRefund: boolean; conflict: boolean }
  >();

  for (const row of ws.incomeRows) {
    const existing = incomeByOrder.get(row.orderId);
    if (!existing) {
      incomeByOrder.set(row.orderId, {
        jumlahBersih: new Decimal(row.jumlahBersih),
        potonganTotal:
          row.potonganTotal !== null ? new Decimal(row.potonganTotal) : null,
        isRefund: Boolean(row.isRefund),
        conflict: false,
      });
    } else {
      const sameAmount = existing.jumlahBersih.eq(row.jumlahBersih);
      if (!sameAmount) {
        existing.conflict = true;
      }
    }
  }

  const ringkasanKlasifikasi: Record<KlasifikasiTemuan, number> = {
    cocok: 0,
    potongan_lebih_besar: 0,
    dana_belum_cair: 0,
    retur_batal: 0,
    tidak_ditemukan_di_penjualan: 0,
    perlu_ditinjau: 0,
  };

  const perPesanan: RekonsiliasiTemuan[] = [];
  const matchedOrderIds = new Set<string>();

  let aktualNetDiterima = new Decimal(0);
  let danaBelumCair = new Decimal(0);
  let selisihTotal = new Decimal(0);
  let labaPasti = new Decimal(0);
  let settledOmzet = new Decimal(0);
  let settledPotonganAktual = new Decimal(0);

  for (const order of estimasi.perPesanan) {
    matchedOrderIds.add(order.orderId);
    const inc = incomeByOrder.get(order.orderId);
    const estNetDec = new Decimal(order.estimasiNet);
    const hppDec = new Decimal(order.hppTotal);
    const omzetDec = new Decimal(order.omzet);

    let klasifikasi: KlasifikasiTemuan;
    let aktualNet: number | null = null;
    let potonganAktual: number | null = null;
    let selisih = new Decimal(0);
    let labaAktual: number | null = null;
    let dugaanPenyebab: string;

    if (order.statusPesanan === "batal" || order.statusPesanan === "retur" || inc?.isRefund) {
      klasifikasi = "retur_batal";
      aktualNet = inc ? toRupiahNumber(inc.jumlahBersih) : 0;
      selisih = (inc ? inc.jumlahBersih : new Decimal(0)).minus(estNetDec);
      dugaanPenyebab = "Pesanan berstatus batal atau retur.";
    } else if (!inc) {
      klasifikasi = "dana_belum_cair";
      danaBelumCair = danaBelumCair.plus(estNetDec);
      dugaanPenyebab = "Pesanan belum muncul pada laporan pencairan dana (income).";
    } else if (inc.conflict) {
      klasifikasi = "perlu_ditinjau";
      aktualNet = toRupiahNumber(inc.jumlahBersih);
      selisih = inc.jumlahBersih.minus(estNetDec);
      dugaanPenyebab = "Terdapat lebih dari satu baris income dengan nilai berbeda.";
    } else {
      const aktNetDec = inc.jumlahBersih;
      const aktPotDec = inc.potonganTotal ?? omzetDec.minus(aktNetDec);
      const diff = aktNetDec.minus(estNetDec);

      aktualNetDiterima = aktualNetDiterima.plus(aktNetDec);
      settledOmzet = settledOmzet.plus(omzetDec);
      settledPotonganAktual = settledPotonganAktual.plus(aktPotDec);

      aktualNet = toRupiahNumber(aktNetDec);
      potonganAktual = toRupiahNumber(aktPotDec);
      selisih = diff;
      const labaAktDec = aktNetDec.minus(hppDec);
      labaAktual = toRupiahNumber(labaAktDec);
      labaPasti = labaPasti.plus(labaAktDec);

      if (diff.abs().lte(TOLERANSI_RUPIAH)) {
        klasifikasi = "cocok";
        dugaanPenyebab = "Pencairan sesuai estimasi dalam batas toleransi Rp100.";
      } else if (diff.lt(0)) {
        klasifikasi = "potongan_lebih_besar";
        dugaanPenyebab = `Potongan aktual (Rp${potonganAktual.toLocaleString("id-ID")}) lebih besar daripada estimasi (Rp${order.potonganEstimasi.toLocaleString("id-ID")}).`;
      } else {
        klasifikasi = "perlu_ditinjau";
        dugaanPenyebab = "Dana cair lebih tinggi daripada estimasi; periksa subsidi atau penyesuaian platform.";
      }
    }

    selisihTotal = selisihTotal.plus(selisih);
    ringkasanKlasifikasi[klasifikasi] += 1;

    perPesanan.push({
      orderId: order.orderId,
      produk: order.produkRingkas,
      klasifikasi,
      omzet: order.omzet,
      estimasiPotongan: order.potonganEstimasi,
      estimasiNet: order.estimasiNet,
      aktualNet,
      potonganAktual,
      selisih: toRupiahNumber(selisih),
      labaAktual,
      dugaanPenyebab,
    });
  }

  for (const [orderId, inc] of incomeByOrder.entries()) {
    if (!matchedOrderIds.has(orderId)) {
      ringkasanKlasifikasi.tidak_ditemukan_di_penjualan += 1;
      perPesanan.push({
        orderId,
        produk: "-",
        klasifikasi: "tidak_ditemukan_di_penjualan",
        omzet: 0,
        estimasiPotongan: 0,
        estimasiNet: 0,
        aktualNet: toRupiahNumber(inc.jumlahBersih),
        potonganAktual: inc.potonganTotal ? toRupiahNumber(inc.potonganTotal) : null,
        selisih: toRupiahNumber(inc.jumlahBersih),
        labaAktual: null,
        dugaanPenyebab: "Nomor pesanan ada di income tetapi tidak ditemukan di data penjualan.",
      });
    }
  }

  const tarifEfektifPersen = settledOmzet.gt(0)
    ? roundHalfPercent(settledPotonganAktual.div(settledOmzet).mul(100))
    : ws.feeRule.persenPotongan;

  const temuan = perPesanan.filter((item) => item.klasifikasi !== "cocok");
  const nextVersi = (ws.datasets.rekonsiliasi?.versi ?? 0) + 1;

  const dataset: RekonsiliasiDataset = {
    versi: nextVersi,
    createdAt: new Date().toISOString(),
    estimasiVersi: estimasi.versi,
    toleransiRupiah: TOLERANSI_RUPIAH,
    total: {
      estimasiNetTotal: estimasi.total.estimasiNet,
      aktualNetDiterima: toRupiahNumber(aktualNetDiterima),
      danaBelumCair: toRupiahNumber(danaBelumCair),
      selisihTotal: toRupiahNumber(selisihTotal),
      labaEstimasi: estimasi.total.labaEstimasi,
      labaPasti: toRupiahNumber(labaPasti),
    },
    ringkasanKlasifikasi,
    tarifEfektifPersen,
    perPesanan,
    temuan,
  };

  ws.datasets.rekonsiliasi = dataset;
  return { ok: true, dataset };
}

export function runStrategiHarga(
  ws: WorkspaceData,
  targetMarginPersen = 15,
): { ok: true; dataset: StrategiHargaDataset } | { ok: false; error: string } {
  if (ws.products.size === 0) {
    return { ok: false, error: "Belum ada master produk untuk analisis harga." };
  }

  const tarifDipakaiPersen =
    ws.datasets.rekonsiliasi?.tarifEfektifPersen ?? ws.feeRule.persenPotongan;
  const tarifDec = new Decimal(tarifDipakaiPersen).div(100);
  const targetMarginDec = new Decimal(targetMarginPersen).div(100);

  const denominatorBreakEven = new Decimal(1).minus(tarifDec);
  const denominatorTarget = new Decimal(1).minus(tarifDec).minus(targetMarginDec);
  if (denominatorBreakEven.lte(0) || denominatorTarget.lte(0)) {
    return {
      ok: false,
      error: "Kombinasi tarif potongan dan target margin >= 100%, harga tidak terdefinisi.",
    };
  }

  const perProduk: StrategiHargaItem[] = [];
  let produkRugi = 0;
  let produkTipis = 0;
  let potensiTambahanLabaPerUnit = new Decimal(0);

  for (const prod of ws.products.values()) {
    if (prod.hpp === null || prod.hpp < 0) continue;
    const hppDec = new Decimal(prod.hpp);
    const hargaDec = new Decimal(prod.hargaJual);
    const potonganUnit = hargaDec.mul(tarifDec);
    const labaUnit = hargaDec.minus(potonganUnit).minus(hppDec);
    const marginPersen = hargaDec.gt(0)
      ? toPercentNumber(labaUnit.div(hargaDec).mul(100))
      : 0;

    const hargaImpas = roundUpToThousand(hppDec.div(denominatorBreakEven));
    const hargaTarget = roundUpToThousand(hppDec.div(denominatorTarget));
    const hargaRekomendasi = Math.max(prod.hargaJual, hargaTarget);
    const kenaikanHarga = Math.max(0, hargaRekomendasi - prod.hargaJual);

    let statusHarga: StrategiHargaItem["statusHarga"] = "sehat";
    if (labaUnit.lt(0)) {
      statusHarga = "rugi_per_unit";
      produkRugi += 1;
    } else if (marginPersen < targetMarginPersen) {
      statusHarga = "margin_tipis";
      produkTipis += 1;
    }

    if (kenaikanHarga > 0) {
      const labaSetelah = new Decimal(hargaRekomendasi)
        .mul(denominatorBreakEven)
        .minus(hppDec);
      potensiTambahanLabaPerUnit = potensiTambahanLabaPerUnit.plus(
        labaSetelah.minus(labaUnit),
      );
    }

    perProduk.push({
      produk: prod.nama,
      hpp: prod.hpp,
      hargaSekarang: prod.hargaJual,
      tarifDipakaiPersen,
      potonganPerUnit: toRupiahNumber(potonganUnit),
      labaBersihPerUnit: toRupiahNumber(labaUnit),
      marginPersen,
      hargaImpas,
      hargaRekomendasi,
      kenaikanHarga,
      statusHarga,
    });
  }

  const dataset: StrategiHargaDataset = {
    versi: (ws.datasets.strategiHarga?.versi ?? 0) + 1,
    createdAt: new Date().toISOString(),
    targetMarginPersen,
    tarifDipakaiPersen,
    ringkasan: {
      totalProduk: perProduk.length,
      produkRugi,
      produkTipis,
      potensiTambahanLabaPerUnit: toRupiahNumber(potensiTambahanLabaPerUnit),
    },
    perProduk,
  };

  ws.datasets.strategiHarga = dataset;
  return { ok: true, dataset };
}

export function runRingkasanEksekutif(
  ws: WorkspaceData,
): { ok: true; dataset: RingkasanEksekutifDataset } | { ok: false; error: string } {
  if (!ws.datasets.estimasi) {
    const est = runHitungEstimasiLaba(ws);
    if (!est.ok) return est;
  }
  if (!ws.datasets.rekonsiliasi && ws.incomeRows.length > 0) {
    runCocokkanIncome(ws);
  }
  if (!ws.datasets.strategiHarga && ws.products.size > 0) {
    runStrategiHarga(ws);
  }

  const estimasi = ws.datasets.estimasi!;
  const rekon = ws.datasets.rekonsiliasi;
  const strategi = ws.datasets.strategiHarga;

  const kebocoranPotongan = rekon
    ? rekon.perPesanan
        .filter((item) => item.klasifikasi === "potongan_lebih_besar")
        .reduce((acc, item) => acc + Math.abs(item.selisih), 0)
    : 0;

  const prioritas: PrioritasEksekutif[] = [];

  if (rekon && kebocoranPotongan > 0) {
    prioritas.push({
      prioritas: "P1 - Kebocoran Potongan",
      kategori: "Tarif Platform",
      dampakEstimasi: kebocoranPotongan,
      rekomendasi: `Sesuaikan tarif estimasi ke ${rekon.tarifEfektifPersen}% dan tinjau pesanan berselisih.`,
    });
  }

  if (strategi) {
    for (const item of strategi.perProduk) {
      if (item.statusHarga !== "sehat") {
        prioritas.push({
          prioritas: item.statusHarga === "rugi_per_unit" ? "P1 - Produk Rugi" : "P2 - Margin Tipis",
          kategori: `Harga ${item.produk}`,
          dampakEstimasi: item.kenaikanHarga,
          rekomendasi: `Naikkan harga ${item.produk} ke Rp${item.hargaRekomendasi.toLocaleString("id-ID")} (impas Rp${item.hargaImpas.toLocaleString("id-ID")}).`,
        });
      }
    }
  }

  if (rekon && rekon.total.danaBelumCair > 0) {
    prioritas.push({
      prioritas: "P2 - Piutang Platform",
      kategori: "Dana Tertahan",
      dampakEstimasi: rekon.total.danaBelumCair,
      rekomendasi: "Pantau pencairan pesanan berstatus dana_belum_cair sebelum belanja stok baru.",
    });
  }

  const hasCritical =
    (strategi?.ringkasan.produkRugi ?? 0) > 0 || kebocoranPotongan > 0;
  const skorKesehatan: RingkasanEksekutifDataset["kpi"]["skorKesehatan"] =
    hasCritical && (strategi?.ringkasan.produkRugi ?? 0) > 0
      ? "kritis"
      : prioritas.length > 0
        ? "waspada"
        : "sehat";

  const dataset: RingkasanEksekutifDataset = {
    versi: (ws.datasets.ringkasanEksekutif?.versi ?? 0) + 1,
    createdAt: new Date().toISOString(),
    kpi: {
      omzet: estimasi.total.omzet,
      labaEstimasi: estimasi.total.labaEstimasi,
      labaPasti: rekon?.total.labaPasti ?? 0,
      danaTertahan: rekon?.total.danaBelumCair ?? 0,
      kebocoranPotongan,
      marginBersihPersen: estimasi.total.marginPersen,
      skorKesehatan,
    },
    prioritas,
  };

  ws.datasets.ringkasanEksekutif = dataset;
  return { ok: true, dataset };
}

export function runVerifikasiHasil(
  ws: WorkspaceData,
  jenis: "estimasi" | "rekonsiliasi",
): SelfCheckResult {
  const pemeriksaan: SelfCheckItem[] = [];
  const est = ws.datasets.estimasi;

  if (!est) {
    return {
      jenis,
      lulus: false,
      pemeriksaan: [
        {
          kode: "DATASET_ADA",
          nama: "Ketersediaan dataset estimasi",
          lulus: false,
          detail: "Dataset estimasi belum dihitung.",
        },
      ],
    };
  }

  const sumRows = est.barisDiAnalisis + est.barisDuplikat === est.jumlahBarisSumber;
  pemeriksaan.push({
    kode: "KONSERVASI_BARIS",
    nama: "Konservasi baris penjualan",
    lulus: sumRows,
    detail: `${est.barisDiAnalisis} dianalisis + ${est.barisDuplikat} duplikat = ${est.jumlahBarisSumber} baris sumber`,
  });

  const sumProdukLaba = est.perProduk.reduce((acc, p) => acc + p.labaEstimasi, 0);
  const sumOrderLaba = est.perPesanan.reduce((acc, o) => acc + o.labaEstimasi, 0);
  const totalLabaMatch =
    sumProdukLaba === est.total.labaEstimasi &&
    sumOrderLaba === est.total.labaEstimasi;
  pemeriksaan.push({
    kode: "KONSERVASI_LABA",
    nama: "Total laba produk = pesanan = kartu",
    lulus: totalLabaMatch,
    detail: `Produk Rp${sumProdukLaba.toLocaleString("id-ID")} | Pesanan Rp${sumOrderLaba.toLocaleString("id-ID")} | Total Rp${est.total.labaEstimasi.toLocaleString("id-ID")}`,
  });

  if (jenis === "rekonsiliasi") {
    const rekon = ws.datasets.rekonsiliasi;
    if (!rekon) {
      pemeriksaan.push({
        kode: "REKON_ADA",
        nama: "Ketersediaan dataset rekonsiliasi",
        lulus: false,
        detail: "Dataset rekonsiliasi belum dihitung.",
      });
    } else {
      const countSum = Object.values(rekon.ringkasanKlasifikasi).reduce(
        (acc, n) => acc + n,
        0,
      );
      const countMatch = countSum === rekon.perPesanan.length;
      pemeriksaan.push({
        kode: "KELENGKAPAN_KLASIFIKASI",
        nama: "Kelengkapan klasifikasi pesanan",
        lulus: countMatch,
        detail: `${countSum} terklasifikasi = ${rekon.perPesanan.length} pesanan`,
      });

      const sumSelisih = rekon.perPesanan.reduce((acc, r) => acc + r.selisih, 0);
      pemeriksaan.push({
        kode: "KONSERVASI_SELISIH",
        nama: "Konservasi selisih per pesanan",
        lulus: sumSelisih === rekon.total.selisihTotal,
        detail: `Jumlah selisih Rp${sumSelisih.toLocaleString("id-ID")} = total Rp${rekon.total.selisihTotal.toLocaleString("id-ID")}`,
      });

      const identityLhs = rekon.total.estimasiNetTotal;
      const identityRhs =
        rekon.total.aktualNetDiterima +
        rekon.total.danaBelumCair -
        rekon.total.selisihTotal;
      pemeriksaan.push({
        kode: "IDENTITAS_REKONSILIASI",
        nama: "Identitas estimasi net vs aktual cair + tertahan - selisih",
        lulus: identityLhs === identityRhs,
        detail: `Rp${identityLhs.toLocaleString("id-ID")} = Rp${identityRhs.toLocaleString("id-ID")}`,
      });
    }
  }

  return {
    jenis,
    lulus: pemeriksaan.every((item) => item.lulus),
    pemeriksaan,
  };
}
