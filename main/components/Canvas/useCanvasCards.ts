"use client";

import { useCallback, useState } from "react";
import { INITIAL_CARDS, type CanvasCard, type Point } from "./canvas-types";

export function useCanvasCards(notify: (message: string) => void) {
  const [cards, setCards] = useState<CanvasCard[]>(INITIAL_CARDS);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const addNote = (world: Point) => {
    const id = `note-${Date.now()}`;
    setCards((current) => [
      ...current,
      {
        id,
        kind: "note",
        x: world.x - 110,
        y: world.y - 65,
        title: "Catatan baru",
        content: "Tulis ide Anda di sini...",
      },
    ]);
    setSelectedId(id);
    notify("Catatan ditambahkan, klik teks untuk mengedit");
  };

  const updateNote = (id: string, content: string) => {
    setCards((current) =>
      current.map((card) => (card.id === id ? { ...card, content } : card)),
    );
  };

  const deleteCard = useCallback((id: string) => {
    setCards((current) => current.filter((card) => card.id !== id));
    setSelectedId((current) => (current === id ? null : current));
  }, []);

  const deleteSelected = useCallback(() => {
    if (!selectedId) return;
    const selected = cards.find((card) => card.id === selectedId);
    if (selected?.kind !== "note") {
      notify("Hanya catatan yang bisa dihapus di prototipe ini");
      return;
    }
    deleteCard(selectedId);
    notify("Catatan dihapus");
  }, [cards, selectedId, notify, deleteCard]);

  return {
    cards,
    setCards,
    selectedId,
    setSelectedId,
    addNote,
    updateNote,
    deleteCard,
    deleteSelected,
  };
}
