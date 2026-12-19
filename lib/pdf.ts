import { f, d, nomJour } from "./format";

export type FichePdf = {
  lundi: string;
  jours: string[];
  zone: string;
  noms: string[];
  versements: (number | null)[][]; // [ligne][jour]  null = pas encore commencé
  restes: (number | null | "Fin" | "—")[][];
  totauxVersements: number[];
  totauxRestes: number[];
  totalSemaine: number;
  beneficeSemaine: number;
  dimeSemaine: number;
  tauxDime: number;
};

const FORET: [number, number, number] = [11, 61, 46];
const MENTHE_PALE: [number, number, number] = [209, 250, 229];

function entete(doc: import("jspdf").jsPDF, titre: string, fiche: FichePdf) {
  const l = doc.internal.pageSize.getWidth();
  // Logo : carré vert, « n » blanc, étoile menthe
  doc.setFillColor(...FORET);
  doc.roundedRect(14, 10, 14, 14, 3.5, 3.5, "F");
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(1.8);
  doc.setLineCap("round");
  doc.line(18.4, 20.5, 18.4, 17);
  doc.line(23.6, 20.5, 23.6, 17);
  doc.lines([[0, -1.5, 5.2, -1.5, 5.2, 0]], 18.4, 17, [1, 1], "S", false);
  doc.setFillColor(110, 231, 183);
  doc.circle(25.6, 13.2, 0.9, "F");
  doc.setTextColor(...FORET);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text("nova", 31, 17);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(4, 120, 87);
  doc.text("crédit", 31, 21.5);

  doc.setTextColor(...FORET);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(titre, l / 2, 18, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(15, 26, 22);
  doc.text(`Zone : ${fiche.zone}`, l - 14, 14, { align: "right" });
  doc.text(`Semaine du ${d(fiche.lundi)}`, l - 14, 20, { align: "right" });
}

export async function telechargerFichesPdf(fiche: FichePdf) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const tete = [["N°", "Noms et prénoms", ...fiche.jours.map((j) => `${nomJour(j)}\n${d(j).slice(0, 5)}`)]];
  const styles = {
    theme: "grid" as const,
    startY: 30,
    styles: { font: "helvetica", fontSize: 9.5, cellPadding: 1.8, lineColor: [225, 235, 230] as [number, number, number], lineWidth: 0.2, textColor: [15, 26, 22] as [number, number, number] },
    headStyles: { fillColor: FORET, textColor: [255, 255, 255] as [number, number, number], halign: "center" as const, valign: "middle" as const },
    footStyles: { fillColor: MENTHE_PALE, textColor: FORET, fontStyle: "bold" as const },
    columnStyles: { 0: { halign: "center" as const, cellWidth: 10 }, 1: { cellWidth: 62 } },
    didParseCell: (h: { column: { index: number }; cell: { styles: { halign: string } } }) => {
      if (h.column.index >= 2) h.cell.styles.halign = "right";
    },
  };

  // Fiche de versement
  entete(doc, "FICHE DE VERSEMENT", fiche);
  autoTable(doc, {
    ...styles,
    head: tete,
    body: fiche.noms.map((n, i) => [String(i + 1), n, ...fiche.versements[i].map((v) => (v === null ? "" : v ? f(v, false) : "—"))]),
    foot: [["", "TOTAL", ...fiche.totauxVersements.map((t) => f(t, false))]],
  });
  // @ts-expect-error lastAutoTable est ajouté par le plugin
  let y = (doc.lastAutoTable?.finalY ?? 30) + 8;
  doc.setFontSize(10);
  doc.setTextColor(...FORET);
  doc.text(
    `Total encaissé : ${f(fiche.totalSemaine)}   ·   Bénéfice : ${f(fiche.beneficeSemaine)}   ·   Dîme (${fiche.tauxDime} % du bénéfice) : ${f(fiche.dimeSemaine)}`,
    14,
    Math.min(y, doc.internal.pageSize.getHeight() - 10),
  );

  // Fiche de reste
  doc.addPage();
  entete(doc, "FICHE DE RESTE", fiche);
  autoTable(doc, {
    ...styles,
    head: tete,
    body: fiche.noms.map((n, i) => [String(i + 1), n, ...fiche.restes[i].map((r) => (r === null ? "" : typeof r === "number" ? f(r, false) : r))]),
    foot: [["", "TOTAL", ...fiche.totauxRestes.map((t) => f(t, false))]],
  });
  // @ts-expect-error lastAutoTable est ajouté par le plugin
  y = (doc.lastAutoTable?.finalY ?? 30) + 8;

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(59, 74, 68);
    doc.text(`Nova Crédit · semaine du ${d(fiche.lundi)} · page ${i}/${pages}`, 14, doc.internal.pageSize.getHeight() - 6);
  }
  doc.save(`nova-credit_semaine_${fiche.lundi}${fiche.zone !== "Toutes" ? "_" + fiche.zone.replace(/\W+/g, "-") : ""}.pdf`);
}
