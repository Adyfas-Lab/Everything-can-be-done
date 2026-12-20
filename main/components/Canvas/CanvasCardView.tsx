"use client";

import { TrendingUp, X } from "lucide-react";
import type { CanvasCard } from "./canvas-types";

type CanvasCardViewProps = {
  card: CanvasCard;
  selected: boolean;
  onUpdateNote: (id: string, content: string) => void;
  onDeleteNote: (id: string) => void;
};

export function CanvasCardView({
  card,
  selected,
  onUpdateNote,
  onDeleteNote,
}: CanvasCardViewProps) {
  const className = `canvas-object object-${card.kind}${selected ? " is-selected" : ""}`;

  if (card.kind === "metric") {
    return (
      <article className={`${className} metric-object`} data-card-id={card.id}>
        <div className="object-eyebrow">
          <span>Metrik utama</span>
          <span>Dibuat AI · 10:42</span>
        </div>
        <h2>Rp24.680.000</h2>
        <p>Total omzet</p>
        <div className="object-positive">
          <TrendingUp
            className="h-4 w-4"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span>+12,5% dibanding periode sebelumnya</span>
        </div>
      </article>
    );
  }

  if (card.kind === "chart") {
    const heights = [35, 52, 42, 68, 57, 78, 88];
    return (
      <article className={`${className} chart-object`} data-card-id={card.id}>
        <div className="object-heading">
          <div>
            <span className="object-eyebrow">Tren performa</span>
            <p>Aktivitas mingguan</p>
          </div>
          <span className="object-eyebrow">Grafik · 7 hari</span>
        </div>
        <div className="object-chart">
          {heights.map((height, index) => (
            <div className="object-chart-column" key={index}>
              <div className="object-chart-bar" style={{ height: `${height}%` }} />
              <span>{["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"][index]}</span>
            </div>
          ))}
        </div>
      </article>
    );
  }

  if (card.kind === "insight") {
    return (
      <article className={`${className} insight-object`} data-card-id={card.id}>
        <div className="object-heading">
          <span className="object-eyebrow">Insight AI</span>
          <span className="object-eyebrow">Ringkasan</span>
        </div>
        <h3>Momentum mulai terbangun.</h3>
        <p>
          Aktivitas meningkat stabil sepanjang minggu, dengan hasil tertinggi
          tercatat pada akhir pekan. Bandingkan pola ini dengan bulan
          sebelumnya untuk melihat apakah trennya berlanjut.
        </p>
      </article>
    );
  }

  if (card.kind === "table") {
    return (
      <article className={`${className} table-object`} data-card-id={card.id}>
        <div className="object-heading">
          <span className="object-eyebrow">Rincian kanal</span>
          <span className="object-eyebrow">Tabel · 3 baris</span>
        </div>
        <table>
          <thead>
            <tr>
              <th>Kanal</th>
              <th>Sesi</th>
              <th>Perubahan</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Organik</td>
              <td>4.820</td>
              <td>+14,2%</td>
            </tr>
            <tr>
              <td>Langsung</td>
              <td>3.140</td>
              <td>+8,8%</td>
            </tr>
            <tr>
              <td>Referral</td>
              <td>1.560</td>
              <td>+5,1%</td>
            </tr>
          </tbody>
        </table>
      </article>
    );
  }

  if (card.kind === "suggestion") {
    return (
      <article className={`${className} suggestion-object`} data-card-id={card.id}>
        <div className="object-heading">
          <span className="object-eyebrow">Langkah berikutnya</span>
          <span className="object-eyebrow">Aksi AI</span>
        </div>
        <p>Telusuri kanal yang paling berkontribusi pada kenaikan terbaru.</p>
        <span className="object-tag">Alat</span>
        <span className="object-tag">Lanjutkan</span>
      </article>
    );
  }

  return (
    <article className={`${className} note-object`} data-card-id={card.id}>
      <div className="object-heading">
        <span className="object-eyebrow">Catatan · bisa diedit</span>
        <button
          className="note-delete"
          type="button"
          aria-label="Hapus catatan"
          onPointerDown={(event) => event.stopPropagation()}
          onClick={() => onDeleteNote(card.id)}
        >
          <X className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
        </button>
      </div>
      <textarea
        value={card.content ?? ""}
        onChange={(event) => onUpdateNote(card.id, event.target.value)}
        onPointerDown={(event) => event.stopPropagation()}
        aria-label="Edit catatan"
        placeholder="Tulis catatan di sini..."
        spellCheck={false}
      />
    </article>
  );
}
